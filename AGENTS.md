# Working on Plectrum

A guitar learning app that runs in Chrome on a Mac. React, TypeScript and Vite, no server.

- Run `npm run check` before you finish. It runs the type check, the linter and the tests.
- To add or fix a song, edit only `songs/*.json`. The format is in `CUSTOMIZE.md`. Do not add lyrics or copy a published transcription.
- `src/music`, `src/listen` and `src/state/progress.ts` are plain logic. Keep React and browser APIs out of them, so they stay testable.
- `src/practice/usePractice.ts` runs a practice session. `PracticeScreen.tsx` only draws it.
- The song position lives in a `Signal`, updated every frame without a React render. Move it with `seek` and `release`, not directly.
- The guide guitar and the microphone are not on together unless the user has headphones: the app would score its own speaker.
- Anything the coach makes up must be labelled as a demo in the interface. Never show invented numbers as measurements.
- A new sign on the screen also needs an entry in `src/ui/symbols.tsx`, which feeds the legend and the Guide page.
- Interface text is in plain English, short, in sentence case.
- Camera and microphone data stay on the user's computer. Ask before adding anything that sends data out.
