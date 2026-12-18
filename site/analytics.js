// Anonymous visit counts for the landing page with PostHog, EU cloud (issue #69).
// Same rules as src/analytics.ts: only on guitarzero.app, no cookie or local storage,
// no session replay. Clicks are counted on links only. ph.js is PostHog's library,
// copied from node_modules by scripts/site.mjs, so nothing loads from other sites.
if (window.location.hostname === 'guitarzero.app' && window.posthog) {
  window.posthog.init('phc_sdZFZkZNGcCQe6AGfDQNJkE8nxyMGWt2RW37sPwp5KGP', {
    api_host: 'https://eu.i.posthog.com',
    persistence: 'memory',
    autocapture: { dom_event_allowlist: ['click'], element_allowlist: ['a'] },
    capture_pageview: true,
    capture_pageleave: false,
    disable_session_recording: true,
    disable_surveys: true,
    person_profiles: 'identified_only',
    respect_dnt: true,
  });
}
