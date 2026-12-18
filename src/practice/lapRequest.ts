import type { Language } from '@/i18n/language';
import type { LapHeard } from '@/listen/lapScore';
import { MAX_LAP_SECONDS, secondsAt, type LapSound } from '@/listen/lapTake';
import { CHORDS } from '@/music/chords';
import type { Cue } from '@/music/cues';

/**
 * What the advanced analysis of a lap sends with its sound. The server writes
 * the prompt, so everything it needs is resolved here: the second each change
 * should sound and the shape of each chord. Plain logic, no network.
 */

/** Longest sound sent, in seconds. */
export const MAX_SECONDS = MAX_LAP_SECONDS;
/** Most changes sent with one lap. */
export const MAX_CUES = 64;
/** Advanced analyses a player can ask for in a UTC day. */
export const DAILY_ANALYSES = 3;

/** Same shape as `LapRequest` in supabase/functions/_shared (agent 1). */
export interface LapRequest {
  language: Language;
  title: string;
  artist: string;
  capo: number;
  /** Tempo of the lap, in percent of the song's. */
  tempo: number;
  bpm: number;
  beatsPerBar: number;
  /** Bars of the loop, counted from 1 as on the screen. */
  startBar: number;
  endBar: number;
  /** Some of the lap is silence: the guide guitar played through the speakers. */
  silenced: boolean;
  cues: LapRequestCue[];
  heard: LapHeard | null;
}

export interface LapRequestCue {
  /** Seconds into the sound where this change should be heard. */
  seconds: number;
  /** Bar of the song, counted from 1. */
  bar: number;
  label: string;
  /** Low E to high E, relative to the capo. Null: the string is not played. */
  frets?: (number | null)[];
  /** 1 index to 4 little finger. Null: open or not played. */
  fingers?: (number | null)[];
  notes?: { s: number; f: number }[];
}

/** Same shape as `AiReview` in supabase/functions/_shared (agent 1): the result of a finished analysis. */
export interface AiReview {
  summary: string;
  tip: string;
  goingWell: string;
  findings: AiFinding[];
}

export interface AiFinding {
  kind: string;
  /** Bar of the song, counted from 1. */
  bar: number;
  /** String index, 0 = low E. Null: no single string. */
  string: number | null;
  confidence: 'low' | 'medium' | 'high';
  note: string;
}

export interface LapForAnalysis {
  language: Language;
  title: string;
  artist: string;
  capo: number;
  bpm: number;
  tempo: number;
  beatsPerBar: number;
  /** Bars of the loop, counted from 0 as in the settings. */
  startBar: number;
  endBar: number;
  /** The changes of the loop, in order. */
  cues: Cue[];
  heard: LapHeard | null;
  sound: LapSound;
}

/** The request for one lap: only the changes its sound reaches, at most `MAX_CUES`. */
export function lapRequest(lap: LapForAnalysis): LapRequest {
  const cues = lap.cues.flatMap((cue): LapRequestCue[] => {
    const seconds = secondsAt(lap.sound, cue.beat);
    if (seconds === null) return [];
    const shape = cue.chord ? CHORDS[cue.chord] : undefined;
    return [{
      seconds: Math.round(seconds * 10) / 10,
      bar: Math.floor(cue.beat / lap.beatsPerBar + 1e-6) + 1,
      label: cue.chord ?? cue.label,
      ...(shape ? { frets: shape.frets.map((f) => (f < 0 ? null : f)), fingers: shape.fingers.map((f) => f || null) } : {}),
      notes: cue.notes.map((n) => ({ s: n.s, f: n.f })),
    }];
  }).slice(0, MAX_CUES);
  return {
    language: lap.language, title: lap.title, artist: lap.artist, capo: lap.capo, tempo: lap.tempo, bpm: lap.bpm, beatsPerBar: lap.beatsPerBar,
    startBar: lap.startBar + 1, endBar: lap.endBar + 1, silenced: lap.sound.silenced, cues, heard: lap.heard,
  };
}

/** Seconds of sound in a lap. */
export const lapSeconds = (sound: LapSound) => sound.samples.length / sound.sampleRate;

/** The free launch period still runs on `today` (YYYY-MM-DD, UTC). */
export const freeOn = (today: string, freeUntil: string) => today <= freeUntil;
