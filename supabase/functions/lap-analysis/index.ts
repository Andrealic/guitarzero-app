// The advanced AI analysis of one lap (issue #89). Four actions, all POST:
//
// - status: how many analyses the player has left today.
// - start:  checks the limits, holds the budget, opens a job (queued) and returns a signed URL to
//           upload the lap's sound to the private bucket coach-audio, at <user_id>/<job_id>.wav.
// - run:    checks the sound that arrived and the lap, marks the job running and answers 202 at
//           once; the model listens in the background (EdgeRuntime.waitUntil) and the job ends
//           done, with its result, or failed, with a code. The app reads the job (RLS, own rows).
// - cancel: the app could not upload the sound. The queued job fails, its hold is released and
//           it stops counting toward today's analyses.
//
// The sound is deleted as soon as the job ends, whatever happens, and when run finds the job no
// longer queued. Any sound file older than an hour, of any player (an upload whose job never ran,
// a second upload with the same signed URL, the file of a deleted account), is deleted by a sweep
// that runs on every start and at most every 10 minutes on the other actions.
// Deployed with verify_jwt = false (supabase/config.toml): the caller is checked here.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { aiAllowed, ask, FREE_UNTIL, refuse, reserve, settle, type Spent, spentOn } from '../_shared/ai.ts';
import { AUDIO_BUCKET, type AiErrorCode, base64, MAX_LAP_BYTES, MAX_LAP_SECONDS, worstMicros } from '../_shared/aiRules.ts';
import { type LapRequest, lapPrompt, parseReview, PROMPT_VERSION, readLapRequest, REVIEW_SCHEMA } from '../_shared/lapReview.ts';
import { AUDIO_TOKENS_PER_SECOND, LAP_MODEL } from '../_shared/models.ts';
import { admin, caller, cors, reply } from '../_shared/sharing.ts';
import { wavInfo } from '../_shared/wav.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

/** The prompt of a lap with every cue it may have, in tokens, rounded up. */
const PROMPT_TOKENS = 4000;
/** The sweep of leftover sound files runs at most this often in a worker, except on start. */
const SWEEP_EVERY_MS = 10 * 60 * 1000;
/** The header may round the length a little above what start was told. */
const SECONDS_SLACK = 2;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const audioPath = (user: string, job: string) => `${user}/${job}.wav`;

interface Job {
  id: string;
  seconds: number;
  reservation: number;
}

/** The most an analysis of `seconds` may cost: what start holds. */
const lapWorst = (seconds: number) => worstMicros(LAP_MODEL.price, Math.ceil(seconds + SECONDS_SLACK) * AUDIO_TOKENS_PER_SECOND + PROMPT_TOKENS, LAP_MODEL.maxOutput);

/** Jobs this worker is analysing, to mark them failed if the worker stops first. */
const running = new Map<string, { user: string; reservation: number }>();

addEventListener('beforeunload', () => {
  if (!running.size) return;
  // Best effort: the worker may stop before this reaches the database. ai_expire_jobs
  // fails jobs left running for too long anyway, and settles them the same way.
  const db = admin();
  const jobs = [...running.entries()];
  const ignore = () => undefined;
  db.from('ai_jobs').update({ status: 'failed', error: 'failed' }).in('id', jobs.map(([id]) => id)).eq('status', 'running').then(ignore, ignore);
  // The model may have heard the lap: its cost is unknown, so the whole hold is spent.
  for (const [, job] of jobs) settle(db, job.reservation, 'worst').then(ignore, ignore);
  db.storage.from(AUDIO_BUCKET).remove(jobs.map(([id, job]) => audioPath(job.user, id))).then(ignore, ignore);
});

async function lapsLeft(db: SupabaseClient, user: string): Promise<number | null> {
  const { data, error } = await db.rpc('ai_laps_left', { p_user: user });
  return error || typeof data !== 'number' ? null : data;
}

let lastSweep = 0;

/**
 * Deletes the sound files in coach-audio older than an hour, of every player
 * (public.ai_audio_leftovers): no job that can still run is that old.
 */
async function sweep(db: SupabaseClient, now = false): Promise<void> {
  if (!now && Date.now() - lastSweep < SWEEP_EVERY_MS) return;
  lastSweep = Date.now();
  const { data, error } = await db.rpc('ai_audio_leftovers');
  if (error) {
    console.error('ai_audio_leftovers', error.message);
    return;
  }
  const paths = ((data ?? []) as unknown[]).filter((p): p is string => typeof p === 'string');
  if (!paths.length) return;
  const { error: removed } = await db.storage.from(AUDIO_BUCKET).remove(paths);
  if (removed) console.error('coach-audio sweep', removed.message);
}

/** Ends a job that did not reach the model: failed, budget released, sound deleted. */
async function abandon(db: SupabaseClient, user: string, job: Job, code: AiErrorCode): Promise<void> {
  const { error } = await db.from('ai_jobs').update({ status: 'failed', error: code }).eq('id', job.id);
  if (error) console.error('ai_jobs', error.message);
  await settle(db, job.reservation, []);
  await db.storage.from(AUDIO_BUCKET).remove([audioPath(user, job.id)]);
}

async function start(db: SupabaseClient, user: string, body: Record<string, unknown>): Promise<Response> {
  const blocked = await aiAllowed(db, user);
  if (blocked) return refuse(blocked);
  const seconds = body.seconds;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 1 || seconds > MAX_LAP_SECONDS) return refuse('invalid');
  await sweep(db, true);

  const held = await reserve(db, user, 'lap', lapWorst(seconds), seconds);
  if (typeof held === 'string') return refuse(held);
  if (!held.job) return refuse('failed');
  const job: Job = { id: held.job, seconds, reservation: held.reservation };

  const path = audioPath(user, job.id);
  const { data, error } = await db.storage.from(AUDIO_BUCKET).createSignedUploadUrl(path, { upsert: true });
  if (error || !data) {
    await abandon(db, user, job, 'failed');
    return refuse('failed');
  }
  return reply(200, { jobId: job.id, path, token: data.token, left: held.left ?? 0 });
}

async function run(db: SupabaseClient, user: string, body: Record<string, unknown>): Promise<Response> {
  const jobId = body.jobId;
  if (typeof jobId !== 'string' || !UUID.test(jobId)) return refuse('invalid');
  // Only a queued job of this player, and only once.
  const { data: claimed, error } = await db.from('ai_jobs').update({ status: 'running' }).eq('id', jobId).eq('user_id', user).eq('status', 'queued').select('id, seconds, reservation').maybeSingle();
  if (error) return refuse('failed');
  if (!claimed) {
    // Running, ended or not this player's: whatever was uploaded at this path goes. A running job holds its sound in memory.
    await db.storage.from(AUDIO_BUCKET).remove([audioPath(user, jobId)]);
    return refuse('invalid');
  }
  const job: Job = { id: claimed.id, seconds: Number(claimed.seconds), reservation: Number(claimed.reservation) };

  const lap = readLapRequest(body.lap);
  if (!lap) {
    await abandon(db, user, job, 'invalid');
    return refuse('invalid');
  }
  const path = audioPath(user, job.id);
  const { data: blob } = await db.storage.from(AUDIO_BUCKET).download(path);
  if (!blob || blob.size > MAX_LAP_BYTES) {
    await abandon(db, user, job, 'invalid');
    return refuse('invalid');
  }
  const sound = new Uint8Array(await blob.arrayBuffer());
  const info = wavInfo(sound);
  if (!info || info.seconds < 0.5 || info.seconds > Math.min(job.seconds, MAX_LAP_SECONDS) + SECONDS_SLACK) {
    await abandon(db, user, job, 'invalid');
    return refuse('invalid');
  }

  running.set(job.id, { user, reservation: job.reservation });
  EdgeRuntime.waitUntil(analyse(db, user, job, lap, sound, info.seconds));
  return reply(202, { jobId: job.id });
}

/** The app could not upload the sound: its queued job fails, and its hold is released. */
async function cancel(db: SupabaseClient, user: string, body: Record<string, unknown>): Promise<Response> {
  const jobId = body.jobId;
  if (typeof jobId !== 'string' || !UUID.test(jobId)) return refuse('invalid');
  const { data, error } = await db.from('ai_jobs').update({ status: 'failed', error: 'failed' }).eq('id', jobId).eq('user_id', user).eq('status', 'queued').select('reservation').maybeSingle();
  if (error) return refuse('failed');
  // A part of the sound may have arrived.
  await db.storage.from(AUDIO_BUCKET).remove([audioPath(user, jobId)]);
  if (!data) return refuse('invalid');
  await settle(db, Number(data.reservation), []);
  return reply(200, { jobId });
}

/** Sends the lap to the model and writes the outcome on the job. Runs after the answer to the app. */
async function analyse(db: SupabaseClient, user: string, job: Job, lap: LapRequest, sound: Uint8Array, seconds: number): Promise<void> {
  const spent: Spent[] = [];
  let outcome: Record<string, unknown> = { status: 'failed', error: 'failed' };
  try {
    const answer = await ask(LAP_MODEL, {
      input: [{ role: 'user', content: [{ type: 'input_text', text: lapPrompt(lap, seconds) }, { type: 'input_audio', audio_url: `data:audio/wav;base64,${base64(sound)}` }] }],
      schema: { name: 'lap_review', schema: REVIEW_SCHEMA },
    });
    const cost = spentOn(LAP_MODEL, answer, lapWorst(job.seconds));
    if (cost) spent.push(cost);
    if ('error' in answer) outcome = { status: 'failed', error: answer.error };
    else outcome = { status: 'done', result: parseReview(JSON.parse(answer.text), lap.startBar, lap.endBar), error: null, model: LAP_MODEL.id, prompt_version: PROMPT_VERSION };
  } catch (e) {
    console.error('lap-analysis', String(e));
  } finally {
    // A result the table refuses (too large, for one) leaves the job failed, not running.
    if (!(await end(db, job, outcome)) && outcome.status === 'done') await end(db, job, { status: 'failed', error: 'failed' });
    running.delete(job.id);
    await settle(db, job.reservation, spent);
    await db.storage.from(AUDIO_BUCKET).remove([audioPath(user, job.id)]);
  }
}

/** Writes the outcome on a running job. False when the database refused it. */
async function end(db: SupabaseClient, job: Job, fields: Record<string, unknown>): Promise<boolean> {
  const { error } = await db.from('ai_jobs').update(fields).eq('id', job.id).eq('status', 'running');
  if (error) console.error('ai_jobs end', error.message);
  return !error;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return refuse('invalid');
  const db = admin();
  const user = await caller(db, req);
  if (!user) return refuse('signin');

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return refuse('invalid');
  }
  if (!body || typeof body !== 'object') return refuse('invalid');
  switch (body.action) {
    case 'status': {
      await sweep(db);
      const left = await lapsLeft(db, user);
      return left === null ? refuse('failed') : reply(200, { left, freeUntil: FREE_UNTIL });
    }
    case 'start':
      return await start(db, user, body);
    case 'run':
      await sweep(db);
      return await run(db, user, body);
    case 'cancel':
      return await cancel(db, user, body);
    default:
      return refuse('invalid');
  }
});
