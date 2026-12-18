import type { Language } from '@/i18n/language';
import type { LapHeard } from '@/listen/lapScore';
import { MAX_LAP_SECONDS, secondsAt, type LapSound } from '@/listen/lapTake';
import { CHORDS } from '@/music/chords';
import { cueIndexAt, type Cue } from '@/music/cues';
import { MAX_CUES, type LapCue as LapRequestCue, type LapRequest } from '../../supabase/functions/_shared/lapReview.ts';

/**
 * What the advanced analysis of a lap sends with its sound. The server writes
 * the prompt, so everything it needs is resolved here: the second each change
 * should sound and the shape of each chord. Plain logic, no network.
 */

/** Longest sound sent, in seconds. */
export const MAX_SECONDS = MAX_LAP_SECONDS;
/** Most changes sent with one lap. */
export { MAX_CUES };
/** Advanced analyses a player can ask for in a UTC day. */
export { LAPS_PER_DAY as DAILY_ANALYSES } from '../../supabase/functions/_shared/aiRules.ts';

export type { AiReview, Finding as AiFinding, LapCue as LapRequestCue, LapRequest } from '../../supabase/functions/_shared/lapReview.ts';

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

/** The changes of the loop, bars `startBar` to `endBar` counted from 0. A chord that started before the loop still sounds at its start. */
export function loopCues(cues: Cue[], startBar: number, endBar: number, beatsPerBar: number): Cue[] {
  const start = startBar * beatsPerBar;
  const end = (endBar + 1) * beatsPerBar;
  const inside = cues.filter((c) => c.beat >= start - 1e-3 && c.beat < end - 1e-3);
  const before = cues[cueIndexAt(cues, start)];
  return before && before.beat < start - 1e-3 ? [{ ...before, beat: start }, ...inside] : inside;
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
