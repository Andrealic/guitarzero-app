-- The Edge Functions start-upload and finish-upload use the service role. It skips RLS, but it
-- still needs privileges on each table, and this project grants nothing on new tables by itself
-- (docs/adr/0001-supabase-without-own-backend.md). The sharing migration granted only to
-- authenticated, so the functions could not read the consent nor write the sessions.
-- Only what they do: read the consent; read, add and change the rows of shared sessions.
grant usage on schema public to service_role;
grant select on public.data_consent to service_role;
grant select, insert, update on public.sessions to service_role;
