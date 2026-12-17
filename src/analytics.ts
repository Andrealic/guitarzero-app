/**
 * Anonymous usage statistics with PostHog, on its EU cloud (issue #69).
 * Only on guitarzero.app, never from a copy running elsewhere or from localhost.
 * Nothing is saved in the browser: no cookie, no local storage, so a returning
 * player counts as new. No session replay, no autocapture, no person profiles,
 * and no link to the account. public/privacy.html says the same: change both.
 */
import type { PostHog } from 'posthog-js';

// The project key is public by design: it can only send events, not read them.
const KEY = 'phc_sdZFZkZNGcCQe6AGfDQNJkE8nxyMGWt2RW37sPwp5KGP';
const HOST = 'https://eu.i.posthog.com';
const LIVE = typeof window !== 'undefined' && window.location.hostname === 'guitarzero.app';

let posthog: PostHog | null = null;

/** One page view per screen: the screen is the part of the address after #. */
const pageView = () => posthog?.capture('$pageview');

/** Loads PostHog after the app, in its own file, so the first screen is not slower. */
export async function startAnalytics() {
  if (!LIVE) return;
  const { default: client } = await import('posthog-js');
  client.init(KEY, {
    api_host: HOST,
    persistence: 'memory',
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    disable_session_recording: true,
    disable_surveys: true,
    person_profiles: 'identified_only',
    respect_dnt: true,
  });
  posthog = client;
  pageView();
  window.addEventListener('hashchange', pageView);
}

/** What a practice session sends when it ends. Numbers and ids only, never sound or text. */
export interface SessionStats {
  pieceId: string;
  stepId: string;
  listen: boolean;
  seconds: number;
  laps: number;
  clean: number;
  bestTempo: number;
}

export function trackSession(stats: SessionStats) {
  posthog?.capture('practice_session_finished', { ...stats });
}
