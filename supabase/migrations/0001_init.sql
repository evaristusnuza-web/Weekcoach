-- ============================================================================
--  WeekCoach - version 1 database
--  Run this whole file once in the Supabase dashboard:
--  Project -> SQL Editor -> New query -> paste -> Run
--  (It is safe to run twice: everything uses "if not exists".)
--
--  Tables (section 14 of the product document):
--    profiles, obligations, activities, goals, tasks, plan_blocks
--  Every row belongs to one user, and Row Level Security makes sure a person
--  can only ever see or change their own rows (sections 8 and 15).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Helper: keep "updated_at" fresh
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. profiles - one row per account
--    id is the same uuid as the auth user.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  name         text not null default '',
  sleep_start  text not null default '23:00' check (sleep_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  sleep_end    text not null default '06:30' check (sleep_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  language     text not null default 'en' check (language in ('en', 'fr')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- A new account always gets a profile row, even if the app never asks for one.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 2. obligations - duties with fixed days and times
--    days uses 0 = Monday ... 6 = Sunday, the same order the app shows.
-- ---------------------------------------------------------------------------
create table if not exists public.obligations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 80),
  days        integer[] not null check (cardinality(days) between 1 and 7)
              check (days <@ array[0,1,2,3,4,5,6]::integer[]),
  start_time  text not null check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time    text not null check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists obligations_user_idx on public.obligations (user_id);

-- ---------------------------------------------------------------------------
-- 3. activities - things you enjoy
-- ---------------------------------------------------------------------------
create table if not exists public.activities (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 80),
  times_per_week    smallint not null default 1 check (times_per_week between 1 and 7),
  duration_minutes  integer not null default 60 check (duration_minutes between 5 and 1440),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists activities_user_idx on public.activities (user_id);

-- ---------------------------------------------------------------------------
-- 4. goals - up to five per week, each with a priority
-- ---------------------------------------------------------------------------
create table if not exists public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  week_start  date not null,
  title       text not null check (char_length(title) between 1 and 120),
  priority    smallint not null default 2 check (priority in (1, 2, 3)),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists goals_user_week_idx on public.goals (user_id, week_start);

-- Five goals per week is a product rule (section 5), so the database holds it too.
create or replace function public.limit_goals_per_week()
returns trigger
language plpgsql
as $$
declare
  how_many integer;
begin
  select count(*) into how_many
  from public.goals
  where user_id = new.user_id
    and week_start = new.week_start
    and id <> new.id;
  if how_many >= 5 then
    raise exception 'WeekCoach keeps at most five goals in one week';
  end if;
  return new;
end;
$$;

drop trigger if exists goals_max_five on public.goals;
create trigger goals_max_five
  before insert on public.goals
  for each row execute function public.limit_goals_per_week();

-- ---------------------------------------------------------------------------
-- 5. tasks - the steps inside a goal
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users (id) on delete cascade,
  goal_id           uuid not null references public.goals (id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 120),
  duration_minutes  integer not null default 60 check (duration_minutes between 5 and 1440),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists tasks_user_idx on public.tasks (user_id);
create index if not exists tasks_goal_idx on public.tasks (goal_id);

-- ---------------------------------------------------------------------------
-- 6. plan_blocks - the week as it was placed
--    title is stored so a block still reads well after its goal is deleted.
-- ---------------------------------------------------------------------------
create table if not exists public.plan_blocks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  type        text not null check (type in ('obligation', 'goal_task', 'activity')),
  source_id   uuid not null,
  title       text not null check (char_length(title) between 1 and 120),
  date        date not null,
  start_time  text not null check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time    text not null check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  status      text not null default 'planned' check (status in ('planned', 'done')),
  moved       boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists plan_blocks_user_date_idx on public.plan_blocks (user_id, date);
create index if not exists plan_blocks_source_idx on public.plan_blocks (user_id, source_id);

-- ---------------------------------------------------------------------------
-- 7. updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['profiles', 'obligations', 'activities', 'goals', 'tasks', 'plan_blocks']
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Row Level Security - the important part
--    Every table: only your own rows, for reading AND writing.
-- ---------------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.obligations  enable row level security;
alter table public.activities   enable row level security;
alter table public.goals        enable row level security;
alter table public.tasks        enable row level security;
alter table public.plan_blocks  enable row level security;

-- profiles: the row id is the user id
drop policy if exists "profiles: read own"      on public.profiles;
create policy "profiles: read own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles: insert own"    on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles: update own"    on public.profiles;
create policy "profiles: update own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- the other five tables all use user_id
do $$
declare
  t text;
begin
  foreach t in array array['obligations', 'activities', 'goals', 'tasks', 'plan_blocks']
  loop
    execute format('drop policy if exists "%s: read own" on public.%I', t, t);
    execute format(
      'create policy "%s: read own" on public.%I for select using (auth.uid() = user_id)', t, t);

    execute format('drop policy if exists "%s: insert own" on public.%I', t, t);
    execute format(
      'create policy "%s: insert own" on public.%I for insert with check (auth.uid() = user_id)', t, t);

    execute format('drop policy if exists "%s: update own" on public.%I', t, t);
    execute format(
      'create policy "%s: update own" on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)', t, t);

    execute format('drop policy if exists "%s: delete own" on public.%I', t, t);
    execute format(
      'create policy "%s: delete own" on public.%I for delete using (auth.uid() = user_id)', t, t);
  end loop;
end $$;

-- The app is allowed to use these tables. Anonymous users are not (no policy
-- matches them, so they can read nothing at all).
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
-- Signed-out visitors get nothing at all.
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------------
-- 9. Deleting the account from inside the app (section 13: "Account")
--    The auth user itself can only be removed by a definer function.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in';
  end if;
  delete from public.plan_blocks  where user_id = auth.uid();
  delete from public.tasks        where user_id = auth.uid();
  delete from public.goals        where user_id = auth.uid();
  delete from public.activities   where user_id = auth.uid();
  delete from public.obligations  where user_id = auth.uid();
  delete from public.profiles     where id = auth.uid();

  -- The login row lives in the auth schema. Some projects do not allow an
  -- app role to remove it; in that case the person's own data is still gone and
  -- the login can be deleted in the dashboard (Authentication -> Users).
  begin
    delete from auth.users where id = auth.uid();
  exception when insufficient_privilege then
    raise notice 'WeekCoach data deleted. Remove the login in the dashboard.';
  end;
end;
$$;

grant execute on function public.delete_my_account to authenticated;

-- ---------------------------------------------------------------------------
-- 10. Quick check you can run in the SQL editor (section 15)
-- ---------------------------------------------------------------------------
-- select relname, relrowsecurity from pg_class
--  where relname in ('profiles','obligations','activities','goals','tasks','plan_blocks')
--    and relkind = 'r';
--
-- For the real test: sign in with two accounts in two browsers, add a duty in
-- one, and confirm the other account cannot see it in the Week screen.
