-- Checks for 20261217161000_delete_inactive_accounts.sql (issue #39), on a plain local Postgres.
-- Not part of `npm run check`. It never touches the real Supabase project.
--
-- The postgres image has no pg_cron, so a stand-in (supabase/tests/pg_cron_stub) is
-- installed first. From the root of the repository:
--   docker run --rm -d --name guitarzero-sql-test -e POSTGRES_HOST_AUTH_METHOD=trust -v "$PWD/supabase:/supabase:ro" postgres:16
--   sleep 3   # until the server accepts connections
--   docker exec guitarzero-sql-test sh -c 'cp /supabase/tests/pg_cron_stub/* "$(pg_config --sharedir)/extension/"'
--   docker exec guitarzero-sql-test psql -U postgres -v ON_ERROR_STOP=1 -f /supabase/tests/delete_inactive_accounts.sql
--   docker stop guitarzero-sql-test
--
-- Run it on an empty database. Every check raises an error when it fails, so psql stops
-- with a non-zero exit code. The last line printed is "delete_inactive_accounts: all checks passed".

\set ON_ERROR_STOP 1
\set QUIET 1

-- What Supabase provides, reduced to what the migrations use.
-- Roles belong to the whole server, so another test database may have made them already.
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  -- A role with no grants at all: what PUBLIC gets.
  if not exists (select from pg_roles where rolname = 'nobody_in_particular') then create role nobody_in_particular nologin; end if;
end $$;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema public to anon, authenticated, nobody_in_particular;
-- Supabase grants every new function in public to anon and authenticated.
alter default privileges in schema public grant execute on functions to anon, authenticated;

\ir ../migrations/20261217140846_progress.sql
\ir ../migrations/20261217161000_delete_inactive_accounts.sql

-- 1. Only the owner (the scheduler) may run it.
do $$ begin
  assert not has_function_privilege('anon', 'public.delete_inactive_accounts()', 'execute'), 'anon can execute it';
  assert not has_function_privilege('authenticated', 'public.delete_inactive_accounts()', 'execute'), 'authenticated can execute it';
  assert not has_function_privilege('nobody_in_particular', 'public.delete_inactive_accounts()', 'execute'), 'PUBLIC can execute it';
  assert has_function_privilege('postgres', 'public.delete_inactive_accounts()', 'execute'), 'the owner cannot execute it';
  assert (select prosecdef from pg_proc where oid = 'public.delete_inactive_accounts()'::regprocedure), 'it is not security definer';
  assert (select proconfig from pg_proc where oid = 'public.delete_inactive_accounts()'::regprocedure) = array['search_path=""'], 'it has no empty search_path';
end $$;

set role authenticated;
do $$ begin
  perform public.delete_inactive_accounts();
  raise exception 'authenticated ran delete_inactive_accounts';
exception when insufficient_privilege then null;
end $$;
reset role;
set role anon;
do $$ begin
  perform public.delete_inactive_accounts();
  raise exception 'anon ran delete_inactive_accounts';
exception when insufficient_privilege then null;
end $$;
reset role;

-- 2. Who goes and who stays.
insert into auth.users (id, created_at, last_sign_in_at) values
  -- Go: never signed in, created 30 months ago.
  ('00000000-0000-0000-0000-00000000000a', now() - interval '30 months', null),
  -- Go: last sign-in and last progress 25 months ago.
  ('00000000-0000-0000-0000-00000000000b', now() - interval '40 months', now() - interval '25 months'),
  -- Stay: signed in a month ago.
  ('00000000-0000-0000-0000-00000000000c', now() - interval '40 months', now() - interval '1 month'),
  -- Stay: last sign-in 30 months ago, but progress saved 2 months ago.
  ('00000000-0000-0000-0000-00000000000d', now() - interval '40 months', now() - interval '30 months'),
  -- Stay: created a month ago, never signed in.
  ('00000000-0000-0000-0000-00000000000e', now() - interval '1 month', null),
  -- Stay: last sign-in 23 months ago, no progress.
  ('00000000-0000-0000-0000-00000000000f', now() - interval '40 months', now() - interval '23 months');
insert into public.progress (user_id, data, updated_at) values
  ('00000000-0000-0000-0000-00000000000b', '{}', now() - interval '25 months'),
  ('00000000-0000-0000-0000-00000000000d', '{}', now() - interval '2 months');

do $$
declare n integer;
begin
  n := public.delete_inactive_accounts();
  assert n = 2, format('expected 2 deleted, got %s', n);
  assert (select array_agg(right(id::text, 1) order by id) from auth.users) = array['c', 'd', 'e', 'f'], 'the wrong users are left';
  assert (select array_agg(right(user_id::text, 1)) from public.progress) = array['d'], 'progress of a deleted user is left';
  n := public.delete_inactive_accounts();
  assert n = 0, format('a second run deleted %s', n);
end $$;

-- 3. One daily job that runs the function.
do $$ begin
  assert (select count(*) from cron.job where jobname = 'delete-inactive-accounts') = 1, 'not exactly one job';
  assert (select command from cron.job where jobname = 'delete-inactive-accounts') = 'select public.delete_inactive_accounts()', 'the job runs something else';
  assert (select schedule from cron.job where jobname = 'delete-inactive-accounts') = '30 3 * * *', 'the job is not daily at 03:30';
end $$;

-- 4. The migration runs again without errors and without a second job.
\ir ../migrations/20261217161000_delete_inactive_accounts.sql
do $$ begin
  assert (select count(*) from cron.job) = 1, 'running the migration again left more than one job';
  assert not has_function_privilege('authenticated', 'public.delete_inactive_accounts()', 'execute'), 'authenticated can execute it after the second run';
  assert not has_function_privilege('anon', 'public.delete_inactive_accounts()', 'execute'), 'anon can execute it after the second run';
end $$;

\echo delete_inactive_accounts: all checks passed
