import { LOUD_LEVEL, QUIET_LEVEL } from './level';

export type MicVerdict = 'good' | 'noisy' | 'quiet' | 'loud' | 'silent';
export type MicStage = 'room' | 'play' | 'done';

export interface MicResult {
  verdict: MicVerdict;
  /** Level above which sound is treated as playing. */
  gate: number;
}

export const DEFAULT_GATE = 0.006;
const ROOM_SECONDS = 1.5;
const PLAY_SECONDS = 4;
/** Enough loud frames to judge, about half a second. */
const ENOUGH = 6;
/** A peak this close to the ceiling leaves no headroom: a harder strum will distort. */
const HEADROOM = 0.9;
/** Distorted strums that make the verdict, out of the loud ones. */
const CLIPPED_SHARE = 0.2;

/**
 * Two short measurements: the room while nobody plays, then a few strums. Feed
 * it frames; it decides by itself when each part is over.
 */
export class MicCheck {
  stage: MicStage = 'room';
  result: MicResult | null = null;
  /** 0 to 1 within the current stage. */
  progress = 0;
  private room: number[] = [];
  private loud: number[] = [];
  private peak = 0;
  private clipped = 0;
  private elapsed = 0;

  /** `clipped`: the frame hit the ceiling of the converter, see `isClipped`. */
  push(level: number, peak: number, seconds: number, clipped = false) {
    if (this.stage === 'done') return;
    this.elapsed += seconds;
    if (this.stage === 'room') {
      this.room.push(level);
      this.progress = Math.min(1, this.elapsed / ROOM_SECONDS);
      if (this.elapsed >= ROOM_SECONDS) {
        this.stage = 'play';
        this.elapsed = 0;
        this.progress = 0;
      }
      return;
    }
    if (level > this.gate()) {
      this.loud.push(level);
      this.peak = Math.max(this.peak, peak);
      if (clipped) this.clipped++;
    }
    this.progress = Math.min(1, Math.max(this.loud.length / ENOUGH, this.elapsed / PLAY_SECONDS));
    if (this.loud.length >= ENOUGH || this.elapsed >= PLAY_SECONDS) this.finish();
  }

  /** Median room level: one cough does not spoil the check. */
  private noise(): number {
    return [...this.room].sort((a, b) => a - b)[Math.floor(this.room.length / 2)] ?? 0;
  }

  private gate(): number {
    return Math.max(DEFAULT_GATE / 2, this.noise() * 2.5);
  }

  private finish() {
    const noise = this.noise();
    const level = this.loud.length ? this.loud.reduce((a, b) => a + b, 0) / this.loud.length : 0;
    // Too loud is checked before the rest: a distorted guitar is not recognised, even in a quiet room.
    const tooLoud = this.peak >= HEADROOM || level > LOUD_LEVEL || (this.loud.length > 0 && this.clipped / this.loud.length >= CLIPPED_SHARE);
    // A high input volume also lifts the room, so a hot input must not pass for a noisy room: the advice would be the opposite.
    const verdict: MicVerdict = noise < 1e-7 && level === 0 ? 'silent' : level > 0 && tooLoud ? 'loud' : noise > 0.03 ? 'noisy' : level === 0 ? 'quiet' : level < noise * 4 ? 'noisy' : level < QUIET_LEVEL ? 'quiet' : 'good';
    this.result = { verdict, gate: this.gate() };
    this.stage = 'done';
    this.progress = 1;
  }
}
