# Allocation algorithm — specification v1.0

This document is the normative specification for how RoleCall turns ranked preferences into a complete role assignment. It is written so that a second implementation (or an auditor) can reproduce results exactly.

- **Algorithm version:** `1.0`
- **Inputs:** members, roles, ranked preferences, 128-bit seed
- **Output:** one assignment per member, one member per role
- **Reference implementation:** `lib/allocation/allocate.ts` (TypeScript, algorithm `1.0`)
- **Status:** implemented and validated over 20,000 randomized rooms; exact vectors V1–V4 are in `tests/allocation.test.ts`

---

## 1. Goals and non-goals

### Goals

1. Every member gets exactly one role; every role gets exactly one member.
2. Respect ranked preferences in strict priority order: all 1st choices before any 2nd, all 2nd before any 3rd.
3. Break same-round conflicts uniformly at random.
4. Handle abandoned members gracefully (fallback).
5. Be deterministic and auditable from a stored seed.
6. Be simple enough to explain in one minute.

### Non-goals

- Maximizing total group satisfaction (this is not a maximum-weight matching).
- Guaranteeing that every member receives a role they ranked (impossible when preferences conflict beyond three picks).
- Strategy-proofness (see [§9](#9-fairness-properties-and-limitations)).
- Cryptographic randomness or verifiable computation (the seed is random, but the server generates it).

---

## 2. Definitions

| Term | Definition |
|---|---|
| **Member** | A participant with a unique ID and an ordered preference list. |
| **Role** | A task with a unique ID. `members.length === roles.length`. |
| **Preference list** | Up to `min(3, roles.length)` distinct role IDs, ordered 1st → 3rd. |
| **Round** | One pass at a single rank: round 1 resolves 1st choices, round 2 resolves 2nd, round 3 resolves 3rd. |
| **Proposal** | In round `r`, an unassigned member offers their `r`-th ranked role if it is still free. |
| **Contested role** | A role with more than one proposal in the same round. |
| **Fallback** | Random pairing of leftover members and leftover roles after all ranked rounds. |
| **Seed** | A 128-bit value (32 lowercase hex characters) that determines all random choices. |

### Input contract

```ts
type RoleInput = { id: string };

type MemberInput = {
  id: string;
  /**
   * Ordered, distinct role IDs.
   * Length: 1..min(3, roles.length) for submitted members.
   * Missing members (host force reveal): [].
   */
  prefs: string[];
};

type Assignment = {
  memberId: string;
  roleId: string;
  awardedRank: 1 | 2 | 3 | null; // null = fallback
  method: "preference" | "fallback";
};
```

Preconditions (the caller validates these before running the algorithm):

- `members.length === roles.length`.
- All member IDs are unique; all role IDs are unique.
- Every `prefs` entry is a role ID from this room, with no duplicates.
- `prefs.length <= min(3, roles.length)`.
- The seed matches `/^[0-9a-f]{32}$/`.

If a member's preference list is shorter than `min(3, roles.length)` (only possible for a member who never submitted, during force reveal), the member simply has no proposal in the later rounds and will likely fall back.

---

## 3. Canonical ordering

Determinism requires a fixed order for every iteration and every random draw.

1. **Sort members by ID ascending** using UTF-16 code-unit comparison (`a < b` in JavaScript). Do **not** use locale-aware comparison. UUIDs are lowercase ASCII, so this is stable across environments.
2. **Sort roles by ID ascending** the same way.
3. **Preference order is not sorted** — it is the member's ranked order.
4. Within a round, process contested role IDs in ascending order.
5. Within a contested role, sort candidate member IDs in ascending order before drawing.
6. Before fallback, sort the remaining member IDs and role IDs ascending, then shuffle.

> Implementations in SQL/Postgres should use a bytewise/C collation for IDs. Do not rely on a locale-specific collation.

> Canonical ID sorting is only for deterministic computation. The UI displays roles in the host-defined `position` order (1..N); this does not affect the result.

---

## 4. Random number generator

### 4.1 Seed

- Generate 16 random bytes with a CSPRNG (`crypto.randomBytes(16)`).
- Store/display as 32 lowercase hex characters, e.g. `3c6ef362000000000000000000000000`.
- The seed is generated **at reveal time**, after all picks are locked.
- The seed is shown with the results and stored on the room row with `algorithm_version = '1.0'`.

### 4.2 sfc32

The algorithm uses **sfc32** (Small Fast Counter, 128-bit state). It is not a cryptographic PRNG; it is used only for uniform tie-breaking and shuffling.

```ts
function sfc32(a: number, b: number, c: number, d: number) {
  return function next(): number {
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}
```

### 4.3 Seeding and warm-up

Interpret the 16 seed bytes as four **little-endian** unsigned 32-bit integers:

```ts
function rngFromSeed(seedHex: string) {
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) {
    bytes[i] = parseInt(seedHex.slice(i * 2, i * 2 + 2), 16);
  }
  const view = new DataView(bytes.buffer);
  const rng = sfc32(
    view.getUint32(0, true),
    view.getUint32(4, true),
    view.getUint32(8, true),
    view.getUint32(12, true)
  );
  for (let i = 0; i < 15; i++) rng(); // discard warm-up values
  return rng;
}
```

`rng()` returns a float in `[0, 1)`. A uniform integer in `[0, n)` is `Math.floor(rng() * n)`.

---

## 5. Algorithm

### 5.1 Pseudocode

```text
allocate(members, roles, seed):
  assert members.length == roles.length
  assert all IDs unique and preferences valid

  rng          ← sfc32 seeded from seed (15 warm-up calls)
  freeRoles    ← sorted set of all role IDs
  unassigned   ← members sorted by ID
  assignments  ← []
  maxRank      ← min(3, roles.length)

  for rank in 1..maxRank:
    proposals ← empty map<roleId, member[]>

    for member in unassigned (sorted by ID):
      roleId ← member.prefs[rank - 1]      // undefined if list is shorter
      if roleId exists and roleId ∈ freeRoles:
        proposals[roleId].push(member)      // strict priority: only this rank
      // If the role is taken, the member proposes nothing this round.
      // They wait for the next rank; they do not jump ahead.

    for roleId in sorted(proposals.keys()):
      candidates ← proposals[roleId] sorted by member ID
      if candidates.length == 1:
        winner ← candidates[0]
      else:
        winner ← candidates[floor(rng() * candidates.length)]

      assignments.push({
        memberId: winner.id,
        roleId: roleId,
        awardedRank: rank,
        method: "preference"
      })
      freeRoles.delete(roleId)
      unassigned.delete(winner)

  // Fallback: equal numbers of members and roles remain.
  free ← sorted(freeRoles)
  rest ← sorted(unassigned)
  shuffle(rest, rng)
  shuffle(free, rng)

  for i in 0..rest.length - 1:
    assignments.push({
      memberId: rest[i].id,
      roleId: free[i],
      awardedRank: null,
      method: "fallback"
    })

  assert assignments.length == roles.length
  assert every member and role appears exactly once
  return assignments
```

### 5.2 Fisher–Yates shuffle

```ts
function shuffle<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
```

Two shuffles are performed: first the remaining members, then the remaining roles. The result is a uniform random pairing.

### 5.3 Step-by-step behavior

1. **Round 1 — 1st choices.** Every member proposes their 1st choice. If only one person wants that role, they get it immediately. If several do, one wins uniformly at random; the others stay unassigned.
2. **Round 2 — 2nd choices.** Each still-unassigned member proposes their 2nd choice **only if it is still free**. If it was taken in round 1, they do not propose this round and wait for round 3. This is what makes 2nd choices beat 3rd choices.
3. **Round 3 — 3rd choices.** Same rule.
4. **Fallback.** Anyone whose top three are all taken is paired uniformly at random with a remaining role. This can produce a role the member did not rank; it is labeled `fallback`.

### 5.4 Why strict rounds?

An alternative is to let a member whose 2nd choice was taken immediately compete for their 3rd choice in round 2. That can let a 3rd-choice claim beat another member's 2nd-choice claim, which violates the intuitive “my 2nd pick should beat your 3rd pick” rule. Strict rounds avoid that. See [§8, Example D](#8-worked-examples).

---

## 6. Proof of guarantees

Let `N = members.length = roles.length`.

### 6.1 Completeness and one-to-one

- Each round assigns one member to one distinct role and removes both from the pools.
- Invariant: `|unassigned| = |freeRoles|` at the start of every round and at fallback (initially `N = N`; each assignment removes one of each).
- The fallback zips two equal-length lists, so all remaining members and roles are paired exactly once.
- Therefore every member has exactly one role and every role has exactly one member.

### 6.2 Lexicographic (strict) priority

**Lemma:** At the start of round `r`, every unassigned member's choices at ranks `1..r-1` are already assigned.

*Proof by induction.* For `r = 1`, the statement is vacuous. Assume it holds at the start of round `r`. Consider a member `m` who remains unassigned at the end of round `r`. Their rank-`r` role was either:

- already assigned at the start of round `r` (assigned in an earlier round), or
- free, in which case `m` proposed it, and it was assigned to some winner (`m` or another proposer).

In both cases, `m`'s rank-`r` choice is assigned by the end of round `r`. So at the start of round `r+1`, choices `1..r` are assigned for every unassigned member. ∎

**Consequence:** A role assigned in round `r` was free at the start of round `r`, and every unassigned member who ranked it at `r` had an equal chance to propose it. No one who was unassigned could have had a free higher-ranked role at that moment (by the lemma), so a lower-ranked choice can never displace a higher-ranked one in a later round.

### 6.3 Uniform tie-breaking

- For a contested role with `k` candidates, the algorithm draws `i = floor(rng() * k)`.
- `rng()` is uniform on `[0, 1)`, so each index is equally likely.
- Candidate order is fixed and independent of the random draw.
- Different contested roles in the same round consume RNG values in a fixed order, but each draw is independent for the purpose of winner selection.

### 6.4 Determinism

Given the same member list, role list, preferences, IDs, and seed, the canonical ordering and fixed RNG consumption produce byte-for-byte identical assignments. No timestamps, database order, or locale settings affect the result.

### 6.5 Uniform fallback

Fisher–Yates produces a uniform random permutation. Zipping the shuffled member list with the shuffled role list gives every remaining member an equal chance at every remaining role, and every role an equal chance at every remaining member.

---

## 7. Complexity

- At most 3 rounds.
- Each round scans unassigned members (`O(N)`) and processes proposals (`O(N log N)` if sorting is counted).
- Fallback sorts and shuffles `O(N)` elements.
- Overall: **O(N log N)** time, **O(N)** space. `N ≤ 30` in the MVP; the algorithm handles thousands comfortably.

---

## 8. Worked examples

Role IDs and member IDs are shown as readable strings. In production they are UUIDs; canonical sorting is by ID string, so the exact tie-break draws depend on those IDs. Each example fixes the IDs shown.

### Example A — 2nd choice taken, 3rd choice used

**Inputs**

| Member | 1st | 2nd | 3rd |
|---|---|---|---|
| alice | P | V | R |
| bob | V | P | D |
| carol | P | D | V |
| dave | D | R | V |

Roles: `P` (Presentation), `V` (Video editing), `R` (Research), `D` (Design).

Seed: `00000001000000000000000000000000`

**Rounds**

1. Proposals: Alice → P, Bob → V, Carol → P, Dave → D.
   - P is contested (Alice, Carol). The draw picks **Carol**.
   - Bob → V and Dave → D are uncontested.
   - Alice remains.
2. Alice's 2nd choice V is taken by Bob. She proposes nothing.
3. Alice's 3rd choice R is free. She gets **R**.

**Result**

| Member | Role | Awarded rank |
|---|---|---|
| alice | R | 3rd |
| bob | V | 1st |
| carol | P | 1st |
| dave | D | 1st |

This illustrates the requested “losers move to their next pick” behavior.

---

### Example B — fallback (top three all taken)

**Inputs:** same as Example A.

Seed: `daa66d13000000000000000000000000`

**Rounds**

1. Proposals: Alice → P, Bob → V, Carol → P, Dave → D.
   - P is contested. The draw picks **Alice**.
2. Carol's 2nd choice D is taken by Dave. She proposes nothing.
3. Carol's 3rd choice V is taken by Bob. She proposes nothing.
4. **Fallback:** only R remains. Carol receives R at random, marked `fallback` (she did not rank it).

**Result**

| Member | Role | Awarded rank |
|---|---|---|
| alice | P | 1st |
| bob | V | 1st |
| carol | R | fallback |
| dave | D | 1st |

---

### Example C — everyone ranks the same three roles

**Inputs**

| Member | 1st | 2nd | 3rd |
|---|---|---|---|
| a | X | Y | Z |
| b | X | Y | Z |
| c | X | Y | Z |
| d | X | Y | Z |

Roles: X, Y, Z, W. Seed: `00000002000000000000000000000000`.

**Rounds**

1. All four propose X. The draw picks **a**.
2. b, c, d propose Y. The draw picks **c**.
3. b, d propose Z. The draw picks **b**.
4. **Fallback:** d receives W.

**Result**

| Member | Role | Awarded rank |
|---|---|---|
| a | X | 1st |
| b | Z | 3rd |
| c | Y | 2nd |
| d | W | fallback |

---

### Example D — a 2nd choice beats a 3rd choice

This is the reason for strict rounds.

**Inputs**

| Member | 1st | 2nd | 3rd |
|---|---|---|---|
| a | X | Y | Z |
| b | W | Z | Y |
| c | Y | X | W |
| d | X | W | Y |
| e | W | V | X |

Roles: X, Y, Z, W, V. Seed: `3c6ef362000000000000000000000000`.

**Rounds**

1. Proposals: a → X, b → W, c → Y, d → X, e → W.
   - X is contested (a, d). The draw picks **d**.
   - W is contested (b, e). The draw picks **e**.
   - c → Y is uncontested.
   - Remaining: a, b.
2. a's 2nd choice Y is taken by c. a proposes nothing.
   b's 2nd choice Z is free. **b gets Z (2nd choice).**
3. a's 3rd choice Z is now taken by b. a proposes nothing.
4. **Fallback:** V remains. a receives V.

**Result**

| Member | Role | Awarded rank |
|---|---|---|
| a | V | fallback |
| b | Z | 2nd |
| c | Y | 1st |
| d | X | 1st |
| e | W | 1st |

If a had been allowed to jump to Z in round 2, a's 3rd choice could have beaten b's 2nd choice. Strict rounds prevent that.

---

## 9. Fairness properties and limitations

### 9.1 Properties

- **Equal ex-ante chance within a tie.** Before the seed is drawn, every proposer to a contested role has the same probability of winning.
- **No speed or join-order advantage.** Members are processed in sorted-ID order, but assignment depends only on proposal sets and random draws; joining earlier does not improve the odds. (Ties are resolved uniformly, not first-come-first-served.)
- **Complete assignment.** No role is left empty when counts match.
- **Transparent.** The seed, version, and assignment method are published; the algorithm can be replayed.

### 9.2 Limitations

- **Not strategy-proof.** A member might improve their outcome by ranking strategically (e.g. avoiding a popular role). With hidden picks, members lack reliable information about others' choices; still, do not claim “truthful ranking is always optimal.”
- **Not welfare-maximizing.** The algorithm does not maximize the sum of satisfaction. It prioritizes ranks lexicographically and resolves ties fairly.
- **Fallback can be unranked.** With `N > 3`, a member whose top three are all taken can receive a role they did not rank. This is labeled clearly.
- **Server-generated seed.** The seed is random and stored, but the server chooses it. It proves reproducibility, not that the server could not have cheated. A commit–reveal scheme would strengthen this (future work).
- **Host powers affect participation.** The host can remove members and force reveal. They cannot choose assignments, but they can change who is in the room. Publish this in the UI.

### 9.3 Alternatives considered

| Alternative | Why not |
|---|---|
| Spin wheel per role | Trust depends on the operator; easy to rerun/fake; ignores preferences. |
| First-come-first-served | Rewards speed and connection latency. |
| Pure random | Ignores preferences entirely. |
| Sequential dictatorship (shuffle members, each takes their best available role) | Simple and strategy-proof, but one early member can take a popular role and later members may feel (correctly) that order mattered. Strict rounds match “everyone's 1st choice first.” |
| Gale–Shapley stable matching | Roles have no preferences, so with random role ordering it degenerates to sequential dictatorship; harder to explain. |
| Maximum-weight bipartite matching | Maximizes total satisfaction but can sacrifice one member for the group and is harder to audit/explain. |
| Auction / points | More complex and strategic; overkill for a group project. |

---

## 10. Test vectors

These vectors use the canonical IDs shown in the examples and the canonical sfc32 implementation above. A correct implementation must produce the same **mapping** (array order may differ). Compare as a map keyed by `memberId`.

### V1 — 3rd choice selected

```json
{
  "algorithmVersion": "1.0",
  "seed": "00000001000000000000000000000000",
  "roles": [{ "id": "P" }, { "id": "V" }, { "id": "R" }, { "id": "D" }],
  "members": [
    { "id": "alice", "prefs": ["P", "V", "R"] },
    { "id": "bob", "prefs": ["V", "P", "D"] },
    { "id": "carol", "prefs": ["P", "D", "V"] },
    { "id": "dave", "prefs": ["D", "R", "V"] }
  ],
  "expected": {
    "alice": { "roleId": "R", "awardedRank": 3, "method": "preference" },
    "bob": { "roleId": "V", "awardedRank": 1, "method": "preference" },
    "carol": { "roleId": "P", "awardedRank": 1, "method": "preference" },
    "dave": { "roleId": "D", "awardedRank": 1, "method": "preference" }
  }
}
```

Reference output order: `dave, carol, bob, alice`.

### V2 — fallback

```json
{
  "algorithmVersion": "1.0",
  "seed": "daa66d13000000000000000000000000",
  "roles": [{ "id": "P" }, { "id": "V" }, { "id": "R" }, { "id": "D" }],
  "members": [
    { "id": "alice", "prefs": ["P", "V", "R"] },
    { "id": "bob", "prefs": ["V", "P", "D"] },
    { "id": "carol", "prefs": ["P", "D", "V"] },
    { "id": "dave", "prefs": ["D", "R", "V"] }
  ],
  "expected": {
    "alice": { "roleId": "P", "awardedRank": 1, "method": "preference" },
    "bob": { "roleId": "V", "awardedRank": 1, "method": "preference" },
    "carol": { "roleId": "R", "awardedRank": null, "method": "fallback" },
    "dave": { "roleId": "D", "awardedRank": 1, "method": "preference" }
  }
}
```

Reference output order: `dave, alice, bob, carol`.

### V3 — identical preferences, all conflict

```json
{
  "algorithmVersion": "1.0",
  "seed": "00000002000000000000000000000000",
  "roles": [{ "id": "X" }, { "id": "Y" }, { "id": "Z" }, { "id": "W" }],
  "members": [
    { "id": "a", "prefs": ["X", "Y", "Z"] },
    { "id": "b", "prefs": ["X", "Y", "Z"] },
    { "id": "c", "prefs": ["X", "Y", "Z"] },
    { "id": "d", "prefs": ["X", "Y", "Z"] }
  ],
  "expected": {
    "a": { "roleId": "X", "awardedRank": 1, "method": "preference" },
    "b": { "roleId": "Z", "awardedRank": 3, "method": "preference" },
    "c": { "roleId": "Y", "awardedRank": 2, "method": "preference" },
    "d": { "roleId": "W", "awardedRank": null, "method": "fallback" }
  }
}
```

Reference output order: `a, c, b, d`.

### V4 — strict priority (2nd beats 3rd)

```json
{
  "algorithmVersion": "1.0",
  "seed": "3c6ef362000000000000000000000000",
  "roles": [{ "id": "X" }, { "id": "Y" }, { "id": "Z" }, { "id": "W" }, { "id": "V" }],
  "members": [
    { "id": "a", "prefs": ["X", "Y", "Z"] },
    { "id": "b", "prefs": ["W", "Z", "Y"] },
    { "id": "c", "prefs": ["Y", "X", "W"] },
    { "id": "d", "prefs": ["X", "W", "Y"] },
    { "id": "e", "prefs": ["W", "V", "X"] }
  ],
  "expected": {
    "a": { "roleId": "V", "awardedRank": null, "method": "fallback" },
    "b": { "roleId": "Z", "awardedRank": 2, "method": "preference" },
    "c": { "roleId": "Y", "awardedRank": 1, "method": "preference" },
    "d": { "roleId": "X", "awardedRank": 1, "method": "preference" },
    "e": { "roleId": "W", "awardedRank": 1, "method": "preference" }
  }
}
```

Reference output order: `e, d, c, b, a`.

### V5 — force reveal with a missing member

A member who never submitted has `prefs: []`. Example: 3 members, 3 roles, two submitted, one missing.

```json
{
  "algorithmVersion": "1.0",
  "seed": "00000003000000000000000000000000",
  "roles": [{ "id": "X" }, { "id": "Y" }, { "id": "Z" }],
  "members": [
    { "id": "a", "prefs": ["X", "Y", "Z"] },
    { "id": "b", "prefs": ["X", "Y", "Z"] },
    { "id": "c", "prefs": [] }
  ]
}
```

The exact winner depends on the seed; a correct implementation must satisfy:

- `c` gets a `fallback` assignment (no preferences).
- `a` and `b` each get one of the roles they ranked if possible.
- All three roles are assigned exactly once.

Use this as a property test rather than a fixed mapping.

---

## 11. Audit / replay procedure

To verify a reveal:

1. Fetch the room’s roles, members, preferences, seed, and `algorithmVersion`.
2. Confirm `algorithmVersion === "1.0"` (or load the matching version module).
3. Canonicalize: sort members and roles by ID; keep preference order.
4. Run `allocate(members, roles, seed)`.
5. Compare the returned assignment map with the stored `assignments` rows.
6. Confirm every stored `awardedRank` and `method` matches, and that the room contains exactly one assignment per member and role.

The host audit export (Phase 2) will provide these inputs as JSON. Public results show the seed and version, but not other members’ raw preferences.

---

## 12. Test plan

### 12.1 Exact tests

- V1–V4 produce the expected mapping.
- V5 satisfies the fallback/complete-assignment properties.

### 12.2 Property tests

Run at least 20,000 randomized rooms:

- `N` random in `1..30`.
- Random role IDs and member IDs.
- Each member’s preference list is a random permutation of a random subset of roles, length `min(3, N)`.
- Random 128-bit seed.

Assert:

1. `assignments.length === N`.
2. All member IDs are unique; all role IDs are unique.
3. Both sets equal the input sets.
4. Each `method`/`awardedRank` pair is valid.
5. Running twice with the same seed gives identical output.
6. Replaying the rounds confirms every preference assignment happened in the correct round.
7. For fallback assignments, the member’s preference list contained no free role at the start of the fallback.

### 12.3 Distribution tests

- Two members, two roles, identical preferences `[X, Y]`, 8,000 different seeds: each member wins X roughly 50% of the time (e.g. 46–54% tolerance).
- A chi-square test is optional; the simple bound catches gross bias without flakiness.

### 12.4 Edge cases

| Case | Expected |
|---|---|
| `N = 1` | The only member gets the only role in round 1. |
| `N = 2` | Two rounds; no 3rd round. |
| `N = 3` | Three rounds. |
| `N = 30` | Completes quickly; invariants hold. |
| Empty preference list (force reveal) | Member goes to fallback. |
| Every preference is identical | Random winners per round; fallback for the remainder. |
| All preferences are distinct | Everyone gets their 1st choice; no random draws. |
| Seed uppercase | Normalize to lowercase before validation; or reject per contract. |
| IDs with mixed case | Sort by UTF-16 code units; document, don’t use locale compare. |
| Member/role count mismatch | Reject before running. In the app, force reveal with unclaimed seats returns `ROOM_NOT_FULL`; the algorithm itself requires equal counts. |
| Duplicate role in one preference list | Reject before running (validation error). |

---

## 13. Versioning

- `algorithm_version` is stored on every revealed room.
- Any change to ordering, PRNG, rounds, or fallback behavior requires a new version.
- Old rooms must remain replayable. Keep version-specific modules (e.g. `allocate.v1.ts`) rather than mutating v1 behavior.
- The results UI displays the version so users can open the matching spec.

### Change log

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-12-09 | Initial strict-priority-rounds algorithm with sfc32 tie-break and random fallback. |

---

## 14. Implementation notes

- Keep the algorithm pure: no database, clock, or environment access. Inputs in, assignments out.
- Inject the seed; never generate it inside the algorithm.
- Validate inputs at the API boundary with Zod, then again with cheap assertions in the algorithm (defense in depth).
- Unit-test the PRNG against known values before testing the allocation.
- Do not use `Array.prototype.sort()` without a comparator on mixed data; for IDs, a simple `<` comparison is deterministic.
- Keep the canonical order and RNG consumption documented; a future refactor must not silently change results.
- When adding roles/members to the UI, remember the strict count invariant; the database has a deferred trigger, but the app should give a friendly error first.

---

*This spec is the source of truth for allocation. If the implementation and this document disagree, the implementation is wrong.*
