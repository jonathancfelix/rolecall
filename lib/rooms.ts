import { allocate } from "./allocation/allocate";
import { ALGORITHM_VERSION } from "./allocation/types";
import {
  generateSeed,
  generateToken,
  hashToken,
  newId,
  UUID_PATTERN,
} from "./auth/tokens";
import { getDb, type Queryable } from "./db";
import { ApiError, isUniqueViolation } from "./errors";
import { generateRoomCode, normalizeRoomCode } from "./room-code";
import type {
  MemberState,
  ResultState,
  RoleState,
  RoomState,
  RoomStatus,
  YouState,
} from "./types";
import type { CreateRoomInput } from "./validation";

interface RoomRow {
  id: string;
  code: string;
  title: string;
  member_count: number;
  status: string;
  seed: string | null;
  algorithm_version: string | null;
  created_at: string | Date;
  revealed_at: string | Date | null;
}

interface RoleRow {
  id: string;
  name: string;
  emoji: string | null;
  description: string | null;
  position: number;
}

interface MemberRow {
  id: string;
  display_name: string;
  is_host: boolean;
  joined_at: string | Date;
  submitted_at: string | Date | null;
}

interface AuthMemberRow {
  id: string;
  display_name: string;
  is_host: boolean;
}

interface PreferenceRow {
  member_id: string;
  role_id: string;
  rank: number;
}

interface AssignmentRow {
  member_id: string;
  role_id: string;
  awarded_rank: number | null;
  method: string;
  member_name: string;
  role_name: string;
  role_emoji: string | null;
  role_description: string | null;
  position: number;
}

const ROOM_COLUMNS = `id, code, title, member_count, status, seed,
  algorithm_version, created_at, revealed_at`;

function iso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function optionalIso(value: string | Date | null): string | null {
  return value === null ? null : iso(value);
}

function roomStatus(value: string): RoomStatus {
  return value === "revealed" ? "revealed" : "collecting";
}

function cleanOptional(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function requireCode(input: string): string {
  const code = normalizeRoomCode(input);
  if (!code) {
    throw new ApiError(
      "ROOM_NOT_FOUND",
      "That room code does not look right. Check the link and try again.",
    );
  }
  return code;
}

async function lockRoomByCode(tx: Queryable, code: string): Promise<RoomRow> {
  const rows = await tx.query<RoomRow>(
    `select ${ROOM_COLUMNS} from public.rooms where code = $1 for update`,
    [code],
  );
  if (!rows[0]) {
    throw new ApiError(
      "ROOM_NOT_FOUND",
      "This room does not exist or has been deleted.",
    );
  }
  return rows[0];
}

async function authenticateMember(
  tx: Queryable,
  roomId: string,
  rawToken: string | undefined,
  requireHost = false,
): Promise<AuthMemberRow> {
  if (!rawToken) {
    throw new ApiError(
      "INVALID_TOKEN",
      "You need to join this room before doing that.",
    );
  }

  const rows = await tx.query<AuthMemberRow>(
    `select id, display_name, is_host
     from public.members
     where room_id = $1 and token_hash = $2`,
    [roomId, hashToken(rawToken)],
  );

  const member = rows[0];
  if (!member) {
    throw new ApiError(
      "INVALID_TOKEN",
      "This browser does not have a valid seat in the room. Join again or restore your key.",
    );
  }

  if (requireHost && !member.is_host) {
    throw new ApiError(
      "NOT_HOST",
      "Only the host can do that. Restore the host key if you created this room.",
    );
  }

  return member;
}

export async function getRoomStateByCode(
  codeInput: string,
  rawToken?: string,
): Promise<RoomState> {
  const code = requireCode(codeInput);
  const db = await getDb();

  const rooms = await db.query<RoomRow>(
    `select ${ROOM_COLUMNS} from public.rooms where code = $1`,
    [code],
  );
  const room = rooms[0];
  if (!room) {
    throw new ApiError(
      "ROOM_NOT_FOUND",
      "This room does not exist or has been deleted.",
    );
  }

  const [roleRows, memberRows] = await Promise.all([
    db.query<RoleRow>(
      `select id, name, emoji, description, position
       from public.roles where room_id = $1 order by position asc`,
      [room.id],
    ),
    db.query<MemberRow>(
      `select id, display_name, is_host, joined_at, submitted_at
       from public.members where room_id = $1
       order by joined_at asc, display_name asc`,
      [room.id],
    ),
  ]);

  const roles: RoleState[] = roleRows.map((row) => ({
    id: row.id,
    name: row.name,
    emoji: row.emoji,
    description: row.description,
    position: row.position,
  }));

  const members: MemberState[] = memberRows.map((row) => ({
    id: row.id,
    name: row.display_name,
    isHost: row.is_host,
    hasSubmitted: row.submitted_at !== null,
    joinedAt: iso(row.joined_at),
  }));

  let you: YouState | null = null;
  if (rawToken) {
    const authRows = await db.query<AuthMemberRow>(
      `select id, display_name, is_host
       from public.members
       where room_id = $1 and token_hash = $2`,
      [room.id, hashToken(rawToken)],
    );

    if (authRows[0]) {
      const preferences = await db.query<PreferenceRow>(
        `select member_id, role_id, rank
         from public.preferences
         where member_id = $1
         order by rank asc`,
        [authRows[0].id],
      );
      you = {
        memberId: authRows[0].id,
        name: authRows[0].display_name,
        isHost: authRows[0].is_host,
        rankedRoleIds: preferences.map((preference) => preference.role_id),
      };
    }
  }

  let results: ResultState[] | null = null;
  if (room.status === "revealed") {
    const rows = await db.query<AssignmentRow>(
      `select a.member_id, a.role_id, a.awarded_rank, a.method,
              m.display_name as member_name,
              r.name as role_name, r.emoji as role_emoji,
              r.description as role_description, r.position
       from public.assignments a
       join public.members m
         on m.id = a.member_id and m.room_id = a.room_id
       join public.roles r
         on r.id = a.role_id and r.room_id = a.room_id
       where a.room_id = $1
       order by r.position asc`,
      [room.id],
    );

    results = rows.map((row) => ({
      memberId: row.member_id,
      memberName: row.member_name,
      roleId: row.role_id,
      roleName: row.role_name,
      roleEmoji: row.role_emoji,
      roleDescription: row.role_description,
      awardedRank: (row.awarded_rank ?? null) as 1 | 2 | 3 | null,
      method: row.method === "fallback" ? "fallback" : "preference",
    }));
  }

  return {
    room: {
      code: room.code,
      title: room.title,
      status: roomStatus(room.status),
      memberCount: room.member_count,
      createdAt: iso(room.created_at),
      revealedAt: optionalIso(room.revealed_at),
      seed: room.status === "revealed" ? room.seed : null,
      algorithmVersion:
        room.status === "revealed" ? room.algorithm_version : null,
    },
    roles,
    members,
    progress: {
      submitted: memberRows.filter((member) => member.submitted_at !== null)
        .length,
      total: room.member_count,
    },
    you,
    results,
  };
}

export interface CreateRoomResult {
  code: string;
  token: string;
  memberId: string;
  room: RoomState;
}

export async function createRoom(
  input: CreateRoomInput,
): Promise<CreateRoomResult> {
  const db = await getDb();
  const title = input.title.trim();
  const hostName = input.hostName.trim();

  for (let attempt = 0; attempt < 6; attempt++) {
    const code = generateRoomCode();
    const roomId = newId();
    const memberId = newId();
    const token = generateToken();

    try {
      await db.transaction(async (tx) => {
        await tx.query(
          `insert into public.rooms (id, code, title, member_count)
           values ($1, $2, $3, $4)`,
          [roomId, code, title, input.memberCount],
        );

        for (let index = 0; index < input.roles.length; index++) {
          const role = input.roles[index];
          await tx.query(
            `insert into public.roles
               (id, room_id, name, description, emoji, position)
             values ($1, $2, $3, $4, $5, $6)`,
            [
              newId(),
              roomId,
              role.name.trim(),
              cleanOptional(role.description),
              cleanOptional(role.emoji),
              index + 1,
            ],
          );
        }

        await tx.query(
          `insert into public.members
             (id, room_id, display_name, token_hash, is_host)
           values ($1, $2, $3, $4, true)`,
          [memberId, roomId, hostName, hashToken(token)],
        );
      });

      const room = await getRoomStateByCode(code, token);
      return { code, token, memberId, room };
    } catch (error) {
      if (isUniqueViolation(error, "rooms_code_unique")) continue;
      throw error;
    }
  }

  throw new ApiError(
    "INTERNAL",
    "Could not generate a free room code. Please try again.",
  );
}

export interface JoinRoomResult {
  token: string;
  memberId: string;
}

export async function joinRoom(
  codeInput: string,
  displayName: string,
): Promise<JoinRoomResult> {
  const code = requireCode(codeInput);
  const db = await getDb();
  const name = displayName.trim();

  try {
    return await db.transaction(async (tx) => {
      const room = await lockRoomByCode(tx, code);

      if (room.status === "revealed") {
        throw new ApiError(
          "ROOM_CLOSED",
          "This room has already revealed its results, so new seats are closed.",
        );
      }

      const countRows = await tx.query<{ count: number }>(
        `select count(*)::int as count from public.members where room_id = $1`,
        [room.id],
      );
      const taken = countRows[0]?.count ?? 0;

      if (taken >= room.member_count) {
        throw new ApiError(
          "ROOM_FULL",
          `This room is full (${taken} of ${room.member_count}). Ask the host to remove a seat if someone dropped out.`,
        );
      }

      const duplicate = await tx.query<{ one: number }>(
        `select 1 as one from public.members
         where room_id = $1 and lower(btrim(display_name)) = lower(btrim($2))
         limit 1`,
        [room.id, name],
      );
      if (duplicate[0]) {
        throw new ApiError(
          "NAME_TAKEN",
          "That name is already taken in this room. Try adding a last initial.",
        );
      }

      const token = generateToken();
      const memberId = newId();

      await tx.query(
        `insert into public.members
           (id, room_id, display_name, token_hash, is_host)
         values ($1, $2, $3, $4, false)`,
        [memberId, room.id, name, hashToken(token)],
      );

      return { token, memberId };
    });
  } catch (error) {
    if (isUniqueViolation(error, "members_room_name_unique")) {
      throw new ApiError(
        "NAME_TAKEN",
        "That name is already taken in this room. Try adding a last initial.",
      );
    }
    throw error;
  }
}

/**
 * Run the allocation and write the result. Caller must hold the room row lock
 * and have verified that the room is still collecting.
 */
async function finalizeRoom(tx: Queryable, room: RoomRow): Promise<void> {
  const memberRows = await tx.query<{ id: string }>(
    `select id from public.members where room_id = $1`,
    [room.id],
  );
  const roleRows = await tx.query<{ id: string }>(
    `select id from public.roles where room_id = $1`,
    [room.id],
  );
  const preferenceRows = await tx.query<PreferenceRow>(
    `select member_id, role_id, rank
     from public.preferences where room_id = $1
     order by member_id asc, rank asc`,
    [room.id],
  );

  if (memberRows.length !== room.member_count || roleRows.length !== room.member_count) {
    throw new ApiError(
      "ROOM_NOT_FULL",
      "This room is missing a seat or a role, so it cannot be revealed yet.",
    );
  }

  const preferencesByMember = new Map<string, string[]>();
  for (const preference of preferenceRows) {
    const list = preferencesByMember.get(preference.member_id);
    if (list) list.push(preference.role_id);
    else preferencesByMember.set(preference.member_id, [preference.role_id]);
  }

  const seed = generateSeed();
  const assignments = allocate(
    memberRows.map((member) => ({
      id: member.id,
      prefs: preferencesByMember.get(member.id) ?? [],
    })),
    roleRows.map((role) => ({ id: role.id })),
    seed,
  );

  for (const assignment of assignments) {
    await tx.query(
      `insert into public.assignments
         (room_id, member_id, role_id, awarded_rank, method)
       values ($1, $2, $3, $4, $5)`,
      [
        room.id,
        assignment.memberId,
        assignment.roleId,
        assignment.awardedRank,
        assignment.method,
      ],
    );
  }

  await tx.query(
    `update public.rooms
     set status = 'revealed', seed = $2, algorithm_version = $3,
         revealed_at = now()
     where id = $1`,
    [room.id, seed, ALGORITHM_VERSION],
  );
}

export async function submitPreferences(
  codeInput: string,
  rawToken: string | undefined,
  roleIds: string[],
): Promise<RoomState> {
  const code = requireCode(codeInput);

  if (new Set(roleIds).size !== roleIds.length) {
    throw new ApiError("PICKS_INVALID", "Pick three different roles.");
  }

  const db = await getDb();

  await db.transaction(async (tx) => {
    const room = await lockRoomByCode(tx, code);

    if (room.status === "revealed") {
      throw new ApiError(
        "ROOM_CLOSED",
        "Results are already in, so picks can no longer be changed.",
      );
    }

    const member = await authenticateMember(tx, room.id, rawToken);
    const expected = Math.min(3, room.member_count);

    if (roleIds.length !== expected) {
      throw new ApiError(
        "PICKS_INVALID",
        `Pick exactly ${expected} ${expected === 1 ? "role" : "roles"}, in order.`,
      );
    }

    const roomRoles = await tx.query<{ id: string }>(
      `select id from public.roles where room_id = $1`,
      [room.id],
    );
    const validIds = new Set(roomRoles.map((role) => role.id));
    if (roleIds.some((roleId) => !validIds.has(roleId))) {
      throw new ApiError(
        "PICKS_INVALID",
        "One of those roles is not part of this room.",
      );
    }

    await tx.query(`delete from public.preferences where member_id = $1`, [
      member.id,
    ]);

    for (let index = 0; index < roleIds.length; index++) {
      await tx.query(
        `insert into public.preferences (member_id, room_id, rank, role_id)
         values ($1, $2, $3, $4)`,
        [member.id, room.id, index + 1, roleIds[index]],
      );
    }

    await tx.query(
      `update public.members
       set submitted_at = coalesce(submitted_at, now())
       where id = $1`,
      [member.id],
    );

    const countRows = await tx.query<{ count: number }>(
      `select count(*)::int as count from public.members
       where room_id = $1 and submitted_at is not null`,
      [room.id],
    );

    if ((countRows[0]?.count ?? 0) === room.member_count) {
      await finalizeRoom(tx, room);
    }
  });

  return getRoomStateByCode(code, rawToken);
}

export async function forceReveal(
  codeInput: string,
  rawToken: string | undefined,
): Promise<RoomState> {
  const code = requireCode(codeInput);
  const db = await getDb();

  await db.transaction(async (tx) => {
    const room = await lockRoomByCode(tx, code);

    if (room.status === "revealed") {
      throw new ApiError("ROOM_CLOSED", "Results are already in.");
    }

    await authenticateMember(tx, room.id, rawToken, true);

    const countRows = await tx.query<{ count: number }>(
      `select count(*)::int as count from public.members where room_id = $1`,
      [room.id],
    );
    const claimed = countRows[0]?.count ?? 0;

    if (claimed < room.member_count) {
      throw new ApiError(
        "ROOM_NOT_FULL",
        `All seats must be claimed before reveal (${claimed} of ${room.member_count}). Share the link or recreate the room with a smaller group.`,
      );
    }

    await finalizeRoom(tx, room);
  });

  return getRoomStateByCode(code, rawToken);
}

export async function removeMember(
  codeInput: string,
  rawToken: string | undefined,
  memberId: string,
): Promise<void> {
  const code = requireCode(codeInput);

  if (!UUID_PATTERN.test(memberId)) {
    throw new ApiError("MEMBER_NOT_FOUND", "That member does not exist.");
  }

  const db = await getDb();

  await db.transaction(async (tx) => {
    const room = await lockRoomByCode(tx, code);

    if (room.status === "revealed") {
      throw new ApiError(
        "ROOM_CLOSED",
        "Members cannot be removed after the reveal.",
      );
    }

    await authenticateMember(tx, room.id, rawToken, true);

    const targets = await tx.query<{ id: string; is_host: boolean }>(
      `select id, is_host from public.members
       where id = $1 and room_id = $2`,
      [memberId, room.id],
    );
    const target = targets[0];

    if (!target) {
      throw new ApiError(
        "MEMBER_NOT_FOUND",
        "That member has already left the room.",
      );
    }

    if (target.is_host) {
      throw new ApiError(
        "INVALID_INPUT",
        "The host cannot be removed. Delete the room instead if you need to start over.",
      );
    }

    await tx.query(
      `delete from public.members where id = $1 and room_id = $2`,
      [target.id, room.id],
    );
  });
}

export async function deleteRoom(
  codeInput: string,
  rawToken: string | undefined,
): Promise<void> {
  const code = requireCode(codeInput);
  const db = await getDb();

  await db.transaction(async (tx) => {
    const room = await lockRoomByCode(tx, code);
    await authenticateMember(tx, room.id, rawToken, true);
    await tx.query(`delete from public.rooms where id = $1`, [room.id]);
  });
}

export function retentionDays(): number {
  const parsed = Number(process.env.ROOM_RETENTION_DAYS ?? 30);
  if (!Number.isFinite(parsed)) return 30;
  return Math.min(365, Math.max(1, Math.floor(parsed)));
}

export async function cleanupRooms(): Promise<number> {
  const db = await getDb();
  const rows = await db.query<{ id: string }>(
    `delete from public.rooms
     where created_at < now() - make_interval(days => $1)
     returning id`,
    [retentionDays()],
  );
  return rows.length;
}
