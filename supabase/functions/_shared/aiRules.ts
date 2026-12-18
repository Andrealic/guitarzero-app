// Rules shared by the AI Edge Functions (coach-chat, lap-analysis), the app and the tests.
// Plain TypeScript, with no Deno and no browser API, so it is imported by relative path from
// everywhere. Model names and prices are in models.ts, which the app must not import.

/** What a refusal says, in the body `{ error: code }`. The app shows its own words for each. */
export type AiErrorCode = 'signin' | 'consent' | 'ended' | 'spent' | 'daily' | 'hourly' | 'invalid' | 'busy' | 'failed';

export const AI_ERROR_STATUS: Record<AiErrorCode, number> = {
  signin: 401,
  consent: 403,
  ended: 403,
  spent: 403,
  daily: 403,
  hourly: 403,
  invalid: 400,
  busy: 503,
  failed: 502,
};

/** What one player may spend on AI, in all, in millionths of a US dollar. The same number is in ai_reserve (supabase/migrations). */
export const CAP_MICROS = 1_000_000;
/** Advanced analyses a player may start in a UTC day. Failed ones do not count. Also in ai_reserve. */
export const LAPS_PER_DAY = 3;
/** Chat messages a player may send in an hour. Also in ai_reserve. */
export const CHATS_PER_HOUR = 30;
/** Longest lap the analysis accepts, in seconds. */
export const MAX_LAP_SECONDS = 90;
/** Largest sound file of a lap. The bucket coach-audio has the same limit. */
export const MAX_LAP_BYTES = 10 * 1024 * 1024;
/** Private Storage bucket for the sound of a lap waiting to be analysed. */
export const AUDIO_BUCKET = 'coach-audio';

/**
 * Whether the free launch period is over: it lasts until the end of the day
 * `freeUntil` (YYYY-MM-DD), in UTC.
 */
export const freeOver = (freeUntil: string, now = Date.now()) => now >= Date.parse(`${freeUntil}T00:00:00Z`) + 86_400_000;

/** US dollars per million tokens. */
export interface Price {
  input: number;
  cached: number;
  output: number;
}

/** The `usage` of a Responses API answer, as far as the cost needs it. */
export interface Usage {
  input_tokens: number;
  output_tokens: number;
  input_tokens_details?: { cached_tokens?: number };
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** The usage of an answer, or null if it has none. */
export function readUsage(body: unknown): Usage | null {
  const u = (body as { usage?: Record<string, unknown> } | null)?.usage;
  if (!u || typeof u !== 'object') return null;
  const cached = count((u.input_tokens_details as { cached_tokens?: unknown } | undefined)?.cached_tokens);
  return { input_tokens: count(u.input_tokens), output_tokens: count(u.output_tokens), input_tokens_details: { cached_tokens: cached } };
}

/**
 * What a call cost, in millionths of a dollar, rounded up. A price per million
 * tokens is a price in millionths of a dollar per token.
 */
export function costMicros(price: Price, usage: Usage): number {
  const cached = Math.min(usage.input_tokens, usage.input_tokens_details?.cached_tokens ?? 0);
  return Math.ceil((usage.input_tokens - cached) * price.input + cached * price.cached + usage.output_tokens * price.output);
}

/** The most a call may cost, with no cache: what the ledger holds while it runs. */
export const worstMicros = (price: Price, inputTokens: number, outputTokens: number) => Math.ceil(inputTokens * price.input + outputTokens * price.output);

/** A generous count of the tokens in a text: no tokenizer counts fewer than one per three characters for these languages. */
export const tokensOf = (text: string) => Math.ceil(text.length / 3) + 8;

/** The text of a Responses API answer, or why there is none. */
export function outputText(body: unknown): { text: string } | { problem: 'refused' | 'empty' } {
  const output = (body as { output?: { type?: string; content?: { type?: string; text?: string }[] }[] } | null)?.output;
  for (const item of output ?? []) {
    if (item?.type !== 'message') continue;
    for (const part of item.content ?? []) {
      if (part?.type === 'refusal') return { problem: 'refused' };
      if (part?.type === 'output_text' && part.text) return { text: part.text };
    }
  }
  return { problem: 'empty' };
}

/** Base64 of some bytes, in pieces, so a long sound does not overflow the call stack. */
export function base64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

/**
 * Text from the browser that goes into a prompt as data: one line, letters,
 * digits and common punctuation only, cut to `max` characters. Nothing that
 * could open a new section of the prompt.
 */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N} '’.,;:!?&()\-–/#+°♯♭]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}

/** A finite number, clamped to [min, max], or null. */
export function clampNumber(value: unknown, min: number, max: number): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : null;
}
