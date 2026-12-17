-- Deletes accounts with no activity for 24 months (issue #39), so we do not keep
-- personal data longer than needed. No warning email first: the issue rules it out.
--
-- No activity means both:
-- - the last sign-in (or the creation, for an account that never signed in) is older than 24 months;
-- - no progress was saved in the last 24 months. A user who stays signed in for years
--   does not sign in again, but their practice updates public.progress.
-- The rows of public.progress go with the user (on delete cascade).
--
-- Written to run again safely: the function is replaced and the job is scheduled once.

create extension if not exists pg_cron;

create or replace function public.delete_inactive_accounts() returns integer
language sql
security definer
set search_path = ''
as $$
  with gone as (
    delete from auth.users u
    where coalesce(u.last_sign_in_at, u.created_at) < now() - interval '24 months'
      and not exists (
        select 1 from public.progress p
        where p.user_id = u.id and p.updated_at >= now() - interval '24 months'
      )
    returning 1
  )
  select count(*)::integer from gone;
$$;

comment on function public.delete_inactive_accounts() is 'Deletes accounts with no sign-in and no saved progress for 24 months. Returns how many. Run daily by pg_cron.';

-- Functions are executable by everyone by default, and Supabase also grants new
-- functions to anon and authenticated. No user may run this: only the scheduler,
-- which runs it as the owner.
revoke execute on function public.delete_inactive_accounts() from public, anon, authenticated;

-- Every day at 03:30 UTC. Remove the job first if it exists, so running this
-- migration again does not leave two jobs.
select cron.unschedule(jobid) from cron.job where jobname = 'delete-inactive-accounts';
select cron.schedule('delete-inactive-accounts', '30 3 * * *', 'select public.delete_inactive_accounts()');
