import type { Cue } from '@/music/cues';
import type { Rating } from '@/state/progress';
import { emptyFrames, round, SCHEMA, SCHEMA_VERSION, type FrameTrack, type RatedBy, type RecordedLap, type RecordedTuning, type SessionEvent, type SessionRecord } from './model';

/** Everything known when a session starts. */
export interface SessionStart {
  id: string;
  app: string;
  day: string;
  language: string;
  piece: SessionRecord['piece'];
  loop: SessionRecord['loop'];
  cues: Cue[];
  tuning: RecordedTuning;
}

export interface FrameSample {
  lap: number;
  tempo: number;
  beat: number;
  level: number;
  gate: number;
  cue: number;
  similarity: number;
  match: boolean;
  notes: readonly number[] | null;
  clipped: boolean;
}

/** Frames kept per session at most, about forty minutes. A longer session keeps its laps but stops adding frames. */
export const MAX_FRAMES = 25_000;

type EventBody<E> = E extends SessionEvent ? Omit<E, 't'> : never;

/**
 * Builds the record of one practice session as it is played. Plain logic: the
 * caller passes the time, so it runs the same in a test.
 */
export class SessionRecorder {
  private readonly laps: RecordedLap[] = [];
  private readonly events: SessionEvent[] = [];
  private readonly frames: FrameTrack = emptyFrames();
  private audio: SessionRecord['audio'] = null;

  constructor(private readonly start: SessionStart, private readonly startedAt: number) {}

  private seconds(now: number) {
    return round(Math.max(0, now - this.startedAt) / 1000);
  }

  event(now: number, event: EventBody<SessionEvent>) {
    this.events.push({ t: this.seconds(now), ...event } as SessionEvent);
  }

  frame(now: number, f: FrameSample, audio: NonNullable<SessionRecord['audio']>) {
    this.audio ??= audio;
    const track = this.frames;
    if (track.t.length >= MAX_FRAMES) return;
    track.t.push(this.seconds(now));
    track.lap.push(f.lap);
    track.tempo.push(f.tempo);
    track.beat.push(round(f.beat));
    track.level.push(round(f.level));
    track.gate.push(round(f.gate));
    track.cue.push(f.cue);
    track.similarity.push(round(f.similarity));
    track.match.push(f.match ? 1 : 0);
    track.notes.push(f.notes ? f.notes.map(round) : null);
    track.clipped?.push(f.clipped ? 1 : 0);
  }

  lap(now: number, lap: number, tempo: number, heard: RecordedLap['heard']) {
    this.laps.push({ lap, tempo, endedAt: this.seconds(now), rating: null, ratedBy: null, heard });
  }

  rate(lap: number, rating: Rating, by: RatedBy) {
    const found = this.laps.find((l) => l.lap === lap);
    if (!found) return;
    found.rating = rating;
    found.ratedBy = by;
  }

  get lapCount() {
    return this.laps.length;
  }

  finish(now: number, seconds: number, stars: number): SessionRecord {
    const { id, app, day, language, piece, loop, cues, tuning } = this.start;
    const clean = this.laps.filter((l) => l.rating === 'clean');
    return {
      schema: SCHEMA,
      version: SCHEMA_VERSION,
      id, app, day, language, piece, loop, tuning,
      startedAt: this.startedAt,
      endedAt: now,
      cues: cues.map(({ beat, label, notes }) => ({ beat, label, notes })),
      audio: this.audio,
      seconds: Math.round(seconds),
      laps: this.laps.map((l) => ({ ...l, heard: l.heard && { ...l.heard } })),
      events: [...this.events],
      frames: this.frames.t.length ? this.frames : null,
      outcome: { clean: clean.length, bestTempo: Math.max(0, ...clean.map((l) => l.tempo)), stars },
    };
  }
}
