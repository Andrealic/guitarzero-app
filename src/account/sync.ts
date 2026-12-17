import { mergeSaved, readSaved, type Saved } from '@/state/progress';
import { actions, getState, pickSaved, subscribe } from '@/state/store';
import { getAccount, subscribeAccount } from './auth';
import { supabase } from './supabase';

/** Wait after a change before sending it, so a practice session sends once, not at every star. */
const QUIET_MS = 3000;

const text = (saved: Saved) => JSON.stringify(saved);

/** The progress as last agreed with the account, to tell a new change from one that came from there. */
let agreed: string | null = null;
let running = false;
let again = false;
let timer: number | undefined;

/**
 * Reads the account's copy, merges it with this browser's, and writes back
 * whichever side is missing something. Merging never loses progress, so a
 * failed or repeated run is harmless: the next change or focus tries again.
 */
async function sync(): Promise<void> {
  const account = getAccount();
  if (!supabase || account.status !== 'in') return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  try {
    const { data, error } = await supabase.from('progress').select('data').eq('user_id', account.id).maybeSingle<{ data: unknown }>();
    if (error) throw error;
    const local = pickSaved(getState());
    const remote = data ? readSaved(data.data) : null;
    const merged = remote ? mergeSaved(local, remote) : mergeSaved(local, local);
    if (text(merged) !== text(local)) actions.receive(merged);
    if (!remote || text(merged) !== text(remote)) {
      const { error: writeError } = await supabase.from('progress').upsert({ user_id: account.id, data: merged });
      if (writeError) throw writeError;
    }
    // Signed out or switched while this ran: the next run starts from scratch.
    if (getAccount() === account) agreed = text(merged);
  } catch (e) {
    console.warn('Could not sync progress', e);
  } finally {
    running = false;
    if (again) {
      again = false;
      void sync();
    }
  }
}

function soon() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void sync(), QUIET_MS);
}

/** Keeps the progress of a signed-in user the same in every browser. Does nothing without Supabase. */
export function startSync(): void {
  if (!supabase) return;
  let user: string | null = null;
  subscribeAccount(() => {
    const account = getAccount();
    const id = account.status === 'in' ? account.id : null;
    if (id === user) return;
    user = id;
    agreed = null;
    if (id) void sync();
  });
  subscribe(() => {
    // Only progress counts: devices, theme and language stay in this browser.
    if (getAccount().status === 'in' && text(pickSaved(getState())) !== agreed) soon();
  });
  // Progress made in another browser shows up when the user comes back here.
  window.addEventListener('focus', () => void sync());
  window.addEventListener('online', () => void sync());
}
