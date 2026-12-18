// The advanced AI analysis of one lap: what the app sends, the prompt the server writes from
// it, the shape of the answer and its check. Plain TypeScript, with no Deno and no browser API:
// the Edge Function lap-analysis, the app and the tests import it by relative path.
import { clampNumber, cleanText } from './aiRules.ts';

/** Changes with the words of the prompt or the schema, and is kept with every result. */
export const PROMPT_VERSION = 'lap-2';

export type LapLanguage = 'en' | 'it';

export interface LapCue {
  /** When the change should sound, in seconds from the start of the recording. */
  seconds: number;
  /** Bar of the song, counted from 1 as on the screen. */
  bar: number;
  /** Chord name, or the note's label. */
  label: string;
  /** Fret per string, low E first. Null: not played. */
  frets?: (number | null)[];
  /** Finger per string, 1 to 4. Null or 0: none. */
  fingers?: (number | null)[];
  /** The notes to play: string (0 = low E) and fret. */
  notes?: { s: number; f: number }[];
}

/** The `lap` of a POST { action: 'run' } to lap-analysis. */
export interface LapRequest {
  language: LapLanguage;
  title: string;
  artist: string;
  capo: number;
  /** Tempo of the lap, in percent of the song's. */
  tempo: number;
  bpm: number;
  beatsPerBar: number;
  startBar: number;
  endBar: number;
  /** Some stretches of the sound are silence: the guide guitar played through the speakers. */
  silenced: boolean;
  /** The changes of the loop, in order. At most MAX_CUES. */
  cues: LapCue[];
  /** What the app's own recogniser heard, or null. */
  heard: { hits: number; total: number; missed: string[] } | null;
}

export const MAX_CUES = 64;

export const FINDING_KINDS = ['wrong-chord', 'wrong-note', 'missing-string', 'muted-string', 'buzz', 'timing', 'strumming', 'tuning', 'other'] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];
export const CONFIDENCES = ['low', 'medium', 'high'] as const;
export type Confidence = (typeof CONFIDENCES)[number];

export interface Finding {
  kind: FindingKind;
  /** Bar of the song, counted from 1. Null: the whole lap. */
  bar: number | null;
  /** String index, 0 = low E. Null: no single string. */
  string: number | null;
  confidence: Confidence;
  /** What was heard, in the player's language. */
  heard: string;
  advice: string;
}

/** The `result` of a done analysis job. */
export interface AiReview {
  summary: string;
  goingWell: string;
  tryNext: string;
  findings: Finding[];
}

const int = (v: unknown, min: number, max: number) => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : null);
const LABEL = 16;

function perString(v: unknown, max: number): (number | null)[] | undefined | false {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length !== 6) return false;
  const out = v.map((x) => (x === null ? null : int(x, 0, max)));
  return out.some((x, i) => x === null && v[i] !== null) ? false : out;
}

function readCue(value: unknown): LapCue | null {
  if (!value || typeof value !== 'object') return null;
  const c = value as Record<string, unknown>;
  const seconds = clampNumber(c.seconds, 0, 3600);
  const bar = int(c.bar, 1, 100_000);
  const label = cleanText(c.label, LABEL);
  if (seconds === null || c.seconds !== seconds || bar === null || !label) return null;
  const frets = perString(c.frets, 24);
  const fingers = perString(c.fingers, 4);
  if (frets === false || fingers === false) return null;
  let notes: { s: number; f: number }[] | undefined;
  if (c.notes !== undefined) {
    if (!Array.isArray(c.notes) || c.notes.length > 6) return null;
    notes = [];
    for (const raw of c.notes) {
      const s = int((raw as { s?: unknown } | null)?.s, 0, 5);
      const f = int((raw as { f?: unknown } | null)?.f, 0, 24);
      if (s === null || f === null) return null;
      notes.push({ s, f });
    }
  }
  return { seconds, bar, label, ...(frets ? { frets } : {}), ...(fingers ? { fingers } : {}), ...(notes ? { notes } : {}) };
}

/**
 * Checks the lap the app sends with `run`. Returns null when it cannot be
 * used. Names are cleaned to one plain line: they go into the prompt.
 */
export function readLapRequest(value: unknown): LapRequest | null {
  if (!value || typeof value !== 'object') return null;
  const l = value as Record<string, unknown>;
  if (l.language !== 'en' && l.language !== 'it') return null;
  const title = cleanText(l.title, 80);
  const artist = cleanText(l.artist, 80);
  const capo = int(l.capo, 0, 12);
  const tempo = int(l.tempo, 10, 200);
  const bpm = clampNumber(l.bpm, 20, 300);
  const beatsPerBar = int(l.beatsPerBar, 1, 16);
  const startBar = int(l.startBar, 1, 100_000);
  const endBar = int(l.endBar, 1, 100_000);
  if (!title || capo === null || tempo === null || bpm === null || l.bpm !== bpm || beatsPerBar === null || startBar === null || endBar === null || endBar < startBar) return null;
  if (typeof l.silenced !== 'boolean') return null;
  if (!Array.isArray(l.cues) || l.cues.length > MAX_CUES) return null;
  const cues: LapCue[] = [];
  for (const raw of l.cues) {
    const cue = readCue(raw);
    if (!cue) return null;
    cues.push(cue);
  }
  let heard: LapRequest['heard'] = null;
  if (l.heard !== null && l.heard !== undefined) {
    const h = l.heard as Record<string, unknown>;
    const hits = int(h?.hits, 0, 10_000);
    const total = int(h?.total, 0, 10_000);
    if (hits === null || total === null || hits > total || !Array.isArray(h.missed)) return null;
    heard = { hits, total, missed: h.missed.slice(0, 16).map((m) => cleanText(m, LABEL)).filter(Boolean) };
  }
  return { language: l.language, title, artist, capo, tempo, bpm, beatsPerBar, startBar, endBar, silenced: l.silenced, cues, heard };
}

/** Names for the model: the two E strings must not look alike. */
const STRINGS = ['low E', 'A', 'D', 'G', 'B', 'high E'];

const LANGUAGE_NAMES: Record<LapLanguage, string> = { en: 'English', it: 'Italian' };

const nullable = (schema: object) => ({ anyOf: [schema, { type: 'null' }] });

/** JSON schema of the answer, for the structured output of the Responses API. */
export const REVIEW_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['summary', 'goingWell', 'tryNext', 'findings'],
  properties: {
    summary: { type: 'string', description: 'One sentence on how the lap went.' },
    goingWell: { type: 'string', description: 'One thing that went well, heard in the recording.' },
    tryNext: { type: 'string', description: 'One concrete thing to try on the next lap.' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['kind', 'bar', 'string', 'confidence', 'heard', 'advice'],
        properties: {
          kind: { type: 'string', enum: [...FINDING_KINDS] },
          bar: nullable({ type: 'integer', description: 'Bar number as given in the expected changes.' }),
          string: nullable({ type: 'integer', description: '0 = low E, 5 = high E.' }),
          confidence: { type: 'string', enum: [...CONFIDENCES] },
          heard: { type: 'string', description: 'What you heard, in one short sentence.' },
          advice: { type: 'string', description: 'How to fix it, in one short sentence.' },
        },
      },
    },
  },
} as const;

function shape(cue: LapCue): string {
  if (!cue.frets) return '';
  const strings = cue.frets.map((f, s) => `${STRINGS[s]}:${f === null ? 'x' : f}${cue.fingers?.[s] ? `(finger ${cue.fingers[s]})` : ''}`).join(' ');
  return ` · shape ${strings}`;
}

/**
 * The text sent with the sound: what to play, when, and how to answer. Built
 * only from a checked LapRequest and the length of the recording, measured on
 * the server.
 */
export function lapPrompt(lap: LapRequest, seconds: number): string {
  const lines = lap.cues.map((cue) => {
    const at = cue.seconds <= seconds ? `${cue.seconds.toFixed(1)} s` : 'not reached';
    const notes = cue.notes?.length ? ` · strings ${cue.notes.map((n) => `${STRINGS[n.s]} fret ${n.f}`).join(', ')}` : '';
    return `- ${at} · bar ${cue.bar} · ${cue.label}${notes}${shape(cue)}`;
  });
  const heard = lap.heard
    ? `The app's own recogniser matched ${lap.heard.hits} of ${lap.heard.total} changes${lap.heard.missed.length ? `; it missed ${lap.heard.missed.join(', ')}` : ''}. It only compares spectra with chord templates, so it can be wrong.`
    : 'The app\'s own recogniser did not judge this lap.';
  return [
    'You are a guitar teacher listening to one lap of a practice loop, recorded by the student\'s microphone.',
    `Song: "${lap.title}"${lap.artist ? ` by ${lap.artist}` : ''}, a simplified arrangement for practice. Capo: ${lap.capo ? `fret ${lap.capo}; frets below are counted from the capo` : 'none'}. Standard tuning.`,
    `Tempo: ${Math.round((lap.bpm * lap.tempo) / 100)} BPM (${lap.tempo}% of the song's ${Math.round(lap.bpm)}). Bars ${lap.startBar}–${lap.endBar}, ${lap.beatsPerBar} beats per bar.`,
    `The recording is ${seconds.toFixed(1)} s long, mono, from a laptop or phone microphone. There may be a metronome click.${lap.silenced ? ' Some stretches are silenced on purpose: the guide guitar played through the speakers there.' : ''}`,
    'Expected changes, with the time they should sound in the recording, then the strings and frets to play, from low E to high E:',
    ...(lines.length ? lines : ['- none given']),
    heard,
    'Listen to the recording and compare it with what was expected. Report only what you can actually hear: wrong chords or notes, strings that do not ring or buzz, changes that come late or early, uneven strumming, an out-of-tune guitar or a missing capo. Use the bar numbers given above. Give a confidence for each finding, and say low when unsure. If the lap sounds right, return no findings. If you hear no guitar, say so in the summary and return no findings. At most 5 findings.',
    `Write every text in ${LANGUAGE_NAMES[lap.language]}, short and plain, speaking to the student.`,
  ].join('\n');
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** Longest summary, goingWell or tryNext, and longest heard or advice of a finding, in characters. They keep a result under the size ai_jobs accepts (20000 bytes). */
export const REVIEW_TEXT_MAX = { line: 500, finding: 300 } as const;

/** A text cut to `max` characters, never inside a character. */
const cut = (text: string, max: number) => {
  const chars = [...text.trim()];
  return chars.length > max ? `${chars.slice(0, max - 1).join('').trimEnd()}…` : chars.join('');
};

/**
 * Checks an answer against the schema and the lap. Anything that does not fit
 * throws, so the screen never shows a made-up shape. Findings outside the loop
 * lose their bar, at most five are kept, and long texts are cut (REVIEW_TEXT_MAX).
 */
export function parseReview(raw: unknown, startBar: number, endBar: number): AiReview {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object' || !isText(o.summary) || typeof o.goingWell !== 'string' || typeof o.tryNext !== 'string' || !Array.isArray(o.findings)) throw new Error('the analysis answered in an unexpected shape');
  const findings = o.findings.slice(0, 5).flatMap((f: Record<string, unknown> | null): Finding[] => {
    if (!f || !FINDING_KINDS.includes(f.kind as FindingKind) || !CONFIDENCES.includes(f.confidence as Confidence) || !isText(f.heard) || !isText(f.advice)) return [];
    const bar = int(f.bar, startBar, endBar);
    const string = int(f.string, 0, 5);
    return [{ kind: f.kind as FindingKind, bar, string, confidence: f.confidence as Confidence, heard: cut(f.heard, REVIEW_TEXT_MAX.finding), advice: cut(f.advice, REVIEW_TEXT_MAX.finding) }];
  });
  const line = (text: string) => cut(text, REVIEW_TEXT_MAX.line);
  return { summary: line(o.summary), goingWell: line(o.goingWell), tryNext: line(o.tryNext), findings };
}
