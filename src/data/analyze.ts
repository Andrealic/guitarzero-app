import { CLEAN_SHARE } from '@/listen/lapScore';
import { CueMatcher } from '@/listen/matcher';
import { ShiftDetector } from '@/listen/transpose';
import type { SessionRecord } from './model';

/** Something in a session that deserves a look. Codes are stable: tools may filter on them. */
export type AnomalyCode =
  /** The microphone was on during laps but nothing went above the gate. */
  | 'silent-microphone'
  /** The player and the microphone disagree about a lap. */
  | 'rating-disagrees'
  /** Many frames sit just around the match threshold: a small change would flip them. */
  | 'near-threshold'
  /** Several laps were played and none was rated: the rating buttons may be missed. */
  | 'unrated'
  /** Many frames hit the ceiling of the converter: the microphone was set too high. */
  | 'clipping'
  /** The chords were played, but all moved by the same semitones: capo or tuning. */
  | 'transposed';

export interface Anomaly {
  session: string;
  code: AnomalyCode;
  lap: number | null;
  detail: string;
}

/** Share of sounding frames close to the threshold above which a session is fragile. */
const FRAGILE_SHARE = 0.3;
const NEAR = 0.03;
/** Fewer sounding frames than this say too little to judge the threshold. */
const FEW_FRAMES = 30;
/** Leaving after a lap or two without rating is normal. */
const UNRATED_LAPS = 3;
/** Share of sounding frames that hit the ceiling above which a session counts as distorted. */
const CLIPPED_SHARE = 0.15;
/** Frames in which the shift must be heard before a session counts as transposed. */
const SHIFT_FRAMES = 20;

/** The shift, in semitones, heard through a session by the same detector the practice screen uses. */
export function heardShift(record: SessionRecord): number | null {
  const f = record.frames;
  if (!f || !record.audio) return null;
  const cues = record.cues.map((c) => ({ ...c }));
  const matcher = new CueMatcher(cues, record.piece.capo, record.tuning);
  matcher.prepare(record.audio.sampleRate, record.audio.frameSize);
  const detector = new ShiftDetector(matcher);
  const counts = new Map<number, number>();
  for (let i = 0; i < f.t.length; i++) {
    const cue = f.cue[i];
    if (cue < 0 || !cues[cue]) continue;
    const shift = detector.push(f.notes[i], cue, cues[cue], f.level[i], f.gate[i], f.match[i] === 1);
    if (shift !== null) counts.set(shift, (counts.get(shift) ?? 0) + 1);
  }
  const [shift, frames] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return frames >= SHIFT_FRAMES ? shift : null;
}

export function anomalies(record: SessionRecord): Anomaly[] {
  const out: Anomaly[] = [];
  const add = (code: AnomalyCode, lap: number | null, detail: string) => out.push({ session: record.id, code, lap, detail });
  const f = record.frames;

  if (f) {
    const lapsHeard = new Set(f.lap);
    for (const lap of lapsHeard) {
      const loud = f.level.some((level, i) => f.lap[i] === lap && level >= f.gate[i]);
      if (!loud && record.laps.some((l) => l.lap === lap)) add('silent-microphone', lap, 'no frame above the gate');
    }
    const loud = f.level.flatMap((level, i) => (level >= f.gate[i] ? [i] : []));
    const clipped = f.clipped ? loud.filter((i) => f.clipped![i] === 1).length : 0;
    if (loud.length && clipped / loud.length >= CLIPPED_SHARE) add('clipping', null, `${Math.round((clipped / loud.length) * 100)}% of sounding frames hit the ceiling`);
    const shift = heardShift(record);
    if (shift !== null) add('transposed', null, `chords heard ${Math.abs(shift)} semitones ${shift < 0 ? 'low' : 'high'}, capo ${record.piece.capo}`);
    const sounding = f.similarity.filter((s, i) => f.level[i] >= f.gate[i] && s > 0);
    const near = sounding.filter((s) => Math.abs(s - record.tuning.match) <= NEAR).length;
    if (sounding.length >= FEW_FRAMES && near / sounding.length > FRAGILE_SHARE) {
      add('near-threshold', null, `${Math.round((near / sounding.length) * 100)}% of sounding frames within ${NEAR} of ${record.tuning.match}`);
    }
  }

  for (const l of record.laps) {
    if (l.ratedBy !== 'player' || !l.heard || l.heard.total === 0) continue;
    const share = l.heard.hits / l.heard.total;
    if (l.rating === 'clean' && share < 0.5) add('rating-disagrees', l.lap, `player: clean, microphone: ${l.heard.hits} of ${l.heard.total}`);
    if (l.rating === 'retry' && share >= (record.tuning.cleanShare ?? CLEAN_SHARE)) add('rating-disagrees', l.lap, `player: retry, microphone: ${l.heard.hits} of ${l.heard.total}`);
  }

  if (record.laps.length >= UNRATED_LAPS && record.laps.every((l) => !l.rating) && record.piece.stepKind !== 'listen') add('unrated', null, `none of ${record.laps.length} laps rated`);
  return out;
}

export interface CueStats {
  pieceId: string;
  label: string;
  /** Times the change came up in a lap with the microphone on. */
  seen: number;
  recognised: number;
}

export interface Report {
  sessions: number;
  seconds: number;
  laps: number;
  cleanLaps: number;
  /** Laps rated by the player that the microphone also judged. */
  agreement: { compared: number; agreed: number };
  /** Per song and change, the least recognised first. */
  cues: CueStats[];
  /** Per song: sessions, seconds and best clean speed. */
  pieces: { pieceId: string; sessions: number; seconds: number; bestTempo: number }[];
  anomalies: Anomaly[];
}

/** Everything the records say, in one summary: for a dashboard, a coach or a quick look. */
export function report(records: SessionRecord[]): Report {
  const cues = new Map<string, CueStats>();
  const pieces = new Map<string, Report['pieces'][number]>();
  let compared = 0;
  let agreed = 0;

  for (const r of records) {
    const p = pieces.get(r.piece.id) ?? { pieceId: r.piece.id, sessions: 0, seconds: 0, bestTempo: 0 };
    pieces.set(r.piece.id, { ...p, sessions: p.sessions + 1, seconds: p.seconds + r.seconds, bestTempo: Math.max(p.bestTempo, r.outcome.bestTempo) });

    const inLoop = r.cues.flatMap((c, i) => (c.beat >= r.loop.startBeat - 1e-6 && c.beat < r.loop.endBeat - 1e-6 ? [i] : []));
    for (const l of r.laps) {
      if (!l.heard) continue;
      const hit = new Set(l.heard.recognised);
      for (const i of inLoop) {
        const key = `${r.piece.id}\u0000${r.cues[i].label}`;
        const s = cues.get(key) ?? { pieceId: r.piece.id, label: r.cues[i].label, seen: 0, recognised: 0 };
        cues.set(key, { ...s, seen: s.seen + 1, recognised: s.recognised + (hit.has(i) ? 1 : 0) });
      }
      if (l.ratedBy === 'player' && l.rating && l.heard.hits > 0) {
        compared++;
        if ((l.heard.hits / l.heard.total >= (r.tuning.cleanShare ?? CLEAN_SHARE) ? 'clean' : 'retry') === l.rating) agreed++;
      }
    }
  }

  const share = (s: CueStats) => (s.seen ? s.recognised / s.seen : 1);
  return {
    sessions: records.length,
    seconds: records.reduce((sum, r) => sum + r.seconds, 0),
    laps: records.reduce((sum, r) => sum + r.laps.length, 0),
    cleanLaps: records.reduce((sum, r) => sum + r.outcome.clean, 0),
    agreement: { compared, agreed },
    cues: [...cues.values()].sort((a, b) => share(a) - share(b) || b.seen - a.seen),
    pieces: [...pieces.values()].sort((a, b) => b.seconds - a.seconds),
    anomalies: records.flatMap(anomalies),
  };
}
