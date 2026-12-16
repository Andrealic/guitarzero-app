import type { Timeline, TimelineEvent } from './types';

/**
 * The transport counts beats from the moment playback starts. Every lap is a
 * count-in followed by the looped bars, so lap length never changes.
 */
export interface LoopSpec {
  startBeat: number;
  endBeat: number;
  countIn: number;
  laps: number;
}

export type Located =
  | { phase: 'countIn' | 'play'; lap: number; beat: number; countBeat: number }
  | { phase: 'done'; lap: number; beat: number; countBeat: number };

export type Scheduled =
  | { t: number; type: 'click'; accent: boolean; countIn: boolean }
  | { t: number; type: 'event'; event: TimelineEvent };

const EPS = 1e-6;

export const lapLength = (s: LoopSpec) => s.countIn + s.endBeat - s.startBeat;

export function loopFromBars(t: Timeline, startBar: number, endBar: number, countIn: number, laps: number): LoopSpec {
  return { startBeat: startBar * t.beatsPerBar, endBeat: (endBar + 1) * t.beatsPerBar, countIn, laps };
}

/**
 * Where to restart after a pause: one bar before the bar that was playing, so
 * the player has a lead-in. In the first bar that lead-in is the count-in.
 */
export function resumeBeat(spec: LoopSpec, lap: number, songBeat: number): number {
  const barsIn = Math.max(0, Math.floor((songBeat - spec.startBeat) / spec.countIn + EPS));
  return lap * lapLength(spec) + barsIn * spec.countIn;
}

export function locate(t: number, spec: LoopSpec): Located {
  const len = lapLength(spec);
  const clamped = Math.max(0, t);
  const lap = Math.floor(clamped / len + EPS);
  if (lap >= spec.laps) return { phase: 'done', lap: spec.laps, beat: spec.endBeat, countBeat: 0 };
  const inner = Math.max(0, clamped - lap * len);
  const beat = spec.startBeat + inner - spec.countIn;
  return inner < spec.countIn - EPS
    ? { phase: 'countIn', lap, beat, countBeat: Math.floor(inner + EPS) + 1 }
    : { phase: 'play', lap, beat, countBeat: 0 };
}

/** Everything that must sound in the transport window [from, to). */
export function scheduleWindow(from: number, to: number, spec: LoopSpec, events: TimelineEvent[], beatsPerBar: number): Scheduled[] {
  const out: Scheduled[] = [];
  const len = lapLength(spec);
  const firstLap = Math.max(0, Math.floor(from / len));
  for (let lap = firstLap; lap < spec.laps && lap * len < to; lap++) {
    const lapStart = lap * len;
    const add = (t: number, item: Scheduled) => {
      if (t >= from - EPS && t < to - EPS) out.push(item);
    };
    for (let b = 0; b < len - EPS; b++) {
      const t = lapStart + b;
      const countIn = b < spec.countIn;
      const inBar = countIn ? b : b - spec.countIn;
      add(t, { t, type: 'click', accent: inBar % beatsPerBar === 0, countIn });
    }
    for (const event of events) {
      if (event.beat < spec.startBeat - EPS || event.beat >= spec.endBeat - EPS) continue;
      const t = lapStart + spec.countIn + event.beat - spec.startBeat;
      add(t, { t, type: 'event', event });
    }
  }
  return out.sort((a, b) => a.t - b.t);
}
