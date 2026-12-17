import { DEFAULT_GATE } from './micCheck';

/** Frames come every 0.093 seconds, the hop of the listener. */
const FRAMES_PER_SECOND = 1 / 0.093;
/** The gate sits this far above the noise floor, as in the mic check. */
const ABOVE_FLOOR = 2.5;
/** Sound this far above the floor, 6 dB, counts as playing. */
const PLAYING_OVER_FLOOR = 2;
/**
 * While there is playing, the gate stays under this share of its level, 12 dB
 * under: the same margin the mic check asks between guitar and room.
 */
const UNDER_PLAYING = 0.25;
/** Never under this, so silence or a muted input does not open the gate to nothing. */
const MIN_GATE = DEFAULT_GATE / 2;
/** Recent playing level: a high percentile over the last three seconds. */
const WINDOW = Math.round(3 * FRAMES_PER_SECOND);
const PERCENTILE = 0.9;
/** The floor drops to a quieter frame quickly, a third of the way each frame (in decibels). */
const FALL = 0.33;
/** It climbs back slowly, 3 dB a second, and only while nobody plays. */
const RISE = 10 ** (3 / 20 / FRAMES_PER_SECOND);

/**
 * The level under which sound counts as silence, following the room during
 * practice. The noise floor comes from the quietest frames: it drops quickly
 * when the input gets quieter and climbs back slowly, never above where the mic
 * check put it. While there is playing, the gate also stays well under the
 * recent playing level, so a lower input volume does not turn playing into
 * silence.
 */
export class GateTracker {
  private floor: number;
  private readonly ceiling: number;
  private recent: number[] = [];

  constructor(initialGate: number) {
    this.ceiling = Math.max(MIN_GATE, initialGate) / ABOVE_FLOOR;
    this.floor = this.ceiling;
  }

  /** Feed every frame's rms level (and the frame's peak if useful); returns the gate to use for this frame. */
  push(level: number, _peak: number): number {
    this.recent.push(level);
    if (this.recent.length > WINDOW) this.recent.shift();
    const playing = this.playing();
    const isPlaying = playing > this.floor * PLAYING_OVER_FLOOR;
    if (level < this.floor) this.floor = Math.max(MIN_GATE / ABOVE_FLOOR, this.floor * (Math.max(level, 1e-9) / this.floor) ** FALL);
    else if (!isPlaying) this.floor = Math.min(level, this.ceiling, this.floor * RISE);
    const gate = this.floor * ABOVE_FLOOR;
    return Math.max(MIN_GATE, isPlaying ? Math.min(gate, playing * UNDER_PLAYING) : gate);
  }

  private playing(): number {
    const sorted = [...this.recent].sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * PERCENTILE))];
  }
}
