import type { Cue } from '@/music/cues';
import type { Rating } from '@/state/progress';

export interface LapHeard {
  hits: number;
  total: number;
  /** Labels of the changes that were not recognised, most frequent first. */
  missed: string[];
}

/** Share of recognised changes that counts as a clean lap. Lenient on purpose. */
export const CLEAN_SHARE = 0.75;
/** Seconds before and after a change in which playing it still counts. */
export const GRACE = 0.2;
/**
 * Share of a change during which it must be recognised. One lucky frame is not
 * enough, but a late or short chord still passes.
 */
const NEEDED_SHARE = 0.25;
const MAX_NEEDED = 5;

/** Remembers which changes of the current lap were recognised. */
export class LapScore {
  private hits = new Set<number>();
  private votes = new Map<number, number>();

  constructor(private readonly cues: Cue[], private readonly startBeat: number, private readonly endBeat: number) {}

  /** Indexes of the cues that may be sounding at a beat, the current one first. */
  candidates(beat: number, graceBeats: number): number[] {
    const inLoop = (i: number) => this.cues[i].beat >= this.startBeat - 1e-6 && this.cues[i].beat < this.endBeat - 1e-6;
    const until = (i: number) => this.cues[i + 1]?.beat ?? this.endBeat;
    const out = this.cues.flatMap((c, i) => (inLoop(i) && beat >= c.beat - graceBeats && beat < Math.min(until(i), this.endBeat) + graceBeats ? [i] : []));
    const isCurrent = (i: number) => beat >= this.cues[i].beat && beat < until(i);
    return out.sort((a, b) => Number(isCurrent(b)) - Number(isCurrent(a)));
  }

  /** Counts one matching frame. `framesPerBeat` depends on tempo and frame rate. */
  vote(index: number, framesPerBeat: number) {
    const votes = (this.votes.get(index) ?? 0) + 1;
    this.votes.set(index, votes);
    const beats = Math.min(this.cues[index + 1]?.beat ?? this.endBeat, this.endBeat) - this.cues[index].beat;
    const needed = Math.max(1, Math.min(MAX_NEEDED, Math.round(beats * framesPerBeat * NEEDED_SHARE)));
    if (votes >= needed) this.hits.add(index);
  }

  has(index: number) {
    return this.hits.has(index);
  }

  /** Indexes of the cues recognised so far in this lap. */
  recognised(): number[] {
    return [...this.hits].sort((a, b) => a - b);
  }

  /**
   * Drops what was heard of the changes at or after a beat: they will be played
   * again, and each change is judged on the last time it was played.
   */
  forgetFrom(beat: number) {
    this.cues.forEach((c, i) => {
      if (c.beat < beat - 1e-6) return;
      this.hits.delete(i);
      this.votes.delete(i);
    });
  }

  /**
   * The player moved from the beat where play stopped to another one. Going back
   * forgets the changes that will be played again. A plain pause or a move forward
   * keeps everything.
   */
  moved(stoppedAt: number, to: number) {
    if (to < stoppedAt - 1e-6) this.forgetFrom(to);
  }

  /** Summary of the lap. Clears the score for the next one. */
  finish(): LapHeard {
    const inLoop = this.cues.flatMap((c, i) => (c.beat >= this.startBeat - 1e-6 && c.beat < this.endBeat - 1e-6 ? [i] : []));
    const counts = new Map<string, number>();
    for (const i of inLoop) if (!this.hits.has(i)) counts.set(this.cues[i].label, (counts.get(this.cues[i].label) ?? 0) + 1);
    const result = { hits: inLoop.filter((i) => this.hits.has(i)).length, total: inLoop.length, missed: [...counts].sort((a, b) => b[1] - a[1]).map(([label]) => label) };
    this.hits.clear();
    this.votes.clear();
    return result;
  }
}

/** No suggestion when nothing was heard: the player may not have been playing. */
export function suggestRating(heard: LapHeard | null, cleanShare = CLEAN_SHARE): Rating | null {
  if (!heard || heard.hits === 0) return null;
  return heard.hits / heard.total >= cleanShare ? 'clean' : 'retry';
}
