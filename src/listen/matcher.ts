import type { Cue } from '@/music/cues';
import { fretToMidi, midiToFreq } from '@/music/theory';
import { HIGH_MIDI, LOW_MIDI, NoteAnalyser } from './goertzel';

/** Relative strength of the first partials of a plucked nylon string. */
const PARTIALS = [1, 0.6, 0.35, 0.2];
/** Lowest similarity that counts. Kept low on purpose: a near miss should pass. */
export const MATCH = 0.72;
/** How much better another chord of the song may fit before we reject. */
export const MARGIN = 0.05;
/** Notes stand out from the background; voices, taps and hiss do not. */
const STAND_OUT = 4;

export interface Heard {
  /** Loud enough to be judged. */
  sounding: boolean;
  match: boolean;
  similarity: number;
  /** Per string: its note is present. Octaves can hide each other, so it is only a hint. */
  strings: boolean[];
}

const SILENT = (): Heard => ({ sounding: false, match: false, similarity: 0, strings: Array(6).fill(false) });

interface Template {
  id: string;
  vector: number[];
}

export const cueId = (cue: Cue) => cue.notes.map((n) => `${n.s}:${n.f}`).join(' ');

/** Compresses loudness so one ringing string does not hide the others. */
function normalise(magnitudes: readonly number[]): number[] {
  const v = magnitudes.map(Math.sqrt);
  const length = Math.hypot(...v) || 1;
  return v.map((x) => x / length);
}

/** Folds the semitones into 12 pitch classes: robust to strumming and strings left out. */
function chroma(magnitudes: readonly number[]): number[] {
  const out = Array<number>(12).fill(0);
  magnitudes.forEach((m, i) => (out[(LOW_MIDI + i) % 12] += m));
  return normalise(out);
}

const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i], 0);

/** Thresholds of the matcher. Changeable to replay a recorded session with other values. */
export interface MatchTuning {
  match: number;
  margin: number;
  standOut: number;
}

export const MATCH_TUNING: MatchTuning = { match: MATCH, margin: MARGIN, standOut: STAND_OUT };

/**
 * Template vectors already made, by chord, capo, rate and frame size. Songs
 * share most chords, so a song opened later, a replay or a test reuses them:
 * making one costs as much as analysing a few hundred frames.
 */
const madeTemplates = new Map<string, number[]>();

export class CueMatcher {
  private readonly analyser = new NoteAnalyser();
  private templates: Template[] = [];
  private rate = 0;
  private size = 0;
  private readonly vocabulary: Map<string, Cue>;
  private readonly tuning: MatchTuning;

  constructor(cues: Cue[], private readonly capo: number, tuning: Partial<MatchTuning> = {}) {
    this.vocabulary = new Map(cues.map((c) => [cueId(c), c]));
    this.tuning = { ...MATCH_TUNING, ...tuning };
  }

  /** Compares a frame with what should be sounding. */
  listen(frame: Float32Array, sampleRate: number, expected: Cue, level: number, gate: number): Heard {
    return level < gate ? SILENT() : this.judge(this.analyse(frame, sampleRate), expected, level, gate);
  }

  /** One magnitude per semitone, from LOW_MIDI up. Analyse a frame once, then judge it against each cue. */
  analyse(frame: Float32Array, sampleRate: number): number[] {
    this.prepare(sampleRate, frame.length);
    return this.analyser.analyse(frame, sampleRate);
  }

  /** A note sounds, whichever it is: loud enough, with a pitch that stands out. A click or a noise does not. */
  sounds(magnitudes: readonly number[] | null, level: number, gate: number): boolean {
    if (!magnitudes || level < gate) return false;
    const peak = Math.max(...magnitudes);
    const median = [...magnitudes].sort((a, b) => a - b)[magnitudes.length >> 1];
    return peak >= median * this.tuning.standOut;
  }

  /**
   * Compares the magnitudes of a frame with what should be sounding. Null
   * magnitudes are a frame that was not analysed. A recorded session is judged
   * again after `prepare`, with the rate and size of its frames.
   */
  judge(magnitudes: readonly number[] | null, expected: Cue, level: number, gate: number): Heard {
    if (!magnitudes || !this.sounds(magnitudes, level, gate)) return SILENT();
    const peak = Math.max(...magnitudes);
    const heard = this.vector(magnitudes);
    const id = cueId(expected);
    let similarity = 0;
    let best = 0;
    for (const t of this.templates) {
      const score = dot(heard, t.vector);
      best = Math.max(best, score);
      if (t.id === id) similarity = score;
    }
    const strings = Array<boolean>(6).fill(false);
    for (const n of expected.notes) {
      const m = magnitudes[fretToMidi(n, this.capo) - LOW_MIDI];
      strings[n.s] = m !== undefined && m > peak * 0.12;
    }
    return { sounding: true, match: similarity >= this.tuning.match && similarity >= best - this.tuning.margin, similarity, strings };
  }

  /** Half pitch classes, half exact notes: the second half tells a G from an Em7. */
  private vector(magnitudes: readonly number[]): number[] {
    return [...chroma(magnitudes), ...normalise(magnitudes)].map((x) => x * Math.SQRT1_2);
  }

  /** Templates go through the same analysis as the microphone, so they share its blur. */
  prepare(rate: number, size: number) {
    if (rate === this.rate && size === this.size) return;
    this.rate = rate;
    this.size = size;
    this.templates = [...this.vocabulary].map(([id, cue]) => {
      const key = `${id}|${this.capo}|${rate}|${size}`;
      const made = madeTemplates.get(key);
      if (made) return { id, vector: made };
      const frame = new Float32Array(size);
      cue.notes.forEach((n, k) => {
        const f0 = midiToFreq(fretToMidi(n, this.capo));
        PARTIALS.forEach((gain, p) => {
          const f = f0 * (p + 1);
          if (f > midiToFreq(HIGH_MIDI + 1)) return;
          const step = (2 * Math.PI * f) / rate;
          for (let i = 0; i < size; i++) frame[i] += 0.1 * gain * Math.sin(step * i + k * 1.7 + p);
        });
      });
      const vector = this.vector(this.analyser.analyse(frame, rate));
      madeTemplates.set(key, vector);
      return { id, vector };
    });
  }
}
