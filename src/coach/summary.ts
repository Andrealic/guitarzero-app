import type { CoachSummary } from '@/account/coach';
import type { CueStats } from '@/data/analyze';
import type { SessionRecord } from '@/data/model';
import type { Language } from '@/i18n/language';
import { findPiece } from '@/music/catalog';
import { streak, todayStatus, type SessionLog, type StepMap } from '@/state/progress';

/**
 * What the chat coach knows about the player, built from the progress in this
 * browser. Plain logic: the caller reads the store and the journal.
 */

export const MAX_RECENT = 10;
export const MAX_PIECES = 10;
export const MAX_HARD = 8;
/** The server refuses a larger summary. Kept below its limit, with room to spare. */
export const MAX_SUMMARY_BYTES = 3800;
/** Longest name of a piece or step sent. */
const MAX_NAME = 60;
const MAX_MISSED = 5;

export interface SummaryInput {
  language: Language;
  now: Date;
  level: number;
  goalMinutes: number;
  sessions: SessionLog[];
  steps: StepMap;
  /** Changes heard in the journal of this browser, least recognised first: `report(records).cues`. */
  cues: CueStats[];
  /** The newest record in the journal, for its last lap. */
  last?: SessionRecord;
}

const cut = (text: string) => (text.length > MAX_NAME ? `${text.slice(0, MAX_NAME - 1)}…` : text);
const tenth = (n: number) => Math.round(n * 10) / 10;

function pieceName(id: string, language: Language): string {
  const piece = findPiece(id);
  return cut(piece ? piece.title[language] : id);
}

function stepName(pieceId: string, stepId: string, language: Language): string {
  const step = findPiece(pieceId)?.steps.find((s) => s.id === stepId);
  return cut(step ? step.title[language] : stepId);
}

/** Bars as the player reads them, from 1. `endBar` is the last bar played. */
const barRange = (start: number, end: number) => (start === end ? `${start + 1}` : `${start + 1}-${end + 1}`);

function lastLap(record: SessionRecord | undefined, language: Language): CoachSummary['lastLap'] {
  const lap = record?.laps[record.laps.length - 1];
  if (!record || !lap) return undefined;
  return {
    piece: pieceName(record.piece.id, language),
    bars: barRange(record.loop.startBar, record.loop.endBar),
    tempo: lap.tempo,
    ...(lap.heard ? { heard: { hits: lap.heard.hits, total: lap.heard.total, missed: lap.heard.missed.slice(0, MAX_MISSED).map(cut) } } : {}),
  };
}

/** The pieces with progress, the most recently played first. */
function pieces(sessions: SessionLog[], steps: StepMap, language: Language): CoachSummary['pieces'] {
  const byPiece = new Map<string, { stars: number; bestTempo: number }>();
  for (const [key, s] of Object.entries(steps)) {
    const id = key.slice(0, key.indexOf('/'));
    const p = byPiece.get(id) ?? { stars: 0, bestTempo: 0 };
    byPiece.set(id, { stars: p.stars + s.stars, bestTempo: Math.max(p.bestTempo, s.bestTempo) });
  }
  const lastPlayed = new Map<string, number>();
  for (const s of sessions) lastPlayed.set(s.pieceId, Math.max(lastPlayed.get(s.pieceId) ?? 0, s.at));
  return [...byPiece]
    .sort(([a], [b]) => (lastPlayed.get(b) ?? 0) - (lastPlayed.get(a) ?? 0))
    .slice(0, MAX_PIECES)
    .map(([id, p]) => ({ piece: pieceName(id, language), ...p }));
}

const bytes = (summary: CoachSummary) => new TextEncoder().encode(JSON.stringify(summary)).length;

/** The summary sent with each message to the coach, never above MAX_SUMMARY_BYTES. */
export function buildSummary({ language, now, level, goalMinutes, sessions, steps, cues, last }: SummaryInput): CoachSummary {
  const summary: CoachSummary = {
    minutesToday: tenth(todayStatus(sessions, goalMinutes, now).seconds / 60),
    goalMinutes,
    streakDays: streak(sessions, goalMinutes, now),
    level,
    recent: sessions.slice(-MAX_RECENT).reverse().map((s) => ({
      day: s.day,
      piece: pieceName(s.pieceId, language),
      step: s.stepId === 'free' ? s.stepId : stepName(s.pieceId, s.stepId, language),
      minutes: tenth(s.seconds / 60),
      laps: s.laps,
      clean: s.clean,
      bestTempo: s.bestTempo,
    })),
    pieces: pieces(sessions, steps, language),
    hardChanges: cues.filter((c) => c.seen > 0).slice(0, MAX_HARD).map((c) => ({ piece: pieceName(c.pieceId, language), chord: cut(c.label), seen: c.seen, recognised: c.recognised })),
  };
  const lap = lastLap(last, language);
  if (lap) summary.lastLap = lap;
  // Older and less useful parts go first, until it fits.
  while (bytes(summary) > MAX_SUMMARY_BYTES) {
    if (summary.recent.length > 3) summary.recent.pop();
    else if (summary.hardChanges.length > 3) summary.hardChanges.pop();
    else if (summary.pieces.length > 3) summary.pieces.pop();
    else if (summary.recent.length) summary.recent.pop();
    else if (summary.hardChanges.length) summary.hardChanges.pop();
    else if (summary.pieces.length) summary.pieces.pop();
    else if (summary.lastLap) delete summary.lastLap;
    else break;
  }
  return summary;
}
