import { useSyncExternalStore } from 'react';
import { markShared, readSession, readSound, unshared } from '@/data/journal';
import type { SessionRecord } from '@/data/model';
import { POLICY_VERSION } from '@/state/policy';
import { getAccount, subscribeAccount } from './auth';
import { supabase } from './supabase';

/**
 * Sharing practice sessions with the GuitarZero team, only with the player's
 * consent (issue #19, DATA.md). Off unless they turn it on. One choice
 * covers the record and its sound: the sound is what the recognition is
 * tuned on. Sessions go to the private bucket `sessions` through the
 * Edge Functions start-upload and finish-upload, which check everything: the
 * app never writes to the bucket or to the `sessions` table itself.
 */

const BUCKET = 'sessions';

export type Consent =
  /** No account, or this build has no Supabase. */
  | { status: 'off' }
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; on: boolean; since: number | null };

let consent: Consent = { status: 'off' };
const listeners = new Set<() => void>();

function set(next: Consent) {
  consent = next;
  listeners.forEach((l) => l());
}

export const getConsent = () => consent;
/** Sessions are saved with us, so their sound is kept too. */
export const savingSessions = () => consent.status === 'ready' && consent.on;
export const useConsent = (): Consent => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, () => consent);

interface ConsentRow {
  share_sessions: boolean;
  share_sound: boolean;
  granted_at: string | null;
}

const fromRow = (row: ConsentRow | null): Consent => ({
  status: 'ready',
  on: !!row?.share_sessions,
  since: row?.granted_at ? Date.parse(row.granted_at) : null,
});

async function readConsent(user: string) {
  if (!supabase) return;
  set({ status: 'loading' });
  const { data, error } = await supabase.from('data_consent').select('share_sessions, share_sound, granted_at').eq('user_id', user).maybeSingle<ConsentRow>();
  if (getAccount().status !== 'in') return;
  if (error) {
    console.warn('Could not read the sharing choice', error);
    set({ status: 'failed' });
    return;
  }
  set(fromRow(data));
  void shareNow();
}

/** Turns saving sessions, with their sound, on or off. `share_sound` follows `share_sessions`: one choice. */
export async function setConsent(on: boolean): Promise<boolean> {
  const account = getAccount();
  if (!supabase || account.status !== 'in') return false;
  const { data, error } = await supabase.from('data_consent')
    .upsert({ user_id: account.id, share_sessions: on, share_sound: on, policy_version: POLICY_VERSION })
    .select('share_sessions, share_sound, granted_at')
    .single<ConsentRow>();
  if (error) {
    console.warn('Could not save the sharing choice', error);
    return false;
  }
  set(fromRow(data));
  void shareNow();
  return true;
}

/** What start-upload needs to know before any file moves. */
const header = (r: SessionRecord, recordBytes: number, sound: { name: string; bytes: number }[]) => ({
  id: r.id, startedAt: r.startedAt, day: r.day, version: r.version, app: r.app,
  pieceId: r.piece.id, stepId: r.piece.stepId, startBar: r.loop.startBar, endBar: r.loop.endBar,
  recordBytes, sound,
});

interface Upload {
  name: string;
  path: string;
  token: string;
}

/** Sends one session. True when the account's store has settled it, either way. */
async function send(record: SessionRecord): Promise<boolean> {
  if (!supabase) return false;
  const json = new Blob([JSON.stringify(record)], { type: 'application/json' });
  const files = await readSound(record);
  // Only the first files, in order: start-upload accepts audio-000 onwards with no gap.
  const sound = files.filter((f, i) => f.name === record.sound?.chunks[i]?.name).map((f) => ({ name: f.name, bytes: f.data.size, data: f.data }));
  const { data: start, error: startError } = await supabase.functions.invoke<{ status: string; uploads: Upload[] }>('start-upload', {
    body: header(record, json.size, sound.map(({ name, bytes }) => ({ name, bytes }))),
  });
  if (startError || !start) throw startError ?? new Error('No answer from start-upload');
  if (start.status !== 'pending') return true;
  for (const upload of start.uploads) {
    const data = upload.name === 'record.json' ? json : sound.find((f) => f.name === upload.name)?.data;
    if (!data) throw new Error(`Nothing to upload for ${upload.name}`);
    const { error } = await supabase.storage.from(BUCKET).uploadToSignedUrl(upload.path, upload.token, data, { contentType: data.type, upsert: true });
    if (error) throw error;
  }
  const { data: done, error: doneError } = await supabase.functions.invoke<{ status: string; problem?: string }>('finish-upload', { body: { id: record.id } });
  if (doneError || !done) throw doneError ?? new Error('No answer from finish-upload');
  if (done.status === 'rejected') console.warn(`The session ${record.id} was not accepted: ${done.problem ?? 'no reason'}`);
  return done.status !== 'pending';
}

let running = false;
let again = false;

/**
 * Sends every session recorded since sharing was turned on and not sent yet,
 * oldest first. Stops at the first failure: the next change, focus or new
 * session tries again.
 */
export async function shareNow(): Promise<void> {
  const c = consent;
  if (c.status !== 'ready' || !c.on || c.since === null || getAccount().status !== 'in') return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    for (const summary of await unshared(c.since)) {
      const record = await readSession(summary.id);
      if (!record) continue;
      if (await send(record)) await markShared(record.id);
      if (consent !== c) break;
    }
  } catch (e) {
    console.warn('Could not share the sessions', e);
  } finally {
    running = false;
    if (again) {
      again = false;
      void shareNow();
    }
  }
}

/** Follows the account: reads its sharing choice, and sends what is waiting. Does nothing without Supabase. */
export function startSharing(): void {
  if (!supabase) return;
  let user: string | null = null;
  subscribeAccount(() => {
    const account = getAccount();
    const id = account.status === 'in' ? account.id : null;
    if (id === user) return;
    user = id;
    if (id) void readConsent(id);
    else set({ status: 'off' });
  });
  window.addEventListener('focus', () => void shareNow());
  window.addEventListener('online', () => void shareNow());
}
