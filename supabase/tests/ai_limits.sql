-- Checks for 20261219090000_service_role_grants.sql, 20261219100000_ai_coach.sql and
-- 20261219110000_ai_ledger_close.sql (issue #89),
-- on a plain local Postgres. Not part of `npm run check`. It never touches the real Supabase project.
--
-- From the root of the repository:
--   docker run --rm -d --name guitarzero-sql-test -e POSTGRES_HOST_AUTH_METHOD=trust -v "$PWD/supabase:/supabase:ro" postgres:16
--   sleep 3   # until the server accepts connections
--   docker exec guitarzero-sql-test psql -U postgres -v ON_ERROR_STOP=1 -f /supabase/tests/ai_limits.sql
--   docker stop guitarzero-sql-test
--
-- Run it on an empty database. Every check raises an error when it fails, so psql stops with a non-zero exit code.
-- The last line printed is "ai_limits: all checks passed".

\set ON_ERROR_STOP 1
\set QUIET 1

-- What Supabase provides, reduced to what the migrations use.
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  -- The Edge Functions' role: it skips RLS, but has no privileges unless a migration grants them.
  if not exists (select from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;
create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (id uuid primary key, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, created_at timestamptz default now());
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
-- Supabase gives anon and authenticated every privilege on new tables in public: the migrations must take them back.
alter default privileges in schema public grant all on tables to anon, authenticated;

\ir ../migrations/20261217140846_progress.sql
\ir ../migrations/20261218090000_session_sharing.sql
\ir ../migrations/20261218100000_consent_upsert.sql
\ir ../migrations/20261219090000_service_role_grants.sql
\ir ../migrations/20261219100000_ai_coach.sql
\ir ../migrations/20261219110000_ai_ledger_close.sql

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c'),
  ('00000000-0000-0000-0000-00000000000d');

-- 1. The bucket is private, 10 MB, WAV only.
do $$ begin
  assert (select not public and file_size_limit = 10485760 and allowed_mime_types = array['audio/wav'] from storage.buckets where id = 'coach-audio'), 'bucket coach-audio is not as expected';
end $$;

-- 2. The service role can do what start-upload and finish-upload do.
insert into public.data_consent (user_id, share_sessions, share_sound, policy_version) values ('00000000-0000-0000-0000-00000000000a', true, true, '2026-12-18');
set role service_role;
do $$ begin
  assert (select share_sessions from public.data_consent where user_id = '00000000-0000-0000-0000-00000000000a'), 'service_role cannot read data_consent';
end $$;
insert into public.sessions (user_id, id, started_at, day, schema_version, app_version, piece_id, step_id, start_bar, end_bar)
values ('00000000-0000-0000-0000-00000000000a', 's-1', now(), current_date, 2, '0.0.1', 'p', 'loop', 0, 3)
on conflict (user_id, id) do update set status = 'pending';
update public.sessions set status = 'complete' where user_id = '00000000-0000-0000-0000-00000000000a' and id = 's-1';
reset role;

-- 3. Only the service role may call the limits; anon and players may not.
do $$ begin
  assert not has_function_privilege('anon', 'public.ai_reserve(uuid, text, bigint, real)', 'execute'), 'anon can execute ai_reserve';
  assert not has_function_privilege('authenticated', 'public.ai_reserve(uuid, text, bigint, real)', 'execute'), 'authenticated can execute ai_reserve';
  assert not has_function_privilege('authenticated', 'public.ai_laps_left(uuid)', 'execute'), 'authenticated can execute ai_laps_left';
  assert not has_function_privilege('authenticated', 'public.ai_spent(uuid)', 'execute'), 'authenticated can execute ai_spent';
  assert not has_function_privilege('authenticated', 'public.ai_close(bigint, jsonb)', 'execute'), 'authenticated can execute ai_close';
  assert not has_function_privilege('anon', 'public.ai_close(bigint, jsonb)', 'execute'), 'anon can execute ai_close';
  assert not has_function_privilege('authenticated', 'public.ai_audio_leftovers()', 'execute'), 'authenticated can execute ai_audio_leftovers';
  assert not has_function_privilege('authenticated', 'public.ai_expire_jobs(uuid)', 'execute'), 'authenticated can execute ai_expire_jobs';
  assert has_function_privilege('service_role', 'public.ai_close(bigint, jsonb)', 'execute'), 'service_role cannot execute ai_close';
  assert has_function_privilege('service_role', 'public.ai_audio_leftovers()', 'execute'), 'service_role cannot execute ai_audio_leftovers';
  assert has_function_privilege('service_role', 'public.ai_reserve(uuid, text, bigint, real)', 'execute'), 'service_role cannot execute ai_reserve';
  assert has_function_privilege('service_role', 'public.ai_laps_left(uuid)', 'execute'), 'service_role cannot execute ai_laps_left';
  assert (select prosecdef and proconfig = array['search_path=""'] from pg_proc where oid = 'public.ai_reserve(uuid, text, bigint, real)'::regprocedure), 'ai_reserve is not security definer with an empty search_path';
end $$;

-- 4. A player gives their coach consent with an upsert; the database dates it. Nobody else sees it.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.coach_consent (user_id, policy_version) values ('00000000-0000-0000-0000-00000000000a', '2026-12-19')
on conflict (user_id) do update set user_id = excluded.user_id, policy_version = excluded.policy_version;
insert into public.coach_consent (policy_version) values ('2026-12-19')
on conflict (user_id) do update set policy_version = excluded.policy_version;
do $$ begin
  insert into public.coach_consent (user_id, policy_version, accepted_at) values ('00000000-0000-0000-0000-00000000000a', '2026-12-19', now() - interval '1 year');
  raise exception 'a client set accepted_at';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.coach_consent (user_id, policy_version) values ('00000000-0000-0000-0000-00000000000b', '2026-12-19');
  raise exception 'a wrote the consent of b';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.coach_consent set policy_version = 'latest';
  raise exception 'a policy version that is not a date was accepted';
exception when check_violation then null;
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.coach_consent) = 0, 'b sees the coach consent of a';
end $$;
reset role;
set role service_role;
do $$ begin
  assert (select policy_version = '2026-12-19' and accepted_at > now() - interval '1 minute' from public.coach_consent where user_id = '00000000-0000-0000-0000-00000000000a'), 'service_role cannot read the coach consent';
end $$;
reset role;

-- 5. Three analyses a day; a failed one does not count.
set role service_role;
do $$
declare r jsonb; first_job uuid;
begin
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000a', 'lap', 100000, 30);
  assert r->>'left' = '2' and r ? 'job' and r ? 'reservation', 'first analysis: ' || r::text;
  first_job := (r->>'job')::uuid;
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000a', 'lap', 100000, 30);
  assert r->>'left' = '1', 'second analysis: ' || r::text;
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000a', 'lap', 100000, 30);
  assert r->>'left' = '0', 'third analysis: ' || r::text;
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000a', 'lap', 100000, 30);
  assert r->>'error' = 'daily', 'a fourth analysis was allowed: ' || r::text;
  assert public.ai_laps_left('00000000-0000-0000-0000-00000000000a') = 0, 'laps left is not 0';
  -- The first one fails: its hold is released and it stops counting.
  update public.ai_jobs set status = 'failed', error = 'busy' where id = first_job;
  insert into public.ai_usage (user_id, kind, entry, reservation, micros)
  select user_id, 'lap', 'release', reservation, 0 from public.ai_jobs where id = first_job;
  assert public.ai_laps_left('00000000-0000-0000-0000-00000000000a') = 1, 'a failed analysis still counts';
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000a', 'lap', 100000, 30);
  assert r->>'left' = '0', 'the analysis after a failed one was refused: ' || r::text;
end $$;
reset role;

-- 6. A job that never ran fails after 15 minutes, and its hold is released.
do $$
declare j uuid;
begin
  select id into j from public.ai_jobs where user_id = '00000000-0000-0000-0000-00000000000a' and status = 'queued' order by created_at limit 1;
  update public.ai_jobs set created_at = now() - interval '20 minutes' where id = j;
  assert public.ai_laps_left('00000000-0000-0000-0000-00000000000a') = 1, 'an abandoned job still counts';
  assert (select status = 'failed' from public.ai_jobs where id = j), 'the abandoned job is not failed';
  assert exists (select 1 from public.ai_usage u join public.ai_jobs a on a.reservation = u.reservation where a.id = j and u.entry = 'release'), 'the hold of the abandoned job was not released';
end $$;

-- 7. The spending cap counts settled costs and open holds, not released ones.
set role service_role;
do $$
declare r jsonb;
begin
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000b', 'chat', 600000);
  assert r ? 'reservation', 'first hold refused: ' || r::text;
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000b', 'chat', 600000);
  assert r->>'error' = 'spent', 'two open holds went over the cap: ' || r::text;
  -- The first closes, costing less than it held.
  insert into public.ai_usage (user_id, kind, entry, reservation, model, input_tokens, output_tokens, micros)
  select '00000000-0000-0000-0000-00000000000b', 'chat', 'settle', id, 'm', 1000, 100, 900000 from public.ai_usage
  where user_id = '00000000-0000-0000-0000-00000000000b' and entry = 'reserve';
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000b', 'chat', 100000);
  assert r ? 'reservation', 'room left under the cap was refused: ' || r::text;
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000b', 'chat', 1);
  assert r->>'error' = 'spent', 'went over the cap: ' || r::text;
end $$;
reset role;
-- A hold nobody closed keeps counting in full, however old: the worker may have died after the call.
update public.ai_usage set created_at = now() - interval '2 hours' where user_id = '00000000-0000-0000-0000-00000000000b' and entry = 'reserve' and micros = 100000;
set role service_role;
do $$ begin
  assert public.ai_reserve('00000000-0000-0000-0000-00000000000b', 'chat', 1)->>'error' = 'spent', 'an old open hold stopped counting';
  -- Released, it stops counting.
  assert public.ai_close((select id from public.ai_usage where user_id = '00000000-0000-0000-0000-00000000000b' and entry = 'reserve' and micros = 100000), '[]'::jsonb), 'the old hold did not close';
  assert public.ai_reserve('00000000-0000-0000-0000-00000000000b', 'chat', 1) ? 'reservation', 'a released hold still counts';
end $$;
reset role;

-- 8. Thirty chat messages an hour.
set role service_role;
do $$
declare r jsonb;
begin
  for i in 1..30 loop
    r := public.ai_reserve('00000000-0000-0000-0000-00000000000c', 'chat', 10);
    assert r ? 'reservation', 'message ' || i || ' refused: ' || r::text;
  end loop;
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000c', 'chat', 10);
  assert r->>'error' = 'hourly', 'a 31st message was allowed: ' || r::text;
end $$;
reset role;

-- 9. Bad arguments raise.
set role service_role;
do $$ begin
  perform public.ai_reserve('00000000-0000-0000-0000-00000000000c', 'lap', 10, 600);
  raise exception 'a lap of 600 s was reserved';
exception when raise_exception then
  if sqlerrm not like 'ai_reserve:%' then raise; end if;
end $$;
do $$ begin
  perform public.ai_reserve('00000000-0000-0000-0000-00000000000c', 'image', 10);
  raise exception 'an unknown kind was reserved';
exception when raise_exception then
  if sqlerrm not like 'ai_reserve:%' then raise; end if;
end $$;
reset role;

-- 10. Players read their own jobs only, and never the ledger. They write neither.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.ai_jobs) = 0, 'b sees the jobs of a';
end $$;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from public.ai_jobs) = 4, 'a does not see their own jobs';
end $$;
do $$ begin
  assert (select count(*) from public.ai_jobs where status = 'queued' and result is null and error is null) >= 0, 'a cannot read the outcome of a job';
end $$;
do $$ begin
  perform model from public.ai_jobs;
  raise exception 'a client read which model answered';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.ai_jobs set status = 'done';
  raise exception 'a client changed a job';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform 1 from public.ai_usage;
  raise exception 'a client read the ledger';
exception when insufficient_privilege then null;
end $$;
reset role;
set role anon;
do $$ begin
  perform 1 from public.ai_jobs;
  raise exception 'anon read ai_jobs';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform 1 from public.coach_consent;
  raise exception 'anon read coach_consent';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 11. The ledger is only added to, even by the service role.
set role service_role;
do $$ begin
  update public.ai_usage set micros = 0;
  raise exception 'service_role changed the ledger';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  delete from public.ai_usage;
  raise exception 'service_role deleted from the ledger';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 12. What the Edge Functions do on a job: run marks it running, the worker writes the result and
-- closes the hold with what each call cost. A result too large for the table is refused.
set role service_role;
do $$
declare r jsonb; j uuid; res bigint;
begin
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000d', 'lap', 50000, 30);
  j := (r->>'job')::uuid;
  res := (r->>'reservation')::bigint;
  update public.ai_jobs set status = 'running' where id = j and status = 'queued';
  begin
    update public.ai_jobs set status = 'done', result = jsonb_build_object('summary', repeat('x', 20000)) where id = j;
    raise exception 'a result over the size limit was written';
  exception when check_violation then null;
  end;
  update public.ai_jobs set status = 'done', result = '{"summary": "ok"}', model = 'm', prompt_version = 'lap-2' where id = j and status = 'running';
  assert public.ai_close(res, '[{"model": "m", "micros": 1234, "input_tokens": 100, "cached_tokens": 0, "output_tokens": 10}]'::jsonb), 'the settle was refused';
  -- A second close, or the same one again, adds nothing.
  assert not public.ai_close(res, null), 'a hold was closed twice';
  assert not public.ai_close(res, '[]'::jsonb), 'a hold was released after its settle';
  -- The service role can also add a settle row itself.
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000d', 'chat', 10);
  insert into public.ai_usage (user_id, kind, entry, reservation, model, micros) values ('00000000-0000-0000-0000-00000000000d', 'chat', 'settle', (r->>'reservation')::bigint, 'm', 7);
end $$;
reset role;
do $$ begin
  assert (select count(*) = 1 and sum(micros) = 1234 and bool_and(kind = 'lap' and user_id = '00000000-0000-0000-0000-00000000000d')
          from public.ai_usage where entry <> 'reserve' and reservation = (select reservation from public.ai_jobs where user_id = '00000000-0000-0000-0000-00000000000d')), 'the lap hold is not closed once with its cost';
  assert public.ai_spent('00000000-0000-0000-0000-00000000000d') = 1234 + 7, 'spent is not the sum of the settles';
end $$;

-- 13. A job running for 10 minutes fails, and its hold is settled in full: the model may have
-- heard the lap. The close that the worker sends late adds nothing.
set role service_role;
do $$
declare r jsonb;
begin
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000d', 'lap', 50000, 30);
  update public.ai_jobs set status = 'running' where id = (r->>'job')::uuid;
end $$;
reset role;
alter table public.ai_jobs disable trigger ai_jobs_touch;
update public.ai_jobs set updated_at = now() - interval '9 minutes' where user_id = '00000000-0000-0000-0000-00000000000d' and status = 'running';
alter table public.ai_jobs enable trigger ai_jobs_touch;
do $$ begin
  perform public.ai_laps_left('00000000-0000-0000-0000-00000000000d');
  assert (select count(*) from public.ai_jobs where user_id = '00000000-0000-0000-0000-00000000000d' and status = 'running') = 1, 'a job running for 9 minutes was expired';
end $$;
alter table public.ai_jobs disable trigger ai_jobs_touch;
update public.ai_jobs set updated_at = now() - interval '11 minutes' where user_id = '00000000-0000-0000-0000-00000000000d' and status = 'running';
alter table public.ai_jobs enable trigger ai_jobs_touch;
set role service_role;
do $$ begin
  assert public.ai_laps_left('00000000-0000-0000-0000-00000000000d') = 2, 'an expired running job still counts';
end $$;
reset role;
do $$
declare res bigint;
begin
  select reservation into res from public.ai_jobs where user_id = '00000000-0000-0000-0000-00000000000d' and status = 'failed';
  assert (select count(*) = 1 and bool_and(entry = 'settle' and micros = 50000) from public.ai_usage where reservation = res), 'the expired running job was not settled in full';
  -- The worker comes back with the real cost: too late, nothing is added.
  assert not public.ai_close(res, '[{"model": "m", "micros": 10}]'::jsonb), 'a late close was added after the expiry';
  assert (select count(*) from public.ai_usage where reservation = res) = 1, 'the hold was closed twice';
  assert public.ai_spent('00000000-0000-0000-0000-00000000000d') = 1234 + 7 + 50000, 'spent counts the expired job twice or not at all';
end $$;

-- 14. A job the worker closed, then expired (the status update was lost), is not counted again.
set role service_role;
do $$
declare r jsonb;
begin
  r := public.ai_reserve('00000000-0000-0000-0000-00000000000d', 'lap', 50000, 30);
  update public.ai_jobs set status = 'running' where id = (r->>'job')::uuid;
  assert public.ai_close((r->>'reservation')::bigint, '[{"model": "m", "micros": 99}]'::jsonb), 'the worker could not close its hold';
end $$;
reset role;
alter table public.ai_jobs disable trigger ai_jobs_touch;
update public.ai_jobs set updated_at = now() - interval '11 minutes' where user_id = '00000000-0000-0000-0000-00000000000d' and status = 'running';
alter table public.ai_jobs enable trigger ai_jobs_touch;
do $$ begin
  perform public.ai_laps_left('00000000-0000-0000-0000-00000000000d');
  assert not exists (select 1 from public.ai_jobs where user_id = '00000000-0000-0000-0000-00000000000d' and status = 'running'), 'the stale job is still running';
  assert public.ai_spent('00000000-0000-0000-0000-00000000000d') = 1234 + 7 + 50000 + 99, 'a settled job was counted again when it expired';
end $$;

-- 15. Sound files older than an hour are listed for deletion, of every player, and nothing else.
insert into storage.objects (bucket_id, name, created_at) values
  ('coach-audio', '00000000-0000-0000-0000-00000000000c/old.wav', now() - interval '2 hours'),
  ('coach-audio', '00000000-0000-0000-0000-00000000000d/new.wav', now() - interval '5 minutes'),
  ('sessions', '00000000-0000-0000-0000-00000000000c/s-1/record.json', now() - interval '2 hours');
set role service_role;
do $$ begin
  assert (select array_agg(n) from public.ai_audio_leftovers() n) = array['00000000-0000-0000-0000-00000000000c/old.wav'], 'ai_audio_leftovers lists the wrong files';
end $$;
reset role;

-- 16. Everything goes away with the user.
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert not exists (select 1 from public.coach_consent where user_id = '00000000-0000-0000-0000-00000000000a'), 'coach consent of a outlived a';
  assert not exists (select 1 from public.ai_jobs where user_id = '00000000-0000-0000-0000-00000000000a'), 'jobs of a outlived a';
  assert not exists (select 1 from public.ai_usage where user_id = '00000000-0000-0000-0000-00000000000a'), 'ledger of a outlived a';
end $$;

\echo ai_limits: all checks passed
