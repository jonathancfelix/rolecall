import { describe, expect, it } from "vitest";
import { allocate } from "@/lib/allocation/allocate";
import { sfc32 } from "@/lib/allocation/prng";
import type { Assignment, MemberInput, RoleInput } from "@/lib/allocation/types";

function randomInt(rng: () => number, n: number): number {
  return Math.floor(rng() * n);
}

function seedFrom(rng: () => number): string {
  let seed = "";
  for (let i = 0; i < 16; i++) {
    seed += randomInt(rng, 256).toString(16).padStart(2, "0");
  }
  return seed;
}

function replayRounds(
  members: MemberInput[],
  roles: RoleInput[],
  assignments: Assignment[],
) {
  const depth = Math.min(3, roles.length);
  const free = new Set(roles.map((role) => role.id));
  const assigned = new Set<string>();

  for (let rank = 1; rank <= depth; rank++) {
    const proposals = new Map<string, string[]>();
    for (const member of members) {
      if (assigned.has(member.id)) continue;
      const roleId = member.prefs[rank - 1];
      if (roleId && free.has(roleId)) {
        const list = proposals.get(roleId);
        if (list) list.push(member.id);
        else proposals.set(roleId, [member.id]);
      }
    }

    for (const [roleId, candidates] of proposals) {
      const actual = assignments.find(
        (assignment) =>
          assignment.roleId === roleId && assignment.method === "preference",
      );
      if (!actual) continue;
      expect(actual.awardedRank).toBe(rank);
      expect(candidates).toContain(actual.memberId);
      free.delete(roleId);
      assigned.add(actual.memberId);
    }
  }
}

describe("allocation v1.0 — randomized invariants", () => {
  it("holds every invariant across 20,000 random rooms", () => {
    const rng = sfc32(0xdecafbad, 0x12345678, 0x9abcdef0, 0x0badf00d);

    for (let iteration = 0; iteration < 20_000; iteration++) {
      const n = 1 + randomInt(rng, 30);
      const roles: RoleInput[] = Array.from({ length: n }, (_, i) => ({
        id: `role-${String(i).padStart(2, "0")}`,
      }));
      const depth = Math.min(3, n);
      const members: MemberInput[] = [];

      for (let i = 0; i < n; i++) {
        const pool = roles.map((role) => role.id);
        for (let k = pool.length - 1; k > 0; k--) {
          const j = randomInt(rng, k + 1);
          [pool[k], pool[j]] = [pool[j], pool[k]];
        }
        members.push({
          id: `member-${String(i).padStart(2, "0")}`,
          prefs: pool.slice(0, depth),
        });
      }

      const seed = seedFrom(rng);
      const assignments = allocate(members, roles, seed);

      expect(assignments).toHaveLength(n);
      expect(new Set(assignments.map((a) => a.memberId)).size).toBe(n);
      expect(new Set(assignments.map((a) => a.roleId)).size).toBe(n);
      expect(new Set(assignments.map((a) => a.memberId))).toEqual(
        new Set(members.map((member) => member.id)),
      );
      expect(new Set(assignments.map((a) => a.roleId))).toEqual(
        new Set(roles.map((role) => role.id)),
      );

      for (const assignment of assignments) {
        if (assignment.method === "preference") {
          const member = members.find((m) => m.id === assignment.memberId)!;
          expect(assignment.awardedRank).toBe(
            member.prefs.indexOf(assignment.roleId) + 1,
          );
          expect([1, 2, 3]).toContain(assignment.awardedRank);
        } else {
          expect(assignment.awardedRank).toBeNull();
        }
      }

      // Determinism: byte-for-byte identical replay.
      expect(allocate(members, roles, seed)).toEqual(assignments);

      // Strict priority: each preference win happened in its correct round.
      replayRounds(members, roles, assignments);
    }
  }, 180_000);

  it("splits two-way ties roughly 50/50 across seeds", () => {
    const rounds = 8_000;
    let aWins = 0;

    for (let i = 0; i < rounds; i++) {
      const bytes = new Uint8Array(16);
      let x = (i * 2654435761) >>> 0;
      for (let k = 0; k < 16; k++) {
        x ^= x << 13;
        x ^= x >>> 17;
        x ^= x << 5;
        x >>>= 0;
        bytes[k] = x & 0xff;
      }
      const seed = [...bytes]
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");

      const result = allocate(
        [
          { id: "a", prefs: ["X", "Y"] },
          { id: "b", prefs: ["X", "Y"] },
        ],
        [{ id: "X" }, { id: "Y" }],
        seed,
      );

      if (result.find((row) => row.memberId === "a")?.roleId === "X") aWins++;
    }

    expect(aWins / rounds).toBeGreaterThan(0.46);
    expect(aWins / rounds).toBeLessThan(0.54);
  }, 120_000);
});
