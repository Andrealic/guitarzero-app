# 1. Use Supabase for auth and user data, without our own backend

- Status: accepted
- Date: 2026-12-17

## Context

GuitarZero is a static React, TypeScript and Vite app that runs in the browser. It has no server. Progress and settings live in the client (`src/state`).

We want login and per-user data (progress, songs, sessions) for a first public release, and we want to ship it quickly. The app is open source, so anyone who clones it should be able to run it against their own Supabase project.

The coach is a demo today (`src/coach/demoCoach.ts`). A real coach would call an LLM, and its API key cannot ship in the client.

## Decision

Use Supabase as the backend for the standard parts: Auth, Postgres behind the Data API, and Storage if needed. The browser talks to Supabase directly with the anon (publishable) key. We do not write or host a server of our own.

Supabase Data API settings:

- **Enable Data API: on.** `supabase-js` reads and writes tables through it. It can stay off while only Auth is in use.
- **Grant API access to new tables automatically: off.** Each migration grants access to its own tables explicitly, normally to `authenticated` only. No grants to `anon` unless a table must be readable without login.
- **Enable RLS on new tables automatically: on.** A table with RLS on and no policy returns nothing.

Every user table has a `user_id uuid not null references auth.users(id) on delete cascade default auth.uid()` column and a policy limiting rows to `user_id = (select auth.uid())`, for both `using` and `with check`.

Code that needs a secret or must be trusted (LLM coach, payments, quotas, webhooks, scheduled jobs) goes in Supabase Edge Functions or Supabase cron, not in the client.

Rules that come with this decision:

- Only the anon (publishable) key goes in the client. Never put the `service_role` key in a `VITE_*` variable: everything in those ends up public in the bundle.
- Keep every Supabase call in one module (`src/account/`), not spread across components.
- Version the schema with migrations in `supabase/migrations/`, not with manual changes in the dashboard.
- Keep the local storage that exists today. The app works without login, and sync is an extra on top.
- Camera and microphone data stay on the user's computer, as `AGENTS.md` requires. Only account and progress data go to Supabase.

## Consequences

Good:

- No server to write, deploy or monitor. The app stays a static build that can be hosted anywhere.
- Auth is ready-made: email, magic link, OAuth (Google, Apple), password reset and sessions.
- Access control lives in RLS policies, written once in SQL and versioned with the schema.
- Contributors can point the app at their own Supabase project without running a server.
- The free tier covers early testing.

Bad:

- Logic in the client can be bypassed. Anyone can call the Data API with the anon key. RLS keeps users inside their own rows, but quotas, paid plans and usage limits must be enforced on the server (Edge Functions).
- The schema is a public contract. Renaming a column breaks older builds still in use. If the schema changes often, expose views or RPC functions instead of raw tables.
- Moderate lock-in. Postgres and SQL are portable. Auth, RLS that depends on `auth.uid()`, and the SDK are specific to Supabase. Leaving later is possible but costs work.
- Complex logic (aggregates over many rows, scheduled jobs, webhooks such as Stripe) is awkward in SQL and RLS. Edge Functions or cron cover it.

## When to revisit

- Logic grows too heavy or too coupled for Edge Functions.
- We decide to move off Supabase.
- Costs or limits of the Supabase plan stop fitting the usage.
