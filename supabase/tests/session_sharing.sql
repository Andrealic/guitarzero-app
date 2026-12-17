-- Checks for 20261218090000_session_sharing.sql (issue #19), on a plain local Postgres.
-- Not part of `npm run check`. It never touches the real Supabase project.
--
-- From the root of the repository:
--   docker run --rm -d --name guitarzero-sql-test -e POSTGRES_HOST_AUTH_METHOD=trust -v "$PWD/supabase:/supabase:ro" postgres:16
--   sleep 3   # until the server accepts connections
--   docker exec guitarzero-sql-test psql -U postgres -v ON_ERROR_STOP=1 -f /supabase/tests/session_sharing.sql
--   docker stop guitarzero-sql-test
--
-- Run it on an empty database. Every check raises an error when it fails, so psql stops with a non-zero exit code.
-- The last line printed is "session_sharing: all checks passed".

\set ON_ERROR_STOP 1
\set QUIET 1

-- What Supabase provides, reduced to what the migration uses.
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create schema storage;
create table storage.buckets (id text primary key, name text not null, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
-- Supabase gives anon and authenticated every privilege on new tables in public: the migration must take them back.
alter default privileges in schema public grant all on tables to anon, authenticated;

\ir ../migrations/20261218090000_session_sharing.sql
\ir ../migrations/20261218100000_consent_upsert.sql

insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');

-- 1. The bucket is private, with a size limit and two kinds of file.
do $$ begin
  assert (select not public and file_size_limit = 20971520 and allowed_mime_types = array['application/json', 'audio/wav'] from storage.buckets where id = 'sessions'), 'bucket sessions is not as expected';
end $$;

-- 2. anon reaches neither table.
set role anon;
do $$ begin
  perform 1 from public.data_consent;
  raise exception 'anon read data_consent';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  perform 1 from public.sessions;
  raise exception 'anon read sessions';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 3. User a turns sharing on: the database dates it, whatever the client sends.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.data_consent (user_id, share_sessions, share_sound, policy_version) values ('00000000-0000-0000-0000-00000000000a', true, false, '2026-12-18');
do $$ begin
  insert into public.data_consent (user_id, share_sessions, granted_at, policy_version) values ('00000000-0000-0000-0000-00000000000a', true, now() - interval '1 year', '2026-12-18');
  raise exception 'a client set granted_at';
exception when insufficient_privilege then null;
end $$;
reset role;
do $$ begin
  assert (select granted_at is not null and granted_at > now() - interval '1 minute' from public.data_consent where user_id = '00000000-0000-0000-0000-00000000000a'), 'granted_at was not set';
end $$;

-- 4. Sound needs sessions, and the policy version is a date.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  update public.data_consent set share_sessions = false, share_sound = true;
  raise exception 'sound without sessions was accepted';
exception when check_violation then null;
end $$;
do $$ begin
  update public.data_consent set policy_version = 'latest';
  raise exception 'a policy version that is not a date was accepted';
exception when check_violation then null;
end $$;

-- 5. Turning it off keeps the date; turning it on again moves it forward.
update public.data_consent set share_sessions = false;
reset role;
-- Move the date back, around the trigger, to see what happens to it next.
set session_replication_role = replica;
update public.data_consent set granted_at = '2026-01-01' where user_id = '00000000-0000-0000-0000-00000000000a';
set session_replication_role = origin;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update public.data_consent set policy_version = '2026-12-19';
reset role;
do $$ begin
  assert (select granted_at from public.data_consent where user_id = '00000000-0000-0000-0000-00000000000a') = '2026-01-01', 'turning off changed granted_at';
end $$;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
update public.data_consent set share_sessions = true;
reset role;
do $$ begin
  assert (select granted_at > '2026-06-01' from public.data_consent where user_id = '00000000-0000-0000-0000-00000000000a'), 'turning on again kept the old date';
end $$;

-- 5b. The app saves the choice as PostgREST does an upsert: every column it sends is set again, user_id too.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
insert into public.data_consent (user_id, share_sessions, share_sound, policy_version)
values ('00000000-0000-0000-0000-00000000000a', true, true, '2026-12-18')
on conflict (user_id) do update set user_id = excluded.user_id, share_sessions = excluded.share_sessions, share_sound = excluded.share_sound, policy_version = excluded.policy_version;
-- and cannot move the row to another user on the way.
do $$ begin
  insert into public.data_consent (user_id, share_sessions, share_sound, policy_version)
  values ('00000000-0000-0000-0000-00000000000a', true, true, '2026-12-18')
  on conflict (user_id) do update set user_id = '00000000-0000-0000-0000-00000000000b';
  raise exception 'a user moved their consent to another user';
exception when insufficient_privilege or check_violation or foreign_key_violation then null;
end $$;
reset role;
do $$ begin
  assert (select share_sound from public.data_consent where user_id = '00000000-0000-0000-0000-00000000000a'), 'the upsert did not save';
end $$;

-- 6. User b cannot see or change the consent of a, nor write one for a.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
do $$ begin
  assert (select count(*) from public.data_consent) = 0, 'b sees the consent of a';
end $$;
update public.data_consent set share_sessions = false where user_id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  insert into public.data_consent (user_id, share_sessions, policy_version) values ('00000000-0000-0000-0000-00000000000a', false, '2026-12-18');
  raise exception 'b wrote the consent of a';
exception when insufficient_privilege or unique_violation then null;
end $$;
reset role;
do $$ begin
  assert (select share_sessions from public.data_consent where user_id = '00000000-0000-0000-0000-00000000000a'), 'b changed the consent of a';
end $$;

-- 7. Clients only read their own shared sessions; they never write them.
insert into public.sessions (user_id, id, started_at, day, schema_version, app_version, piece_id, step_id, start_bar, end_bar) values
  ('00000000-0000-0000-0000-00000000000a', 's-a', now(), current_date, 2, '0.0.1', 'wonderwall', 'loop', 0, 3),
  ('00000000-0000-0000-0000-00000000000b', 's-b', now(), current_date, 2, '0.0.1', 'wonderwall', 'loop', 0, 3);
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select array_agg(id) from public.sessions) = array['s-a'], 'a does not see exactly their own sessions';
end $$;
do $$ begin
  insert into public.sessions (user_id, id, started_at, day, schema_version, app_version, piece_id, step_id, start_bar, end_bar)
  values ('00000000-0000-0000-0000-00000000000a', 's-x', now(), current_date, 2, '0.0.1', 'p', 'x', 0, 1);
  raise exception 'a client wrote a session';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  update public.sessions set status = 'complete';
  raise exception 'a client changed a session';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 8. Ids are safe for a Storage path.
do $$ begin
  insert into public.sessions (user_id, id, started_at, day, schema_version, app_version, piece_id, step_id, start_bar, end_bar)
  values ('00000000-0000-0000-0000-00000000000a', '../escape', now(), current_date, 2, '0.0.1', 'p', 'x', 0, 1);
  raise exception 'an id with a path was accepted';
exception when check_violation then null;
end $$;

-- 9. Both go away with the user.
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert not exists (select 1 from public.data_consent where user_id = '00000000-0000-0000-0000-00000000000a'), 'consent of a outlived a';
  assert not exists (select 1 from public.sessions where user_id = '00000000-0000-0000-0000-00000000000a'), 'sessions of a outlived a';
end $$;

\echo session_sharing: all checks passed
