import type { LapHeard } from '@/listen/lapScore';
import { cueIndexAt, type Cue } from '@/music/cues';
import type { Trouble } from '@/music/types';
import type { Rating } from '@/state/progress';

/**
 * The review after a lap, from what the microphone heard and the song's own
 * notes on its hard spots. Nothing here is made up: with the microphone off
 * there are no numbers. Plain logic.
 */
export interface LapReview {
  /** Bar to look at, counted from 0. */
  bar: number;
  /** The change to show on the neck. */
  cue: Cue | undefined;
  /** What the microphone recognised. Null when it was off. */
  heard: LapHeard | null;
  /** Label of the change the microphone missed most. */
  missed: string | null;
  /** The song's own note on a hard spot inside the loop. */
  trouble: Trouble | null;
  clean: boolean;
}

/** Bars counted from 0, both included. */
export function lapReview(troubles: Trouble[], cues: Cue[], beatsPerBar: number, startBar: number, endBar: number, heard: LapHeard | null, rating: Rating | undefined): LapReview {
  const start = startBar * beatsPerBar;
  const end = (endBar + 1) * beatsPerBar;
  const inLoop = cues.filter((c) => c.beat >= start - 1e-6 && c.beat < end - 1e-6);
  const trouble = troubles.find((t) => t.bar >= startBar && t.bar <= endBar) ?? null;
  const missed = heard?.missed[0] ?? null;
  const missedCue = missed === null ? undefined : inLoop.find((c) => c.label === missed);
  const bar = missedCue ? Math.floor(missedCue.beat / beatsPerBar + 1e-6) : trouble?.bar ?? startBar;
  const inBar = inLoop.filter((c) => c.beat >= bar * beatsPerBar - 1e-6 && c.beat < (bar + 1) * beatsPerBar - 1e-6);
  const cue = missedCue
    ?? inBar.find((c) => c.chord && c.chord === trouble?.chord)
    ?? inBar[Math.floor(inBar.length / 2)]
    ?? cues[cueIndexAt(cues, bar * beatsPerBar)];
  return { bar, cue, heard, missed, trouble, clean: rating === 'clean' };
}
