# Handoff: "Analyse with Astra" on the sound of a lap

Work in progress on branch `feat/astra-lap-analysis`, for the GPT-6.3 Astra challenge on Product Hunt (launch 18 December 2026). Plan and context: issue #65 (bring your own key), #58 (audio analysis), #59 (video). Delete this file when the work is merged.

## Goal

After a lap, the player presses **Analyse with Astra**. The sound of the lap, the chords they should have played (with fingering and the second each change should sound) and what the app's own recogniser heard go to OpenAI's Responses API with the player's own key, straight from the browser. Astra answers in a fixed JSON shape, checked by the app and listed in the lap review.

## Done (type check, lint and 153 tests pass)

- `src/listen/lapTake.ts`: `LapTake` keeps the sound of the last two laps in memory, at 16 kHz, with the song beat of every block (`secondsAt` maps a beat to seconds into the lap). Sound is silenced while the guide guitar plays through the speakers.
- `src/coach/astra/review.ts` (plain logic): `ASTRA_MODEL`, `PROMPT_VERSION`, `lapPrompt` (the text sent), `REVIEW_SCHEMA` (structured output), `parseReview` (drops anything that does not fit), `estimateCents` (rough upper cost, from OpenAI's prices).
- `src/coach/astra/client.ts`: `askAstra` calls `POST https://api.openai.com/v1/responses` with `input_text` + `input_audio` (WAV as data URL), `text.format` json_schema strict, `store: false`, reasoning effort low. Maps errors to `key | quota | busy | refused | network | failed`.
- `src/coach/astra/key.ts`: the key lives in sessionStorage, or localStorage if the player asks to remember it. Never in the app state, the account or the records.
- `src/practice/usePractice.ts`: feeds `LapTake` from the microphone frames, clears it when the loop changes, exposes `astraLap()`.
- `src/practice/AstraPanel.tsx`, shown in `ReviewPanel` (the review opens after a lap rated "retry" by default, or after every lap with coach mode "lap"): key form with consent and cost estimate, analyse, forget the key, results, errors.
- Texts under `astra` in `src/i18n/en.ts` and `it.ts`.

## Still to do, in order

1. **Tests** in `tests/`: `LapTake` (blocks, beats, lap change, silence, `secondsAt`), `lapPrompt` (bars, seconds, capo, language), `parseReview` (valid, wrong shape throws, findings outside the loop lose their bar), `outputText` and `askAstra` with a fake `fetch` (ok, 401, insufficient_quota, 429, refusal, not JSON).
2. **Privacy policy** `public/privacy.html`, both languages: a section on "Analysis with your own OpenAI key" (what is sent, only on request, straight to OpenAI under the player's own account, Plectrum receives nothing, the key stays in the browser). `POLICY_VERSION` is already `2026-12-18`, today: no need to raise it.
3. **Browser test** with a real key that has access to `gpt-6.3-astra` (`npm start`, a song, microphone on, play a lap, rate it "retry", Analyse with Astra). Check that OpenAI accepts calls from the browser (CORS) and the exact request shape: the audio part is `{ type: 'input_audio', audio_url: 'data:audio/wav;base64,…' }` per OpenAI's audio-understanding guide. If the browser is refused, the fallback is a Supabase Edge Function that forwards the player's key (ADR 0001).
4. `npm run check`, `npm run build`, open the PR with "Part of #65".

## Later (not for the launch)

- Save the result with the session record (`DATA.md`: provider, model, `PROMPT_VERSION`), never the key.
- Draw the findings on the fretboard of the review, not only as a list.
- Video of the hands with the `video_read` tool, client execution: send only frames around chord changes (#59, #65).
- A stop in the practice tour if the button moves onto the practice screen.

## Facts checked on 18 December 2026 (OpenAI docs)

- Model ID `gpt-6.3-astra`. Input: text, image, audio. Video through the `video_read` tool. Output: text only, so no audio or video generation.
- Audio: up to 20 minutes per recording, 50 MiB per inline data URL, WAV accepted, billed at 20 tokens a second. Prices per million tokens: input $8, output $40.
- Structured outputs are supported.

## Rules that apply (see AGENTS.md)

No words in components (texts go in the language files), nothing sent out without the player asking, AI results labelled as AI and never shown as measurements, `npm run check` before finishing. The user writes in Italian.
