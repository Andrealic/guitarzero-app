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

/** The provider gets this long to answer. */
const TIMEOUT_MS = 100_000;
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

/** One call to a model, for the ledger. */
export interface Spent {
  model: Model;
  usage: Usage;
}

/**
 * Closes a reservation: one `settle` row per call that has a usage, with
 * what it cost, or one `release` row when nothing was spent. Rows are only
 * ever added (public.ai_usage is a ledger).
 */
export async function settle(db: SupabaseClient, user: string, kind: 'chat' | 'lap', reservation: number, spent: Spent[]): Promise<void> {
  const rows = spent.length
    ? spent.map((s) => ({
        user_id: user, kind, entry: 'settle', reservation, model: s.model.id, micros: costMicros(s.model.price, s.usage),
        input_tokens: s.usage.input_tokens, cached_tokens: s.usage.input_tokens_details?.cached_tokens ?? 0, output_tokens: s.usage.output_tokens,
      }))
    : [{ user_id: user, kind, entry: 'release', reservation, micros: 0 }];
  const { error } = await db.from('ai_usage').insert(rows);
  if (error) console.error('ai_usage', error.message);
}

export type Answer = { text: string; usage: Usage | null } | { error: 'busy' | 'failed'; usage: Usage | null };

/**
 * One call to the Responses API, with structured output when a schema is
 * given. Nothing is stored at the provider (`store: false`).
 */
export async function ask(model: Model, request: { instructions?: string; input: unknown; schema?: { name: string; schema: object } }): Promise<Answer> {
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) {
    console.error('OPENAI_API_KEY is not set');
    return { error: 'failed', usage: null };
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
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
    const out = outputText(body);
    if ('problem' in out) {
      console.error('provider answer', out.problem, (body as { status?: string } | null)?.status);
      return { error: 'failed', usage };
    }
    return { text: out.text, usage };
  } catch (e) {
    console.error('provider call', String(e));
    return { error: abort.signal.aborted ? 'busy' : 'failed', usage: null };
  } finally {
    clearTimeout(timer);
  }
}
