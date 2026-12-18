import { FunctionsHttpError } from '@supabase/supabase-js';
import type { AiReview, LapRequest } from '@/practice/lapRequest';
import { getState } from '@/state/store';
import { policyAccepted } from '@/state/policy';
import { acceptCoachPolicy } from './coach';
import { supabase } from './supabase';

/**
 * The advanced analysis of a lap, run by the `lap-analysis` Edge Function: the
 * browser never talks to the AI provider. The sound goes to the private bucket
 * `coach-audio` through a signed URL; the server deletes it after the analysis.
 */

/** Why the server refused or failed. Same codes as the Edge Functions (supabase/functions/_shared). */
export type { Code } from './coach';
import type { Code } from './coach';
const CODES: readonly Code[] = ['signin', 'consent', 'ended', 'spent', 'daily', 'hourly', 'invalid', 'busy', 'failed'];
const isCode = (v: unknown): v is Code => CODES.includes(v as Code);

export class AnalysisError extends Error {
  /** `jobId`: the job is still running on the server; wait for it again with `waitForAnalysis` instead of starting another. */
  constructor(readonly code: Code, readonly jobId?: string) {
    super(`Lap analysis: ${code}`);
  }
}

const FUNCTION = 'lap-analysis';
const BUCKET = 'coach-audio';
const POLL_MS = 2000;
const POLL_FOR_MS = 3 * 60 * 1000;

/** Calls the Edge Function and turns any refusal into an `AnalysisError`. */
async function call<T>(body: object): Promise<T> {
  if (!supabase) throw new AnalysisError('signin');
  const { data, error } = await supabase.functions.invoke<T>(FUNCTION, { body });
  if (!error && data) return data;
  if (!error) throw new AnalysisError('failed');
  if (error instanceof FunctionsHttpError) {
    const answer: unknown = await (error.context as Response).json().catch(() => null);
    const code = (answer as { error?: unknown } | null)?.error;
    throw new AnalysisError(isCode(code) ? code : 'failed');
  }
  // The network or the relay, not the function: try again later, as in the chat.
  console.warn('The lap analysis could not be reached', error);
  throw new AnalysisError('busy');
}

/** Analyses the player has left today. */
export async function analysisStatus(): Promise<number> {
  const { left } = await call<{ left: number; freeUntil: string }>({ action: 'status' });
  return left;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends one lap and waits for its analysis: start (reserves one of today's
 * analyses), upload, run, then reads the job until it is done. Throws `AnalysisError`.
 */
export async function analyseLap(request: LapRequest, wav: Uint8Array, seconds: number): Promise<AiReview> {
  if (!supabase) throw new AnalysisError('signin');
  // The server checks the consent in the account: make sure the one given in this browser has reached it.
  if (policyAccepted(getState().policyAccepted)) await acceptCoachPolicy();
  const start = await call<{ jobId: string; path: string; token: string; left: number }>({ action: 'start', seconds: Math.max(1, Math.ceil(seconds)) });
  const blob = new Blob([wav as BlobPart], { type: 'audio/wav' });
  const { error: uploadError } = await supabase.storage.from(BUCKET).uploadToSignedUrl(start.path, start.token, blob, { contentType: 'audio/wav', upsert: true });
  if (uploadError) {
    console.warn('The lap sound could not be uploaded', uploadError);
    // The job would count toward today's analyses until it expires.
    await call({ action: 'cancel', jobId: start.jobId }).catch((e: unknown) => console.warn('Could not cancel the lap analysis', e));
    throw new AnalysisError('failed');
  }
  await call<{ jobId: string }>({ action: 'run', jobId: start.jobId, lap: request });
  return waitForAnalysis(start.jobId);
}

/**
 * Reads a job until it is done. After POLL_FOR_MS it throws 'busy' with the job's id: the job
 * still runs and counts toward today's analyses, so a second try waits for the same job.
 */
export async function waitForAnalysis(jobId: string): Promise<AiReview> {
  if (!supabase) throw new AnalysisError('signin');
  const until = Date.now() + POLL_FOR_MS;
  while (Date.now() < until) {
    await wait(POLL_MS);
    const { data, error } = await supabase.from('ai_jobs').select('status,result,error').eq('id', jobId).maybeSingle<{ status: string; result: AiReview | null; error: string | null }>();
    if (error) {
      console.warn('Could not read the lap analysis', error);
      continue;
    }
    if (data?.status === 'done' && data.result) return data.result;
    if (data?.status === 'failed') throw new AnalysisError(isCode(data.error) ? data.error : 'failed');
  }
  throw new AnalysisError('busy', jobId);
}
