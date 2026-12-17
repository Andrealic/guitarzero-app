import type { Phase } from './usePractice';

/**
 * What goes over the stage. The count shows during every count-in, and the stage
 * stays in view so the player sees the start of the next lap: the rating of the
 * last lap, if still open, waits in a small bar instead of covering it.
 */
export function stageLayers(phase: Phase, livePhase: 'idle' | 'countIn' | 'play', pendingLap: number | null) {
  const countingIn = phase === 'playing' && livePhase === 'countIn';
  const asking = pendingLap !== null && (countingIn || phase === 'rate');
  return { countingIn, asking, question: asking ? (countingIn ? 'bar' as const : 'cover' as const) : null };
}
