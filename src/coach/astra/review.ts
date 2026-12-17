import type { Language } from '@/i18n/language';
import type { LapHeard } from '@/listen/lapScore';
import { secondsAt, type LapSound } from '@/listen/lapTake';
import { CHORDS } from '@/music/chords';
import type { Cue } from '@/music/cues';

/**
 * A lap analysed by GPT-6.3 Astra: what the player should have played, the
 * sound of the lap, and a fixed shape for the answer. Plain logic: building
 * the request and checking the answer, with no network and no browser here.
 */

export const ASTRA_MODEL = 'gpt-6.3-astra';
/** Changes with the words of the prompt or the schema, and is kept with every result. */
export const PROMPT_VERSION = 'lap-1';

export const FINDING_KINDS = ['wrong-chord', 'wrong-note', 'missing-string', 'muted-string', 'buzz', 'timing', 'strumming', 'tuning', 'other'] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];
export const CONFIDENCES = ['low', 'medium', 'high'] as const;
export type Confidence = (typeof CONFIDENCES)[number];

export interface Finding {
  kind: FindingKind;
  /** Bar of the song, counted from 1 as on the screen. Null: the whole lap. */
  bar: number | null;
  /** String index, 0 = low E. Null: no single string. */
  string: number | null;
  confidence: Confidence;
  /** What was heard, in the player's language. */
  heard: string;
  advice: string;
}

export interface AstraReview {
  summary: string;
  goingWell: string;
  tryNext: string;
  findings: Finding[];
}

export interface LapInput {
  language: Language;
  title: string;
  artist: string;
  capo: number;
  bpm: number;
  /** Tempo of the lap, in percent of the song's. */
  tempo: number;
  beatsPerBar: number;
  /** Bars of the loop, counted from 1. */
  startBar: number;
  endBar: number;
  /** The changes of the loop, in order. */
  cues: Cue[];
  heard: LapHeard | null;
  sound: LapSound;
}

/** Names for the model: the two E strings must not look alike. */
const STRINGS = ['low E', 'A', 'D', 'G', 'B', 'high E'];

const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', it: 'Italian' };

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

const fret = (f: number) => (f < 0 ? 'x' : String(f));

function shape(chord: string | undefined): string {
  const c = chord ? CHORDS[chord] : undefined;
  if (!c) return '';
  const strings = c.frets.map((f, s) => `${STRINGS[s]}:${fret(f)}${c.fingers[s] ? `(finger ${c.fingers[s]})` : ''}`).join(' ');
  return ` shape ${strings}`;
}

/** The text sent with the sound: who, what and when, and how to answer. */
export function lapPrompt(input: LapInput): string {
  const { sound } = input;
  const seconds = sound.samples.length / sound.sampleRate;
  const lines = input.cues.map((cue) => {
    const at = secondsAt(sound, cue.beat);
    const bar = Math.floor(cue.beat / input.beatsPerBar) + 1;
    const notes = cue.notes.map((n) => `${STRINGS[n.s]} fret ${n.f}`).join(', ');
    return `- ${at === null ? 'not reached' : `${at.toFixed(1)} s`} · bar ${bar} · ${cue.chord ?? `note ${cue.label}`} · strings ${notes}${shape(cue.chord)}`;
  });
  const heard = input.heard
    ? `The app's own recogniser matched ${input.heard.hits} of ${input.heard.total} changes${input.heard.missed.length ? `; it missed ${input.heard.missed.join(', ')}` : ''}. It only compares spectra with chord templates, so it can be wrong.`
    : 'The app\'s own recogniser did not judge this lap.';
  return [
    'You are a guitar teacher listening to one lap of a practice loop, recorded by the student\'s microphone.',
    `Song: "${input.title}" by ${input.artist}, a simplified arrangement for practice. Capo: ${input.capo ? `fret ${input.capo}; frets below are counted from the capo` : 'none'}. Standard tuning.`,
    `Tempo: ${Math.round((input.bpm * input.tempo) / 100)} BPM (${input.tempo}% of the song's ${input.bpm}). Bars ${input.startBar}–${input.endBar}, ${input.beatsPerBar} beats per bar.`,
    `The recording is ${seconds.toFixed(1)} s long, mono, from a laptop or phone microphone. There may be a metronome click.${sound.silenced ? ' Some stretches are silenced on purpose: the guide guitar played through the speakers there.' : ''}`,
    'Expected changes, with the time they should sound in the recording, then the strings and frets to play, from low E to high E:',
    ...lines,
    heard,
    'Listen to the recording and compare it with what was expected. Report only what you can actually hear: wrong chords or notes, strings that do not ring or buzz, changes that come late or early, uneven strumming, an out-of-tune guitar or a missing capo. Use the bar numbers given above. Give a confidence for each finding, and say low when unsure. If the lap sounds right, return no findings. If you hear no guitar, say so in the summary and return no findings.',
    `Write every text in ${LANGUAGE_NAMES[input.language]}, short and plain, speaking to the student.`,
  ].join('\n');
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/**
 * Checks an answer against the schema and the lap. Anything that does not fit
 * throws, so the screen never shows a made-up shape. Findings outside the loop
 * are dropped: they cannot be drawn.
 */
export function parseReview(raw: unknown, startBar: number, endBar: number): AstraReview {
  const o = raw as Record<string, unknown>;
  if (!o || typeof o !== 'object' || !isText(o.summary) || typeof o.goingWell !== 'string' || typeof o.tryNext !== 'string' || !Array.isArray(o.findings)) throw new Error('Astra answered in an unexpected shape');
  const findings = o.findings.slice(0, 5).flatMap((f: Record<string, unknown>): Finding[] => {
    if (!f || !FINDING_KINDS.includes(f.kind as FindingKind) || !CONFIDENCES.includes(f.confidence as Confidence) || !isText(f.heard) || !isText(f.advice)) return [];
    const bar = Number.isInteger(f.bar) && (f.bar as number) >= startBar && (f.bar as number) <= endBar ? (f.bar as number) : null;
    const string = Number.isInteger(f.string) && (f.string as number) >= 0 && (f.string as number) <= 5 ? (f.string as number) : null;
    return [{ kind: f.kind as FindingKind, bar, string, confidence: f.confidence as Confidence, heard: f.heard, advice: f.advice }];
  });
  return { summary: o.summary, goingWell: o.goingWell, tryNext: o.tryNext, findings };
}

/** USD per million tokens, from OpenAI's price list for GPT-6.3 Astra. */
const INPUT_PRICE = 8;
const OUTPUT_PRICE = 40;
/** Audio is billed at 20 input tokens a second. */
const AUDIO_TOKENS_PER_SECOND = 20;
/** Room for the answer and the reasoning behind it, a generous guess. */
const OUTPUT_TOKENS = 2000;

/** A rough upper estimate of one analysis, in US cents. Not a measurement: prices and reasoning vary. */
export function estimateCents(seconds: number, promptChars: number): number {
  const input = seconds * AUDIO_TOKENS_PER_SECOND + promptChars / 4;
  return Math.ceil(((input * INPUT_PRICE + OUTPUT_TOKENS * OUTPUT_PRICE) / 1e6) * 100);
}
