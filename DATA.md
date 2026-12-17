# Session data

Plectrum can keep a detailed record of every practice session: the loop, each lap, who rated it, and what the microphone recognised, moment by moment. It is there so you can study real playing: tune the recognition, try a new matching idea on sessions you already played, or look for patterns in how you practise.

No sound and no picture is kept. Records stay on your computer unless you move them yourself.

## Where records go

| Copy of the app | Where each session is kept |
| --- | --- |
| Online (GitHub Pages or any static host) | In the browser, in IndexedDB. The **Download** button on the Progress page saves them all as one `.jsonl` file. |
| Your own copy, run with `npm start` | In the browser, as above, and also as `data/sessions/<day>/<id>.json` in the project folder. The folder is in `.gitignore`. |

The switch **Keep a record of each session** on the Progress page turns recording off. **Delete records** empties the browser's store; files already written to `data/` stay until you delete them.

The browser keeps the newest 500 sessions. The newest 40 keep their frames; older ones keep laps and ratings only (`src/data/retention.ts`). The copies in `data/` are never pruned.

Stars, streak and time played live elsewhere (`src/state/store.ts`, localStorage) and do not depend on these records.

## Look at your data

```sh
npm run data
```

prints a report on everything in `data/sessions`: time, laps, how often player and microphone agree, the changes recognised least, and sessions that deserve a look: a silent or distorting microphone, chords all heard a few semitones off (capo or tuning), player and microphone disagreeing, a fragile threshold. Pass files or folders to read others, such as a download:

```sh
npm run data -- ~/Downloads/plectrum-sessions-2026-12-17.jsonl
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
sessions = pd.read_json('plectrum-sessions.jsonl', lines=True)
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
app           version of Plectrum that recorded it
startedAt, endedAt, day, language
piece         id, stepId ("free" outside the steps), stepKind, arrangement, capo, bpm, beatsPerBar, targetTempo
loop          startBar, endBar, startBeat, endBeat, laps (null = until clean), ramp, coachMode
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
outcome       clean laps, best clean tempo, stars
```

A session is one stretch on the practice screen with the same loop. Changing the loop bars or the number of laps closes it and opens a new one, as the progress log does.

### Changing the format

Add fields freely: readers ignore what they do not know. To rename, remove or change the meaning of a field, raise `SCHEMA_VERSION` in `src/data/model.ts`, keep `invalidRecord` and `fromJson` able to read the old version, and update this file. A record must stay self-contained: it should be possible to judge it again without the song file it came from.

## A hosted data lake

The online copy has no server today, and nothing is sent anywhere. Collecting sessions from many players would help everyone: recognition tuned on many rooms and guitars, analytics on where people get stuck, plans from the coach based on what a player actually did, and alerts when something goes wrong (a release that suddenly hears nothing). It also means sending data out, which needs care.

The format is ready for it. A record is one JSON object with a schema and version, and a `.jsonl` download is what most lakes ingest as it is (S3 or Cloud Storage with Athena, BigQuery or DuckDB). The plan, when there is a server to send to:

1. **Ask first.** A separate, explicit opt-in, off by default, that says what is sent and where. The local record and the upload are separate switches. Nothing about the face or the sound ever leaves; the frames are a spectrum, not audio, but they still go only with consent.
2. **No identity in the record.** A random install id, kept in the browser and resettable, groups sessions. No name, no e-mail, no device names.
3. **Upload in the background** from the browser store, with retries, marking what was sent. A new `RemoteSink` next to `keepSession` in `src/data/journal.ts`; the record does not change.
4. **Land raw, then refine.** Raw records partitioned by `version` and `day`; a nightly job flattens laps and frames into tables (sessions, laps, frames) for the dashboard and the coach. `src/data/analyze.ts` is the reference for the numbers.
5. **Delete on request,** by install id, everywhere.

Until then, a self-hosted copy already has all of it locally: the `data/` folder is your lake.
