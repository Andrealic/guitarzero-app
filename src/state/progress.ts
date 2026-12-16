import type { Piece, Step } from '@/music/types';

export type Rating = 'clean' | 'retry';

export interface StepProgress {
  stars: number;
  bestTempo: number;
}

export interface SessionLog {
  /** Local day, YYYY-MM-DD. */
  day: string;
  at: number;
  pieceId: string;
  stepId: string;
  seconds: number;
  laps: number;
  clean: number;
  bestTempo: number;
}

export type StepMap = Record<string, StepProgress>;

export const TEMPO_STEP = 5;
export const MIN_TEMPO = 40;
export const MAX_TEMPO = 120;

export const clampTempo = (t: number) => Math.max(MIN_TEMPO, Math.min(MAX_TEMPO, t));
export const stepKey = (pieceId: string, stepId: string) => `${pieceId}/${stepId}`;

/** Clean laps raise the tempo up to the target. Anything else keeps it. */
export function nextTempo(current: number, rating: Rating, target: number): number {
  if (rating !== 'clean' || current >= target) return current;
  return Math.min(target, current + TEMPO_STEP);
}

/** One star for any clean lap, two close to the target tempo, three at the target. */
export function starsFor(bestCleanTempo: number, target: number): number {
  if (bestCleanTempo <= 0) return 0;
  if (bestCleanTempo >= target) return 3;
  return bestCleanTempo >= target - 15 ? 2 : 1;
}

export function mergeStep(previous: StepProgress | undefined, next: StepProgress): StepProgress {
  return { stars: Math.max(previous?.stars ?? 0, next.stars), bestTempo: Math.max(previous?.bestTempo ?? 0, next.bestTempo) };
}

export function pieceProgress(piece: Piece, steps: StepMap): number {
  const done = piece.steps.filter((s) => (steps[stepKey(piece.id, s.id)]?.stars ?? 0) > 0).length;
  return done / piece.steps.length;
}

export function nextStep(piece: Piece, steps: StepMap): Step {
  return piece.steps.find((s) => !steps[stepKey(piece.id, s.id)]?.stars) ?? piece.steps[piece.steps.length - 1];
}

export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function shiftDay(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
}

export function secondsByDay(sessions: SessionLog[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sessions) out[s.day] = (out[s.day] ?? 0) + s.seconds;
  return out;
}

/** Days in a row with the daily goal met. Today only counts once it is met. */
export function streak(sessions: SessionLog[], goalMinutes: number, today: Date): number {
  const days = secondsByDay(sessions);
  const met = (d: Date) => (days[dayKey(d)] ?? 0) >= goalMinutes * 60;
  let count = 0;
  let cursor = met(today) ? today : shiftDay(today, -1);
  while (met(cursor)) {
    count++;
    cursor = shiftDay(cursor, -1);
  }
  return count;
}
