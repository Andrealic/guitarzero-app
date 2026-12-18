// The advanced AI analysis of one lap (issue #89). Three actions, all POST:
//
// - status: how many analyses the player has left today.
// - start:  checks the limits, holds the budget, opens a job (queued) and returns a signed URL to
//           upload the lap's sound to the private bucket coach-audio, at <user_id>/<job_id>.wav.
// - run:    checks the sound that arrived and the lap, marks the job running and answers 202 at
//           once; the model listens in the background (EdgeRuntime.waitUntil) and the job ends
//           done, with its result, or failed, with a code. The app reads the job (RLS, own rows).
//
// The sound is deleted as soon as the job ends, whatever happens. Deployed with
// verify_jwt = false (supabase/config.toml): the caller is checked here.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { aiAllowed, ask, FREE_UNTIL, refuse, reserve, settle, type Spent } from '../_shared/ai.ts';
import { AUDIO_BUCKET, type AiErrorCode, base64, MAX_LAP_BYTES, MAX_LAP_SECONDS, worstMicros } from '../_shared/aiRules.ts';
import { type LapRequest, lapPrompt, parseReview, PROMPT_VERSION, readLapRequest, REVIEW_SCHEMA } from '../_shared/lapReview.ts';
import { AUDIO_TOKENS_PER_SECOND, LAP_MODEL } from '../_shared/models.ts';
import { admin, caller, cors, reply } from '../_shared/sharing.ts';
import { wavInfo } from '../_shared/wav.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

/** The prompt of a lap with every cue it may have, in tokens, rounded up. */
const PROMPT_TOKENS = 4000;
/** Sound files older than this are leftovers of jobs that never ran. */
const LEFTOVER_MS = 60 * 60 * 1000;
/** The header may round the length a little above what start was told. */
const SECONDS_SLACK = 2;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const audioPath = (user: string, job: string) => `${user}/${job}.wav`;

interface Job {
  id: string;
  seconds: number;
  reservation: number;
}

/** Jobs this worker is analysing, to mark them failed if the worker stops first. */
const running = new Map<string, string>();

addEventListener('beforeunload', () => {
  if (!running.size) return;
  // Best effort: the worker may stop before this reaches the database. ai_laps_left
  // fails jobs left running for too long anyway.
  const db = admin();
  const ids = [...running.keys()];
  db.from('ai_jobs').update({ status: 'failed', error: 'failed' }).in('id', ids).eq('status', 'running').then(() => undefined, () => undefined);
  db.storage.from(AUDIO_BUCKET).remove([...running.entries()].map(([job, user]) => audioPath(user, job))).then(() => undefined, () => undefined);
});

async function lapsLeft(db: SupabaseClient, user: string): Promise<number | null> {
  const { data, error } = await db.rpc('ai_laps_left', { p_user: user });
  return error || typeof data !== 'number' ? null : data;
}

/** Removes the player's sound files older than an hour: uploads whose job never ran. */
async function removeLeftovers(db: SupabaseClient, user: string): Promise<void> {
  const bucket = db.storage.from(AUDIO_BUCKET);
  const { data } = await bucket.list(user, { limit: 100 });
  const old = (data ?? []).filter((f) => f.created_at && Date.now() - Date.parse(f.created_at) > LEFTOVER_MS).map((f) => `${user}/${f.name}`);
  if (old.length) await bucket.remove(old);
}

/** Ends a job that did not reach the model: failed, budget released, sound deleted. */
async function abandon(db: SupabaseClient, user: string, job: Job, code: AiErrorCode): Promise<void> {
  await db.from('ai_jobs').update({ status: 'failed', error: code }).eq('id', job.id);
  await settle(db, user, 'lap', job.reservation, []);
  await db.storage.from(AUDIO_BUCKET).remove([audioPath(user, job.id)]);
}

async function start(db: SupabaseClient, user: string, body: Record<string, unknown>): Promise<Response> {
  const blocked = await aiAllowed(db, user);
  if (blocked) return refuse(blocked);
  const seconds = body.seconds;
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 1 || seconds > MAX_LAP_SECONDS) return refuse('invalid');
  await removeLeftovers(db, user);

  const worst = worstMicros(LAP_MODEL.price, Math.ceil(seconds + SECONDS_SLACK) * AUDIO_TOKENS_PER_SECOND + PROMPT_TOKENS, LAP_MODEL.maxOutput);
  const held = await reserve(db, user, 'lap', worst, seconds);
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
  if (!claimed) return refuse('invalid');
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

  running.set(job.id, user);
  EdgeRuntime.waitUntil(analyse(db, user, job, lap, sound, info.seconds));
  return reply(202, { jobId: job.id });
}

/** Sends the lap to the model and writes the outcome on the job. Runs after the answer to the app. */
async function analyse(db: SupabaseClient, user: string, job: Job, lap: LapRequest, sound: Uint8Array, seconds: number): Promise<void> {
  const spent: Spent[] = [];
  const end = (fields: Record<string, unknown>) => db.from('ai_jobs').update(fields).eq('id', job.id).eq('status', 'running');
  try {
    const answer = await ask(LAP_MODEL, {
      input: [{ role: 'user', content: [{ type: 'input_text', text: lapPrompt(lap, seconds) }, { type: 'input_audio', audio_url: `data:audio/wav;base64,${base64(sound)}` }] }],
      schema: { name: 'lap_review', schema: REVIEW_SCHEMA },
    });
    if (answer.usage) spent.push({ model: LAP_MODEL, usage: answer.usage });
    if ('error' in answer) {
      await end({ status: 'failed', error: answer.error });
      return;
    }
    let result;
    try {
      result = parseReview(JSON.parse(answer.text), lap.startBar, lap.endBar);
    } catch (e) {
      console.error('lap-analysis answer', String(e));
      await end({ status: 'failed', error: 'failed' });
      return;
    }
    await end({ status: 'done', result, error: null, model: LAP_MODEL.id, prompt_version: PROMPT_VERSION });
  } catch (e) {
    console.error('lap-analysis', String(e));
    await end({ status: 'failed', error: 'failed' });
  } finally {
    running.delete(job.id);
    await settle(db, user, 'lap', job.reservation, spent);
    await db.storage.from(AUDIO_BUCKET).remove([audioPath(user, job.id)]);
  }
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
      await removeLeftovers(db, user);
      const left = await lapsLeft(db, user);
      return left === null ? refuse('failed') : reply(200, { left, freeUntil: FREE_UNTIL });
    }
    case 'start':
      return await start(db, user, body);
    case 'run':
      return await run(db, user, body);
    default:
      return refuse('invalid');
  }
});
