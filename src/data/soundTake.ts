import type { SoundIndex } from './model';
import { encodeWav } from './wav';

/** The rate the sound is kept at, or the nearest above it that divides the microphone's rate. Twice what the analyser uses, for future ideas. */
export const SOUND_RATE = 22050;
/** Sound kept before the first note of a stretch, so its attack is not cut. */
export const PRE_ROLL = 0.5;
/** Sound kept after the last note of a stretch: the strings ring on. */
export const POST_ROLL = 1;
/** Longest file. Five minutes at 24 kHz is about 14 MB, well under any upload limit. */
export const CHUNK_SECONDS = 300;
/** Most sound kept per session, as for the frames: about forty minutes. */
export const MAX_SOUND_SECONDS = 2400;
/** Sounding frames in a row that make a note, so a metronome click alone is not playing. As in PlayClock. */
const FRAMES_FOR_NOTE = 2;

const round = (x: number) => Math.round(x * 1000) / 1000;
const toInt16 = (x: number) => Math.max(-32768, Math.min(32767, Math.round(x * 32767)));

interface Block {
  t: number;
  samples: Int16Array;
}

/**
 * The raw sound of a session, kept only while the player plays: from half a
 * second before a note to a second after the last one. Silence, pauses and the
 * count-in are dropped. The caller says, frame by frame, whether the frame
 * sounded and whether it may be kept at all (not while the guide guitar plays
 * through the speakers). Plain logic: the caller passes the time.
 */
export class SoundTake {
  private rate = 0;
  private factor = 1;
  private outRate = 0;
  private sum = 0;
  private summed = 0;
  private waiting: Block[] = [];
  private run = 0;
  private lastNote = -Infinity;
  private open = false;
  /** The next block goes on with the stretch of the last one. */
  private continues = false;
  private chunk: Int16Array | null = null;
  private filled = 0;
  private readonly files: Uint8Array[] = [];
  private readonly chunks: SoundIndex['chunks'] = [];
  private readonly segments: SoundIndex['segments'] = [];
  private kept = 0;
  private truncated = false;

  /**
   * One microphone frame. `t`: seconds from the start of the session, at the
   * end of the frame. Only the newest `hopSeconds` of the frame are new: frames
   * overlap.
   */
  frame(t: number, frame: Float32Array, sampleRate: number, hopSeconds: number, sounding: boolean) {
    if (this.truncated) return;
    if (sampleRate !== this.rate) this.setUp(sampleRate);
    const hop = Math.min(frame.length, Math.max(1, Math.round(sampleRate * hopSeconds)));
    const block = { t: t - hop / sampleRate, samples: this.lower(frame.subarray(frame.length - hop)) };
    this.run = sounding ? this.run + 1 : 0;
    if (this.run >= FRAMES_FOR_NOTE) this.lastNote = t;
    if (this.open) {
      this.append(block);
      if (t - this.lastNote > POST_ROLL) this.close();
      return;
    }
    this.waiting.push(block);
    while (this.waiting.length > 1 && block.t - this.waiting[1].t >= PRE_ROLL) this.waiting.shift();
    if (this.lastNote !== t) return;
    this.open = true;
    for (const b of this.waiting) this.append(b);
    this.waiting = [];
  }

  /** Frames stopped or may not be kept: a pause, a seek, the count-in, the guide guitar on the speakers. */
  pause() {
    this.close();
    this.waiting = [];
    this.run = 0;
    this.sum = 0;
    this.summed = 0;
  }

  /** Ends the take. Null index when nothing was kept. */
  finish(): { index: SoundIndex | null; files: Uint8Array[] } {
    this.pause();
    this.flush();
    if (!this.chunks.length) return { index: null, files: [] };
    return {
      index: {
        format: 'wav',
        sampleRate: this.outRate,
        seconds: round(this.kept / this.outRate),
        chunks: this.chunks.map((c) => ({ ...c })),
        segments: this.segments.map((s) => ({ ...s, t: round(s.t), seconds: round(s.seconds), at: round(s.at) })),
        truncated: this.truncated,
      },
      files: [...this.files],
    };
  }

  private setUp(rate: number) {
    this.pause();
    this.flush();
    this.rate = rate;
    this.factor = Math.max(1, Math.floor(rate / SOUND_RATE));
    this.outRate = Math.round(rate / this.factor);
  }

  /** To the lower rate, by averaging neighbours, as the analyser does. */
  private lower(samples: Float32Array): Int16Array {
    const out: number[] = [];
    for (let i = 0; i < samples.length; i++) {
      this.sum += samples[i];
      if (++this.summed < this.factor) continue;
      out.push(toInt16(this.sum / this.factor));
      this.sum = 0;
      this.summed = 0;
    }
    return Int16Array.from(out);
  }

  private append(block: Block) {
    let from = 0;
    while (from < block.samples.length) {
      if (this.kept >= MAX_SOUND_SECONDS * this.outRate) {
        this.truncated = true;
        this.close();
        return;
      }
      this.chunk ??= new Int16Array(CHUNK_SECONDS * this.outRate);
      const take = Math.min(block.samples.length - from, this.chunk.length - this.filled, MAX_SOUND_SECONDS * this.outRate - this.kept);
      const chunkIndex = this.chunks.length;
      let segment = this.segments[this.segments.length - 1];
      // A new stretch, or the same one going on in the next file.
      if (!segment || segment.chunk !== chunkIndex || !this.continues) {
        segment = { t: block.t + from / this.outRate, seconds: 0, chunk: chunkIndex, at: this.filled / this.outRate };
        this.segments.push(segment);
      }
      this.continues = true;
      this.chunk.set(block.samples.subarray(from, from + take), this.filled);
      this.filled += take;
      this.kept += take;
      segment.seconds += take / this.outRate;
      from += take;
      if (this.filled === this.chunk.length) this.flush();
    }
  }

  private close() {
    this.open = false;
    this.continues = false;
  }

  private flush() {
    if (!this.chunk || !this.filled) return;
    const file = encodeWav(this.chunk.slice(0, this.filled), this.outRate);
    this.chunks.push({ name: `audio-${String(this.chunks.length).padStart(3, '0')}.wav`, seconds: round(this.filled / this.outRate), bytes: file.length });
    this.files.push(file);
    this.chunk = null;
    this.filled = 0;
  }
}
