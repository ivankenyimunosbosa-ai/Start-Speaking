-- Start Speaking — core schema (MVP P0/P1)
-- Target: Supabase Postgres. Every table has RLS enabled.
-- Rule: the browser (role `authenticated`) may READ its own rows; balances, XP,
-- sessions and quiz grading are WRITTEN only by the server (role `service_role`,
-- which bypasses RLS). This prevents users from granting themselves minutes or XP.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------
create type public.english_level as enum ('B1', 'B2', 'C1');
create type public.voice_gender as enum ('male', 'female');
create type public.session_mode as enum ('guided', 'free', 'learn', 'daily_life');
create type public.session_status as enum ('active', 'paused', 'ended', 'failed');
create type public.xp_source as enum ('minutes', 'quiz_answer', 'session');

-- ---------------------------------------------------------------------------
-- Content catalogue (read-only for users)
-- ---------------------------------------------------------------------------
create table public.specialties (
  id          smallint generated always as identity primary key,
  slug        text not null unique check (slug ~ '^[a-z_]+$'),
  name        text not null
);

create table public.scenarios (
  id            uuid primary key default gen_random_uuid(),
  specialty_id  smallint references public.specialties (id),   -- null = any specialty
  kind          text not null check (kind in (
                  'supplier_meeting', 'client_meeting', 'technical_discussion', 'job_interview',
                  'presentation', 'negotiation', 'coordination', 'difficult_conversation', 'small_talk')),
  title         text not null,
  agent_role    text not null,          -- who the agent plays, e.g. 'membrane supplier sales engineer'
  context       text not null,          -- situation injected into the prompt
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
create index scenarios_specialty_idx on public.scenarios (specialty_id) where is_active;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  display_name       text check (char_length(display_name) <= 60),
  english_level      public.english_level not null default 'B2',
  main_specialty_id  smallint references public.specialties (id),
  goals              text[] not null default '{}' check (goals <@ array[
                       'fluency', 'technical_vocabulary', 'meetings', 'presentations',
                       'supplier_communication', 'confidence', 'everyday_conversation']),
  voice              public.voice_gender not null default 'female',
  onboarded_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- Create an empty profile automatically when a user signs up.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Conversation sessions (written by the server)
-- ---------------------------------------------------------------------------
create table public.sessions (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (id) on delete cascade,
  mode            public.session_mode not null,
  scenario_id     uuid references public.scenarios (id),
  specialty_id    smallint references public.specialties (id),
  topic           text,                                   -- short label, e.g. 'RO membrane pressure'
  provider        text not null,                          -- 'openai' | 'gemini'
  model           text not null,
  status          public.session_status not null default 'active',
  started_at      timestamptz not null default now(),
  ended_at        timestamptz,
  active_seconds  integer not null default 0 check (active_seconds >= 0),
  token_usage     jsonb not null default '{}',            -- provider usage, for cost analysis
  est_cost_usd    numeric(10, 5) not null default 0,
  check (ended_at is null or ended_at >= started_at)
);
create index sessions_user_started_idx on public.sessions (user_id, started_at desc);

create table public.session_summaries (
  session_id  uuid primary key references public.sessions (id) on delete cascade,
  summary     jsonb not null,           -- shape depends on session type (technical, meeting…)
  model       text not null,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Quizzes (generated on demand, graded by the server)
-- ---------------------------------------------------------------------------
create table public.quizzes (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid not null unique references public.sessions (id) on delete cascade,
  model       text not null,
  created_at  timestamptz not null default now()
);

create table public.quiz_questions (
  id             uuid primary key default gen_random_uuid(),
  quiz_id        uuid not null references public.quizzes (id) on delete cascade,
  position       smallint not null check (position between 1 and 5),
  category       text not null check (category in (
                   'technical_concept', 'vocabulary', 'grammar', 'comprehension', 'expression', 'own_mistake')),
  question       text not null,
  options        jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 4),
  correct_index  smallint not null,     -- hidden from the browser (column privilege below)
  explanation    text not null,         -- hidden until answered
  unique (quiz_id, position)
);

create table public.quiz_attempts (
  id          uuid primary key default gen_random_uuid(),
  quiz_id     uuid not null references public.quizzes (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  answers     jsonb not null,           -- [{position, chosen_index, correct}]
  correct     smallint not null check (correct between 0 and 5),
  created_at  timestamptz not null default now(),
  unique (quiz_id, user_id)             -- one graded attempt per quiz -> no repeated XP
);

-- ---------------------------------------------------------------------------
-- Minutes balance and XP: append-only ledgers (balances are computed, never stored)
-- ---------------------------------------------------------------------------
create table public.usage_ledger (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  session_id  uuid not null references public.sessions (id) on delete cascade,
  seconds     integer not null check (seconds > 0 and seconds <= 120),  -- one heartbeat slice
  period      char(7) not null default to_char(now() at time zone 'UTC', 'YYYY-MM'),
  created_at  timestamptz not null default now()
);
create index usage_ledger_user_period_idx on public.usage_ledger (user_id, period);

create table public.xp_transactions (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  source      public.xp_source not null,
  source_id   text not null,            -- session id, or quiz id + question position
  amount      integer not null check (amount > 0 and amount <= 1500),  -- max: 720 min x 2 XP = 1440
  created_at  timestamptz not null default now(),
  unique (user_id, source, source_id)   -- the same activity can never score twice
);
create index xp_user_created_idx on public.xp_transactions (user_id, created_at);

-- Monthly balance for the signed-in user (RLS of the base table applies).
create view public.my_monthly_usage with (security_invoker = true) as
  select period, sum(seconds)::integer as used_seconds
  from public.usage_ledger
  where user_id = auth.uid()
  group by period;

create view public.my_xp_total with (security_invoker = true) as
  select coalesce(sum(amount), 0)::integer as total_xp
  from public.xp_transactions
  where user_id = auth.uid();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.specialties       enable row level security;
alter table public.scenarios         enable row level security;
alter table public.profiles          enable row level security;
alter table public.sessions          enable row level security;
alter table public.session_summaries enable row level security;
alter table public.quizzes           enable row level security;
alter table public.quiz_questions    enable row level security;
alter table public.quiz_attempts     enable row level security;
alter table public.usage_ledger      enable row level security;
alter table public.xp_transactions   enable row level security;

-- Catalogue: any signed-in user may read.
create policy "read specialties" on public.specialties for select to authenticated using (true);
create policy "read active scenarios" on public.scenarios for select to authenticated using (is_active);

-- Profile: own row only. Insert is done by the signup trigger.
create policy "read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Own history, read-only.
create policy "read own sessions" on public.sessions for select to authenticated
  using (user_id = (select auth.uid()));
create policy "read own summaries" on public.session_summaries for select to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy "read own quizzes" on public.quizzes for select to authenticated
  using (exists (select 1 from public.sessions s where s.id = session_id and s.user_id = (select auth.uid())));
create policy "read own quiz questions" on public.quiz_questions for select to authenticated
  using (exists (select 1 from public.quizzes q join public.sessions s on s.id = q.session_id
                 where q.id = quiz_id and s.user_id = (select auth.uid())));
create policy "read own attempts" on public.quiz_attempts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "read own usage" on public.usage_ledger for select to authenticated
  using (user_id = (select auth.uid()));
create policy "read own xp" on public.xp_transactions for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Table privileges (defence in depth on top of RLS)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;

grant select on public.specialties, public.scenarios to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, english_level, main_specialty_id, goals, voice, onboarded_at)
  on public.profiles to authenticated;
grant select on public.sessions, public.session_summaries, public.quizzes,
  public.quiz_attempts, public.usage_ledger, public.xp_transactions to authenticated;
-- Answers and explanations stay server-side until the attempt is graded.
grant select (id, quiz_id, position, category, question, options) on public.quiz_questions to authenticated;
grant select on public.my_monthly_usage, public.my_xp_total to authenticated;
