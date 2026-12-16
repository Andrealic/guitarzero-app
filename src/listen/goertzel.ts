import { midiToFreq } from '@/music/theory';

/** E2 (low E, capo off) to E5. Higher partials add little for open chords. */
export const LOW_MIDI = 40;
export const HIGH_MIDI = 76;
const WORK_RATE = 11025;

/**
 * Measures the strength of every semitone in a frame with the Goertzel
 * algorithm: one cheap resonator per note instead of a full spectrum.
 */
export class NoteAnalyser {
  private window = new Float32Array(0);
  private work = new Float32Array(0);
  private coefficients: number[] = [];
  private key = '';

  /** Returns one magnitude per semitone, scaled so a full-range sine gives about 1. */
  analyse(frame: Float32Array, sampleRate: number): number[] {
    const factor = Math.max(1, Math.floor(sampleRate / WORK_RATE));
    const n = Math.floor(frame.length / factor);
    const key = `${sampleRate}/${n}`;
    if (key !== this.key) this.setUp(sampleRate / factor, n, key);

    // Average neighbours to lower the rate, then apply the window once.
    const work = this.work;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j < factor; j++) sum += frame[i * factor + j];
      work[i] = (sum / factor) * this.window[i];
    }
    return this.coefficients.map((c) => {
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < n; i++) {
        const s0 = work[i] + c * s1 - s2;
        s2 = s1;
        s1 = s0;
      }
      return (4 * Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2))) / n;
    });
  }

  private setUp(rate: number, n: number, key: string) {
    this.key = key;
    this.work = new Float32Array(n);
    this.window = Float32Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
    this.coefficients = [];
    for (let midi = LOW_MIDI; midi <= HIGH_MIDI; midi++) this.coefficients.push(2 * Math.cos((2 * Math.PI * midiToFreq(midi)) / rate));
  }
}
