import { describe, expect, it } from "vitest";
import { allocate } from "@/lib/allocation/allocate";
import { rngFromSeed } from "@/lib/allocation/prng";
import type { Assignment, MemberInput, RoleInput } from "@/lib/allocation/types";

function byMember(assignments: Assignment[]) {
  return Object.fromEntries(
    assignments.map((assignment) => [
      assignment.memberId,
      {
        roleId: assignment.roleId,
        awardedRank: assignment.awardedRank,
        method: assignment.method,
      },
    ]),
  );
}

const roles = (...ids: string[]): RoleInput[] => ids.map((id) => ({ id }));
const members = (
  entries: Array<[string, string[]]>,
): MemberInput[] => entries.map(([id, prefs]) => ({ id, prefs }));

describe("allocation v1.0 — exact vectors", () => {
  it("V1: losers move to their next free preference (3rd choice)", () => {
    const result = allocate(
      members([
        ["alice", ["P", "V", "R"]],
        ["bob", ["V", "P", "D"]],
        ["carol", ["P", "D", "V"]],
        ["dave", ["D", "R", "V"]],
      ]),
      roles("P", "V", "R", "D"),
      "00000001000000000000000000000000",
    );

    expect(byMember(result)).toEqual({
      alice: { roleId: "R", awardedRank: 3, method: "preference" },
      bob: { roleId: "V", awardedRank: 1, method: "preference" },
      carol: { roleId: "P", awardedRank: 1, method: "preference" },
      dave: { roleId: "D", awardedRank: 1, method: "preference" },
    });
  });

  it("V2: an unranked leftover role goes out as fallback", () => {
    const result = allocate(
      members([
        ["alice", ["P", "V", "R"]],
        ["bob", ["V", "P", "D"]],
        ["carol", ["P", "D", "V"]],
        ["dave", ["D", "R", "V"]],
      ]),
      roles("P", "V", "R", "D"),
      "daa66d13000000000000000000000000",
    );

    expect(byMember(result)).toEqual({
      alice: { roleId: "P", awardedRank: 1, method: "preference" },
      bob: { roleId: "V", awardedRank: 1, method: "preference" },
      carol: { roleId: "R", awardedRank: null, method: "fallback" },
      dave: { roleId: "D", awardedRank: 1, method: "preference" },
    });
  });

  it("V3: identical preference lists resolve one rank at a time", () => {
    const result = allocate(
      members([
        ["a", ["X", "Y", "Z"]],
        ["b", ["X", "Y", "Z"]],
        ["c", ["X", "Y", "Z"]],
        ["d", ["X", "Y", "Z"]],
      ]),
      roles("X", "Y", "Z", "W"),
      "00000002000000000000000000000000",
    );

    expect(byMember(result)).toEqual({
      a: { roleId: "X", awardedRank: 1, method: "preference" },
      b: { roleId: "Z", awardedRank: 3, method: "preference" },
      c: { roleId: "Y", awardedRank: 2, method: "preference" },
      d: { roleId: "W", awardedRank: null, method: "fallback" },
    });
  });

  it("V4: a 2nd choice beats a 3rd choice", () => {
    const result = allocate(
      members([
        ["a", ["X", "Y", "Z"]],
        ["b", ["W", "Z", "Y"]],
        ["c", ["Y", "X", "W"]],
        ["d", ["X", "W", "Y"]],
        ["e", ["W", "V", "X"]],
      ]),
      roles("X", "Y", "Z", "W", "V"),
      "3c6ef362000000000000000000000000",
    );

    expect(byMember(result)).toEqual({
      a: { roleId: "V", awardedRank: null, method: "fallback" },
      b: { roleId: "Z", awardedRank: 2, method: "preference" },
      c: { roleId: "Y", awardedRank: 1, method: "preference" },
      d: { roleId: "X", awardedRank: 1, method: "preference" },
      e: { roleId: "W", awardedRank: 1, method: "preference" },
    });
  });

  it("V5: a member who never picked falls back, and the matching is complete", () => {
    const result = allocate(
      members([
        ["a", ["X", "Y", "Z"]],
        ["b", ["X", "Y", "Z"]],
        ["c", []],
      ]),
      roles("X", "Y", "Z"),
      "00000003000000000000000000000000",
    );

    const map = byMember(result);
    expect(map.c.method).toBe("fallback");
    expect(map.c.awardedRank).toBeNull();
    expect(new Set(result.map((row) => row.roleId))).toEqual(
      new Set(["X", "Y", "Z"]),
    );
    expect(new Set(result.map((row) => row.memberId))).toEqual(
      new Set(["a", "b", "c"]),
    );
  });
});

describe("allocation v1.0 — edge cases", () => {
  it("handles a single member and a single role", () => {
    const result = allocate(
      members([["only", ["R"]]]),
      roles("R"),
      "00000000000000000000000000000000",
    );
    expect(result).toEqual([
      {
        memberId: "only",
        roleId: "R",
        awardedRank: 1,
        method: "preference",
      },
    ]);
  });

  it("rejects mismatched counts, duplicate IDs, and bad preferences", () => {
    const seed = "00000000000000000000000000000000";
    expect(() =>
      allocate(members([["a", []]]), roles("X", "Y"), seed),
    ).toThrow(/same length/);

    expect(() =>
      allocate(members([["a", ["X"]], ["a", ["Y"]]]), roles("X", "Y"), seed),
    ).toThrow(/duplicate member/);

    expect(() =>
      allocate(
        members([
          ["a", ["X", "X"]],
          ["b", ["Y"]],
        ]),
        roles("X", "Y"),
        seed,
      ),
    ).toThrow(/twice/);

    expect(() =>
      allocate(members([["a", ["Z"]]]), roles("X"), seed),
    ).toThrow(/outside the room/);
  });

  it("is deterministic for the same inputs and seed", () => {
    const input = members([
      ["a", ["X", "Y", "Z"]],
      ["b", ["Y", "X", "Z"]],
      ["c", ["Z", "X", "Y"]],
    ]);
    const roleList = roles("X", "Y", "Z");
    const seed = "0123456789abcdef0123456789abcdef";
    expect(allocate(input, roleList, seed)).toEqual(
      allocate(input, roleList, seed),
    );
  });

  it("validates the seed format", () => {
    expect(() => rngFromSeed("nope")).toThrow(/32 hexadecimal/);
    expect(() =>
      allocate(members([["a", ["X"]]]), roles("X"), "nope"),
    ).toThrow(/32 hexadecimal/);
  });
});
