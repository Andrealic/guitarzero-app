import type { Cue } from '@/music/cues';
import type { CueMatcher } from './matcher';

/**
 * Semitones tried. A capo left off, on the wrong fret, or a guitar tuned a
 * little off moves every chord by the same amount. An octave is left out:
 * it would look like the right chord anyway.
 */
export const SHIFTS = [-7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7] as const;

/** Sounding frames looked at together, about six seconds of playing. */
const WINDOW = 64;
/** Frames that must agree on one shift before saying anything. */
const MIN_VOTES = 10;
/** Share of sounding frames that must agree on it. */
const MIN_SHARE = 0.35;
/** With more right chords than this, the player is fine: a few odd frames are noise. */
const MAX_DIRECT = 0.3;
/** One chord can look like another moved by a few semitones. Different chords agreeing cannot. */
const MIN_CUES = 2;

/**
 * Magnitudes moved so that a note heard `shift` semitones away from the
 * expected one lands where the expected one would be.
 */
export function shifted(magnitudes: readonly number[], shift: number): number[] {
  return magnitudes.map((_, i) => magnitudes[i + shift] ?? 0);
}

interface Seen {
  direct: boolean;
  shift: number | null;
  cue: number;
}

/**
 * Notices when the player plays the right shapes, but every chord sounds the
 * same number of semitones off: a missing or misplaced capo, or a guitar out
 * of tune. Plain logic, no AI: the frames are judged again, moved by each
 * shift, against the chord that should be sounding.
 */
export class ShiftDetector {
  private seen: Seen[] = [];

  constructor(private readonly matcher: CueMatcher) {}

  /**
   * Adds a frame and returns the shift heard, in semitones (negative = lower
   * than expected), or null. `direct` says whether the frame already matched.
   */
  push(magnitudes: readonly number[] | null, cueIndex: number, cue: Cue, level: number, gate: number, direct: boolean): number | null {
    if (!magnitudes || level < gate) return this.verdict();
    let shift: number | null = null;
    if (!direct) {
      let best = 0;
      for (const s of SHIFTS) {
        const heard = this.matcher.judge(shifted(magnitudes, s), cue, level, gate);
        if (heard.match && heard.similarity > best) {
          best = heard.similarity;
          shift = s;
        }
      }
    }
    // Silence and noise do not vote: they say nothing about the capo.
    if (!direct && shift === null && !this.matcher.judge(magnitudes, cue, level, gate).sounding) return this.verdict();
    this.seen.push({ direct, shift, cue: cueIndex });
    if (this.seen.length > WINDOW) this.seen.shift();
    return this.verdict();
  }

  verdict(): number | null {
    const n = this.seen.length;
    if (!n || this.seen.filter((s) => s.direct).length / n > MAX_DIRECT) return null;
    const votes = new Map<number, Seen[]>();
    for (const s of this.seen) if (s.shift !== null) votes.set(s.shift, [...(votes.get(s.shift) ?? []), s]);
    const [shift, frames] = [...votes].sort((a, b) => b[1].length - a[1].length)[0] ?? [null, []];
    if (shift === null || frames.length < MIN_VOTES || frames.length / n < MIN_SHARE) return null;
    return new Set(frames.map((f) => f.cue)).size >= MIN_CUES ? shift : null;
  }

  reset() {
    this.seen = [];
  }
}

export type ShiftAdvice =
  /** The capo seems to be on `actual` (0 = none) instead of `wanted`. */
  | { kind: 'capo'; actual: number; wanted: number }
  /** The whole guitar sounds `semitones` off: tuning, not the capo. */
  | { kind: 'tuning'; semitones: number };

/** Highest fret a capo is put on in practice. */
const MAX_CAPO = 9;

/** What a shift most likely means for a song played with a capo on `capo`. */
export function shiftAdvice(shift: number, capo: number): ShiftAdvice {
  const actual = capo + shift;
  return actual >= 0 && actual <= MAX_CAPO ? { kind: 'capo', actual, wanted: capo } : { kind: 'tuning', semitones: shift };
}
