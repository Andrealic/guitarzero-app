-- The app saves the sharing choice with an upsert (src/account/share.ts). PostgREST sets every column it
-- sends on conflict, user_id included, so update needs user_id too. Safe: the update policy's
-- `with check (user_id = auth.uid())` keeps the row on its own user.
grant update (user_id) on public.data_consent to authenticated;
