// Shared by the AI Edge Functions, coach-chat and lap-analysis: the checks every request goes
// through, the ledger of what each player spends, and the call to the model provider.
// Runs on Supabase Edge Functions (Deno). The provider's key is a secret of the functions
// (OPENAI_API_KEY), never in the app.
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { AI_ERROR_STATUS, type AiErrorCode, costMicros, freeOver, outputText, readUsage, type Usage } from './aiRules.ts';
import type { Model } from './models.ts';
import { reply } from './sharing.ts';

/** Last day (UTC) of the free launch period. The app has the same date in src/coach/launch.ts. */
export const FREE_UNTIL = '2027-01-02';

/** Date of the privacy policy a player must have accepted to use the AI. The same as POLICY_VERSION in src/state/policy.ts. */
export const POLICY_VERSION = '2026-12-19';

/** The provider gets this long to answer, unless the call asks for less. */
export const TIMEOUT_MS = 100_000;
const ENDPOINT = 'https://api.openai.com/v1/responses';

export const refuse = (code: AiErrorCode) => reply(AI_ERROR_STATUS[code], { error: code });

/**
 * The checks before any AI work, in the order the app expects: consent to the
 * policy in force, then the free period. Signed in is checked before.
 * Returns the code of the first that fails, or null.
 */
export async function aiAllowed(db: SupabaseClient, user: string): Promise<AiErrorCode | null> {
  const { data, error } = await db.from('coach_consent').select('policy_version').eq('user_id', user).maybeSingle();
  if (error) return 'failed';
  if (data?.policy_version !== POLICY_VERSION) return 'consent';
  if (freeOver(FREE_UNTIL)) return 'ended';
  return null;
}

export interface Reservation {
  reservation: number;
  job?: string;
  left?: number;
}

/**
 * Holds `micros` of the player's budget for one chat message or one analysis,
 * under the daily, hourly and total limits (public.ai_reserve). For a lap it
 * also opens the job.
 */
export async function reserve(db: SupabaseClient, user: string, kind: 'chat' | 'lap', micros: number, seconds?: number): Promise<Reservation | AiErrorCode> {
  const { data, error } = await db.rpc('ai_reserve', { p_user: user, p_kind: kind, p_micros: micros, p_seconds: seconds ?? null });
  if (error || !data) return 'failed';
  const result = data as { error?: AiErrorCode; reservation?: number; job?: string; left?: number };
  if (result.error) return result.error;
  if (typeof result.reservation !== 'number') return 'failed';
  return { reservation: result.reservation, job: result.job, left: result.left };
}

/**
 * One call to a model, for the ledger: its usage, or, when the provider may
 * have charged without saying how much (a timeout, a lost connection), the
 * most it could cost.
 */
export type Spent = { model: Model; usage: Usage } | { model: Model; worst: number };

/** What a call cost the ledger, or null when nothing was charged. */
export function spentOn(model: Model, answer: Answer, worst: number): Spent | null {
  if (answer.usage) return { model, usage: answer.usage };
  return 'unknown' in answer && answer.unknown ? { model, worst } : null;
}

/**
 * Closes a reservation through public.ai_close: one `settle` row per call
 * that cost something, or a `release` when nothing was spent; `'worst'`
 * settles the whole hold. Only the first close of a hold counts, so a late
 * close after the job expired adds nothing. Rows are only ever added
 * (public.ai_usage is a ledger).
 */
export async function settle(db: SupabaseClient, reservation: number, spent: Spent[] | 'worst'): Promise<void> {
  const rows = spent === 'worst'
    ? null
    : spent.map((s) => 'usage' in s
      ? { model: s.model.id, micros: costMicros(s.model.price, s.usage), input_tokens: s.usage.input_tokens, cached_tokens: s.usage.input_tokens_details?.cached_tokens ?? 0, output_tokens: s.usage.output_tokens }
      : { model: s.model.id, micros: s.worst });
  const { error } = await db.rpc('ai_close', { p_reservation: reservation, p_rows: rows });
  if (error) console.error('ai_close', error.message);
}

/** `unknown`: the request reached the provider, or may have, and no usage came back. */
export type Answer = { text: string; usage: Usage | null; unknown?: true } | { error: 'busy' | 'failed'; usage: Usage | null; unknown?: true };

/**
 * One call to the Responses API, with structured output when a schema is
 * given. Nothing is stored at the provider (`store: false`). Aborted after
 * `timeoutMs`, TIMEOUT_MS at most.
 */
export async function ask(model: Model, request: { instructions?: string; input: unknown; schema?: { name: string; schema: object }; timeoutMs?: number }): Promise<Answer> {
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) {
    console.error('OPENAI_API_KEY is not set');
    return { error: 'failed', usage: null };
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), Math.min(TIMEOUT_MS, request.timeoutMs ?? TIMEOUT_MS));
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      signal: abort.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: model.id,
        store: false,
        reasoning: { effort: model.effort },
        max_output_tokens: model.maxOutput,
        ...(request.instructions ? { instructions: request.instructions } : {}),
        input: request.input,
        ...(request.schema ? { text: { format: { type: 'json_schema', name: request.schema.name, strict: true, schema: request.schema.schema } } } : {}),
      }),
    });
    const body: unknown = await res.json().catch(() => null);
    const usage = readUsage(body);
    if (!res.ok) {
      const message = (body as { error?: { message?: string } } | null)?.error?.message ?? '';
      console.error('provider', res.status, message.slice(0, 300));
      return { error: res.status === 429 || res.status >= 500 ? 'busy' : 'failed', usage };
    }
    // An answer that went through but says nothing of its cost is charged at the most it could be.
    const unknown = usage ? {} : { unknown: true as const };
    const out = outputText(body);
    if ('problem' in out) {
      console.error('provider answer', out.problem, (body as { status?: string } | null)?.status);
      return { error: 'failed', usage, ...unknown };
    }
    return { text: out.text, usage, ...unknown };
  } catch (e) {
    // Aborted or cut off: the provider may still have done, and charged, the work.
    console.error('provider call', String(e));
    return { error: abort.signal.aborted ? 'busy' : 'failed', usage: null, unknown: true };
  } finally {
    clearTimeout(timer);
  }
}
