# RoleCall

**Fair group-project roles, without the spin wheel.**

[![CI](https://github.com/jonathancfelix/rolecall/actions/workflows/ci.yml/badge.svg)](https://github.com/jonathancfelix/rolecall/actions/workflows/ci.yml)

RoleCall is a no-login web app for assigning roles in a group project. One person creates a room, defines the roles and group size, and shares a link. Everyone joins, ranks their top three roles, and the app assigns roles automatically — with random tie-breaks and ranked fallbacks — as soon as the last person submits.

> **Status:** The MVP is implemented and running locally. This repo contains the Next.js UI, API routes, allocation engine, Postgres/PGlite data layer, unit and integration tests, and a live smoke script. See [Roadmap](#14-roadmap) for what shipped and what remains (deployment).

---

## Table of contents

1. [The problem](#1-the-problem)
2. [The solution](#2-the-solution)
3. [Decisions locked in](#3-decisions-locked-in)
4. [User flows](#4-user-flows)
5. [Features](#5-features)
6. [Fairness: how roles are assigned](#6-fairness-how-roles-are-assigned)
7. [Screens and UX](#7-screens-and-ux)
8. [Architecture](#8-architecture)
9. [Data model](#9-data-model)
10. [API design](#10-api-design)
11. [Project structure](#11-project-structure)
12. [Local development](#12-local-development)
13. [Testing](#13-testing)
14. [Roadmap](#14-roadmap)
15. [Deployment to Vercel](#15-deployment-to-vercel)
16. [Security, privacy, and abuse](#16-security-privacy-and-abuse)
17. [Edge cases and failure modes](#17-edge-cases-and-failure-modes)
18. [Risks and mitigations](#18-risks-and-mitigations)
19. [Assumptions and open questions](#19-assumptions-and-open-questions)
20. [Glossary](#20-glossary)

---

## 1. The problem

Assigning roles in a group project usually goes one of three ways:

- **Spin the wheel.** Someone runs a wheel and everyone has to trust that it was fair. Online wheels can be rerun, edited, or faked; offline wheels are awkward and leave no record.
- **Vote / fastest click.** Whoever responds first gets the popular role. This rewards speed and luck, not preferences.
- **Argue in the group chat.** Slow, noisy, easy to miss, and nobody remembers what was decided.

The result is the same: people end up with roles they did not want, or they suspect the process was unfair.

**Goal:** a simple, transparent medium where a group can agree on the available roles, everyone states ranked preferences privately, and a documented algorithm produces a fair, complete assignment.

---

## 2. The solution

RoleCall turns role selection into a short, shared flow:

1. **Create** — one member creates a room with a project title, the group size `N`, and exactly `N` roles.
2. **Share** — the app gives a link (`/r/CODE`). Anyone with the link can claim a seat.
3. **Rank** — each member submits their 1st, 2nd, and 3rd choice.
4. **Reveal** — when all `N` members have submitted, the server runs the allocation and shows the results to everyone.

No accounts, no app install, no passwords. Just a link and three choices.

### Requirement → solution map

| Your requirement | How RoleCall handles it |
|---|---|
| Make multiple roles for the project | Create wizard with `N` role rows; each role has a name, optional emoji, and optional description. |
| A medium where one member inputs roles and group size | The creator is the host. They enter the group size and exactly that many roles. |
| Shareable link | Every room gets a short code and a public link: `https://…/r/7KQ2M9AB`. The host can copy it from the room header or invite card. |
| Members pick what they want | Each member ranks 3 roles (or all roles if there are fewer than 3). |
| If nobody else picks a role, they get it | In each priority round, an uncontested pick is assigned immediately. |
| If multiple people pick the same role, random choice | A seeded random tie-break picks one winner uniformly. |
| Losers transfer to other roles | A loser waits for the next round and tries their next-ranked role. |
| Priority picks (1st, 2nd, 3rd) | Three strict priority rounds. All 1st choices are resolved before any 2nd choice, and so on. |
| Announce when everyone has picked | The last valid submission triggers an atomic finalize inside a database transaction. |
| Launch on Vercel later | Next.js on Vercel + managed Postgres on Supabase (see [deployment](#15-deployment-to-vercel)). |
| Fair and transparent | The algorithm, random seed, and assignment method are shown with the results. |

---

## 3. Decisions locked in

These were decided during planning. They shape the MVP and are worth revisiting only if a real problem appears.

| Decision | Choice | Why | Trade-off / mitigation |
|---|---|---|---|
| **Tech stack** | Next.js (App Router) + Supabase Postgres | One codebase, easy Vercel deploy, managed Postgres, free tiers are enough for a class project. | MVP uses short polling for live updates instead of Supabase Realtime; see [architecture](#8-architecture). |
| **Identity** | No accounts | Zero friction: open link, type a name, pick roles. | Identity lives in the browser. Clearing storage loses the seat/host key. Host can remove stale members; host key can be pasted back in. |
| **Member list** | Host sets only the number of members | Matches the requested flow; host does not need to know everyone's names upfront. | Members type their own names. Unique names prevent duplicates, but someone could squat a name; host removal fixes it. |
| **Allocation timing** | Auto-reveal when everyone has submitted | Matches the requested “announce when everyone has picked”. | An abandoned member can block reveal. Host gets a **Force reveal** escape hatch. |
| **Roles vs members** | Exactly one role per member | Every member gets a role and every role is filled. Simple to explain and verify. | No shared roles and no extra/unfilled roles. Could be added later as a separate mode. |
| **Preference depth** | 3 ranked picks | Fast on mobile; enough flexibility for typical group sizes. | With 4+ roles, someone can receive an unranked role via random fallback. Results label this clearly. |
| **Visibility** | Picks hidden until reveal | Reduces strategic picking and social pressure. | Less live transparency. The final result still shows the method and seed; host can export an audit file. |
| **Host participation** | Host is also a member | Most group projects include the organizer. “Group size” includes the host. | Non-participating organizers would need a later “I'm just organizing” mode. |
| **Room lifetime** | 30 days, then cleanup | Keeps the free database tidy and limits stale personal data. | Configurable with `ROOM_RETENTION_DAYS`; host can delete a room immediately. |

---

## 4. User flows

### 4.1 Host creates a room

1. Open the landing page and choose **Start a project**.
2. Enter:
   - Project title (e.g. “History Presentation”).
   - Your display name.
   - Group size `N` (2–30, **including you**).
3. Add exactly `N` roles. Each role has a name; emoji and a short description are optional.
4. Review and create.
5. The app creates the room, joins you as member #1 and host, and shows:
   - The share link and code.
   - Your **host key** (also stored in this browser). Save it somewhere safe.
6. Share the link. Watch the “picked” progress update.

### 4.2 Member joins and ranks

1. Open the shared link (`/r/CODE`).
2. If a seat is free, enter a display name and join.
3. Rank 3 roles (or all roles if there are fewer than 3):
   - Tap roles in order, or use the numbered slots.
   - Picks must be distinct.
4. Submit. Your picks are saved and hidden from everyone else.
5. You can edit your picks until the room is revealed.
6. When the last member submits, the page updates to the result view automatically.

### 4.3 Reveal sequence

```mermaid
sequenceDiagram
    participant A as Member A
    participant B as Member B (last to submit)
    participant API as Next.js API
    participant DB as Postgres

    A->>API: PUT /preferences
    API->>DB: save picks, count submissions
    Note over API,DB: 3 of 4 submitted — wait

    B->>API: PUT /preferences
    API->>DB: BEGIN; lock room row
    API->>DB: save picks, count = 4
    API->>DB: generate seed, run allocation, insert assignments
    API->>DB: status = revealed
    API->>DB: COMMIT
    API-->>B: 200 + revealed results

    loop every ~3 seconds while collecting
        A->>API: GET /api/rooms/CODE
    end
    API-->>A: status = revealed + results
```

### 4.4 Host controls

| Control | When | Effect |
|---|---|---|
| Copy link | Always | Share the room. |
| Restore host key | If browser storage was cleared | Paste the saved key to regain host controls. |
| Remove member | While collecting | Frees the seat and the name. Cannot remove the host. |
| Force reveal | While collecting, **with all seats claimed** | Runs allocation immediately. Members who never picked receive random fallback roles. Requires a strong confirmation. If seats are still empty, the request is rejected with `ROOM_NOT_FULL`; the host must either get the remaining people to claim seats or recreate the room with a smaller group. |
| Delete room | Always | Permanently deletes the room and all data. |

---

## 5. Features

### 5.1 MVP (must ship)

| ID | Feature | Acceptance criteria |
|---|---|---|
| F1 | Create room | Host sets title, name, `N` (2–30), and exactly `N` roles. Invalid counts are blocked client- and server-side. |
| F2 | Share link | Room has an 8-character code and a copyable `/r/CODE` link. Invalid codes show a friendly not-found page. |
| F3 | Join with name | Member claims a seat if one is free. Names are unique per room (case-insensitive) and limited to 30 characters. |
| F4 | Ranked picks | Member must choose `min(3, N)` distinct roles, ordered. Server validates role IDs belong to the room. |
| F5 | Hidden picks | No API response reveals another member's preferences before reveal. |
| F6 | Edit picks | A member can change picks until the room is revealed. |
| F7 | Progress | Everyone sees who has submitted (name + checkmark), never what they picked. |
| F8 | Auto reveal | The last submission finalizes the room atomically. Exactly one result is produced. |
| F9 | Results | Each member sees their own role and rank, plus the full assignment table. |
| F10 | Fairness info | Results show the seed, algorithm version, and an explanation of the method. |
| F11 | Host controls | Remove member, force reveal, delete room, copy link, restore host key. |
| F12 | Mobile-first | Usable at 375 px wide with tap targets ≥ 44 px. |
| F13 | Error handling | Full room, duplicate name, closed room, invalid token, and missing picks all show clear messages. |
| F14 | Cleanup | A daily cron deletes rooms older than the retention window. |

### 5.2 Nice-to-have (after MVP)

- QR code for the share link.
- “Copy results summary” for the group chat.
- Confetti / reveal animation (respecting `prefers-reduced-motion`).
- Dynamic Open Graph image showing the project title.
- Dark mode.
- Role templates (“Presentation, Research, Video, Design”).
- “Shrink room” before reveal: reduce `N`, remove unclaimed seats/roles, and re-validate picks.
- Host audit export (JSON/CSV with preferences, seed, and assignments).
- Member recovery codes.
- Configurable number of ranked picks.
- Deadline-based auto-reveal.
- Email or push nudge for people who have not picked.

### 5.3 Explicitly out of scope for v1

- User accounts, passwords, OAuth.
- Chat, comments, file uploads.
- Shared roles or multiple roles per person.
- Roles with different weights or limits.
- Native mobile app.
- Payments, notifications, calendars.
- Public discovery of rooms.

---

## 6. Fairness: how roles are assigned

The full specification, proofs, and reproducible test vectors are in [`docs/allocation.md`](docs/allocation.md). This is the short version.

### 6.1 The algorithm in one paragraph

Run up to three **strict priority rounds**. In round 1, every unassigned member proposes to their 1st choice. A role with one proposer is assigned immediately; a role with multiple proposers picks a winner uniformly at random. In round 2, still-unassigned members propose to their 2nd choice **if it is still free**. If their 2nd choice is already taken, they wait — they do not jump ahead to their 3rd. Round 3 repeats with 3rd choices. After the rounds, any member and role still unmatched are paired uniformly at random (the **fallback**).

### 6.2 Worked example

Four members, four roles: Presentation (P), Video (V), Research (R), Design (D).

| Member | 1st | 2nd | 3rd |
|---|---|---|---|
| Alice | P | V | R |
| Bob | V | P | D |
| Carol | P | D | V |
| Dave | D | R | V |

With seed `00000001…`:

- **Round 1:** Alice → P, Bob → V, Carol → P, Dave → D. P has two proposers. The seed picks Carol. Bob and Dave are assigned uncontested.
- **Round 2:** Alice's 2nd choice, V, is already Bob's. She waits.
- **Round 3:** Alice's 3rd choice, R, is still free. She gets R.
- **Result:** Alice → Research (3rd), Bob → Video (1st), Carol → Presentation (1st), Dave → Design (1st).

If a member's entire top three is taken, they receive one of the leftover roles at random and are labeled **fallback**.

### 6.3 Guarantees

For `N` members and `N` roles:

1. **Complete** — every member gets exactly one role; every role gets exactly one member.
2. **Lexicographic priority** — all 1st choices are resolved before any 2nd choice, and all 2nd choices before any 3rd. A 2nd-choice claim can never lose to a 3rd-choice claim in the same round.
3. **Equal tie-break chance** — within the same round, every proposer to a contested role has an equal chance (`1 / number of proposers`).
4. **Deterministic** — the same preferences, roles, IDs, and seed always produce the same result.
5. **Auditable** — the seed and algorithm version are stored and shown with the results.

### 6.4 Honest caveats

- **Not strategy-proof.** In theory, someone could rank strategically to improve their outcome. Hiding picks until reveal reduces the information available for gaming.
- **Random does not mean “personally optimal.”** The algorithm prioritizes the group's ranked preferences and breaks ties fairly; it does not maximize total happiness.
- **The server generates the seed.** This enables replay and audit, but it is not a cryptographic commit–reveal scheme. For a class project, the deployer is trusted. A future version could commit to a seed before picks.
- **Fallback roles are random.** If you rank only 3 roles and there are more than 3, you may get a role you did not rank. The UI labels this clearly.

### 6.5 Why not a spin wheel or a different algorithm?

| Approach | Problem |
|---|---|
| Spin wheel per role | Trust depends on the spinner; easy to rerun or fake; ignores preferences. |
| First click / vote | Rewards speed, not preference. |
| Pure random assignment | Ignores what people want. |
| Fully sequential “pick your role” | Whoever picks first has a large advantage. |
| Gale–Shapley stable matching | Roles have no preferences, so it collapses to a sequential process; harder to explain than priority rounds. |
| Maximum-weight matching | Maximizes total satisfaction but can sacrifice one person for the group; less intuitive and harder to audit. |

Priority rounds match the mental model people already use (“everyone's first choice, then second choices…”) while staying simple enough to verify.

---

## 7. Screens and UX

### 7.1 Routes

| Route | Purpose |
|---|---|
| `/` | Landing page: explain the idea, start a project, join with a code. |
| `/new` | Create-room wizard: project details → roles → review → share. |
| `/r/[code]` | Room page: join form, pick form, progress, and results (same route, different state). |
| `/how-it-works` | Plain-language explanation of the algorithm and fairness. |
| Room not-found state | A custom `not-found.tsx` inside `/r/[code]` for invalid, deleted, or expired codes. |

### 7.2 Room page sketch

```text
┌──────────────────────────────────────────────────────────┐
│  RoleCall        History Presentation              [⋯]   │
│  2 of 4 people have picked · picks are hidden until reveal│
│  Share: rolecall.app/r/7KQ2M9AB            [Copy link]   │
├──────────────────────────────────────────────────────────┤
│  Your picks — Alice                                      │
│                                                          │
│  1st   🎤  Presentation                            [×]   │
│  2nd   🎬  Video editing                           [×]   │
│  3rd   🔎  Research                                [×]   │
│                                                          │
│  [ Submit picks ]     You can edit until results are in  │
├──────────────────────────────────────────────────────────┤
│  Members                                                 │
│  Alice (you) ✓   Bob ✓   Carol …   Dave …                │
└──────────────────────────────────────────────────────────┘
```

### 7.3 Key components

- **Room header** — title, progress (`submitted / total`), share button, host menu.
- **Role picker** — role cards with emoji/name/description; tap to add to the next slot; tap a selected role to remove; drag to reorder is optional, but tap/keyboard must work.
- **Member list** — names, “you” badge, host badge, submitted checkmark. Never shows picks.
- **Results** — “You got X — 1st choice” hero card, full assignment table, rank badges, fallback explanation, fairness accordion with seed.
- **Host menu** — copy link, restore host key, remove member, force reveal, delete room.
- **Dialogs** — confirmations for remove, force reveal, and delete; destructive actions use a red button and explain the consequence.

### 7.4 Design direction

- **Tone:** playful but trustworthy. This is a group project, not enterprise software.
- **Look:** rounded cards, soft shadows, a violet/indigo primary, warm accent for “you”, generous whitespace.
- **Typography:** system UI stack for body text, with a display stack (Segoe UI Variable / Avenir Next) for headings.
- **Role identity:** emoji + color chip, so roles are scannable at a glance.
- **Motion:** subtle fade/rise transitions; disabled under `prefers-reduced-motion`.
- **Accessibility:** AA contrast, visible focus rings, semantic headings, `aria-live` for status updates, keyboard-operable picker, rank shown with text + color (never color alone).

### 7.5 Copy examples

- Empty lobby: *“Waiting for everyone to pick. Share the link with your group.”*
- Hidden picks: *“Your picks are secret until results are announced.”*
- Member joined: *“You're in, Alice. Pick your top three roles.”*
- Room full: *“This room is full (4 of 4). Ask the host to remove a seat if someone dropped out.”*
- Last pick: *“That was the last pick — results are in!”*
- Fallback: *“The roles you ranked were already taken, so you received a remaining role at random.”*
- Force reveal: *“2 people haven't picked. If you reveal now, they'll receive random roles. This cannot be undone.”*

---

## 8. Architecture

### 8.1 High-level

```mermaid
flowchart LR
    B["Browser<br/>Next.js client<br/>token in localStorage"]
    V["Vercel<br/>Next.js route handlers<br/>Node runtime"]
    D[("Supabase Postgres<br/>rooms · roles · members<br/>preferences · assignments")]

    B -->|"HTTPS + x-rolecall-token"| V
    V -->|"postgres.js (server-only)"| D
    B -. "poll every ~3s while collecting" .-> V
```

### 8.2 Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js (App Router), React, TypeScript | Server components for initial render; small client components for polling and forms. |
| Styling | Tailwind CSS v4 + lucide-react | Hand-built components; no component library runtime. |
| Database | Supabase Postgres (production) | Managed Postgres, free tier, easy dashboard and backups. |
| DB access | Raw parameterized SQL: `postgres.js` in production, PGlite locally | Server-only connection; schema in `docs/schema.sql`. |
| Validation | Zod | Shared request schemas and friendly error messages. |
| Client data | SWR with `refreshInterval` | ~2.5s polling while collecting; stops after reveal. |
| Feedback | Inline alerts and dialog states | No toast dependency. |
| Tests | Vitest + a Node smoke script | Algorithm/property tests, DB integration tests, and a live HTTP flow. |
| Deploy | Vercel + Supabase | See [deployment](#15-deployment-to-vercel). |
| Optional later | Upstash Redis, Sentry, PostHog | Rate limiting, error tracking, privacy-friendly analytics. |

### 8.3 Why polling instead of Supabase Realtime in v1

The app has no accounts, so the browser has no Supabase JWT. Giving the anon key direct table access would undermine the hidden-picks rule. The safe options are:

1. Keep the database entirely server-side and poll a normal API route (chosen for MVP).
2. Add a public, non-sensitive `room_events` table and Realtime subscription later.
3. Use a third-party channel service (Pusher/Ably) with server-signed channels.

For 30 people and a 3-second interval, polling is trivial load. The room page can stop polling once results are revealed and refresh on tab focus. Realtime is a later optimization, not a correctness requirement.

### 8.4 Trust boundaries

- The browser never connects directly to Postgres.
- `DATABASE_URL` is server-only and never exposed with a `NEXT_PUBLIC_` prefix.
- Row Level Security is enabled with **no policies**; the anon/authenticated Supabase roles cannot read or write tables directly. The server connects with a privileged role (or service role) and bypasses RLS.
- Every mutation authenticates a per-room token, hashed in the database.
- The host cannot manually choose assignments; the seed is generated after picks and the algorithm is deterministic.

### 8.5 Request/response lifecycle

1. `GET /api/rooms/[code]` returns public room state plus `you` if a valid token is supplied.
2. The client sends the token in `x-rolecall-token`.
3. The server hashes the token (SHA-256) and looks up the member by `token_hash`.
4. Reads that need hidden data (your own picks, results) are assembled server-side; others' picks are never selected into the response.
5. Mutations validate input with Zod, run in a transaction with row locks, and return the latest state.

---

## 9. Data model

### 9.1 Entity relationships

```mermaid
erDiagram
    rooms ||--o{ roles : "defines"
    rooms ||--o{ members : "has"
    members ||--o{ preferences : "submits"
    roles ||--o{ preferences : "ranked in"
    rooms ||--o{ assignments : "produces"
    members ||--o| assignments : "receives"
    roles ||--o| assignments : "filled by"

    rooms {
        uuid id PK
        text code UK
        text title
        int member_count
        text status
        text seed
        text algorithm_version
        timestamptz created_at
        timestamptz revealed_at
    }
    roles {
        uuid id PK
        uuid room_id FK
        text name
        text emoji
        text description
        int position
    }
    members {
        uuid id PK
        uuid room_id FK
        text display_name
        text token_hash UK
        bool is_host
        timestamptz joined_at
        timestamptz submitted_at
    }
    preferences {
        uuid member_id FK
        uuid room_id FK
        smallint rank
        uuid role_id FK
    }
    assignments {
        uuid room_id FK
        uuid member_id FK
        uuid role_id FK
        smallint awarded_rank
        text method
    }
```

The runnable schema is in [`docs/schema.sql`](docs/schema.sql).

### 9.2 Tables

| Table | Purpose | Key rules |
|---|---|---|
| `rooms` | One group project / room. | Unique 8-character code; `status` is `collecting` or `revealed`; `seed` and `algorithm_version` are set together at reveal. |
| `roles` | The roles available in the room. | Exactly `member_count` roles per room; unique names per room; ordered by `position`. |
| `members` | One seat per participant, including the host. | Unique display name per room (case-insensitive); unique token hash; at most one host per room. |
| `preferences` | Ranked picks, 1–3 rows per member. | Unique `(member_id, rank)` and `(member_id, role_id)`; role must belong to the same room. |
| `assignments` | Final result, one row per member/role pair. | Unique member and unique role per room; `awarded_rank` is 1–3 for preference wins, `null` for fallback. |

### 9.3 Identity and tokens

- On create/join, the server generates a 24-byte random token, returns it once, and stores only `sha256(token)`.
- The browser stores it in `localStorage` under `rolecall:token:<code>`.
- The host's token is also their **host key**. The creation screen shows it and warns that clearing browser data loses host controls.
- A “Restore host key” input lets the host paste the key on another device.
- The host is a member row with `is_host = true`; there is no separate host table or password.
- If a member loses their token, the host can remove the seat so they can rejoin. (A member recovery code is a later feature.)

### 9.4 Room lifecycle

```text
collecting ──(last valid pick, or host force reveal)──▶ revealed
     │                                                     │
     └──────────────(host deletes room)────────────────────┘
```

- **collecting:** members can join and edit picks; host can remove members.
- **revealed:** picks and membership are locked; results are public to anyone with the link.
- Deletion is permanent and cascades to roles, members, preferences, and assignments.

### 9.5 Important invariants

1. `roles.count == rooms.member_count` (enforced by a deferred constraint trigger).
2. A room has exactly one host member.
3. Every member has one token hash; no two members share a token.
4. Preferences reference roles in the **same** room (composite foreign keys).
5. Assignments form a perfect matching: one role per member, one member per role.
6. A revealed room has a seed, an algorithm version, and a reveal timestamp; a collecting room has none of them.

---

## 10. API design

All routes are under `/api` and use JSON. Tokens are sent as `x-rolecall-token`. The app is same-origin, so no CORS configuration is needed.

| Method | Route | Auth | Purpose | Success |
|---|---|---|---|---|
| `POST` | `/api/rooms` | none | Create a room and its host member | `201` `{ code, token, memberId, room }` |
| `GET` | `/api/rooms/[code]` | optional token | Public state; includes `you` and results when allowed | `200` `RoomState` |
| `POST` | `/api/rooms/[code]/join` | none | Claim a seat by display name | `201` `{ token, memberId }` |
| `PUT` | `/api/rooms/[code]/me/preferences` | member | Submit or edit ranked picks | `200` `RoomState` |
| `DELETE` | `/api/rooms/[code]/members/[memberId]` | host | Remove a non-host member while collecting | `204` |
| `POST` | `/api/rooms/[code]/reveal` | host | Force reveal when all seats are claimed, even with missing picks | `200` `RoomState` |
| `DELETE` | `/api/rooms/[code]` | host | Delete the room and all data | `204` |
| `GET` | `/api/rooms/[code]/export` | host | Audit JSON (preferences + seed + assignments) | `200` (later) |
| `GET` | `/api/cron/cleanup` | cron secret | Delete rooms past retention | `200` `{ deleted }` |

### 10.1 Create room request

```jsonc
{
  "title": "History Presentation",
  "hostName": "Alice",
  "memberCount": 4,
  "roles": [
    { "name": "Presentation", "emoji": "🎤", "description": "Lead the class presentation" },
    { "name": "Video editing", "emoji": "🎬" },
    { "name": "Research", "emoji": "🔎" },
    { "name": "Design", "emoji": "🎨" }
  ]
}
```

Validation:

- `memberCount` is an integer from 2 to 30.
- `roles.length === memberCount`.
- Role names are 1–60 characters, unique per room (case-insensitive).
- Title is 1–80 characters; description is at most 200.
- Host name is 1–30 characters.

### 10.2 Room state response

```jsonc
{
  "room": {
    "code": "7KQ2M9AB",
    "title": "History Presentation",
    "status": "collecting",
    "memberCount": 4,
    "createdAt": "2026-12-09T10:00:00.000Z",
    "revealedAt": null,
    "seed": null,
    "algorithmVersion": null
  },
  "roles": [
    { "id": "…", "name": "Presentation", "emoji": "🎤", "description": "…", "position": 1 }
  ],
  "members": [
    { "id": "…", "name": "Alice", "isHost": true, "hasSubmitted": true, "joinedAt": "…" }
  ],
  "progress": { "submitted": 2, "total": 4 },
  "you": {
    "memberId": "…",
    "name": "Alice",
    "isHost": true,
    "rankedRoleIds": ["…", "…", "…"]
  },
  "results": null
}
```

When revealed, `results` becomes:

```jsonc
[
  {
    "memberId": "…",
    "memberName": "Alice",
    "roleId": "…",
    "roleName": "Research",
    "roleEmoji": "🔎",
    "awardedRank": 3,
    "method": "preference"
  },
  {
    "memberId": "…",
    "memberName": "Carol",
    "roleId": "…",
    "roleName": "Design",
    "roleEmoji": "🎨",
    "awardedRank": null,
    "method": "fallback"
  }
]
```

`you` is `null` when the request has no token or the token does not match an active member. `rankedRoleIds` is `[]` if the member has not submitted yet. Other members' `rankedRoleIds` are never included.

### 10.3 Error format

```jsonc
{
  "error": {
    "code": "ROOM_FULL",
    "message": "This room is full (4 of 4). Ask the host to remove a seat.",
    "details": null
  }
}
```

| Code | HTTP | Meaning |
|---|---|---|
| `INVALID_INPUT` | 400 | Zod validation failed; `details` lists fields. |
| `INVALID_TOKEN` | 401 | Missing/unknown token for a member-only action. |
| `NOT_HOST` | 403 | Valid member, but not the host. |
| `ROOM_NOT_FOUND` | 404 | Unknown or deleted room code. |
| `MEMBER_NOT_FOUND` | 404 | Member was removed or never existed. |
| `ROOM_FULL` | 409 | No seats left. |
| `NAME_TAKEN` | 409 | Display name already used in this room. |
| `ROOM_CLOSED` | 409 | Room is already revealed. |
| `ROOM_NOT_FULL` | 409 | Force reveal attempted before all seats were claimed. |
| `PICKS_INVALID` | 400 | Wrong number of picks, duplicates, or a role from another room. |
| `RATE_LIMITED` | 429 | Too many requests (optional layer). |
| `INTERNAL` | 500 | Unexpected error; log a correlation ID, never tokens. |

### 10.4 Client token storage

```ts
// lib/client/storage.ts
const key = `rolecall:token:${code}`;

export function saveToken(code: string, token: string) {
  localStorage.setItem(key, token);
}

export function loadToken(code: string) {
  return localStorage.getItem(key);
}

export function clearToken(code: string) {
  localStorage.removeItem(key);
}
```

The token is only read in client components. Server components receive it via the API helper, never via a cookie or URL.

---

## 11. Project structure

```text
rolecall/
├─ app/
│  ├─ layout.tsx                      # metadata, viewport, root shell
│  ├─ page.tsx                        # landing page
│  ├─ globals.css                     # Tailwind v4 theme + animations
│  ├─ icon.svg
│  ├─ opengraph-image.tsx             # generated social preview (1200×630)
│  ├─ twitter-image.tsx               # reuses the Open Graph artwork
│  ├─ robots.ts                       # allows public pages, hides /r/ and /api/
│  ├─ sitemap.ts                      # public pages
│  ├─ error.tsx                       # global error boundary
│  ├─ how-it-works/page.tsx           # plain-language algorithm explainer
│  ├─ new/
│  │  ├─ page.tsx
│  │  └─ create-wizard.tsx            # 3-step wizard + success screen
│  ├─ r/[code]/
│  │  ├─ page.tsx                     # server-rendered room shell
│  │  ├─ not-found.tsx
│  │  └─ room-client.tsx              # polling, picker, members, results
│  └─ api/
│     ├─ rooms/route.ts               # POST create
│     ├─ rooms/[code]/route.ts        # GET state, DELETE room
│     ├─ rooms/[code]/join/route.ts
│     ├─ rooms/[code]/me/preferences/route.ts
│     ├─ rooms/[code]/members/[memberId]/route.ts
│     ├─ rooms/[code]/reveal/route.ts
│     └─ cron/cleanup/route.ts
├─ components/
│  ├─ ui/                             # button, input, dialog, copy-button
│  └─ shared/                         # logo, site header/footer, join-code form
├─ lib/
│  ├─ db/index.ts                     # PGlite (local) / postgres.js (production)
│  ├─ auth/tokens.ts                  # token + seed generation, hashing
│  ├─ allocation/
│  │  ├─ prng.ts                      # sfc32
│  │  ├─ allocate.ts                  # priority rounds + fallback
│  │  └─ types.ts
│  ├─ validation.ts                   # Zod schemas + error mapping
│  ├─ errors.ts                       # error codes + JSON helpers
│  ├─ room-code.ts                    # Crockford base32 generator
│  ├─ site.ts                         # canonical site URL from env
│  ├─ rooms.ts                        # create/join/submit/finalize/reveal/cleanup
│  ├─ types.ts                        # shared API/UI types
│  ├─ utils.ts                        # classnames, initials, rank labels
│  └─ client/
│     ├─ api.ts                       # typed fetch wrapper
│     └─ storage.ts                   # per-room token in localStorage
├─ tests/
│  ├─ allocation.test.ts              # exact vectors + edge cases
│  ├─ allocation.property.test.ts     # 20k randomized invariants
│  └─ integration.test.ts             # full DB lifecycle
├─ scripts/
│  └─ smoke.mjs                       # live HTTP end-to-end check
├─ docs/
│  ├─ allocation.md
│  ├─ deploy.md                        # Supabase + Vercel runbook
│  └─ schema.sql
├─ .data/                             # local PGlite database (gitignored)
├─ .env.example
├─ vercel.json                        # daily cleanup cron
├─ vitest.config.mts
├─ next.config.ts
├─ package.json
└─ README.md
```

---

## 12. Local development

### 12.1 Prerequisites

- Node.js 20+ (this machine has Node 26; CI should pin a supported LTS such as 22).
- npm (or pnpm).
- **Optional:** a free [Supabase](https://supabase.com) project. Without `DATABASE_URL`, local development uses an embedded PGlite database.
- A GitHub and Vercel account for deployment later.

### 12.2 Setup commands

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. On the first request, the app creates `.data/rolecall` (a local PGlite database) and bootstraps it from [`docs/schema.sql`](docs/schema.sql). No Docker or Supabase project is needed for local development.

To use a real Postgres database locally, set `DATABASE_URL` in `.env.local` and run `docs/schema.sql` once against it.

### 12.3 Database

The same parameterized SQL runs on two adapters in `lib/db/index.ts`:

- **Local dev (default):** embedded [PGlite](https://pglite.dev) persisted at `.data/rolecall`. The schema is applied automatically if the `rooms` table is missing.
- **Production / `DATABASE_URL` set:** [`postgres.js`](https://github.com/porsager/postgres) with `prepare: false` and `max: 1`, suitable for serverless functions and Supabase's transaction pooler.

For Supabase:

1. Create a project in the region closest to your users.
2. Open **SQL Editor** and run [`docs/schema.sql`](docs/schema.sql).
3. Copy the connection string from **Project Settings → Database**. For the deployed app, use the **Transaction pooler** (port `6543`).
4. Set `DATABASE_URL` in Vercel (and optionally in `.env.local`).

### 12.4 Environment variables

`.env.local` (never commit):

```dotenv
# Supabase transaction pooler URL (server-only)
DATABASE_URL=postgresql://postgres.[project-ref]:[password]@[region].pooler.supabase.com:6543/postgres

# Used to build share links
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Cleanup cron
CRON_SECRET=generate-a-long-random-string
ROOM_RETENTION_DAYS=30
```

`.env.example` should contain the same keys with placeholder values and comments.

### 12.5 Scripts

```jsonc
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "test": "vitest run",
    "test:watch": "vitest",
    "smoke": "node scripts/smoke.mjs"
  }
}
```

`npm run smoke` exercises the live HTTP API (create → join → hidden picks → auto-reveal → delete). It defaults to `http://localhost:3000`; set `BASE_URL` to test a deployment, and set `CRON_SECRET` to also check the cleanup endpoint.

### 12.6 First-run checklist

- [x] `npm run dev` opens `http://localhost:3000`.
- [x] The landing page links to `/new`.
- [x] Local PGlite bootstraps all five tables from `docs/schema.sql`.
- [x] `npm test` passes the allocation vectors, property test, and integration lifecycle.
- [x] `npm run build` and `npx tsc --noEmit` pass.
- [x] A room can be created, joined, picked, and revealed through the UI.
- [ ] A production Supabase project is provisioned and deployed to Vercel.

---

## 13. Testing

### 13.1 Unit tests — allocation

- **Exact vectors** from [`docs/allocation.md`](docs/allocation.md): same inputs and seed must produce the same assignment map.
- **Determinism:** run twice with the same seed; deep-equal results.
- **Completeness:** for `N = 1..30`, every member gets exactly one role and every role is used.
- **Rank precedence:** all 1st-choice resolutions happen before 2nd, and 2nd before 3rd.
- **Tie fairness:** with identical preferences, wins split roughly 50/50 across many seeds (sanity bound, e.g. 46–54% over 8,000 seeds).
- **Fallback:** when all top picks are taken, leftover members and roles are paired one-to-one.
- **Edge sizes:** `N = 2` (two picks), `N = 3` (three picks), `N = 30`.
- **Missing preferences:** force-reveal input with empty preference lists still produces a complete matching.

A property test generates 20,000 random rooms and asserts the invariants. This is cheap (milliseconds per case) and catches most algorithm regressions.

### 13.2 Integration tests — API and database

`tests/integration.test.ts` runs against an in-memory PGlite database (`PGLITE_PATH=memory://`), so it needs no external service.

- Create → join → submit → auto-reveal happy path.
- Duplicate display name returns `NAME_TAKEN`.
- Joining a full room returns `ROOM_FULL`.
- Joining after reveal returns `ROOM_CLOSED`.
- Invalid role IDs or duplicate picks return `PICKS_INVALID`.
- Non-host cannot remove members or force reveal.
- Removing a member frees the name and seat.
- **Atomic reveal:** the final submission finalizes inside a `SELECT … FOR UPDATE` transaction; the room row is locked so only one finalize can win.
- **Hidden picks:** `GET` responses for another member never contain their `rankedRoleIds`.
- **Locked after reveal:** joining, editing, and force-revealing all return `ROOM_CLOSED`.
- **Cleanup:** rooms older than the retention window are deleted.

A dedicated parallel-request concurrency test is still on the polish list; the locking logic and race behavior are covered by the transaction design and the integration lifecycle.

### 13.3 End-to-end smoke script

`scripts/smoke.mjs` drives the real HTTP API against a running server:

1. Host creates a 3-person, 3-role room.
2. Two members join; duplicate name and full-room cases are rejected.
3. Host submits, then reads the room as another member to confirm picks stay hidden.
4. The last submission auto-reveals the assignment.
5. Guests can read results; late edits are rejected; the host deletes the room.
6. A second room exercises the force-reveal path; the cleanup endpoint rejects a bad secret.

Run it with `npm run smoke` while `npm run dev` is running. The same flow was also verified manually in a browser at 390 px wide.

### 13.4 Manual QA checklist

- [ ] Invalid room code shows a friendly page.
- [ ] Room full, name taken, and closed-room messages are clear.
- [ ] A member can edit picks before reveal.
- [ ] Picks are not visible in the network tab before reveal (other than your own).
- [ ] Force reveal with claimed-but-unsubmitted members produces fallback badges.
- [ ] Removing a member frees the seat and the name.
- [ ] Host key restore works after clearing storage.
- [ ] Two tabs in the same browser share the same seat.
- [ ] Refresh during every state stays consistent.
- [x] Reduced-motion mode disables the fade/float animations.
- [ ] Keyboard-only user can rank and submit.
- [x] Screen reader announces submission progress (`aria-live`).
- [ ] 30-member room still performs well.

### 13.5 Definition of done for MVP

- All F1–F14 acceptance criteria pass.
- Allocation, property, and integration tests pass.
- Two real browsers complete the flow on a Vercel preview.
- No secrets or direct database credentials reach the client.
- README, schema, and algorithm docs match the implementation.
- Mobile layout is usable at 375 px.

---

## 14. Roadmap

The MVP is built. What shipped, and what is left before it is publicly live:

### Shipped

- [x] Next.js 16 + React 19 + TypeScript + Tailwind v4, mobile-first UI.
- [x] Seeded PRNG and allocation engine, with exact vectors and a 20,000-room property test.
- [x] Create wizard (title, host name, group size 2–30, exactly `N` roles, templates).
- [x] Room codes (Crockford base32) with collision retry and a not-found page.
- [x] Share screen with copyable link, room code, and host key.
- [x] Join with unique name, seat cap, and per-room token in `localStorage`.
- [x] Hidden ranked picks (three ordered taps), validation, and edits until reveal.
- [x] SWR polling (~2.5s) that stops after reveal.
- [x] Atomic auto-reveal on the last submission via `SELECT … FOR UPDATE`.
- [x] Force reveal (requires all seats claimed), remove member, delete room.
- [x] Results view with your role, rank badges, full assignment, fallback labels, seed, and algorithm version.
- [x] Copy results summary, restore-by-key, inline errors, dialogs, skeletons, error boundary.
- [x] Parameterized SQL on PGlite (local) and postgres.js (production); RLS-enabled schema.
- [x] Unit, property, and integration tests; live HTTP smoke script.
- [x] GitHub Actions CI: typecheck, tests, and production build on every push.
- [x] Manual browser verification at desktop and 390 px widths.

### Next — deployment

- [ ] Provision a Supabase project and run `docs/schema.sql`.
- [ ] Import the GitHub repo into Vercel; set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, `CRON_SECRET`, `ROOM_RETENTION_DAYS`.
- [ ] Confirm the `vercel.json` cleanup cron is registered.
- [ ] Run `BASE_URL=https://… npm run smoke` against the preview.
- [ ] Optional custom domain and dynamic Open Graph image.

### Stretch (optional)

- QR code, audit export, member recovery codes, configurable pick count, deadline auto-reveal, Supabase Realtime/Ably, dark mode, i18n.
- Reduced-motion-aware reveal animation; a dedicated parallel-request concurrency test; rate limiting.

---

## 15. Deployment to Vercel

The app is a standard Next.js project; Vercel needs no special server. Supabase provides the database.

**Step-by-step guide:** [`docs/deploy.md`](docs/deploy.md) covers project creation, the schema, pooler connection strings, environment variables, verification, and troubleshooting.

### 15.1 Supabase

1. Create a project; choose the region closest to most users (e.g. Frankfurt for Europe).
2. Run [`docs/schema.sql`](docs/schema.sql) in the SQL editor.
3. Confirm RLS is enabled on all five tables and there are **no policies**.
4. Copy the **transaction pooler** connection string (port `6543`) via the **Connect** button at the top of the project, and the direct connection (port `5432`) for migrations. If the database password is lost, reset it in the Connect dialog.
5. Keep the database password in a password manager; never commit it.

### 15.2 Vercel

1. Push the repo to GitHub.
2. **Add New → Project → Import** the repo.
3. Framework preset: Next.js. Build command: `npm run build`.
4. Environment variables (Production and Preview):
   - `DATABASE_URL` — Supabase transaction pooler URL.
   - `NEXT_PUBLIC_APP_URL` — `https://your-app.vercel.app` (or custom domain).
   - `CRON_SECRET` — long random string.
   - `ROOM_RETENTION_DAYS` — `30`.
5. Set the function region to match Supabase (e.g. `fra1`) to reduce latency.
6. Deploy.

### 15.3 Cleanup cron

`vercel.json`:

```json
{
  "crons": [
    { "path": "/api/cron/cleanup", "schedule": "0 6 * * *" }
  ]
}
```

The route must check `Authorization: Bearer ${CRON_SECRET}` and reject everything else. It runs:

```sql
delete from public.rooms
where created_at < now() - interval '30 days';
```

Cascades remove roles, members, preferences, and assignments.

### 15.4 Post-deploy smoke test

- [ ] Create a room on the production URL.
- [ ] Open the share link in a private window and join.
- [ ] Submit picks from 3 devices/profiles.
- [ ] Confirm the result appears on all devices.
- [ ] Confirm `GET /api/rooms/CODE` without a token does not include picks.
- [ ] Confirm an anon Supabase key cannot read tables directly.
- [ ] Confirm the cron route rejects requests without the secret.

### 15.5 Operational notes

- **Free-tier pausing:** Supabase free projects can pause after inactivity. Warm the project before a demo, or upgrade for the presentation period.
- **Connection limits:** use the pooler and keep the per-instance pool small (`max: 1`).
- **Backups:** know what your Supabase plan provides; export anything important before deleting a project.
- **Logs:** Vercel function logs are enough for MVP. Never log raw tokens or full names in error payloads.
- **Cost:** a class-sized app fits comfortably in the free tiers.

---

## 16. Security, privacy, and abuse

### 16.1 Tokens

- 24 random bytes, base64url-encoded, generated server-side.
- Only SHA-256 hashes are stored.
- Sent in `x-rolecall-token`, stored in `localStorage`.
- No cookies, so classic CSRF is not applicable; mutations still require JSON and same-origin requests.
- Tokens grant full control of one seat. Treat them like a password. The host key grants host powers.
- `localStorage` is readable by any script on the origin, so a future XSS would expose tokens. React escaping, no `dangerouslySetInnerHTML`, and a strict CSP are the mitigations.

### 16.2 Database

- RLS enabled on all tables with no policies: direct anon/authenticated access is denied.
- All access goes through server-side route handlers with a privileged connection.
- No `NEXT_PUBLIC_` database credentials.
- Parameterized queries only; no user input is interpolated into SQL.
- Composite foreign keys prevent cross-room role references.

### 16.3 Input and output

- Zod validates every request body and route parameter.
- Length limits on names, titles, role names, and descriptions.
- Unicode-normalize and trim names; collapse repeated spaces.
- React escapes rendered text; never render user input as HTML.
- Room codes are normalized to uppercase and validated against the alphabet.
- Error messages are friendly and do not reveal whether a token exists.

### 16.4 Link privacy

- Anyone with the room link can view the room and, while seats are free, join it.
- Member names and submission status are visible to everyone in the room.
- Picks are hidden until reveal; after reveal, assignments are public to anyone with the link.
- Share links in private group chats. Do not post them publicly.
- The room code has ~40 bits of entropy (8 Crockford characters). It is not a secret in the cryptographic sense; it is unguessable enough for casual use, especially with rate limiting.

### 16.5 Abuse and rate limiting

- **Room-creation spam:** rate-limit by IP with Upstash Redis or Vercel Firewall (post-MVP).
- **Join spam / name squatting:** capacity limit, unique names, host removal. A future join passcode or host-prefilled roster would strengthen this.
- **Brute-force code guessing:** 8-character codes plus per-IP request throttling.
- **Offensive names:** trim/length validation now; a small blocklist or report mechanism later. There is no chat, so exposure is limited.
- **Multiple seats per person:** no accounts means a determined person can join under multiple names. Host monitoring and removal are the MVP defense. This is an accepted trade-off of the no-login choice.

### 16.6 Privacy and retention

- Data collected: display names, role preferences, assignments, timestamps, and a random token hash. No email, password, phone, or IP stored by the app.
- Data is visible to the deployer (database operator); it is not end-to-end encrypted.
- Rooms are deleted after `ROOM_RETENTION_DAYS` (default 30) or immediately when the host deletes them.
- Do not use real full names if the group is uncomfortable; nicknames work.
- If this becomes a public product, add a privacy policy and a data-deletion path.

### 16.7 Trust model

- The host controls **who participates** (remove seats) and **when to stop waiting** (force reveal), but cannot choose the assignment.
- The server generates the seed after picks are locked. The seed and algorithm are published with the result for replay.
- A malicious deployer could still alter code or data; this is unavoidable without verifiable computation. For a class project, the deployer is trusted.
- A future commit–reveal scheme could let the group verify that the seed was fixed before picks.

---

## 17. Edge cases and failure modes

| Scenario | Behavior |
|---|---|
| Room code is wrong / room deleted | Friendly not-found page with a link to the home page. |
| Room is full | Join form is disabled; message explains how to ask the host for a seat. |
| Display name already taken (any case) | Reject with `NAME_TAKEN`; suggest adding a last initial. |
| Two people join at the same instant for the last seat | Room row lock serializes joins; exactly one succeeds. |
| Member reloads the page | Token in `localStorage` restores the seat and picks. |
| Member opens a second tab | Same token and seat; edits are shared. |
| Member clears browser storage / switches device | Seat appears unclaimed. Host can remove it so they can rejoin (member recovery codes are a later feature). |
| Invalid or unknown token | Public state is returned with `you: null`; mutating actions return `INVALID_TOKEN`. |
| Host clears storage | They can paste the saved host key to restore host controls. |
| Host key lost entirely | No account recovery in MVP. The room continues, but nobody can access host controls. Document this clearly at creation. |
| Host tries to remove themselves | Rejected; the host is the room owner. |
| Host removes a member who already submitted | Seat and name are freed; submission count drops; auto-reveal waits for a replacement. |
| Member never submits | Auto-reveal never fires. Host can remove them or force reveal (they get a random fallback role). |
| Host never submits | Same as above; host can submit or force reveal. |
| Some seats were never claimed | Auto-reveal cannot fire (submitted count cannot reach `member_count`). Force reveal is rejected with `ROOM_NOT_FULL`; ask the missing people to claim a seat, or delete and recreate the room with a smaller group. |
| Last two members submit simultaneously | Transaction locks the room row; one finalize wins, the other request returns the revealed state. Exactly one assignment set exists. |
| Member edits picks as the room reveals | The edit is rejected with `ROOM_CLOSED`; the UI switches to results. |
| Fewer than 3 roles (N = 2) | Members rank `min(3, N) = 2` roles; the algorithm runs at most 2 rounds. |
| More roles than 3 (N ≥ 4) | Members rank 3; an unranked leftover role can be assigned as fallback. |
| Role names differ only by case/whitespace | Rejected as duplicates (case-insensitive, trimmed). |
| Emoji / non-Latin names | Allowed within length limits; normalized and rendered as text. |
| Duplicate picks in one submission | Rejected by validation before touching the database. |
| Role from another room in the request | Rejected by validation and composite foreign keys. |
| Double-click submit | Upsert is idempotent; the second request is harmless. |
| Network drops during submit | Client shows a retry toast; the form keeps its state. A retry with the same data is safe. |
| Polling fails repeatedly | Show a subtle “reconnecting” banner; keep the last known state; retry with backoff. |
| Database/network outage | Return `INTERNAL`; log a correlation ID; do not leak SQL or tokens. |
| Room abandoned for 30 days | Cron deletes it; the link shows not-found. |
| Someone shares the link publicly | Anyone can join while seats are free; host can remove; reveal closes the room. |
| Person joins under a fake/multiple names | Possible without accounts; host monitors and removes. Accepted MVP trade-off. |
| Results feel unfair | Results show the exact rounds, rank badges, fallback label, seed, and algorithm version. Link to “How it works”. |

---

## 18. Risks and mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Abandoned member blocks reveal | Medium | High | If they claimed a seat, remove or force reveal; if they never claimed one, all seats are not filled, so the host must recreate with a smaller group. Show a nudge message with the share link. |
| Host loses the host key | Medium | High | Prominent save/copy warning at creation; “Restore host key” input; host can still participate without host controls. |
| Name squatting / duplicate identity | Medium | Medium | Unique names, capacity, host removal; future join passcode or roster. |
| Concurrent final submissions corrupt results | Low | High | Row lock + single transaction + concurrency test. |
| Picks leak before reveal | Low | High | Server-only DB access; response shaping; explicit tests. |
| Algorithm perceived as unfair | Medium | Medium | Plain-language explainer, worked examples, seed/version, rank badges. |
| Strategic ranking | Low | Low | Hidden picks; publish caveat; no chat pressure. |
| Free-tier Supabase pausing before a demo | Medium | Medium | Warm up before demo; upgrade for presentation week; local backup. |
| Polling feels stale | Low | Low | 2–3 s interval, focus refresh, immediate response to own actions, “reconnecting” state. |
| Scope creep | High | Medium | Strict MVP list; stretch features behind Phase 7. |
| Vercel/Supabase region mismatch | Low | Medium | Choose aligned regions; test latency. |
| XSS steals tokens | Low | High | No raw HTML, CSP, dependency hygiene, short-lived rooms. |
| Room-code brute force | Low | Low | 40-bit codes, rate limiting, no sensitive data. |
| Offensive names | Medium | Low | Length validation now; blocklist/report later; no chat. |

---

## 19. Assumptions and open questions

These are the defaults used throughout this plan. Confirm or change them before implementation.

1. **The host is also a participant.** The group size includes the host, and the create form asks for their name. If organizers often create rooms without participating, add an “I'm just organizing” mode.
2. **2–30 members.** The UI and algorithm handle this range comfortably. Larger groups are possible but need pagination and more picker UX work.
3. **The host can force reveal when all seats are claimed.** This is necessary when someone claims a seat but stops responding. It is protected by a strong confirmation. If someone never claims a seat, the host must recreate the room with a smaller group (or get that person to claim a seat).
4. **The host can remove members while collecting.** This frees seats and names. Removing a submitted member lowers progress.
5. **Members can edit picks until reveal.** This reduces mistakes and has no fairness downside because picks are hidden.
6. **Three ranked picks is fixed for v1.** Making it configurable is a later feature; the algorithm already supports fewer ranks when `N < 3`.
7. **No chat or comments.** Coordination stays in the group's existing chat.
8. **English-only UI for v1.** Copy is centralized so i18n can be added later.
9. **Rooms are deleted after 30 days.** Configurable via environment variable.
10. **The room link is the access mechanism.** There is no join password in v1. A future passcode would help with public links and name squatting.
11. **“RoleCall” is a working title.** It can be renamed before creating the public repo/domain.
12. **License: MIT.** See [LICENSE](LICENSE).

---

## 20. Glossary

| Term | Meaning |
|---|---|
| **Room** | One group project. Identified by an 8-character code. |
| **Host** | The member who created the room. Can remove members, force reveal, and delete the room. Also a participant. |
| **Member / seat** | One participant in a room. A seat is capped by `member_count`. |
| **Role** | A task in the project (e.g. Presentation, Video editing). Exactly one member per role. |
| **Pick / preference** | A member's ranked choice of role. |
| **Rank** | 1st, 2nd, or 3rd choice. |
| **Priority round** | One pass of the algorithm: all 1st choices, then all 2nd, then all 3rd. |
| **Tie-break** | Uniform random choice among members proposing to the same role in the same round. |
| **Fallback** | A random pairing of leftover members and roles after the ranked rounds. |
| **Seed** | 128-bit random value that makes the tie-breaks and fallback reproducible. |
| **Reveal** | The moment the room switches from `collecting` to `revealed` and results are shown. |
| **Host key** | The host's token. Paste it to restore host controls on another browser/device. |
| **Audit** | Re-running the documented algorithm with the stored seed and inputs to verify the assignments. |

---

## Appendix: design principles

1. **Fairness must be explainable.** If a member cannot understand why they got a role in one minute, the design is too clever.
2. **No accounts, but no silent identity loss.** Warn about host keys and provide a restore path.
3. **Hide the inputs, publish the method.** Picks stay private; the algorithm, seed, and result are visible.
4. **One transaction, one truth.** Reveal is atomic; polling clients converge on the same state.
5. **Mobile first, thumb friendly.** Most members will join from a phone.
6. **Ship the boring version first.** Polling, Postgres, and a single Next.js app are enough.

---

*Built for group projects where everyone deserves a fair shot at the role they want.*

---

## License

MIT — see [LICENSE](LICENSE).
