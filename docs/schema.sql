-- ============================================================================
-- RoleCall — database schema v1.0
-- Target: Supabase Postgres (Postgres 13+; gen_random_uuid is built in)
--
-- Run this once in the Supabase SQL editor on a fresh project, or via
-- `psql "$DATABASE_URL" -f docs/schema.sql` for local development.
--
-- Security model:
--   * All browser access goes through Next.js route handlers.
--   * The server uses a privileged connection (direct Postgres role / service
--     role), which bypasses RLS.
--   * RLS is enabled on every table with NO policies, so the Supabase anon and
--     authenticated roles cannot read or write these tables directly.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- rooms
-- One group project / room.
-- ----------------------------------------------------------------------------
create table public.rooms (
  id                uuid primary key default gen_random_uuid(),
  code              text        not null,
  title             text        not null,
  member_count      integer     not null,
  status            text        not null default 'collecting',
  seed              text,
  algorithm_version text,
  created_at        timestamptz not null default now(),
  revealed_at       timestamptz,

  constraint rooms_code_format
    check (code ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
  constraint rooms_title_length
    check (char_length(btrim(title)) between 1 and 80),
  constraint rooms_member_count_range
    check (member_count between 2 and 30),
  constraint rooms_status_valid
    check (status in ('collecting', 'revealed')),
  constraint rooms_seed_format
    check (seed is null or seed ~ '^[0-9a-f]{32}$'),
  constraint rooms_algorithm_version_length
    check (algorithm_version is null or char_length(algorithm_version) between 1 and 20),
  constraint rooms_reveal_fields
    check (
      (status = 'collecting'
        and seed is null
        and algorithm_version is null
        and revealed_at is null)
      or
      (status = 'revealed'
        and seed is not null
        and algorithm_version is not null
        and revealed_at is not null)
    ),
  constraint rooms_revealed_after_created
    check (revealed_at is null or revealed_at >= created_at)
);

-- Case-sensitive by design: codes are stored uppercase and normalized by the app.
create unique index rooms_code_unique on public.rooms (code);
create index rooms_created_at_idx on public.rooms (created_at);

comment on table public.rooms is
  'One group project. Code is the public share identifier; seed/version are set atomically at reveal.';
comment on column public.rooms.seed is
  '128-bit hex seed used to replay the allocation (algorithm v1.0).';

-- ----------------------------------------------------------------------------
-- roles
-- Exactly member_count roles per room.
-- ----------------------------------------------------------------------------
create table public.roles (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid    not null references public.rooms (id) on delete cascade,
  name        text    not null,
  description text,
  emoji       text,
  position    integer not null,

  constraint roles_name_length
    check (char_length(btrim(name)) between 1 and 60),
  constraint roles_description_length
    check (description is null or char_length(description) <= 200),
  constraint roles_emoji_length
    check (emoji is null or char_length(emoji) <= 16),
  constraint roles_position_range
    check (position between 1 and 30),
  constraint roles_room_position_unique
    unique (room_id, position),
  -- Redundant with the primary key, but required for the composite FKs used by
  -- preferences and assignments (guarantees the role belongs to the same room).
  constraint roles_room_id_unique
    unique (room_id, id)
);

create unique index roles_room_name_unique
  on public.roles (room_id, lower(btrim(name)));
create index roles_room_idx on public.roles (room_id);

comment on table public.roles is
  'Available roles. Count per room is enforced by a deferred constraint trigger.';

-- ----------------------------------------------------------------------------
-- members
-- One seat per participant, including the host.
-- ----------------------------------------------------------------------------
create table public.members (
  id            uuid primary key default gen_random_uuid(),
  room_id       uuid        not null references public.rooms (id) on delete cascade,
  display_name  text        not null,
  token_hash    text        not null,
  is_host       boolean     not null default false,
  joined_at     timestamptz not null default now(),
  submitted_at  timestamptz,

  constraint members_name_length
    check (char_length(btrim(display_name)) between 1 and 30),
  constraint members_token_hash_format
    check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint members_token_hash_unique
    unique (token_hash),
  constraint members_submitted_after_joined
    check (submitted_at is null or submitted_at >= joined_at),
  -- Needed for composite FKs from preferences and assignments.
  constraint members_room_id_unique
    unique (room_id, id)
);

create unique index members_room_name_unique
  on public.members (room_id, lower(btrim(display_name)));
create unique index members_one_host_per_room
  on public.members (room_id) where is_host;
create index members_room_idx on public.members (room_id);

comment on table public.members is
  'One seat per participant. token_hash = sha256(raw token); the raw token is never stored.';
comment on column public.members.is_host is
  'Exactly one host per room; the host is also a member and can submit picks.';

-- ----------------------------------------------------------------------------
-- preferences
-- Ranked picks: 1–3 rows per member (fewer only for missing force-reveal members).
-- ----------------------------------------------------------------------------
create table public.preferences (
  member_id  uuid        not null,
  room_id    uuid        not null,
  rank       smallint    not null,
  role_id    uuid        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  primary key (member_id, rank),
  constraint preferences_rank_range
    check (rank between 1 and 3),
  constraint preferences_member_role_unique
    unique (member_id, role_id),
  constraint preferences_member_fk
    foreign key (room_id, member_id)
    references public.members (room_id, id)
    on delete cascade,
  constraint preferences_role_fk
    foreign key (room_id, role_id)
    references public.roles (room_id, id)
    on delete cascade
);

create index preferences_room_idx on public.preferences (room_id);

comment on table public.preferences is
  'Ranked role preferences. Only the owning member (via the API) can read these before reveal.';

-- ----------------------------------------------------------------------------
-- assignments
-- Final result: a perfect matching of members to roles.
-- ----------------------------------------------------------------------------
create table public.assignments (
  room_id      uuid        not null references public.rooms (id) on delete cascade,
  member_id    uuid        not null,
  role_id      uuid        not null,
  awarded_rank smallint,
  method       text        not null,
  created_at   timestamptz not null default now(),

  primary key (room_id, member_id),
  constraint assignments_role_unique
    unique (room_id, role_id),
  constraint assignments_method_valid
    check (method in ('preference', 'fallback')),
  constraint assignments_rank_valid
    check (
      (method = 'preference' and awarded_rank between 1 and 3)
      or
      (method = 'fallback' and awarded_rank is null)
    ),
  constraint assignments_member_fk
    foreign key (room_id, member_id)
    references public.members (room_id, id)
    on delete cascade,
  constraint assignments_role_fk
    foreign key (room_id, role_id)
    references public.roles (room_id, id)
    on delete cascade
);

comment on table public.assignments is
  'Revealed result. awarded_rank is 1–3 for a preference win, null for random fallback.';

-- ----------------------------------------------------------------------------
-- Invariant: roles per room == rooms.member_count
--
-- Constraint triggers are DEFERRABLE INITIALLY DEFERRED so a room and its roles
-- can be inserted in one transaction. The check runs at COMMIT.
-- ----------------------------------------------------------------------------
create or replace function public.assert_role_count_matches_member_count()
returns trigger
language plpgsql
as $$
declare
  target_room uuid;
  role_count  integer;
  expected    integer;
begin
  if tg_op = 'DELETE' then
    target_room := old.room_id;
  else
    target_room := new.room_id;
  end if;

  select count(*) into role_count
  from public.roles
  where room_id = target_room;

  select member_count into expected
  from public.rooms
  where id = target_room;

  -- A null expected means the room was deleted (cascade): nothing to check.
  if expected is not null and role_count <> expected then
    raise exception
      'room % has % roles but member_count is %',
      target_room, role_count, expected
      using errcode = '23514';
  end if;

  return null;
end;
$$;

create constraint trigger roles_count_matches_member_count
after insert or update or delete on public.roles
deferrable initially deferred
for each row
execute function public.assert_role_count_matches_member_count();

create or replace function public.assert_member_count_matches_role_count()
returns trigger
language plpgsql
as $$
declare
  role_count integer;
begin
  select count(*) into role_count
  from public.roles
  where room_id = new.id;

  if role_count <> new.member_count then
    raise exception
      'room % has % roles but member_count is %',
      new.id, role_count, new.member_count
      using errcode = '23514';
  end if;

  return null;
end;
$$;

create constraint trigger member_count_matches_roles
after update of member_count on public.rooms
deferrable initially deferred
for each row
execute function public.assert_member_count_matches_role_count();

-- ----------------------------------------------------------------------------
-- Row Level Security
--
-- Deliberately NO policies. The browser must never query these tables directly;
-- all reads/writes go through the Next.js server. The server's privileged role
-- bypasses RLS. This is defense in depth on top of not shipping any DB key.
-- ----------------------------------------------------------------------------
alter table public.rooms       enable row level security;
alter table public.roles       enable row level security;
alter table public.members     enable row level security;
alter table public.preferences enable row level security;
alter table public.assignments enable row level security;

-- Supabase only. Harmless no-op on plain Postgres where the roles do not exist.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table
      public.rooms, public.roles, public.members,
      public.preferences, public.assignments
      from anon';
  end if;

  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on table
      public.rooms, public.roles, public.members,
      public.preferences, public.assignments
      from authenticated';
  end if;
end;
$$;

commit;

-- ----------------------------------------------------------------------------
-- Operations
-- ----------------------------------------------------------------------------
-- Daily cleanup (also run by /api/cron/cleanup):
--   delete from public.rooms
--   where created_at < now() - interval '30 days';
--
-- Cascades remove roles, members, preferences, and assignments.
--
-- Useful inspection queries:
--   select code, title, status, member_count, created_at
--   from public.rooms
--   order by created_at desc;
--
--   select r.code, count(m.id) as members,
--          count(m.submitted_at) as submitted
--   from public.rooms r
--   left join public.members m on m.room_id = r.id
--   group by r.code
--   order by r.code;
-- ----------------------------------------------------------------------------
