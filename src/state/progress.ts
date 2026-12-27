import { speedIndex, speedPercent, type StepSpeed } from '@/music/speeds';
import type { Piece, Step, StepGroup } from '@/music/types';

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
  /** The daily goal when it was played, in minutes, so a new goal does not judge past days. Sessions logged before this was kept have none. */
  goal?: number;
}

export type StepMap = Record<string, StepProgress>;

export const stepKey = (pieceId: string, stepId: string) => `${pieceId}/${stepId}`;

/** Three stars for a clean lap at full speed, one less for each speed below it. */
export function starsFor(bestCleanTempo: number): number {
  if (bestCleanTempo <= 0) return 0;
  return Math.max(1, 3 - Math.max(0, speedIndex(speedPercent('full')) - speedIndex(bestCleanTempo)));
}

/** A speed tab is done once a clean lap earned its stars: one for slow, three for full. Full done means slow done too. */
export const speedDone = (stars: number, speed: StepSpeed): boolean => stars >= (speed === 'full' ? 3 : 1);

/** The tab a step opens on: the first one not done yet, or full once both are. */
export const firstSpeed = (stars: number): StepSpeed => (speedDone(stars, 'slow') ? 'full' : 'slow');

export function mergeStep(previous: StepProgress | undefined, next: StepProgress): StepProgress {
  return { stars: Math.max(previous?.stars ?? 0, next.stars), bestTempo: Math.max(previous?.bestTempo ?? 0, next.bestTempo) };
}

export function pieceProgress(piece: Piece, steps: StepMap): number {
  const done = piece.steps.filter((s) => (steps[stepKey(piece.id, s.id)]?.stars ?? 0) > 0).length;
  return done / piece.steps.length;
}

/**
 * How close the player is to knowing a song, from 0 to 1: the one sign of progress drawn around its record.
 * Listening and the chord shapes count once done; every other step counts its stars, out of three.
 */
export function songMastery(piece: Piece, steps: StepMap): number {
  const score = piece.steps.reduce((sum, s) => {
    const stars = steps[stepKey(piece.id, s.id)]?.stars ?? 0;
    return sum + (s.kind === 'listen' || s.kind === 'shapes' ? (stars > 0 ? 1 : 0) : Math.min(3, stars) / 3);
  }, 0);
  return piece.steps.length ? score / piece.steps.length : 0;
}

/** Listening and the chord shapes have one speed: the rest is the slow or the full tab. */
export const scored = (step: Step) => step.kind !== 'listen' && step.kind !== 'shapes';

/**
 * Where a step opens. The chord shapes open on the song page, in its panel: song/<song>/<step>.
 * The rest is practice/<song>/<step> at slow speed, with /full at the end at full speed.
 */
export const stepPath = (pieceId: string, step: Step, speed: StepSpeed = 'slow'): string =>
  step.kind === 'shapes' ? `song/${pieceId}/${step.id}` : `practice/${pieceId}/${step.id}${scored(step) && speed === 'full' ? '/full' : ''}`;

/** The chords of a shapes step not heard yet. The step is done when none is left. */
export const chordsLeft = (shapes: readonly string[], heard: ReadonlySet<string>): string[] => shapes.filter((c) => !heard.has(c));

export function nextStep(piece: Piece, steps: StepMap): Step {
  return piece.steps.find((s) => !steps[stepKey(piece.id, s.id)]?.stars) ?? piece.steps[piece.steps.length - 1];
}

/** A part of the song is done when each of its steps is, and next when it holds the next step. */
export function groupState(piece: Piece, group: StepGroup, steps: StepMap): 'done' | 'next' | 'todo' {
  if (group.steps.every((s) => (steps[stepKey(piece.id, s.id)]?.stars ?? 0) > 0)) return 'done';
  return group.steps.includes(nextStep(piece, steps)) ? 'next' : 'todo';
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

/** The days whose goal was met. Today is judged by the goal of now, past days by the goal they were played with. */
export function goalDays(sessions: SessionLog[], goalMinutes: number, today: Date): Set<string> {
  const now = dayKey(today);
  const seconds: Record<string, number> = {};
  const met = new Set<string>();
  for (const s of sessions) {
    seconds[s.day] = (seconds[s.day] ?? 0) + s.seconds;
    const goal = s.day === now ? goalMinutes : s.goal ?? goalMinutes;
    if (seconds[s.day] >= goal * 60) met.add(s.day);
  }
  return met;
}

/**
 * The sessions when the player changes the goal: the ones with no goal of their own keep the old one.
 * A lower goal counts for today's sessions too, so a day it completes stays complete tomorrow.
 */
export function changeGoal(sessions: SessionLog[], from: number, to: number, today: Date): SessionLog[] {
  const now = dayKey(today);
  return sessions.map((s) => {
    const goal = s.day === now ? Math.min(s.goal ?? from, to) : s.goal ?? from;
    return goal === s.goal ? s : { ...s, goal };
  });
}

/** Days in a row with the daily goal met. Today only counts once it is met. */
export function streak(sessions: SessionLog[], goalMinutes: number, today: Date): number {
  const days = goalDays(sessions, goalMinutes, today);
  const met = (d: Date) => days.has(dayKey(d));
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

/**
 * The part of the app state that follows the user between browsers when they
 * sign in. Devices, theme and language stay with each browser.
 */
export interface Saved {
  steps: StepMap;
  lessons: Record<string, boolean>;
  sessions: SessionLog[];
  favorites: string[];
  level: number;
  goalMinutes: number;
  lastPieceId: string | null;
  /** When each choice last changed, in ms. For each one, the side that changed it last wins. */
  choicesAt: ChoiceTimes;
  /** Version of the privacy policy the player accepted to talk to the coach (see src/state/policy.ts), or null. */
  policyAccepted: string | null;
  /** When they accepted it, in ms. Null for a consent given before the date was kept. */
  policyAcceptedAt: number | null;
}

/** Choices that follow the account. Each one is dated on its own: a new browser that never touched the favorites must not empty them. */
export const CHOICES = ['favorites', 'level', 'goalMinutes', 'lastPieceId'] as const;
export type Choice = (typeof CHOICES)[number];
export type ChoiceTimes = Partial<Record<Choice, number>>;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readSession(v: unknown): SessionLog | null {
  if (!isObject(v)) return null;
  const { day, at, pieceId, stepId, seconds, laps, clean, bestTempo, goal } = v;
  if (typeof day !== 'string' || typeof pieceId !== 'string' || typeof stepId !== 'string') return null;
  if (![at, seconds, laps, clean, bestTempo].every(isNumber)) return null;
  return { day, at, pieceId, stepId, seconds, laps, clean, bestTempo, ...(isNumber(goal) && goal > 0 ? { goal } : {}) } as SessionLog;
}

/** A saved document from elsewhere, with anything unexpected left out. */
export function readSaved(v: unknown): Saved {
  const o = isObject(v) ? v : {};
  const steps: StepMap = {};
  if (isObject(o.steps)) {
    for (const [key, s] of Object.entries(o.steps)) if (isObject(s) && isNumber(s.stars) && isNumber(s.bestTempo)) steps[key] = { stars: s.stars, bestTempo: s.bestTempo };
  }
  const lessons: Record<string, boolean> = {};
  if (isObject(o.lessons)) for (const [key, done] of Object.entries(o.lessons)) if (done === true) lessons[key] = true;
  return {
    steps,
    lessons,
    sessions: Array.isArray(o.sessions) ? o.sessions.map(readSession).filter((s) => s !== null) : [],
    favorites: Array.isArray(o.favorites) ? o.favorites.filter((f) => typeof f === 'string') : [],
    level: isNumber(o.level) ? o.level : 0,
    goalMinutes: isNumber(o.goalMinutes) ? o.goalMinutes : 10,
    lastPieceId: typeof o.lastPieceId === 'string' ? o.lastPieceId : null,
    choicesAt: isObject(o.choicesAt) ? Object.fromEntries(CHOICES.flatMap((c) => (isObject(o.choicesAt) && isNumber(o.choicesAt[c]) ? [[c, o.choicesAt[c]]] : []))) : {},
    policyAccepted: typeof o.policyAccepted === 'string' ? o.policyAccepted : null,
    policyAcceptedAt: typeof o.policyAccepted === 'string' && isNumber(o.policyAcceptedAt) ? o.policyAcceptedAt : null,
  };
}

type Consent = Pick<Saved, 'policyAccepted' | 'policyAcceptedAt'>;

/**
 * The consent to the privacy policy from two sides: the newest version accepted wins,
 * and a side that never accepted never takes it away. Versions are dates, YYYY-MM-DD,
 * so they compare as text. For the same version, the first acceptance is kept.
 */
export function mergeConsent(a: Consent, b: Consent): Consent {
  if (a.policyAccepted === b.policyAccepted) {
    const times = [a.policyAcceptedAt, b.policyAcceptedAt].filter(isNumber);
    return { policyAccepted: a.policyAccepted, policyAcceptedAt: a.policyAccepted !== null && times.length ? Math.min(...times) : null };
  }
  const newer = b.policyAccepted !== null && (a.policyAccepted === null || b.policyAccepted > a.policyAccepted) ? b : a;
  return { policyAccepted: newer.policyAccepted, policyAcceptedAt: newer.policyAcceptedAt };
}

const sorted = <T>(record: Record<string, T>): Record<string, T> => Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
const sessionKey = (s: SessionLog) => `${s.at}/${s.pieceId}/${s.stepId}`;

/** Two copies of one session differ only in the goal: the lower one wins, so a day once complete stays so. */
function mergeSession(a: SessionLog | undefined, b: SessionLog): SessionLog {
  if (!a || a.goal === b.goal) return a ?? b;
  return { ...a, goal: Math.min(a.goal ?? Infinity, b.goal ?? Infinity) };
}

/**
 * Joins two copies of the progress, so nothing done on either side is lost:
 * the best stars and speed of each step, every finished lesson, every session
 * once. Each choice comes from the side that changed it last, and the consent
 * to the privacy policy from the side with the newest version (`mergeConsent`).
 * The result does not depend on the order of the two, and has a fixed key order.
 */
export function mergeSaved(a: Saved, b: Saved): Saved {
  const steps: StepMap = { ...a.steps };
  for (const [key, s] of Object.entries(b.steps)) steps[key] = mergeStep(steps[key], s);
  const sessions = new Map<string, SessionLog>();
  for (const s of [...a.sessions, ...b.sessions]) sessions.set(sessionKey(s), mergeSession(sessions.get(sessionKey(s)), s));
  const sides = { favorites: a, level: a, goalMinutes: a, lastPieceId: a } satisfies Record<Choice, Saved>;
  const choicesAt: ChoiceTimes = {};
  for (const c of CHOICES) {
    const [ta, tb] = [a.choicesAt[c] ?? 0, b.choicesAt[c] ?? 0];
    // On a tie the larger value wins, so both sides end up with the same.
    if (tb > ta || (tb === ta && JSON.stringify(b[c]) > JSON.stringify(a[c]))) sides[c] = b;
    if (Math.max(ta, tb) > 0) choicesAt[c] = Math.max(ta, tb);
  }
  return {
    steps: sorted(steps),
    lessons: sorted({ ...a.lessons, ...b.lessons }),
    sessions: [...sessions.values()].sort((x, y) => x.at - y.at || (sessionKey(x) < sessionKey(y) ? -1 : 1)),
    favorites: sides.favorites.favorites,
    level: sides.level.level,
    goalMinutes: sides.goalMinutes.goalMinutes,
    lastPieceId: sides.lastPieceId.lastPieceId,
    choicesAt: sorted(choicesAt),
    ...mergeConsent(a, b),
  };
}

/** The moment for today's goal: the flame lights up, once a day. */
export interface GoalMoment {
  /** The day whose goal was met, YYYY-MM-DD. */
  day: string;
  /** Days in a row before the goal was met, and with it. */
  from: number;
  to: number;
  /** Today's goal before the session that met it, 0 to 1: the ring closes from there. */
  share: number;
  /** A new tier beyond the first: 3, 7, 15 or 30 days in a row. */
  grew: boolean;
}

/**
 * The moment for the session that crossed today's goal, or null.
 * `before` is the sessions logged before it. The goal must not be met without the session and be met with it,
 * so sessions that come from another browser never bring it. `celebrated` is the last day that had the moment
 * in this browser: it never comes twice in a day, even after a reload.
 */
export function goalMoment(before: SessionLog[], session: SessionLog, goalMinutes: number, now: Date, celebrated: string | null): GoalMoment | null {
  const day = dayKey(now);
  const was = todayStatus(before, goalMinutes, now);
  const is = todayStatus([...before, session], goalMinutes, now);
  if (celebrated === day || flameLit(was) || !flameLit(is)) return null;
  return { day, from: was.days, to: is.days, share: was.share, grew: was.days >= FLAME_DAYS[0] && flameTier(is.days) > flameTier(was.days) };
}
