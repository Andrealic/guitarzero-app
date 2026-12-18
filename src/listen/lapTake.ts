/**
 * The sound of the last laps, kept in memory so the player can send one for a
 * deeper analysis. Nothing is stored or sent from here. Plain logic: the caller
 * passes every frame with the lap and the song beat it was heard at.
 */

/** Rate the lap is kept at: plenty for a guitar, and small to send. */
export const LAP_RATE = 16000;
/** Longest lap kept. Longer laps keep their first minute and a half. */
export const MAX_LAP_SECONDS = 90;
/** Finished laps kept in memory besides the one being played: two laps in all. */
const KEPT = 1;

export interface LapSound {
  lap: number;
  sampleRate: number;
  samples: Int16Array;
  /** Song beat at the start of each block of samples, and the samples in each block. */
  beats: number[];
  blockSize: number;
  /** Some of the lap was silenced: the guide guitar played through the speakers. */
  silenced: boolean;
}

interface Open {
  lap: number;
  samples: Int16Array;
  filled: number;
  beats: number[];
  silenced: boolean;
}

const toInt16 = (x: number) => Math.max(-32768, Math.min(32767, Math.round(x * 32767)));

export class LapTake {
  private open: Open | null = null;
  private readonly done: LapSound[] = [];
  private rate = 0;
  private factor = 1;
  private blockSize = 0;

  /**
   * One microphone frame. Only the newest `hopSeconds` are new: frames overlap.
   * `keep`: false while the guide guitar plays through the speakers; its sound
   * is not the player's, so it becomes silence and the lap says so.
   */
  frame(lap: number, beat: number, frame: Float32Array, sampleRate: number, hopSeconds: number, keep: boolean) {
    if (sampleRate !== this.rate) {
      this.rate = sampleRate;
      this.factor = Math.max(1, Math.floor(sampleRate / LAP_RATE));
      this.open = null;
    }
    if (this.open && this.open.lap !== lap) this.close();
    const hop = Math.min(frame.length, Math.max(1, Math.round(sampleRate * hopSeconds)));
    const block = Math.floor(hop / this.factor);
    this.blockSize = block;
    this.open ??= { lap, samples: new Int16Array(Math.ceil(MAX_LAP_SECONDS * (sampleRate / this.factor))), filled: 0, beats: [], silenced: false };
    const open = this.open;
    if (open.filled + block > open.samples.length) return;
    const fresh = frame.subarray(frame.length - hop);
    for (let i = 0; i < block; i++) {
      let sum = 0;
      for (let k = 0; k < this.factor; k++) sum += fresh[i * this.factor + k];
      open.samples[open.filled + i] = keep ? toInt16(sum / this.factor) : 0;
    }
    if (!keep) open.silenced = true;
    open.filled += block;
    open.beats.push(beat);
  }

  /** The sound of a lap, if it is still in memory. */
  take(lap: number): LapSound | null {
    if (this.open?.lap === lap) return this.snapshot(this.open);
    return this.done.find((l) => l.lap === lap) ?? null;
  }

  /** Forgets everything: new loop bars start new laps. */
  clear() {
    this.open = null;
    this.done.length = 0;
  }

  private close() {
    if (this.open?.filled) this.done.push(this.snapshot(this.open));
    while (this.done.length > KEPT) this.done.shift();
    this.open = null;
  }

  private snapshot(open: Open): LapSound {
    return { lap: open.lap, sampleRate: this.rate / this.factor, samples: open.samples.slice(0, open.filled), beats: [...open.beats], blockSize: this.blockSize, silenced: open.silenced };
  }
}

/** Seconds into the lap's sound where the song reached `beat`, or null if the lap never got there. */
export function secondsAt(sound: LapSound, beat: number): number | null {
  const i = sound.beats.findIndex((b) => b >= beat - 1e-3);
  return i < 0 ? null : (i * sound.blockSize) / sound.sampleRate;
}
