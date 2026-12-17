import { LapScore, suggestRating } from '@/listen/lapScore';
import { CueMatcher } from '@/listen/matcher';
import type { Rating } from '@/state/progress';
import type { RecordedTuning, SessionRecord } from './model';

export interface ReplayedLap {
  lap: number;
  /** What the matcher recognises now, with the tuning given. */
  hits: number;
  total: number;
  missed: string[];
  suggestion: Rating | null;
  /** What was recognised while playing. Null when the microphone was off. */
  before: { hits: number; total: number } | null;
}

export interface Replay {
  /** Null when the session has no frames to judge. */
  laps: ReplayedLap[] | null;
  tuning: RecordedTuning;
}

/**
 * Judges the recorded frames of a session again, with the matcher of today and
 * the thresholds given (the recorded ones otherwise). The way to try a change
 * to the recognition on real playing before shipping it.
 */
export function replay(record: SessionRecord, change: Partial<RecordedTuning> = {}): Replay {
  const tuning = { ...record.tuning, ...change };
  const frames = record.frames;
  if (!frames || !record.audio) return { laps: null, tuning };
  const cues = record.cues.map((c) => ({ ...c }));
  const matcher = new CueMatcher(cues, record.piece.capo, tuning);
  matcher.prepare(record.audio.sampleRate, record.audio.frameSize);
  const hop = record.audio.hopSeconds;
  const shift = (tuning.latency - record.tuning.latency);

  const scores = new Map<number, LapScore>();
  const scoreOf = (lap: number) => {
    let score = scores.get(lap);
    if (!score) scores.set(lap, (score = new LapScore(cues, record.loop.startBeat, record.loop.endBeat)));
    return score;
  };

  for (let i = 0; i < frames.t.length; i++) {
    const perSecond = (record.piece.bpm * frames.tempo[i]) / 6000;
    const beat = frames.beat[i] - shift * perSecond;
    const score = scoreOf(frames.lap[i]);
    score.candidates(beat, tuning.grace * perSecond).forEach((index, k) => {
      if (k > 0 && score.has(index)) return;
      if (matcher.judge(frames.notes[i], cues[index], frames.level[i], frames.gate[i]).match) score.vote(index, 1 / (perSecond * hop));
    });
  }

  const laps = record.laps.map((l): ReplayedLap => {
    const heard = scoreOf(l.lap).finish();
    return { lap: l.lap, ...heard, suggestion: suggestRating(heard, tuning.cleanShare), before: l.heard && { hits: l.heard.hits, total: l.heard.total } };
  });
  return { laps, tuning };
}
