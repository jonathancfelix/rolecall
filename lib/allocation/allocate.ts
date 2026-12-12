import { rngFromSeed, shuffle } from "./prng";
import type { Assignment, MemberInput, RoleInput } from "./types";

const byId = (a: { id: string }, b: { id: string }) =>
  a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/**
 * RoleCall allocation algorithm v1.0.
 *
 * Strict priority rounds: every 1st choice is resolved before any 2nd choice,
 * every 2nd before any 3rd. Contested roles pick a winner uniformly at random.
 * Leftover members and roles are paired by independent uniform shuffles.
 *
 * Pure function: no clock, database, or environment access.
 *
 * @see docs/allocation.md
 */
export function allocate(
  members: MemberInput[],
  roles: RoleInput[],
  seed: string,
): Assignment[] {
  if (members.length !== roles.length) {
    throw new Error("members and roles must have the same length");
  }

  const roleIds = new Set(roles.map((role) => role.id));
  const memberIds = new Set(members.map((member) => member.id));

  if (roleIds.size !== roles.length) throw new Error("duplicate role id");
  if (memberIds.size !== members.length) throw new Error("duplicate member id");

  const maxRank = Math.min(3, roles.length);
  for (const member of members) {
    if (member.prefs.length > maxRank) {
      throw new Error(`member ${member.id} has too many preferences`);
    }
    const seen = new Set<string>();
    for (const roleId of member.prefs) {
      if (!roleIds.has(roleId)) {
        throw new Error(`member ${member.id} ranked a role outside the room`);
      }
      if (seen.has(roleId)) {
        throw new Error(`member ${member.id} ranked the same role twice`);
      }
      seen.add(roleId);
    }
  }

  const rng = rngFromSeed(seed);
  const freeRoles = new Set(roles.map((role) => role.id));
  const assignments: Assignment[] = [];

  let unassigned = [...members]
    .sort(byId)
    .map((member) => ({ id: member.id, prefs: [...member.prefs] }));

  for (let rank = 1; rank <= maxRank; rank++) {
    const proposals = new Map<string, MemberInput[]>();

    for (const member of unassigned) {
      const roleId = member.prefs[rank - 1];
      // Strict priority: a member never jumps ahead to a lower-ranked role in
      // an earlier round. If this role is taken, they wait.
      if (roleId && freeRoles.has(roleId)) {
        const list = proposals.get(roleId);
        if (list) list.push(member);
        else proposals.set(roleId, [member]);
      }
    }

    // Sorted role IDs keep RNG consumption reproducible.
    for (const roleId of [...proposals.keys()].sort()) {
      const candidates = proposals.get(roleId)!.slice().sort(byId);
      const winner =
        candidates.length === 1
          ? candidates[0]
          : candidates[Math.floor(rng() * candidates.length)];

      assignments.push({
        memberId: winner.id,
        roleId,
        awardedRank: rank as 1 | 2 | 3,
        method: "preference",
      });

      freeRoles.delete(roleId);
      unassigned = unassigned.filter((member) => member.id !== winner.id);
    }
  }

  const free = [...freeRoles].sort();
  unassigned.sort(byId);
  shuffle(unassigned, rng);
  shuffle(free, rng);

  for (let i = 0; i < unassigned.length; i++) {
    assignments.push({
      memberId: unassigned[i].id,
      roleId: free[i],
      awardedRank: null,
      method: "fallback",
    });
  }

  if (assignments.length !== roles.length) {
    throw new Error("allocation did not produce a complete matching");
  }
  if (new Set(assignments.map((a) => a.memberId)).size !== members.length) {
    throw new Error("allocation assigned a member twice");
  }
  if (new Set(assignments.map((a) => a.roleId)).size !== roles.length) {
    throw new Error("allocation assigned a role twice");
  }

  return assignments;
}
