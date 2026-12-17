-- Lets a signed-in user delete their own account from the app (issue #38).
-- The client cannot delete from auth.users, and we have no server of our own
-- (docs/adr/0001-supabase-without-own-backend.md), so the app calls this function
-- with supabase.rpc('delete_account'). It runs as its owner (security definer),
-- but it only ever deletes the row of the user who calls it: auth.uid() comes
-- from the caller's token, not from an argument. The rows of public.progress
-- go with the user (on delete cascade).
create function public.delete_account() returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = (select auth.uid());
$$;

comment on function public.delete_account() is 'Deletes the account of the user who calls it, with all their data.';

-- Functions are executable by everyone by default, and Supabase also grants new
-- functions to anon. Only a signed-in user has an account to delete.
revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
