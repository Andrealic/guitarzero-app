-- The AI ledger closes every hold once, and never for less than it may have cost (issue #89).
--
-- - ai_close: the one way to close a hold. The first close wins; any later one does nothing, so
--   a worker that ends a job after it was expired, or after its own beforeunload, adds nothing.
--   A call whose cost is unknown (it timed out, or the worker stopped while it ran) is settled
--   at the most it could cost: the held amount.
-- - ai_expire_jobs: a job still queued after 15 minutes never reached the model, and its hold is
--   released; a job still running after 10 minutes may have, and its hold is settled in full.
-- - ai_spent: a hold nobody closed counts in full, however old. It no longer stops counting
--   after an hour.
-- - ai_reserve: expires the player's stale jobs before it counts, for chat messages too.
-- - ai_audio_leftovers: the sound files in coach-audio older than an hour, of any player, for
--   lap-analysis to delete. A file that old belongs to no job that can still run.

-- Closes the hold p_reservation. p_rows: one object per call made, with model, micros,
-- input_tokens, cached_tokens and output_tokens; an empty array releases the hold (nothing was
-- spent); null settles it in full. Returns false when the hold was already closed.
create function public.ai_close(p_reservation bigint, p_rows jsonb) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hold public.ai_usage;
begin
  select * into v_hold from public.ai_usage where id = p_reservation and entry = 'reserve';
  if not found then
    raise exception 'ai_close: no such hold';
  end if;
  if p_rows is not null and jsonb_typeof(p_rows) <> 'array' then
    raise exception 'ai_close: bad rows';
  end if;
  -- The same lock as ai_reserve: a hold cannot close while the player's next request counts.
  perform pg_advisory_xact_lock(hashtextextended('ai_reserve:' || v_hold.user_id::text, 0));
  if exists (select 1 from public.ai_usage where reservation = p_reservation) then
    return false;
  end if;

  if p_rows is null then
    insert into public.ai_usage (user_id, kind, entry, reservation, micros)
    values (v_hold.user_id, v_hold.kind, 'settle', p_reservation, v_hold.micros);
  elsif jsonb_array_length(p_rows) = 0 then
    insert into public.ai_usage (user_id, kind, entry, reservation, micros)
    values (v_hold.user_id, v_hold.kind, 'release', p_reservation, 0);
  else
    insert into public.ai_usage (user_id, kind, entry, reservation, model, micros, input_tokens, cached_tokens, output_tokens)
    select v_hold.user_id, v_hold.kind, 'settle', p_reservation, r.model, r.micros, coalesce(r.input_tokens, 0), coalesce(r.cached_tokens, 0), coalesce(r.output_tokens, 0)
    from jsonb_to_recordset(p_rows) as r (model text, micros bigint, input_tokens integer, cached_tokens integer, output_tokens integer);
  end if;
  return true;
end;
$$;

comment on function public.ai_close(bigint, jsonb) is 'Closes an AI hold once: settle with the real costs, release, or settle in full when the cost is unknown. Edge Functions only.';

create or replace function public.ai_expire_jobs(p_user uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job record;
begin
  perform pg_advisory_xact_lock(hashtextextended('ai_reserve:' || p_user::text, 0));
  for v_job in
    select id, status, reservation from public.ai_jobs
    where user_id = p_user
      and ((status = 'queued' and created_at < now() - interval '15 minutes')
        or (status = 'running' and updated_at < now() - interval '10 minutes'))
    for update
  loop
    update public.ai_jobs set status = 'failed', error = 'failed' where id = v_job.id;
    -- Queued: the model never heard it. Running: it may have, and its cost is unknown.
    perform public.ai_close(v_job.reservation, case when v_job.status = 'queued' then '[]'::jsonb end);
  end loop;
end;
$$;

create or replace function public.ai_spent(p_user uuid) returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(u.micros), 0)::bigint from public.ai_usage u
  where u.user_id = p_user
    and (u.entry = 'settle'
      or (u.entry = 'reserve' and not exists (select 1 from public.ai_usage c where c.reservation = u.id)));
$$;

create or replace function public.ai_reserve(p_user uuid, p_kind text, p_micros bigint, p_seconds real default null) returns jsonb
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
  -- Stale jobs close their holds before anything is counted.
  perform public.ai_expire_jobs(p_user);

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

-- Paths of sound files in coach-audio older than an hour, of every player, at most 1000 at a time.
create function public.ai_audio_leftovers() returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'coach-audio' and o.created_at < now() - interval '1 hour'
  order by o.created_at
  limit 1000;
$$;

comment on function public.ai_audio_leftovers() is 'Sound files of lap analyses older than an hour, for lap-analysis to delete through the Storage API.';

revoke execute on function public.ai_close(bigint, jsonb) from public, anon, authenticated;
revoke execute on function public.ai_audio_leftovers() from public, anon, authenticated;
revoke execute on function public.ai_expire_jobs(uuid) from public, anon, authenticated;
revoke execute on function public.ai_spent(uuid) from public, anon, authenticated;
revoke execute on function public.ai_reserve(uuid, text, bigint, real) from public, anon, authenticated;
grant execute on function public.ai_close(bigint, jsonb) to service_role;
grant execute on function public.ai_audio_leftovers() to service_role;
grant execute on function public.ai_reserve(uuid, text, bigint, real) to service_role;
