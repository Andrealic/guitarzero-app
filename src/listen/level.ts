/** Samples at or above this are taken as the converter's ceiling: the wave is cut flat there. */
export const CEILING = 0.98;
/** A frame with this many samples at the ceiling is distorted. One alone can be a lucky peak. */
const CLIPPED_SAMPLES = 3;

/** Below this level (RMS) a guitar is hard to tell from the room. About -40 dBFS. */
export const QUIET_LEVEL = 0.01;
/** Above this level strums leave little headroom and start to distort. About -12 dBFS. */
export const LOUD_LEVEL = 0.25;

export type LevelZone = 'quiet' | 'good' | 'loud';

export function peakOf(frame: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < frame.length; i++) peak = Math.max(peak, Math.abs(frame[i]));
  return peak;
}

/** The frame hit the ceiling of the converter: the microphone is set too high. */
export function isClipped(frame: Float32Array): boolean {
  let count = 0;
  for (let i = 0; i < frame.length; i++) if (Math.abs(frame[i]) >= CEILING && ++count >= CLIPPED_SAMPLES) return true;
  return false;
}

export function levelZone(level: number): LevelZone {
  return level < QUIET_LEVEL ? 'quiet' : level > LOUD_LEVEL ? 'loud' : 'good';
}

const FLOOR_DB = -60;

/** Position of a level on a meter, 0 to 1, in decibels: equal steps of loudness look equal. */
export function meterPosition(level: number): number {
  const db = 20 * Math.log10(Math.max(level, 1e-6));
  return Math.max(0, Math.min(1, (db - FLOOR_DB) / -FLOOR_DB));
}

/** Frames looked at together, about three seconds. */
const WATCH_FRAMES = 32;
/** Share of distorted frames that raises the warning. */
const WARN_SHARE = 0.15;

/**
 * Watches the frames of a practice session for distortion. The warning comes
 * up after a few distorted strums, not one, and goes away once the last few
 * seconds are clean.
 */
export class ClipWatch {
  private recent: boolean[] = [];
  private warning = false;

  push(clipped: boolean): boolean {
    this.recent.push(clipped);
    if (this.recent.length > WATCH_FRAMES) this.recent.shift();
    const count = this.recent.filter(Boolean).length;
    if (count / WATCH_FRAMES >= WARN_SHARE) this.warning = true;
    else if (count === 0) this.warning = false;
    return this.warning;
  }

  reset() {
    this.recent = [];
    this.warning = false;
  }
}
