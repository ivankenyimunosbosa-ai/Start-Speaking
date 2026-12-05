-- RLS and integrity tests. Each check raises an exception if it fails.
\set alice '\'11111111-1111-1111-1111-111111111111\''
\set bob   '\'22222222-2222-2222-2222-222222222222\''

-- Sign-up creates profiles automatically.
insert into auth.users (id, email) values (:alice, 'alice@example.com'), (:bob, 'bob@example.com');

-- Server-side writes (service_role bypasses RLS).
set role service_role;
insert into public.sessions (id, user_id, mode, provider, model)
values ('aaaaaaaa-0000-0000-0000-000000000001', :alice, 'free', 'openai', 'gpt-realtime-2.1-mini'),
       ('bbbbbbbb-0000-0000-0000-000000000001', :bob,   'free', 'openai', 'gpt-realtime-2.1-mini');
insert into public.usage_ledger (user_id, session_id, seconds) values
  (:alice, 'aaaaaaaa-0000-0000-0000-000000000001', 30),
  (:alice, 'aaaaaaaa-0000-0000-0000-000000000001', 30),
  (:bob,   'bbbbbbbb-0000-0000-0000-000000000001', 90);
insert into public.xp_transactions (user_id, source, source_id, amount)
values (:alice, 'session', 'aaaaaaaa-0000-0000-0000-000000000001', 10);
insert into public.quizzes (id, session_id, model)
values ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'test');
insert into public.quiz_questions (quiz_id, position, category, question, options, correct_index, explanation)
values ('cccccccc-0000-0000-0000-000000000001', 1, 'grammar', 'Yesterday I ___ a meeting.',
        '["have","had","has"]', 1, 'Past simple for finished actions.');

-- The same activity cannot score XP twice.
do $$ begin
  insert into public.xp_transactions (user_id, source, source_id, amount)
  values ('11111111-1111-1111-1111-111111111111', 'session', 'aaaaaaaa-0000-0000-0000-000000000001', 10);
  raise exception 'FAIL: duplicate XP was accepted';
exception when unique_violation then null;
end $$;
reset role;

-- From here on, act as Alice in the browser.
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

do $$
declare n int;
begin
  select count(*) into n from public.profiles;
  if n <> 1 then raise exception 'FAIL: alice sees % profiles', n; end if;

  select count(*) into n from public.sessions;
  if n <> 1 then raise exception 'FAIL: alice sees % sessions', n; end if;

  select used_seconds into n from public.my_monthly_usage;
  if n <> 60 then raise exception 'FAIL: alice monthly usage is %, expected 60', n; end if;

  select total_xp into n from public.my_xp_total;
  if n <> 10 then raise exception 'FAIL: alice XP is %, expected 10', n; end if;

  select count(*) into n from public.specialties;
  if n <> 5 then raise exception 'FAIL: % specialties', n; end if;

  select count(*) into n from public.scenarios;
  if n < 8 then raise exception 'FAIL: % scenarios', n; end if;

  -- Own profile can be edited ...
  update public.profiles set english_level = 'C1' where id = '11111111-1111-1111-1111-111111111111';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL: alice cannot update her profile'; end if;
  -- ... but not someone else's.
  update public.profiles set english_level = 'B1' where id = '22222222-2222-2222-2222-222222222222';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: alice updated bob''s profile'; end if;

  -- Questions are visible without the answer.
  select count(*) into n from (select id, question, options from public.quiz_questions) q;
  if n <> 1 then raise exception 'FAIL: alice sees % quiz questions', n; end if;
end $$;

-- Each forbidden action must fail with "permission denied".
do $$ begin
  perform correct_index from public.quiz_questions;
  raise exception 'FAIL: correct_index is readable';
exception when insufficient_privilege then null; end $$;

do $$ begin
  insert into public.usage_ledger (user_id, session_id, seconds)
  values ('11111111-1111-1111-1111-111111111111', 'aaaaaaaa-0000-0000-0000-000000000001', 1);
  raise exception 'FAIL: browser can write usage_ledger';
exception when insufficient_privilege then null; end $$;

do $$ begin
  insert into public.xp_transactions (user_id, source, source_id, amount)
  values ('11111111-1111-1111-1111-111111111111', 'minutes', 'x', 1440);
  raise exception 'FAIL: browser can grant itself XP';
exception when insufficient_privilege then null; end $$;

do $$ begin
  update public.sessions set active_seconds = 0;
  raise exception 'FAIL: browser can edit sessions';
exception when insufficient_privilege then null; end $$;

do $$ begin
  update public.profiles set id = '22222222-2222-2222-2222-222222222222';
  raise exception 'FAIL: profile id is editable';
exception when insufficient_privilege then null; end $$;

reset role;

-- Anonymous visitors see nothing.
set role anon;
do $$ begin
  perform 1 from public.specialties;
  raise exception 'FAIL: anon can read specialties';
exception when insufficient_privilege then null; end $$;
reset role;

-- Library: unapproved documents are hidden.
set role service_role;
insert into public.technical_sources (id, publisher, kind, usage_rights)
values ('dddddddd-0000-0000-0000-000000000001', 'Test publisher', 'glossary', 'public domain');
insert into public.technical_documents (source_id, specialty_id, category, title, doc_type, review_status, usage_rights_ok)
values ('dddddddd-0000-0000-0000-000000000001', 4, 'ro_membranes', 'Approved doc', 'glossary', 'approved', true),
       ('dddddddd-0000-0000-0000-000000000001', 4, 'ro_membranes', 'Pending doc', 'glossary', 'pending', false);
reset role;
set role authenticated;
do $$ declare n int; begin
  select count(*) into n from public.technical_documents;
  if n <> 1 then raise exception 'FAIL: alice sees % documents, expected 1 approved', n; end if;
end $$;
reset role;

-- Deleting the auth user removes all personal data (right to erasure).
delete from auth.users where id = :alice;
do $$ declare n int; begin
  select (select count(*) from public.profiles where id = '11111111-1111-1111-1111-111111111111')
       + (select count(*) from public.sessions where user_id = '11111111-1111-1111-1111-111111111111')
       + (select count(*) from public.usage_ledger where user_id = '11111111-1111-1111-1111-111111111111')
       + (select count(*) from public.xp_transactions where user_id = '11111111-1111-1111-1111-111111111111')
    into n;
  if n <> 0 then raise exception 'FAIL: % personal rows survive account deletion', n; end if;
end $$;
