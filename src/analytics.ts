import posthog, { type Properties } from 'posthog-js';

const token = import.meta.env.VITE_PUBLIC_POSTHOG_PROJECT_TOKEN as string | undefined;
const host = import.meta.env.VITE_PUBLIC_POSTHOG_HOST as string | undefined;

/**
 * Starts PostHog once, in the browser. Without the settings the app works as
 * before and sends nothing; in development it says so loudly.
 */
export function startAnalytics(): void {
  if (!token || !host) {
    if (import.meta.env.DEV) {
      const name = token ? 'VITE_PUBLIC_POSTHOG_HOST' : 'VITE_PUBLIC_POSTHOG_PROJECT_TOKEN';
      throw new Error(`${name} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${name} is configured`);
    }
    return;
  }
  posthog.init(token, {
    api_host: host,
    defaults: '2026-08-30',
    // Uncaught errors and unhandled promise rejections (window.onerror / onunhandledrejection) become $exception events.
    capture_exceptions: true,
    // Structured logs: only what is sent through `log` below. `captureConsoleLogs` stays off, so the app's own console output is not exported.
    logs: {
      serviceName: 'guitarzero-web',
      environment: import.meta.env.MODE,
    },
  });
}

type LogAttributes = Record<string, string | number | boolean | null | undefined>;

/**
 * The one logger for PostHog Logs. Lines sent here are purpose-written and carry no
 * user data, only ids and counts. Does nothing when PostHog did not start.
 */
export const log = {
  info(body: string, attributes?: LogAttributes): void {
    if (posthog.__loaded) posthog.logger.info(body, attributes);
  },
  warn(body: string, attributes?: LogAttributes): void {
    if (posthog.__loaded) posthog.logger.warn(body, attributes);
  },
};

/** Sends an event. Does nothing when PostHog did not start, so a build without settings stays quiet. */
export function capture(event: string, properties?: Properties): void {
  if (posthog.__loaded) posthog.capture(event, properties);
}

/** The one PostHog client. Import it where an event is captured; `startAnalytics` runs first, in `main.tsx`. */
export { posthog };
