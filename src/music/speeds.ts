/** The three speeds of the app, as a share of the original tempo. Change the numbers here. */
export const SPEEDS = [
  { id: 'slow', percent: 60 },
  { id: 'medium', percent: 80 },
  { id: 'full', percent: 100 },
] as const;

export type SpeedId = (typeof SPEEDS)[number]['id'];

/** Index of the fastest speed reached by a tempo. Also reads progress saved with the old 5% steps. */
export const speedIndex = (percent: number): number => Math.max(0, SPEEDS.findLastIndex((s) => s.percent <= percent));
export const speedAt = (percent: number): SpeedId => SPEEDS[speedIndex(percent)].id;
export const speedPercent = (id: SpeedId): number => SPEEDS.find((s) => s.id === id)!.percent;
