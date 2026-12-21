# Make GuitarZero yours

Keep `npm start` running while you edit: the page updates as you save. Run `npm run check` at the end. It checks the code and every song.

## Add a song

Create a file in `songs/`, for example `songs/my-song.json`. It appears in the app by itself. If something is wrong, the Songs page says where.

```json
{
  "id": "my-song",
  "title": "My Song",
  "artist": "Me",
  "genre": "folk",
  "year": 2024,
  "summary": "Two chords · 4/4 · no capo",
  "level": "Beginner",
  "view": "chords",
  "bpm": 80,
  "capo": 0,
  "patterns": { "easy": "D...D...D...D..." },
  "arrangements": [{ "id": "full", "label": "Downstrokes" }],
  "sections": [
    { "id": "verse", "name": "Verse", "bars": { "full": [
      { "strum": "easy", "chords": ["Em"] },
      { "strum": "easy", "chords": ["G", "D"] }
    ] } }
  ],
  "groups": [
    { "id": "prepare", "title": "Prepare", "steps": [
      { "id": "listen", "kind": "listen", "title": "Listen", "subtitle": "Two bars", "arrangement": "full" },
      { "id": "shapes", "kind": "shapes", "title": "The chords", "subtitle": "Em, G, D", "arrangement": "full", "shapes": ["Em", "G", "D"] }
    ] },
    { "id": "verse", "title": "Verse", "steps": [
      { "id": "loop", "kind": "loop", "title": "Loop it", "subtitle": "Two bars, again and again", "arrangement": "full", "sections": ["verse"] }
    ] }
  ],
  "hardSpots": [
    { "bar": 2, "string": "D", "chord": "D", "label": "the change from G to D", "cause": "all the fingers move at once", "fix": "place the index finger first" }
  ]
}
```

`colors` is optional: two colours, the first bright and the second dark, like `["#FFB08A", "#7A2E12"]`. They paint the song's record, and the first one tints its card, its page and the top of the practice screen. Without them the song is orange.

`genre` and `year` feed the filters of the Songs page. `genre` is `rock`, `indie`, `pop` or `folk`; the list is `GENRES` in `src/music/types.ts`, and a new genre also needs its name under `genres` in the language files. `year` is the year of the recording the arrangement follows: leave it out for a traditional song.

Write chords, not melodies. A riff or a vocal line that makes the song recognisable is the part most likely to belong to someone: keep it out of `notes`. Sections, chords and strumming are fine.

### Bars

Each bar is written in one of three ways.

- **Strumming:** `{ "strum": "D.DU", "chords": ["Em7", "G"] }`. Four characters per beat, so 16 in a 4/4 bar. `D` is down, `U` is up, a dot is a miss. Use the pattern itself or a name from `patterns`. Several chords share the bar equally.
- **Single notes:** `{ "notes": [[0, 1, "G0"], [1, 1.5, "D3 G3"]] }`. Each note is `[beat, length, where]`. The first beat is 0. `G3` is the third fret of the G string. Strings are `E A D G B e`, with the low E in capitals.
- **Repeated chord:** `{ "pulse": "G5", "every": 0.5 }`. Add `"notes": "E3"` to play only some strings.

Every song needs one arrangement with the id `full`: free play always plays it. Other arrangements, like `simple`, are optional, and each id is used once.

Every arrangement needs the same number of bars in each section. Frets count from the capo.

### Steps

Steps sit in `groups`, one for each part of the song, in the order they are played: usually Prepare (listen, the chords), then the verse, the chorus and the others, and last The whole song. Each group has an `id`, a `title` and its `steps`. A step that joins two parts, like the verse into the chorus, goes in the last group, before the whole song. The song page shows each group under its title, numbered.

- One step for each thing to learn. Do not repeat a step only to play it faster: every step you play has two speeds, slow and full, and the player picks one on the song page.
- `kind` is `listen`, `shapes`, `loop` or `full`. Listening plays at full speed; the chord shapes have no speed.
- `new` is optional: what the step brings for the first time, like `"Cadd9"` or `{ "en": "sixteenths", "it": "sedicesimi" }`. The song page shows it as "New: Cadd9".
- Without `sections`, the step covers the whole song.
- A clean lap at slow speed gives one star and opens the next step. Medium, reachable while playing, gives two. Full speed gives three. The speeds are 60%, 80% and 100% of the song's tempo, set in `src/music/speeds.ts`.

### Languages

Any text the player reads can be one text for everyone, `"name": "Verse"`, or one for each language:

```json
"name": { "en": "Verse", "it": "Strofa" }
```

A language you leave out shows the English text. This works for `title`, `summary`, `label`, `name`, `subtitle`, `new`, `cause`, `fix` and `tip`.

### New chords

Common open chords are already there, in `src/music/chords.ts`. To add one for a song, put it in the song file:

```json
"shapes": { "Gmaj7": { "frets": [3, 2, 0, 0, 0, 2], "fingers": [3, 2, 0, 0, 0, 1], "tip": "Keep the index arched." } }
```

Six numbers from low E to high E. In `frets`, -1 is a string you do not play. In `fingers`, 1 is the index, 4 the little finger, 0 none.

## Change the words, or add a language

The interface text is in `src/i18n/en.ts` and `src/i18n/it.ts`. The text of lessons, exercises and songs sits next to each of them.

To add a language:

1. Add it to `LANGUAGES` in `src/i18n/language.ts`. It appears in the profile menu by itself.
2. Copy `en.ts`, translate it, and add it to `TEXTS` in `src/i18n/index.ts`.
3. Run `npm run check`. It lists every text still to translate.

## Change the look

Colours, fonts, spacing and the shapes of buttons and cards come from the design system in `src/design`, with a light and a dark theme. `DESIGN.md` explains it, and `npm run dev` shows every piece at http://localhost:5273/styleguide/. To change the orange, change the `--orange-*` steps in `src/design/tokens.css`: the whole app follows, in both themes.

The layout of the screens is in `src/ui/styles.css`. Animations are in `src/ui/motion.css`.

- The intro is `src/ui/Intro.tsx`, with its timings at the top. To switch it off, remove `<Intro …/>` from `src/App.tsx`.
- The flame of the streak is `Flame` in `src/design/components.tsx`, coloured by the `flame-*` roles in `src/design/tokens.css`. The days in a row where it grows are `FLAME_DAYS` in `src/state/progress.ts`.
- The stops of the tutorial are `STOPS` in `src/practice/PracticeTour.tsx`. Their words are under `tour` in the language files.

## Make recognition stricter or more forgiving

- `CLEAN_SHARE` in `src/listen/lapScore.ts`: how many changes make a clean lap. 0.75 means three out of four.
- `MATCH` in `src/listen/matcher.ts`: how closely a chord must fit. Raise it to be stricter.
- `MARGIN` in the same file: how much better another chord may fit before yours is rejected. Lower it to be stricter.

These values were set on synthetic guitar sounds. If they feel wrong on your guitar, change them and tell us.

## Change the course

The lessons are in `src/music/course.ts`, the exercises in `src/music/drills.ts`.

## Connect a real coach

Screens talk to the coach through one interface, `CoachProvider` in `src/coach/types.ts`. Write another implementation and swap it in `src/coach/index.ts`. Keep API keys out of the browser: anything in this code can be read by whoever opens the page.
