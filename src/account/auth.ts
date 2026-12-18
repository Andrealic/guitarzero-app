import { useEffect, useSyncExternalStore } from 'react';
import { type Profile, profileOf } from './profile';
import { settings, supabase } from './supabase';

export type Account =
  /** This build has no Supabase settings. */
  | { status: 'off' }
  | { status: 'loading' }
  /** `failed`: the user came back from a sign-in that did not work, such as a cancelled Google page. */
  | { status: 'out'; failed: boolean }
  | ({ status: 'in'; id: string; email: string } & Profile);

let account: Account = supabase ? { status: 'loading' } : { status: 'off' };
const listeners = new Set<() => void>();

function set(next: Account) {
  account = next;
  listeners.forEach((l) => l());
}

/** A sign-in that failed comes back with an error in the query string. */
function takeLinkError(): boolean {
  const url = new URL(window.location.href);
  const failed = url.searchParams.has('error') || url.searchParams.has('error_description');
  if (failed) {
    for (const name of ['error', 'error_code', 'error_description']) url.searchParams.delete(name);
    window.history.replaceState(window.history.state, '', url.toString());
  }
  return failed;
}

if (supabase) {
  let first = true;
  // Called with INITIAL_SESSION once the client has read the URL and the saved session.
  // No Supabase calls in here: the client holds a lock while it runs the callback.
  supabase.auth.onAuthStateChange((_event, session) => {
    const failed = first && !session && takeLinkError();
    first = false;
    set(session ? { status: 'in', id: session.user.id, email: session.user.email ?? '', ...profileOf(session.user.user_metadata) } : { status: 'out', failed });
  });
}

/** Where sign-in brings the user back: this page, without hash or query. */
const returnAddress = () => `${window.location.origin}${window.location.pathname}`;

/** Google is the only way to sign in. Null until the project has answered. */
let google: boolean | null = settings ? null : false;
let askedGoogle = false;
const googleListeners = new Set<() => void>();
const subscribeGoogle = (l: () => void) => {
  googleListeners.add(l);
  return () => googleListeners.delete(l);
};

/**
 * Whether Google sign-in is turned on in the Supabase dashboard. Read from the
 * project, so the button follows the dashboard with no new build. Asked once.
 */
async function askGoogle() {
  if (askedGoogle || !settings) return;
  askedGoogle = true;
  let on = false;
  try {
    const response = await fetch(`${settings.url}/auth/v1/settings`, { headers: { apikey: settings.key } });
    if (response.ok) on = ((await response.json()) as { external?: Partial<Record<string, boolean>> }).external?.google === true;
  } catch (e) {
    console.warn('Could not read the sign-in settings', e);
  }
  google = on;
  googleListeners.forEach((l) => l());
}

/** Whether the Google button can work: null while the project has not answered yet. */
export function useGoogle(): boolean | null {
  useEffect(() => void askGoogle(), []);
  return useSyncExternalStore(subscribeGoogle, () => google);
}

/** Without a Google client id: leaves the app for Google's page, through the Supabase project. It comes back to this page signed in, or with an error. The first time it creates the account. */
export async function signInWithGoogle(): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnAddress() } });
  if (error) console.warn('Could not start sign-in with Google', error);
  return !error;
}

/**
 * Signs in with the ID token that Google's button gave this page, with no trip to another page.
 * The first time it creates the account. False when Supabase refused the token.
 */
export async function signInWithGoogleToken(token: string, nonce: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce });
  if (error) console.warn('Could not sign in with the Google token', error);
  return !error;
}

/** Signs out on this computer only. Progress saved here stays. */
export async function signOut(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) console.warn('Could not sign out', error);
}

/**
 * Deletes the signed-in account and its progress for good, then signs out here.
 * Progress saved in this browser stays. False when the account could not be deleted.
 */
export async function deleteAccount(): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('delete_account');
  if (error) {
    console.warn('Could not delete the account', error);
    return false;
  }
  // The local session goes first, so this works even though the account is already gone.
  await signOut();
  return true;
}

export const subscribeAccount = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const getAccount = () => account;

export const useAccount = (): Account => useSyncExternalStore(subscribeAccount, getAccount);
export const accountsOn = supabase !== null;
