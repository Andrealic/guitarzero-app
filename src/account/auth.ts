import { useSyncExternalStore } from 'react';
import { capture, log, posthog } from '@/analytics';
import { settings, supabase } from './supabase';

export type Account =
  /** This build has no Supabase settings. */
  | { status: 'off' }
  | { status: 'loading' }
  /** `failed`: the user came back from a sign-in that did not work: an old email link, or a cancelled provider page. */
  | { status: 'out'; failed: boolean }
  | { status: 'in'; id: string; email: string };

/** Sign-in with another account, in the order the buttons show them. */
export const PROVIDERS = ['apple', 'google', 'github'] as const;
export type Provider = (typeof PROVIDERS)[number];

export type SendResult = 'sent' | 'invalid' | 'wait' | 'failed';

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

/** The user PostHog was last told about in this page, so a repeated session event does not identify again. */
let identifiedId: string | null = null;

/** Tells PostHog who is signed in, and forgets them on sign-out. Does nothing when PostHog did not start. */
function syncAnalytics(user: { id: string; email: string } | null) {
  if (!posthog.__loaded) return;
  if (user) {
    if (identifiedId === user.id) return;
    if (identifiedId) posthog.reset();
    posthog.identify(user.id, user.email ? { email: user.email } : undefined);
    identifiedId = user.id;
  } else if (identifiedId) {
    posthog.reset();
    identifiedId = null;
  }
}

if (supabase) {
  let first = true;
  // Called with INITIAL_SESSION once the client has read the URL and the saved session.
  // No Supabase calls in here: the client holds a lock while it runs the callback.
  supabase.auth.onAuthStateChange((_event, session) => {
    const failed = first && !session && takeLinkError();
    first = false;
    syncAnalytics(session ? { id: session.user.id, email: session.user.email ?? '' } : null);
    set(session ? { status: 'in', id: session.user.id, email: session.user.email ?? '' } : { status: 'out', failed });
  });
}

/** Where the login link brings the user back: this page, without hash or query. */
const returnAddress = () => `${window.location.origin}${window.location.pathname}`;

/** Sends a login link. The same link creates the account the first time. */
export async function sendLoginLink(email: string): Promise<SendResult> {
  if (!supabase) return 'failed';
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: returnAddress() } });
  if (!error) {
    capture('login_link_requested');
    return 'sent';
  }
  if (error.status === 429 || error.code === 'over_email_send_rate_limit') return 'wait';
  if (error.code === 'email_address_invalid' || error.code === 'validation_failed') return 'invalid';
  console.warn('Could not send the login link', error);
  log.warn('login link could not be sent', { error_code: error.code, status: error.status });
  return 'failed';
}

/**
 * The providers turned on in the Supabase dashboard. Read from the project, so
 * a button appears as soon as its provider is set up, with no new build.
 */
export async function enabledProviders(): Promise<Provider[]> {
  if (!settings) return [];
  try {
    const response = await fetch(`${settings.url}/auth/v1/settings`, { headers: { apikey: settings.key } });
    if (!response.ok) return [];
    const { external } = (await response.json()) as { external?: Partial<Record<string, boolean>> };
    return PROVIDERS.filter((p) => external?.[p] === true);
  } catch (e) {
    console.warn('Could not read the sign-in providers', e);
    return [];
  }
}

/** Leaves the app for the provider's page. It comes back to this page signed in, or with an error. */
export async function signInWith(provider: Provider): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: returnAddress() } });
  if (error) {
    console.warn(`Could not start sign-in with ${provider}`, error);
    log.warn('social sign-in could not start', { provider, error_code: error.code, status: error.status });
  } else capture('social_sign_in_started', { provider });
  return !error;
}

/** Signs out on this Mac only. Progress saved here stays. */
export async function signOut(): Promise<void> {
  if (!supabase) return;
  capture('user_signed_out');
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
    log.warn('account deletion failed', { error_code: error.code });
    return false;
  }
  capture('account_deleted');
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
