import { chordNotes, CHORDS } from '@/music/chords';
import type { Cue } from '@/music/cues';
import { CueMatcher, type Heard } from './matcher';

/** What the player hears back after pressing Try on a chord. */
export type TryAnswer =
  /** Nothing to say yet. */
  | { kind: 'listening' }
  | { kind: 'right' }
  /** `missing`: the one string of the chord that seems not to ring, or null. Octaves can hide each other: a hint, not a fact. */
  | { kind: 'wrong'; missing: number | null }
  /** No sound since Try was pressed. */
  | { kind: 'nothing' };

/** Without any sound for this long, the player hears that nothing comes in. */
export const NOTHING_SECONDS = 5;
/** Without any sound for this long, the microphone turns off. */
export const IDLE_SECONDS = 30;
/** How long the chord played by Hear rings from the speaker, with a margin: see `previewNotes`. */
export const PREVIEW_SECONDS = 2.8;
/** A strum is a jump in loudness by this much over the last few frames. */
const ONSET = 1.5;
/** Frames the jump is measured against. Frames overlap, so an attack spreads over two. */
const HISTORY = 3;
/** Frames after a strum in which another cannot start: its attack is still rising. */
const REFRACTORY = 3;
/** Sounding frames of one strum looked at before answering, about 0.4 s. */
const DECIDE = 4;
/** Frames that must match for the strum to be right. One alone can be luck. */
const AGREE = 2;
/** Share of the frames of a strum in which a string must be missing to name it. */
const MISSING_SHARE = 0.6;

/**
 * How much better another known chord may fit before the tried one is
 * rejected. Smaller than in practice: playing Em when Em7 is asked must not
 * pass, and the vote over a few frames of each strum makes up for the frames
 * lost.
 */
export const TRY_MARGIN = 0.01;

/** One chord on its own, to be compared with the microphone. */
export function chordCue(name: string): Cue {
  return { beat: 0, label: name, chord: name, notes: chordNotes(name) };
}

/**
 * A matcher for one chord tried on its own. The other known chords are its
 * rivals, so a chord that sounds close but fits another shape better is not
 * taken for the right one.
 */
export function chordMatcher(name: string, capo: number, rivals: readonly string[] = Object.keys(CHORDS)): CueMatcher {
  return new CueMatcher([...new Set([name, ...rivals])].map(chordCue), capo, { margin: TRY_MARGIN });
}

/**
 * Turns the frames heard while a chord is tried into one answer per strum.
 * Feed it every frame with what the matcher heard; it finds the strums by
 * their attack, looks at the first few frames of each and answers.
 */
export class ChordTryJudge {
  answer: TryAnswer = { kind: 'listening' };
  /** Strums answered so far. A new answer, even the same as before, raises it. */
  strums = 0;
  /** Seconds since the last sounding frame. */
  private quiet = 0;
  private levels: number[] = [];
  private sinceStrum = Infinity;
  private strum: Heard[] | null = null;
  private deaf = 0;
  private answered = false;

  /** `strings`: the strings the chord plays, 0 = low E. */
  constructor(private readonly strings: readonly number[]) {}

  /**
   * Adds a frame `seconds` long. Returns true when it is time to stop
   * listening: nothing sounded for `IDLE_SECONDS`.
   */
  push(heard: Heard, level: number, seconds: number): boolean {
    if (this.deaf > 0) {
      this.deaf -= seconds;
      return false;
    }
    const before = this.levels.length ? Math.min(...this.levels) : null;
    this.levels.push(level);
    if (this.levels.length > HISTORY) this.levels.shift();
    this.sinceStrum++;
    this.quiet = heard.sounding ? 0 : this.quiet + seconds;
    if (heard.sounding && before !== null && this.sinceStrum >= REFRACTORY && level > before * ONSET) {
      this.strum = [];
      this.sinceStrum = 0;
    }
    if (this.strum) {
      if (heard.sounding) this.strum.push(heard);
      this.decide(!heard.sounding);
    }
    if (this.answer.kind === 'nothing' && heard.sounding) this.answer = { kind: 'listening' };
    if (!this.answered && this.quiet >= NOTHING_SECONDS) this.answer = { kind: 'nothing' };
    return this.quiet >= IDLE_SECONDS;
  }

  /**
   * Ignores the next `seconds` of sound: the chord plays from the speaker, and
   * the microphone must not take it for the player. A strum under way is dropped.
   */
  ignore(seconds: number) {
    this.deaf = seconds;
    this.levels = [];
    this.strum = null;
    this.quiet = 0;
  }

  /** `ended`: the sound stopped, so no more frames come for this strum. */
  private decide(ended: boolean) {
    const frames = this.strum;
    if (!frames) return;
    const matches = frames.filter((h) => h.match).length;
    if (matches >= AGREE) this.answer = { kind: 'right' };
    else if (frames.length >= DECIDE || (ended && frames.length >= AGREE)) this.answer = { kind: 'wrong', missing: this.missing(frames) };
    else {
      // Too short to judge: a tap or a click.
      if (ended) this.strum = null;
      return;
    }
    this.answered = true;
    this.strums++;
    this.strum = null;
  }

  /** The string of the chord missing from most frames, when it is the only one. */
  private missing(frames: Heard[]): number | null {
    const gone = this.strings.filter((s) => frames.filter((h) => !h.strings[s]).length / frames.length >= MISSING_SHARE);
    return gone.length === 1 ? gone[0] : null;
  }
}
