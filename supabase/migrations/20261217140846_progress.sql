-- Progress of each user, as one JSON document: steps, lessons, sessions and a few choices.
-- The app merges it with the copy in the browser (src/state/progress.ts, mergeSaved), so the
-- shape of the document can grow without a new migration.
create table public.progress (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  -- Room for years of practice, but not for anything else.
  constraint progress_data_size check (octet_length(data::text) < 1000000)
);

comment on table public.progress is 'One row per user: the progress document synced by the app.';

create function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger progress_touch before update on public.progress
for each row execute function public.touch_updated_at();

alter table public.progress enable row level security;

-- No access unless granted here. Rows go away with the user, so no delete for clients.
revoke all on public.progress from anon, authenticated;
grant select, insert, update on public.progress to authenticated;

create policy "Users read their own progress" on public.progress
for select to authenticated using (user_id = (select auth.uid()));

create policy "Users add their own progress" on public.progress
for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Users change their own progress" on public.progress
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
