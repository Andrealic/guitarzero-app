# Working on GuitarZero

A guitar learning app that runs in Chrome on a computer. React, TypeScript and Vite, with no server of our own. Login and user data use Supabase, called from the browser: see `docs/adr/0001-supabase-without-own-backend.md`.

- Run `npm run check` before you finish. It runs the type check, the linter and the tests.
- The landing page is `site/index.html`, a static page whose only script counts visits (`site/analytics.js`), served at the root of the site. The app is built into `app/` next to it: see `scripts/site.mjs`.
- To add or fix a song, edit only `songs/*.json`. The format is in `CUSTOMIZE.md`. Do not add lyrics or copy a published transcription.
- `src/music`, `src/listen`, `src/data` (but `journal.ts`) and `src/state/progress.ts` are plain logic. Keep React and browser APIs out of them, so they stay testable.
- `src/practice/usePractice.ts` runs a practice session. `PracticeScreen.tsx` only draws it.
- The song position lives in a `Signal`, updated every frame without a React render. Move it with `seek` and `release`, not directly.
- The guide guitar and the microphone are not on together unless the user has headphones: the app would score its own speaker.
- Never show invented numbers as measurements. What the AI coach writes is labelled as made by an AI, and the interface never names the model or its provider (only `public/privacy.html` names the provider).
- A new sign on the screen also needs a drawing in `src/ui/symbols.tsx` and its words under `symbols` in the language files. They feed the legend and the Guide page.
- A new control on the practice screen may need a stop in the tour: add it to `STOPS` in `src/practice/PracticeTour.tsx`, put the same name in `data-tour`, and write its words under `tour`.
- The look comes from the design system in `src/design`, described in `DESIGN.md`. New styles use its role tokens (`--color-*`, `--space-*`, `--type-*`) and its components, not palette colours or hex values. A new colour needs a light and a dark value.
- CSS animations go in `src/ui/motion.css`, or `src/design/motion.css` for the components of the design system. Anything that moves from code checks `calm()` first, for people who ask for less movement. Canvases stop drawing when nothing moves.
- No words in components or in the logic. Interface text goes in `src/i18n/en.ts` and in every other language file; read it with `useText()`. Content (songs, course, exercises) keeps its text next to it as `{ en, it }`, shown with `say()`. A test fails on words written in a component.
- A sentence with a number or a name is one function in the language file. Do not join pieces of sentences.
- Text is plain and short, in sentence case. Errors about song files stay in English: they are for whoever edits the files.
- Camera data stays on the user's computer. Microphone data (records and sound) leaves it only in two ways. The coach may send what its answer needs to its AI provider, only through our Edge Functions (`coach-chat`, `lap-analysis`), for a signed-in player who accepted the privacy policy (`PolicyGate`, saved in `coach_consent`): the chat sends the message and a practice summary, the advanced analysis the sound of one lap and the chords to play. The server writes the prompts, deletes the sound when the analysis ends and counts each player's use (see `DATA.md`). The interface never names the model or the provider. Sessions and their sound are saved with us only when the player turns on "Save my sessions and their sound", one switch: see `DATA.md`. The two never depend on each other. Anonymous usage statistics go to PostHog through `src/analytics.ts` and `site/analytics.js`, as `public/privacy.html` describes: no cookies, no replay, no autocapture in the app, never sound, text or account data. Ask before adding anything else that sends data out.
- Session records are described in `DATA.md`, and their report is for developers, in English. A change to the record's meaning raises `SCHEMA_VERSION`; the record carries everything needed to judge it again.
- Supabase calls go in one module, `src/account/`. Only the anon key goes in the client, never `service_role`. Schema changes go in `supabase/migrations/`, and every user table has RLS and explicit grants. Code that needs a secret goes in an Edge Function.
