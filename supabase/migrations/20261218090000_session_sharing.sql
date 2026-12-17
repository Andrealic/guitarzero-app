-- Sharing practice sessions with the Plectrum team (issue #19), only with the player's consent.
--
-- The raw data (each session record as JSON, and its sound as WAV files) goes to the private
-- Storage bucket `sessions`, under <user_id>/<session_id>/. Postgres keeps only what must be
-- queried quickly: the consent, and one small row per shared session.
--
-- Clients never write to `sessions` or to the bucket. The Edge Functions start-upload and
-- finish-upload check the consent, the size and the content, write the row, and hand out signed
-- upload URLs. See DATA.md.

-- The player's consent. Off unless they turn it on. Sound needs sessions.
create table public.data_consent (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  share_sessions boolean not null default false,
  share_sound boolean not null default false,
  -- Version of the privacy policy the player saw when they chose.
  policy_version text not null,
  -- Set by the database when sharing is turned on: only sessions started after it are sent.
  granted_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint data_consent_sound_needs_sessions check (share_sessions or not share_sound),
  constraint data_consent_policy_version check (policy_version ~ '^\d{4}-\d{2}-\d{2}$')
);

comment on table public.data_consent is 'Whether each player shares their practice sessions, and their sound, with the Plectrum team.';

create function public.stamp_consent() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.share_sessions and (tg_op = 'INSERT' or not old.share_sessions) then
    new.granted_at := now();
  elsif tg_op = 'UPDATE' then
    new.granted_at := old.granted_at;
  else
    new.granted_at := null;
  end if;
  return new;
end;
$$;

create trigger data_consent_dates before insert or update on public.data_consent
for each row execute function public.stamp_consent();

alter table public.data_consent enable row level security;

-- A trigger, not something to call.
revoke execute on function public.stamp_consent() from public, anon, authenticated;

-- No access unless granted here. The dates are the database's: clients cannot set them.
revoke all on public.data_consent from anon, authenticated;
grant select on public.data_consent to authenticated;
grant insert (user_id, share_sessions, share_sound, policy_version) on public.data_consent to authenticated;
grant update (share_sessions, share_sound, policy_version) on public.data_consent to authenticated;

create policy "Users read their own consent" on public.data_consent
for select to authenticated using (user_id = (select auth.uid()));

create policy "Users give their own consent" on public.data_consent
for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Users change their own consent" on public.data_consent
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- One row per shared session: an index of the bucket, quick to query.
create table public.sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,64}$'),
  status text not null default 'pending' check (status in ('pending', 'complete', 'rejected')),
  -- Why finish-upload rejected it, for whoever reads the data.
  problem text,
  started_at timestamptz not null,
  day date not null,
  schema_version smallint not null,
  app_version text not null,
  piece_id text not null,
  step_id text not null,
  start_bar integer not null,
  end_bar integer not null,
  laps integer not null default 0,
  clean_laps integer not null default 0,
  stars smallint not null default 0,
  seconds integer not null default 0,
  sound_seconds real not null default 0,
  sound_chunks smallint not null default 0 check (sound_chunks between 0 and 32),
  -- Bytes in Storage, record and sound together.
  bytes bigint not null default 0 check (bytes >= 0),
  uploaded_at timestamptz not null default now(),
  primary key (user_id, id)
);

comment on table public.sessions is 'Practice sessions shared by players. The record and the sound are in Storage, bucket sessions, under <user_id>/<id>/.';

create index sessions_piece on public.sessions (piece_id, start_bar, end_bar);
create index sessions_user_started on public.sessions (user_id, started_at desc);

alter table public.sessions enable row level security;

-- Players may see what they shared. Only the Edge Functions (service role) write.
revoke all on public.sessions from anon, authenticated;
grant select on public.sessions to authenticated;

create policy "Users read their own shared sessions" on public.sessions
for select to authenticated using (user_id = (select auth.uid()));

-- The bucket. Private: no policy on storage.objects lets a client read or write it. Uploads use
-- signed URLs from start-upload. A chunk of sound is at most about 14 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sessions', 'sessions', false, 20 * 1024 * 1024, array['application/json', 'audio/wav'])
on conflict (id) do nothing;
