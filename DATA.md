# Session data

GuitarZero can keep a detailed record of every practice session: the loop, each lap, who rated it, and what the microphone recognised, moment by moment. It is there so you can study real playing: tune the recognition, try a new matching idea on sessions you already played, or look for patterns in how you practise.

No picture is ever kept. The sound is kept only if you turn on **Keep the sound too**, and only while you play. Records stay on your computer unless you share them (see [Sharing sessions](#sharing-sessions)) or move them yourself.

## Where records go

| Copy of the app | Where each session is kept |
| --- | --- |
| Online (GitHub Pages or any static host) | In the browser, in IndexedDB. The **Download** button on the Progress page saves them all as one `.jsonl` file. |
| Your own copy, run with `npm start` | In the browser, as above, and also as `data/sessions/<day>/<id>.json` in the project folder, with the sound in `data/sessions/<day>/<id>/audio-000.wav` and so on. The folder is in `.gitignore`. |

The switch **Keep a record of each session** on the Progress page turns recording off. **Delete records** empties the browser's store; files already written to `data/` stay until you delete them.

With sound in the browser, **Download** saves a `.zip` instead: `sessions.jsonl`, and the sound as `<id>/audio-000.wav` and so on.

The browser keeps the newest 500 sessions. The newest 40 keep their frames, and the newest 10 their sound; older ones keep laps and ratings only (`src/data/retention.ts`). The copies in `data/` are never pruned.

Stars, streak and time played live elsewhere (`src/state/store.ts`, localStorage) and do not depend on these records.

## Look at your data

```sh
npm run data
```

prints a report on everything in `data/sessions`: time, laps, how often player and microphone agree, the changes recognised least, and sessions that deserve a look: a silent or distorting microphone, chords all heard a few semitones off (capo or tuning), player and microphone disagreeing, a fragile threshold. Pass files or folders to read others, such as a download:

```sh
npm run data -- ~/Downloads/guitarzero-sessions-2026-12-17.jsonl
```

`--json` prints the same report as JSON, for a dashboard or an assistant.

### Try a change to the recognition

Every record carries the cues it was scored against and the spectrum of each microphone frame, so it can be judged again by today's matcher with other thresholds:

```sh
npm run data -- --match 0.68 --clean-share 0.7
```

The replay section says how many changes are recognised now and with the new values, and which laps would get a different suggested rating. The options are `--match`, `--margin`, `--stand-out`, `--clean-share`, `--grace` and `--latency`; `--help` lists them. With no option, the replay is skipped.

The same functions are in `src/data/replay.ts` and `src/data/analyze.ts`, plain TypeScript with no browser in them, so a test or a notebook can use them too.

### Other tools

A `.jsonl` file has one session per line and loads as it is:

```python
import pandas as pd
sessions = pd.read_json('guitarzero-sessions.jsonl', lines=True)
```

```sql
-- DuckDB
SELECT piece.id, count(*), sum(seconds) FROM read_json_auto('data/sessions/*/*.json') GROUP BY 1;
```

The frames are stored as columns, so one session's frames become a table with `pd.DataFrame(record['frames'])`.

## The record

The types are in `src/data/model.ts`; this is the outline. Times inside a record are seconds from its start, except `startedAt` and `endedAt` (Unix milliseconds).

```text
schema        "plectrum.session"
version       2 (1 is still read)
id            random, also the file name
app           version of GuitarZero that recorded it
startedAt, endedAt, day, language
piece         id, stepId ("free" outside the steps), stepKind, arrangement, capo, bpm, beatsPerBar,
              targetTempo (the speed stars are counted against: always 100 since the app has a slow and a full tab)
loop          startBar, endBar, startBeat, endBeat, laps (null = until clean), ramp, coachMode.
              ramp says whether the app raised the speed by itself after clean laps. It no longer does:
              always false in new records. The speed a session started at is the tempo of its first play event
cues[]        every change of the arrangement: beat, label, notes (string and fret)
tuning        match, margin, standOut, cleanShare, grace, latency in use
audio         sampleRate, frameSize, hopSeconds; null if the microphone stayed off
seconds       seconds played, as counted for the streak: only while the microphone heard the guitar,
              with up to 4 s of silence after a note. 0 with the microphone off or in a listen step.
              Version 1 counted the time the song ran, played or not
laps[]        lap, tempo, endedAt, rating, ratedBy ("player" or "heard"),
              heard: hits, total, missed labels, recognised cue indexes
events[]      play, pause, seek, tempo, loop changes, each with its time t
frames        null, or columns of equal length, one row per microphone frame (about 11 a second):
              t, lap, tempo, beat (latency taken away), level, gate, cue (index on screen),
              similarity, match (0/1), notes (37 magnitudes, E2 to E5, or null),
              clipped (0/1, the frame hit the converter's ceiling; missing in older records)
sound         null, or where the raw sound is (missing in older records):
              format "wav", sampleRate, seconds, truncated,
              chunks[]: name (audio-000.wav, ...), seconds, bytes
              segments[]: t (seconds in the session), seconds, chunk (index), at (seconds into that file)
outcome       clean laps, best clean tempo, stars
```

### The sound

With **Keep the sound too** on, the session also keeps the raw microphone signal, while the player plays and only then (`src/data/soundTake.ts`):

- A stretch opens when a note sounds (two sounding frames in a row, as for the time counted), with half a second before it, and closes one second after the last note. Silence, pauses and the count-in are dropped.
- The metronome stays in: the player plays over it, and it is a timing reference.
- Nothing is kept while the guide guitar plays through the speakers, which is not the player. With headphones it is kept.
- WAV, mono, 16-bit, lossless, at the microphone's rate divided down to 22 050 Hz or just above (24 000 Hz from a 48 kHz microphone), by averaging neighbours as the analyser does. About 2.9 MB a minute.
- Files of five minutes at most, at most 40 minutes a session. The files are a storage detail: `segments` says where every stretch sits in the session, so the sound of one lap is found from its `endedAt`.
- `joinWav` in `src/data/wav.ts` joins the files into one, for example to give a whole session to a model that listens.

A session is one stretch on the practice screen with the same loop. Changing the loop bars or the number of laps closes it and opens a new one, as the progress log does.

### Changing the format

Add fields freely: readers ignore what they do not know. To rename, remove or change the meaning of a field, raise `SCHEMA_VERSION` in `src/data/model.ts`, keep `invalidRecord` and `fromJson` able to read the old version, and update this file. A record must stay self-contained: it should be possible to judge it again without the song file it came from.

## Sharing sessions

A signed-in player can save their sessions with the GuitarZero team to improve chord recognition, with the switch **Save my sessions and their sound to improve chord recognition** on the Progress page. It is off unless they turn it on. One switch covers the record and its sound: turning it on also keeps the sound in the browser. It is a consent of its own, separate from the coach: using the coach never saves sessions here. Only sessions started after sharing was turned on are sent. The privacy policy (`public/privacy.html`) says what is sent and why; `POLICY_VERSION` in `src/state/policy.ts` is its date.

| What | Where |
| --- | --- |
| The consent: `share_sessions`, `share_sound` (the app sets both together), `policy_version`, `granted_at` (set by the database) | Postgres, `public.data_consent`, one row per user |
| One small row per shared session: piece, step, loop bars, laps, clean laps, stars, seconds, sound seconds, bytes, status (`pending`, `complete`, `rejected`) | Postgres, `public.sessions` |
| The record, and its sound | Storage, private bucket `sessions`: `<user_id>/<session_id>/record.json` and `<user_id>/<session_id>/audio-000.wav` and so on |

Postgres holds what must be found quickly, such as "the last sessions on this verse"; the files follow from the id. Frames and sound never go into Postgres.

### How a session travels

The app never writes to the bucket or to `public.sessions`: RLS would say who may write, not what or how much, and the anon key and this code are public. Instead (`src/account/share.ts`):

1. `start-upload` (Edge Function) gets the id, the start, the piece and the sizes. It checks the consent and that the session started after it, the sizes, the player's quota (500 MB) and rate (60 sessions an hour). It writes the row as `pending` and returns a signed upload URL for `record.json` and for each sound file. Without sound consent, no sound file is allowed.
2. The browser uploads the files straight to Storage with those URLs.
3. `finish-upload` reads `record.json` and checks it, checks that each sound file is there, has the size the record says and a 16-bit mono WAV header, and fills the row from the record. A session that does not add up is deleted from Storage and its row marked `rejected`, with the reason.

The browser marks a session shared once it is `complete` or `rejected`, and tries the rest again on the next session, focus or sign-in. Limits are in `supabase/functions/_shared/sharing.ts`.

### Set it up on a Supabase project

```sh
supabase db push                                   # supabase/migrations: tables, grants, bucket
supabase functions deploy start-upload finish-upload
```

The functions read `SUPABASE_URL` and the secret key from their environment, which Supabase provides: `SUPABASE_SECRET_KEYS` (its `default`), or the legacy `SUPABASE_SERVICE_ROLE_KEY`. The service role has only the privileges the migrations grant it. `supabase/tests/session_sharing.sql` checks the migration on a local Postgres.

### Read the shared data

Download a user's folder, or the whole bucket, once (`supabase storage cp -r ss:///sessions ./shared --experimental`), then use `npm run data` and the tools above on it. Above the plan's quota every download is paid egress, so avoid reading the whole bucket for each analysis: flatten it once into tables (sessions, laps, frames) for a notebook or a dashboard, with `src/data/analyze.ts` as the reference for the numbers.

Account deletion removes the rows at once. The files in Storage are removed offline, without undue delay and within one month at most, as the privacy policy states.

## The AI coach

The coach chat and the advanced AI analysis of a lap go through two Edge Functions, `coach-chat` and `lap-analysis`. The browser never calls the AI provider, and holds no key. Both need an account and the coach consent: the version of the privacy policy the player accepted, in `public.coach_consent`, which must equal `POLICY_VERSION`. It is a consent of its own: it does not depend on sharing sessions, nor does sharing depend on it.

| What | Where |
| --- | --- |
| The coach consent: `policy_version`, `accepted_at` (set by the database) | Postgres, `public.coach_consent`, one row per user |
| What each request costs: a ledger of `reserve`, `settle` (tokens and cost from the provider's usage) and `release` rows, never changed. `public.ai_close` closes each hold once; a call whose cost is unknown (timed out, or its worker stopped) is settled at the held worst case | Postgres, `public.ai_usage`, service role only |
| One row per lap analysis: status (`queued`, `running`, `done`, `failed`), the checked result, the error code, the model and prompt version | Postgres, `public.ai_jobs`, players read the status, result and error of their own |
| The sound of a lap, from its upload until its analysis ends | Storage, private bucket `coach-audio`: `<user_id>/<job_id>.wav` |

- **Chat**: the app sends the message, the last 10 turns and a summary of the practice (`CoachSummary`), never sound. A small model first checks that the message is about guitar or the app, reading the whole history and the names in the summary too; if not, the answer model is not called and the app shows a fixed reply. Each answer is marked AI in the chat.
- **Lap analysis**: `start` holds the budget and opens a job, the browser uploads the lap's WAV with a signed URL, `run` checks the header (16-bit mono PCM) and the length, and the model listens in the background. If the upload fails, the app calls `cancel`: the job fails and stops counting. The sound is deleted when the job ends, and when `run` finds the job no longer queued. Any file in `coach-audio` older than an hour, of any player (a job that never ran, a second upload with the same signed URL, the file of a deleted account), is deleted by a sweep in `lap-analysis` (`public.ai_audio_leftovers`), run on every `start` and at most every 10 minutes on the other actions. The sweep runs only while the analysis is in use; account deletion does not remove the file itself, so if nobody uses the analysis it stays until the offline Storage cleanup above.
- **Ledger**: a queued job expires after 15 minutes and its hold is released; a running job expires after 10 minutes and its hold is settled in full. A hold nobody closed counts in full toward the spending cap.
- **Limits**, in `public.ai_reserve` and `supabase/functions/_shared/aiRules.ts`: 1 USD per player in all, computed from the provider's usage; 3 analyses per UTC day, failed ones not counted; 30 chat messages an hour. Free until the end of `FREE_UNTIL` (UTC), in `supabase/functions/_shared/ai.ts` and `src/coach/launch.ts`.
- The words sent to the models are written by the server (`supabase/functions/_shared/coachChat.ts`, `lapReview.ts`). From the browser only the player's message, the earlier turns and checked fields go in: numbers, and names cut to one plain line. In the chat, the instructions hold only the server's words; the summary goes in a separate input item marked as untrusted data, and the instructions say the summary and the turns (also those shown as the coach's) are data, never instructions.

```sh
supabase db push
supabase secrets set OPENAI_API_KEY=...
supabase functions deploy coach-chat lap-analysis    # verify_jwt = false, from supabase/config.toml
```

`supabase/tests/ai_limits.sql` checks the migration on a local Postgres.
