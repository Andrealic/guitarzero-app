-- Checks for 20261217160000_delete_account.sql (issue #38), on a plain local Postgres.
-- Not part of `npm run check`. It never touches the real Supabase project.
--
-- From the root of the repository:
--   docker run --rm -d --name guitarzero-sql-test -e POSTGRES_HOST_AUTH_METHOD=trust -v "$PWD/supabase:/supabase:ro" postgres:16
--   sleep 3   # until the server accepts connections
--   docker exec guitarzero-sql-test psql -U postgres -v ON_ERROR_STOP=1 -f /supabase/tests/delete_account.sql
--   docker stop guitarzero-sql-test
--
-- Run it on an empty database. Every check raises an error when it fails, so psql stops with a non-zero exit code.
-- The last line printed is "delete_account: all checks passed".

\set ON_ERROR_STOP 1
\set QUIET 1

-- What Supabase provides, reduced to what the migrations use.
-- Roles belong to the whole server, so another test database may have made them already.
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create schema auth;
grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, created_at timestamptz default now(), last_sign_in_at timestamptz);
-- The id of the signed-in user, from the token. Here a setting the test changes.
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema public to anon, authenticated;
-- Supabase grants every new function in public to anon and authenticated.
alter default privileges in schema public grant execute on functions to anon, authenticated;

\ir ../migrations/20261217140846_progress.sql
\ir ../migrations/20261217160000_delete_account.sql

-- Two users, each with progress.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b');
insert into public.progress (user_id, data) values
  ('00000000-0000-0000-0000-00000000000a', '{"steps":1}'),
  ('00000000-0000-0000-0000-00000000000b', '{"steps":2}');

-- 1. Only signed-in users may call it.
do $$ begin
  assert not has_function_privilege('anon', 'public.delete_account()', 'execute'), 'anon can execute delete_account';
  assert has_function_privilege('authenticated', 'public.delete_account()', 'execute'), 'authenticated cannot execute delete_account';
  assert (select prosecdef from pg_proc where oid = 'public.delete_account()'::regprocedure), 'delete_account is not security definer';
  assert (select proconfig from pg_proc where oid = 'public.delete_account()'::regprocedure) = array['search_path=""'], 'delete_account has no empty search_path';
end $$;

-- 2. anon gets a permission error, and nothing is deleted.
set role anon;
do $$ begin
  perform public.delete_account();
  raise exception 'anon ran delete_account';
exception when insufficient_privilege then null;
end $$;
reset role;
do $$ begin assert (select count(*) from auth.users) = 2, 'anon deleted a user'; end $$;

-- 3. A signed-in user without an id in the token deletes nothing.
set role authenticated;
select public.delete_account();
reset role;
do $$ begin assert (select count(*) from auth.users) = 2, 'a call without a user id deleted a user'; end $$;

-- 4. User a deletes their account: a and their progress go, b stays.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.delete_account();
reset role;
reset request.jwt.claim.sub;
do $$ begin
  assert not exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000a'), 'user a still exists';
  assert not exists (select 1 from public.progress where user_id = '00000000-0000-0000-0000-00000000000a'), 'progress of a still exists';
  assert exists (select 1 from auth.users where id = '00000000-0000-0000-0000-00000000000b'), 'user b was deleted';
  assert (select data from public.progress where user_id = '00000000-0000-0000-0000-00000000000b') = '{"steps":2}', 'progress of b changed';
end $$;

-- 5. Calling it again, with the account already gone, does nothing and does not fail.
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select public.delete_account();
reset role;
reset request.jwt.claim.sub;
do $$ begin assert (select count(*) from auth.users) = 1, 'a second call deleted another user'; end $$;

\echo delete_account: all checks passed
