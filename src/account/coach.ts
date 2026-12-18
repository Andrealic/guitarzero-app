import { FunctionsHttpError } from '@supabase/supabase-js';
import { POLICY_VERSION, policyAccepted } from '@/state/policy';
import { getState, subscribe } from '@/state/store';
import { getAccount, subscribeAccount } from './auth';
import { supabase } from './supabase';

/**
 * The chat with the coach (issue #89). Every call to the AI provider goes
 * through the Edge Function `coach-chat`, which checks the account, the
 * consent, the free period and the limits. The browser never talks to the
 * provider and never sees which model answers.
 */

// Same shape as supabase/functions/_shared (agent 1). The integrator switches this to an import.

/** Why the server refused or failed. 'busy' also covers a network failure. */
export type Code = 'signin' | 'consent' | 'ended' | 'spent' | 'daily' | 'hourly' | 'invalid' | 'busy' | 'failed';

export const CODES: readonly Code[] = ['signin', 'consent', 'ended', 'spent', 'daily', 'hourly', 'invalid', 'busy', 'failed'];

/** What the coach knows about the player: built in the browser, about 4 KB at most. */
export interface CoachSummary {
  minutesToday: number;
  goalMinutes: number;
  streakDays: number;
  level: number;
  /** The last 10 sessions. */
  recent: { day: string; piece: string; step: string; minutes: number; laps: number; clean: number; bestTempo: number }[];
  /** Up to 10. */
  pieces: { piece: string; stars: number; bestTempo: number }[];
  /** Up to 8, least recognised first. */
  hardChanges: { piece: string; chord: string; seen: number; recognised: number }[];
  lastLap?: { piece: string; bars: string; tempo: number; heard?: { hits: number; total: number; missed: string[] } };
}

export interface ChatTurn {
  role: 'player' | 'coach';
  text: string;
}

export interface ChatRequest {
  language: 'en' | 'it';
  /** 1 to 1000 characters. */
  message: string;
  /** At most 10 turns, each at most 1000 characters. */
  history: ChatTurn[];
  summary: CoachSummary;
}

export type ChatResponse = { text: string } | { offTopic: true };

export type ChatAnswer = ChatResponse | { error: Code };

/** Longest message and history the server accepts. */
export const MAX_MESSAGE = 1000;
export const MAX_HISTORY = 10;

const isCode = (v: unknown): v is Code => typeof v === 'string' && (CODES as readonly string[]).includes(v);

/** The code in a refusal from an Edge Function: `{ error: Code }`. 'failed' when the body says nothing usable. */
export async function errorCode(error: unknown): Promise<Code> {
  if (!(error instanceof FunctionsHttpError)) return 'busy';
  try {
    const body = (await (error.context as Response).json()) as { error?: unknown };
    return isCode(body.error) ? body.error : 'failed';
  } catch {
    return 'failed';
  }
}

/** Sends one message to the coach. Never throws. */
export async function askCoach(request: ChatRequest): Promise<ChatAnswer> {
  if (!supabase) return { error: 'signin' };
  try {
    const { data, error } = await supabase.functions.invoke<ChatResponse>('coach-chat', { body: request });
    if (error) {
      const code = await errorCode(error);
      if (code !== 'consent') console.warn('The coach did not answer', code, error);
      return { error: code };
    }
    if (data && 'offTopic' in data && data.offTopic === true) return { offTopic: true };
    if (data && 'text' in data && typeof data.text === 'string' && data.text.trim()) return { text: data.text };
    return { error: 'failed' };
  } catch (e) {
    console.warn('Could not reach the coach', e);
    return { error: 'busy' };
  }
}

/** The account, and the version saved for it, that are already in the database. */
let saved: { user: string; version: string } | null = null;

/**
 * Records in the account that the player accepted the privacy policy in force:
 * the server checks it before any call to the AI provider. Does nothing without an account.
 */
export function acceptCoachPolicy(): Promise<boolean> {
  const account = getAccount();
  if (!supabase || account.status !== 'in') return Promise.resolve(false);
  if (saved?.user === account.id && saved.version === POLICY_VERSION) return Promise.resolve(true);
  // One request at a time: the store changes often while it runs.
  if (!saving || saving.user !== account.id) {
    const user = account.id;
    const db = supabase;
    saving = {
      user,
      done: (async () => {
        const { error } = await db.from('coach_consent').upsert({ user_id: user, policy_version: POLICY_VERSION });
        saving = null;
        if (error) {
          console.warn('Could not save the consent to the coach', error);
          return false;
        }
        saved = { user, version: POLICY_VERSION };
        return true;
      })(),
    };
  }
  return saving.done;
}

let saving: { user: string; done: Promise<boolean> } | null = null;

/**
 * Follows the account: once the player is signed in and the policy in force is
 * accepted in this browser (here or in the account), the account records it too.
 */
export function startCoachConsent(): void {
  if (!supabase) return;
  // Once per account and page load. The chat tries again if the server still asks for it.
  let tried: string | null = null;
  const check = () => {
    const account = getAccount();
    if (account.status !== 'in' || tried === account.id || !policyAccepted(getState().policyAccepted)) return;
    tried = account.id;
    void acceptCoachPolicy();
  };
  subscribeAccount(check);
  subscribe(check);
}
