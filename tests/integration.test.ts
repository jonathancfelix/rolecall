import { afterAll, describe, expect, it } from "vitest";

process.env.PGLITE_PATH = "memory://";

import { allocate } from "@/lib/allocation/allocate";
import { getDb } from "@/lib/db";
import { closeDb } from "@/lib/db";
import {
  cleanupRooms,
  createRoom,
  deleteRoom,
  forceReveal,
  getRoomStateByCode,
  joinRoom,
  removeMember,
  submitPreferences,
} from "@/lib/rooms";
import type { CreateRoomInput } from "@/lib/validation";

const roleInputs = (names: string[]) =>
  names.map((name) => ({ name, emoji: "", description: "" }));

function baseInput(memberCount: number, names: string[]): CreateRoomInput {
  return {
    title: "History Presentation",
    hostName: "Alice",
    memberCount,
    roles: roleInputs(names),
  };
}

afterAll(async () => {
  await closeDb();
});

describe("rooms — full lifecycle", () => {
  it("creates, joins, hides picks, and auto-reveals on the last submission", async () => {
    const created = await createRoom(baseInput(3, ["Presentation", "Video", "Research"]));
    const code = created.code;

    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(created.room.room.status).toBe("collecting");
    expect(created.room.you?.isHost).toBe(true);
    expect(created.room.you?.rankedRoleIds).toEqual([]);
    expect(created.room.progress).toEqual({ submitted: 0, total: 3 });

    // Public read never includes a `you` block.
    const anonymous = await getRoomStateByCode(code);
    expect(anonymous.you).toBeNull();
    expect(anonymous.results).toBeNull();

    const bob = await joinRoom(code, "Bob");
    await expect(joinRoom(code, "bob")).rejects.toMatchObject({
      code: "NAME_TAKEN",
    });

    const carol = await joinRoom(code, "Carol");
    await expect(joinRoom(code, "Dave")).rejects.toMatchObject({
      code: "ROOM_FULL",
    });

    const roleIds = created.room.roles.map((role) => role.id);
    const firstPicks = [roleIds[0], roleIds[1], roleIds[2]];

    // Host submits, then edits. Edits replace the three picks.
    let state = await submitPreferences(code, created.token, firstPicks);
    expect(state.progress.submitted).toBe(1);
    expect(state.you?.rankedRoleIds).toEqual(firstPicks);

    const editedPicks = [roleIds[2], roleIds[0], roleIds[1]];
    state = await submitPreferences(code, created.token, editedPicks);
    expect(state.progress.submitted).toBe(1);
    expect(state.you?.rankedRoleIds).toEqual(editedPicks);

    // Bob's view hides Alice's picks entirely.
    const bobView = await getRoomStateByCode(code, bob.token);
    expect(bobView.you?.rankedRoleIds).toEqual([]);
    expect(bobView.progress.submitted).toBe(1);
    for (const member of bobView.members) {
      expect(Object.keys(member).sort()).toEqual([
        "hasSubmitted",
        "id",
        "isHost",
        "joinedAt",
        "name",
      ]);
    }

    await submitPreferences(code, bob.token, [roleIds[0], roleIds[2], roleIds[1]]);
    const beforeLast = await getRoomStateByCode(code, carol.token);
    expect(beforeLast.room.status).toBe("collecting");
    expect(beforeLast.progress.submitted).toBe(2);

    // Carol's submission is the last one: it finalizes atomically.
    const revealed = await submitPreferences(code, carol.token, [
      roleIds[2],
      roleIds[0],
      roleIds[1],
    ]);

    expect(revealed.room.status).toBe("revealed");
    expect(revealed.room.seed).toMatch(/^[0-9a-f]{32}$/);
    expect(revealed.room.algorithmVersion).toBe("1.0");
    expect(revealed.room.revealedAt).not.toBeNull();
    expect(revealed.results).toHaveLength(3);
    expect(revealed.progress).toEqual({ submitted: 3, total: 3 });

    // Replay the stored seed against the stored preferences.
    const db = await getDb();
    const memberRows = await db.query<{ id: string }>(
      `select id from public.members where room_id = (
         select id from public.rooms where code = $1
       )`,
      [code],
    );
    const preferenceRows = await db.query<{
      member_id: string;
      role_id: string;
    }>(
      `select member_id, role_id from public.preferences
       where room_id = (select id from public.rooms where code = $1)
       order by member_id, rank`,
      [code],
    );

    const prefs = new Map<string, string[]>();
    for (const row of preferenceRows) {
      const list = prefs.get(row.member_id);
      if (list) list.push(row.role_id);
      else prefs.set(row.member_id, [row.role_id]);
    }

    const replayed = allocate(
      memberRows.map((member) => ({
        id: member.id,
        prefs: prefs.get(member.id) ?? [],
      })),
      revealed.roles.map((role) => ({ id: role.id })),
      revealed.room.seed!,
    );

    const expected = Object.fromEntries(
      replayed.map((assignment) => [
        assignment.memberId,
        {
          roleId: assignment.roleId,
          awardedRank: assignment.awardedRank,
          method: assignment.method,
        },
      ]),
    );
    const actual = Object.fromEntries(
      (revealed.results ?? []).map((result) => [
        result.memberId,
        {
          roleId: result.roleId,
          awardedRank: result.awardedRank,
          method: result.method,
        },
      ]),
    );
    expect(actual).toEqual(expected);

    // The room is locked after reveal.
    await expect(
      submitPreferences(code, bob.token, [roleIds[0], roleIds[1], roleIds[2]]),
    ).rejects.toMatchObject({ code: "ROOM_CLOSED" });
    await expect(joinRoom(code, "Dave")).rejects.toMatchObject({
      code: "ROOM_CLOSED",
    });
    await expect(forceReveal(code, created.token)).rejects.toMatchObject({
      code: "ROOM_CLOSED",
    });
  });

  it("enforces pick count, distinctness, and room membership", async () => {
    const created = await createRoom(baseInput(4, ["A", "B", "C", "D"]));
    const other = await createRoom(baseInput(2, ["X", "Y"]));
    const roleIds = created.room.roles.map((role) => role.id);

    await expect(
      submitPreferences(created.code, created.token, roleIds.slice(0, 2)),
    ).rejects.toMatchObject({ code: "PICKS_INVALID" });

    await expect(
      submitPreferences(created.code, created.token, [roleIds[0], roleIds[0], roleIds[1]]),
    ).rejects.toMatchObject({ code: "PICKS_INVALID" });

    await expect(
      submitPreferences(created.code, created.token, [
        roleIds[0],
        roleIds[1],
        other.room.roles[0].id,
      ]),
    ).rejects.toMatchObject({ code: "PICKS_INVALID" });

    await expect(
      submitPreferences(created.code, "not-a-real-token", roleIds.slice(0, 3)),
    ).rejects.toMatchObject({ code: "INVALID_TOKEN" });
  });
});

describe("rooms — host controls", () => {
  it("lets the host remove a non-host member and rejects everything else", async () => {
    const created = await createRoom(baseInput(3, ["A", "B", "C"]));
    const bob = await joinRoom(created.code, "Bob");

    await expect(
      removeMember(created.code, bob.token, created.memberId),
    ).rejects.toMatchObject({ code: "NOT_HOST" });

    await expect(
      removeMember(created.code, created.token, created.memberId),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });

    await removeMember(created.code, created.token, bob.memberId);

    const after = await getRoomStateByCode(created.code, created.token);
    expect(after.members.map((member) => member.name)).toEqual(["Alice"]);
    expect(after.progress).toEqual({ submitted: 0, total: 3 });

    // The freed name can be claimed again.
    const rejoined = await joinRoom(created.code, "Bob");
    expect(rejoined.memberId).not.toBe(bob.memberId);
  });

  it("refuses force reveal before every seat is claimed", async () => {
    const created = await createRoom(baseInput(3, ["A", "B", "C"]));
    await expect(forceReveal(created.code, created.token)).rejects.toMatchObject({
      code: "ROOM_NOT_FULL",
    });
  });

  it("force reveal assigns fallback roles to members who never picked", async () => {
    const created = await createRoom(baseInput(2, ["A", "B"]));
    const bob = await joinRoom(created.code, "Bob");

    const roleIds = created.room.roles.map((role) => role.id);
    await submitPreferences(created.code, created.token, [roleIds[0], roleIds[1]]);

    await expect(forceReveal(created.code, bob.token)).rejects.toMatchObject({
      code: "NOT_HOST",
    });

    const revealed = await forceReveal(created.code, created.token);
    expect(revealed.room.status).toBe("revealed");
    expect(revealed.results).toHaveLength(2);

    const bobResult = revealed.results?.find(
      (result) => result.memberId === bob.memberId,
    );
    expect(bobResult?.method).toBe("fallback");
    expect(bobResult?.awardedRank).toBeNull();
  });

  it("deletes a room and cascades all data", async () => {
    const created = await createRoom(baseInput(2, ["A", "B"]));
    await joinRoom(created.code, "Bob");

    await expect(
      deleteRoom(created.code, "wrong-token"),
    ).rejects.toMatchObject({ code: "INVALID_TOKEN" });

    await deleteRoom(created.code, created.token);
    await expect(getRoomStateByCode(created.code)).rejects.toMatchObject({
      code: "ROOM_NOT_FOUND",
    });

    const db = await getDb();
    const leftovers = await db.query<{ count: number }>(
      `select count(*)::int as count from public.members
       where room_id not in (select id from public.rooms)`,
    );
    expect(leftovers[0]?.count).toBe(0);
  });

  it("cleans up rooms older than the retention window", async () => {
    const created = await createRoom(baseInput(2, ["A", "B"]));
    const db = await getDb();
    await db.query(
      `update public.rooms
       set created_at = now() - interval '60 days'
       where code = $1`,
      [created.code],
    );

    const previous = process.env.ROOM_RETENTION_DAYS;
    process.env.ROOM_RETENTION_DAYS = "30";
    try {
      const deleted = await cleanupRooms();
      expect(deleted).toBeGreaterThanOrEqual(1);
      await expect(getRoomStateByCode(created.code)).rejects.toMatchObject({
        code: "ROOM_NOT_FOUND",
      });
    } finally {
      if (previous === undefined) delete process.env.ROOM_RETENTION_DAYS;
      else process.env.ROOM_RETENTION_DAYS = previous;
    }
  });
});
