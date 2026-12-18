-- The AI coach (issue #89): the chat and the advanced analysis of a lap, through the Edge
-- Functions coach-chat and lap-analysis. The app never calls the AI provider itself.
--
-- - coach_consent: the version of the privacy policy each player accepted to use the coach.
-- - ai_usage: a ledger of what each player spends, only ever added to. A request first holds
--   the most it may cost (reserve), then closes the hold with what each call really cost
--   (settle, from the provider's usage) or with nothing (release).
-- - ai_jobs: one row per lap analysis, read by the app to learn the outcome.
-- - ai_reserve: the only way in, with a lock per player, so two requests at once cannot both
--   slip under a limit. Limits: 1 USD per player in all, 3 analyses per UTC day (failed ones
--   do not count), 30 chat messages per hour. The same numbers are in
--   supabase/functions/_shared/aiRules.ts.
-- - Bucket coach-audio: the sound of a lap, from its upload until the analysis ends.
--
-- Clients only read their consent and their jobs, and write their consent. Everything else is
-- the service role's, used by the Edge Functions.

-- The consent. The database dates it, whatever the client sends.
create table public.coach_consent (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  policy_version text not null,
  accepted_at timestamptz not null default now(),
  constraint coach_consent_policy_version check (policy_version ~ '^\d{4}-\d{2}-\d{2}$')
);

comment on table public.coach_consent is 'The version of the privacy policy each player accepted to use the AI coach, and when.';

create function public.stamp_coach_consent() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.accepted_at := now();
  return new;
end;
$$;

create trigger coach_consent_date before insert or update on public.coach_consent
for each row execute function public.stamp_coach_consent();

revoke execute on function public.stamp_coach_consent() from public, anon, authenticated;

alter table public.coach_consent enable row level security;

-- The app saves it with an upsert, which sets user_id again on conflict: see 20261218100000_consent_upsert.sql.
revoke all on public.coach_consent from anon, authenticated;
grant select on public.coach_consent to authenticated;
grant insert (user_id, policy_version), update (user_id, policy_version) on public.coach_consent to authenticated;
grant select on public.coach_consent to service_role;

create policy "Users read their own coach consent" on public.coach_consent
for select to authenticated using (user_id = (select auth.uid()));

create policy "Users give their own coach consent" on public.coach_consent
for insert to authenticated with check (user_id = (select auth.uid()));

create policy "Users change their own coach consent" on public.coach_consent
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The ledger.
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('chat', 'lap')),
  entry text not null check (entry in ('reserve', 'settle', 'release')),
  -- The reserve row a settle or release closes.
  reservation bigint references public.ai_usage (id) on delete cascade,
  model text,
  input_tokens integer not null default 0 check (input_tokens >= 0),
  cached_tokens integer not null default 0 check (cached_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  -- Millionths of a US dollar: held for a reserve, spent for a settle, 0 for a release.
  micros bigint not null check (micros >= 0),
  created_at timestamptz not null default now(),
  constraint ai_usage_closes_a_reserve check ((entry = 'reserve') = (reservation is null))
);

comment on table public.ai_usage is 'What each player spends on AI, as a ledger: reserve, then settle (real cost) or release. Never changed, only added to.';

create index ai_usage_user_created on public.ai_usage (user_id, created_at);
create index ai_usage_reservation on public.ai_usage (reservation);

alter table public.ai_usage enable row level security;

-- Only the Edge Functions, and only adding rows. Players never see costs.
revoke all on public.ai_usage from anon, authenticated;
grant select, insert on public.ai_usage to service_role;

-- The analyses.
create table public.ai_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  -- Length of the lap, as the app declared it when it started.
  seconds real not null check (seconds > 0 and seconds <= 90),
  reservation bigint not null references public.ai_usage (id) on delete cascade,
  -- The checked answer (AiReview in supabase/functions/_shared/lapReview.ts), when done.
  result jsonb,
  -- Why it failed: invalid, busy or failed.
  error text check (error in ('invalid', 'busy', 'failed')),
  model text,
  prompt_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_jobs_result_size check (result is null or octet_length(result::text) < 20000)
);

comment on table public.ai_jobs is 'One row per advanced analysis of a lap. The sound is in the bucket coach-audio, at <user_id>/<id>.wav, only while the job runs.';

create index ai_jobs_user_created on public.ai_jobs (user_id, created_at desc);

create trigger ai_jobs_touch before update on public.ai_jobs
for each row execute function public.touch_updated_at();

alter table public.ai_jobs enable row level security;

-- Players read the outcome, not the budget held nor which model answered.
revoke all on public.ai_jobs from anon, authenticated;
grant select (id, status, result, error, created_at, updated_at) on public.ai_jobs to authenticated;
grant select, insert, update on public.ai_jobs to service_role;

create policy "Users read their own AI jobs" on public.ai_jobs
for select to authenticated using (user_id = (select auth.uid()));

-- Jobs that never ran (queued for 15 minutes: the sound never came) or whose worker stopped
-- (running for 10 minutes: the provider gets 100 seconds) fail, and their hold is released.
create function public.ai_expire_jobs(p_user uuid) returns void
language sql
security definer
set search_path = ''
as $$
  with gone as (
    update public.ai_jobs set status = 'failed', error = 'failed'
    where user_id = p_user
      and ((status = 'queued' and created_at < now() - interval '15 minutes')
        or (status = 'running' and updated_at < now() - interval '10 minutes'))
    returning reservation
  )
  insert into public.ai_usage (user_id, kind, entry, reservation, micros)
  select p_user, 'lap', 'release', g.reservation, 0 from gone g
  where not exists (select 1 from public.ai_usage c where c.reservation = g.reservation);
$$;

-- Analyses the player may still start today (UTC). Failed ones do not count.
create function public.ai_laps_left(p_user uuid) returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.ai_expire_jobs(p_user);
  return greatest(0, 3 - (
    select count(*) from public.ai_jobs
    where user_id = p_user and status <> 'failed' and created_at >= date_trunc('day', now(), 'UTC')
  )::integer);
end;
$$;

-- What the player has spent, plus what is held right now. A hold nobody closed within an hour
-- (a worker that died) stops counting.
create function public.ai_spent(p_user uuid) returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(u.micros), 0)::bigint from public.ai_usage u
  where u.user_id = p_user
    and (u.entry = 'settle'
      or (u.entry = 'reserve' and u.created_at > now() - interval '1 hour'
        and not exists (select 1 from public.ai_usage c where c.reservation = u.id)));
$$;

-- Holds p_micros for one chat message or one analysis, if the limits allow it. Checks, in order:
-- the daily analyses (lap) or the messages of the last hour (chat), then the total spending cap.
-- Returns {"error": "daily" | "hourly" | "spent"}, or {"reservation": id} for a chat, or
-- {"reservation": id, "job": uuid, "left": n} for a lap, whose job it opens as queued.
create function public.ai_reserve(p_user uuid, p_kind text, p_micros bigint, p_seconds real default null) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_left integer;
  v_reservation bigint;
  v_job uuid;
begin
  if p_user is null or p_kind not in ('chat', 'lap') or p_micros is null or p_micros < 0 then
    raise exception 'ai_reserve: bad arguments';
  end if;
  if p_kind = 'lap' and (p_seconds is null or p_seconds <= 0 or p_seconds > 90) then
    raise exception 'ai_reserve: bad seconds';
  end if;
  -- One request of this player at a time from here to the end of the transaction.
  perform pg_advisory_xact_lock(hashtextextended('ai_reserve:' || p_user::text, 0));

  if p_kind = 'lap' then
    v_left := public.ai_laps_left(p_user);
    if v_left <= 0 then
      return jsonb_build_object('error', 'daily');
    end if;
  elsif (select count(*) from public.ai_usage
         where user_id = p_user and kind = 'chat' and entry = 'reserve' and created_at > now() - interval '1 hour') >= 30 then
    return jsonb_build_object('error', 'hourly');
  end if;

  if public.ai_spent(p_user) + p_micros > 1000000 then
    return jsonb_build_object('error', 'spent');
  end if;

  insert into public.ai_usage (user_id, kind, entry, micros) values (p_user, p_kind, 'reserve', p_micros)
  returning id into v_reservation;
  if p_kind = 'chat' then
    return jsonb_build_object('reservation', v_reservation);
  end if;
  insert into public.ai_jobs (user_id, seconds, reservation) values (p_user, p_seconds, v_reservation)
  returning id into v_job;
  return jsonb_build_object('reservation', v_reservation, 'job', v_job, 'left', v_left - 1);
end;
$$;

comment on function public.ai_reserve(uuid, text, bigint, real) is 'Holds AI budget for one request under the per-player limits. Edge Functions only.';

-- Functions are executable by everyone by default, and Supabase grants new functions to anon
-- and authenticated. Only the Edge Functions may call these: p_user is not checked against the
-- caller's token.
revoke execute on function public.ai_expire_jobs(uuid) from public, anon, authenticated;
revoke execute on function public.ai_laps_left(uuid) from public, anon, authenticated;
revoke execute on function public.ai_spent(uuid) from public, anon, authenticated;
revoke execute on function public.ai_reserve(uuid, text, bigint, real) from public, anon, authenticated;
grant execute on function public.ai_laps_left(uuid) to service_role;
grant execute on function public.ai_reserve(uuid, text, bigint, real) to service_role;

-- The bucket. Private: no policy on storage.objects lets a client read or write it. The app
-- uploads with a signed URL from lap-analysis; 90 s of 16-bit mono sound at 24 kHz is about 4 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('coach-audio', 'coach-audio', false, 10 * 1024 * 1024, array['audio/wav'])
on conflict (id) do nothing;
