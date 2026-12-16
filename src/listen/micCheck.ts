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
  private elapsed = 0;

  push(level: number, peak: number, seconds: number) {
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
    const verdict: MicVerdict = noise < 1e-7 && level === 0 ? 'silent' : noise > 0.03 ? 'noisy' : level === 0 ? 'quiet' : this.peak > 0.98 ? 'loud' : level < noise * 4 ? 'noisy' : level < 0.01 ? 'quiet' : 'good';
    this.result = { verdict, gate: this.gate() };
    this.stage = 'done';
    this.progress = 1;
  }
}
