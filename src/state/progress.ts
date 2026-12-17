import { SPEEDS, speedIndex } from '@/music/speeds';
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

export const stepKey = (pieceId: string, stepId: string) => `${pieceId}/${stepId}`;

/** Clean laps in a row, at the same speed, that move the player to the next one. */
export const CLEAN_TO_SPEED_UP = 2;

/** The speed for the next lap: one step up after enough clean laps, otherwise the same. */
export function nextTempo(laps: { tempo: number; rating: Rating | null }[], current: number, target: number): number {
  const recent = laps.slice(-CLEAN_TO_SPEED_UP);
  const ready = recent.length === CLEAN_TO_SPEED_UP && recent.every((l) => l.rating === 'clean' && l.tempo === current);
  return ready && current < target ? SPEEDS[speedIndex(current) + 1].percent : current;
}

/** Three stars for a clean lap at the target speed, one less for each speed below it. */
export function starsFor(bestCleanTempo: number, target: number): number {
  if (bestCleanTempo <= 0) return 0;
  return Math.max(1, 3 - Math.max(0, speedIndex(target) - speedIndex(bestCleanTempo)));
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

export interface Today {
  /** Days in a row with the goal met. */
  days: number;
  /** Seconds played today. */
  seconds: number;
  /** Whole minutes missing to the goal, 0 when it is met. */
  left: number;
  /** 0 to 1. */
  share: number;
  /** The last session is the one that reached the goal. */
  justMet: boolean;
}

/** Everything the streak flame shows. */
export function todayStatus(sessions: SessionLog[], goalMinutes: number, today: Date): Today {
  const goal = goalMinutes * 60;
  const key = dayKey(today);
  const seconds = secondsByDay(sessions)[key] ?? 0;
  const last = sessions[sessions.length - 1];
  return {
    days: streak(sessions, goalMinutes, today),
    seconds,
    left: Math.max(0, Math.ceil((goal - seconds) / 60)),
    share: Math.min(1, seconds / goal),
    justMet: seconds >= goal && last?.day === key && seconds - last.seconds < goal,
  };
}

/** Days in a row at which the streak flame changes: it lights on the first day and grows richer at each of the others. */
export const FLAME_DAYS = [1, 3, 7, 15, 30] as const;

/** 0 is unlit: no streak. 1 to 5 count the steps of FLAME_DAYS reached. */
export type FlameTier = 0 | 1 | 2 | 3 | 4 | 5;

export function flameTier(days: number): FlameTier {
  return FLAME_DAYS.filter((step) => days >= step).length as FlameTier;
}

/** From this many days the fire turns blue: the last tier. */
export const BLUE_FIRE_DAYS = FLAME_DAYS[FLAME_DAYS.length - 1];

/** Days in a row still missing to the next tier, and whether that tier is the blue fire. Null once the fire is blue. */
export function nextFlame(days: number): { missing: number; blue: boolean } | null {
  const step = FLAME_DAYS.find((d) => d > days);
  return step === undefined ? null : { missing: step - days, blue: step === BLUE_FIRE_DAYS };
}

/** The flame burns bright once today's goal is met. Before that a streak waits, dimmer. */
export const flameLit = ({ days, share }: Today) => days > 0 && share >= 1;
