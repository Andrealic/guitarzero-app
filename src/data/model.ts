import type { Cue } from '@/music/cues';
import type { Rating } from '@/state/progress';

/**
 * The data model of a recorded practice session. Described in DATA.md.
 *
 * One record per session, self-contained: it carries the cues it was scored
 * against and the thresholds in use, so it can be judged again after the song
 * file or the matcher change. Plain JSON, no class instances, so it travels as
 * one line of a JSON Lines file.
 */
// Named after the app's first name, Plectrum. Kept as it is: saved and shared sessions carry it.
export const SCHEMA = 'plectrum.session';
/** 2: `seconds` counts only the time the microphone heard the guitar. In 1 it counted the song running. */
export const SCHEMA_VERSION = 2;
/** Versions still read. Version 1 has the same fields. */
export const READ_VERSIONS: readonly number[] = [1, SCHEMA_VERSION];

/** Where the dev server takes a copy of each record, on the same computer. */
export const MIRROR_PATH = '/__plectrum/data/sessions';

export type RatedBy = 'player' | 'heard';

export interface SessionRecord {
  schema: typeof SCHEMA;
  version: 1 | typeof SCHEMA_VERSION;
  /** Random, unique. Also the file name of the copy on disk. */
  id: string;
  /** Version of the app that recorded it. */
  app: string;
  /** Unix milliseconds. */
  startedAt: number;
  endedAt: number;
  /** Local day of the start, YYYY-MM-DD, as in the progress log. */
  day: string;
  /** Interface language. */
  language: string;

  piece: {
    id: string;
    /** 'free' when playing outside the steps of the song. */
    stepId: string;
    stepKind: string | null;
    arrangement: string;
    capo: number;
    /** Tempo of the song at full speed. */
    bpm: number;
    beatsPerBar: number;
    /** Target speed of the step, percent of the song tempo. */
    targetTempo: number;
  };

  /** The loop as it was when the session started. Changes show up in `events`. */
  loop: {
    startBar: number;
    endBar: number;
    startBeat: number;
    endBeat: number;
    /** Null = until clean at the target speed. */
    laps: number | null;
    ramp: boolean;
    coachMode: string;
  };

  /** Every cue of the arrangement. Laps and frames point into it by index. */
  cues: RecordedCue[];

  /** Thresholds and timings of the recognition when the session was played. */
  tuning: RecordedTuning;

  /** Capture settings, null when the microphone stayed off. */
  audio: { sampleRate: number; frameSize: number; hopSeconds: number } | null;

  /** Seconds actually played, the same number the streak counts. */
  seconds: number;
  laps: RecordedLap[];
  events: SessionEvent[];
  /** What the microphone heard, frame by frame. Null when off, or dropped to save space. */
  frames: FrameTrack | null;
  /**
   * Where the raw sound of the session is, when the player keeps it: only the
   * stretches where they played. The files travel next to the record. Null or
   * missing when no sound was kept (older records lack it).
   */
  sound?: SoundIndex | null;

  outcome: { clean: number; bestTempo: number; stars: number };
}

/** The sound of a session: WAV files of 16-bit mono PCM, and where each stretch of playing sits in them. */
export interface SoundIndex {
  format: 'wav';
  sampleRate: number;
  /** Seconds of sound kept, all files together. */
  seconds: number;
  /** In order. Named audio-000.wav, audio-001.wav and so on. */
  chunks: { name: string; seconds: number; bytes: number }[];
  /** Stretches of playing, in order. `t`: seconds from the start of the session. `chunk`: index in `chunks`. `at`: seconds into that file. */
  segments: { t: number; seconds: number; chunk: number; at: number }[];
  /** The session went on past the most sound kept, MAX_SOUND_SECONDS. */
  truncated: boolean;
}

export const CHUNK_NAME = /^audio-\d{3}\.wav$/;

export type RecordedCue = Pick<Cue, 'beat' | 'label' | 'notes'>;

export interface RecordedTuning {
  match: number;
  margin: number;
  standOut: number;
  cleanShare: number;
  /** Seconds around a change in which playing it still counts. */
  grace: number;
  /** Seconds between a string moving and its frame reaching the app. */
  latency: number;
}

export interface RecordedLap {
  /** 0-based. */
  lap: number;
  /** Speed, percent of the song tempo. */
  tempo: number;
  /** Seconds from the start of the session to the end of the lap. */
  endedAt: number;
  rating: Rating | null;
  /** Who gave the rating: the player, or the microphone when the player did not answer. */
  ratedBy: RatedBy | null;
  /** What the microphone recognised. Null when it was off. */
  heard: { hits: number; total: number; missed: string[]; recognised: number[] } | null;
}

export type SessionEvent =
  | { t: number; type: 'play'; tempo: number; fromBeat: number; microphone: boolean; guide: boolean; metronome: boolean }
  | { t: number; type: 'pause'; beat: number | null }
  | { t: number; type: 'seek'; beat: number }
  | { t: number; type: 'tempo'; tempo: number }
  | { t: number; type: 'loop'; ramp: boolean; coachMode: string };

/**
 * One column per field, one row per analysed microphone frame (about eleven a
 * second). Columns are smaller than a list of objects, and load straight into
 * a data frame.
 */
export interface FrameTrack {
  /** Seconds from the start of the session. */
  t: number[];
  /** Lap in progress, 0-based. */
  lap: number[];
  /** Speed, percent of the song tempo. */
  tempo: number[];
  /** Song beat the frame was played at, latency already taken away. */
  beat: number[];
  /** Loudness (RMS) of the frame. */
  level: number[];
  /** Level below which the frame was treated as silence. */
  gate: number[];
  /** Index of the cue on screen, -1 between loops. */
  cue: number[];
  /** Similarity with that cue, 0 to 1. */
  similarity: number[];
  /** 1 when it matched. */
  match: number[];
  /** Magnitude of each semitone from E2 (MIDI 40) to E5 (MIDI 76). Null when not analysed. */
  notes: (number[] | null)[];
  /** 1 when the frame hit the ceiling of the converter: the microphone was set too high. Older records lack it. */
  clipped?: number[];
}

export const FRAME_COLUMNS = ['t', 'lap', 'tempo', 'beat', 'level', 'gate', 'cue', 'similarity', 'match', 'notes'] as const satisfies readonly (keyof FrameTrack)[];

/** Columns added later: optional, but as long as the others when present. */
export const LATER_FRAME_COLUMNS = ['clipped'] as const satisfies readonly (keyof FrameTrack)[];

export const emptyFrames = (): FrameTrack => ({ t: [], lap: [], tempo: [], beat: [], level: [], gate: [], cue: [], similarity: [], match: [], notes: [], clipped: [] });

/** Four significant digits: plenty for a level or a magnitude, and half the bytes. */
export const round = (x: number) => (Number.isFinite(x) ? Number(x.toPrecision(4)) : 0);

/** A short description, enough to list and prune records without loading their frames. */
export interface SessionSummary {
  id: string;
  startedAt: number;
  pieceId: string;
  stepId: string;
  laps: number;
  frames: number;
  /** Bytes of sound kept in the browser. Missing in older summaries. */
  sound?: number;
  /** The session reached the account's store. */
  shared?: boolean;
}

export const soundBytes = (r: SessionRecord) => r.sound?.chunks.reduce((n, c) => n + c.bytes, 0) ?? 0;

export const summarize = (r: SessionRecord): SessionSummary => ({ id: r.id, startedAt: r.startedAt, pieceId: r.piece.id, stepId: r.piece.stepId, laps: r.laps.length, frames: r.frames?.t.length ?? 0, sound: soundBytes(r) });

/** Checks the shape of something read from a file. Returns the reason it is not a record, or null. */
export function invalidRecord(value: unknown): string | null {
  if (!value || typeof value !== 'object') return 'not an object';
  const r = value as Partial<SessionRecord>;
  if (r.schema !== SCHEMA) return `schema is not "${SCHEMA}"`;
  if (!READ_VERSIONS.includes(r.version as number)) return `version ${String(r.version)} is not supported, expected ${READ_VERSIONS.join(' or ')}`;
  if (typeof r.id !== 'string' || !/^[\w-]{1,64}$/.test(r.id)) return 'id must be letters, digits, - or _';
  if (typeof r.startedAt !== 'number' || !r.piece || !r.loop || !Array.isArray(r.cues) || !Array.isArray(r.laps) || !Array.isArray(r.events)) return 'missing fields';
  if (r.frames) {
    const n = r.frames.t?.length;
    if (FRAME_COLUMNS.some((c) => !Array.isArray(r.frames![c]) || r.frames![c].length !== n)) return 'frame columns differ in length';
    if (LATER_FRAME_COLUMNS.some((c) => r.frames![c] !== undefined && (!Array.isArray(r.frames![c]) || r.frames![c]!.length !== n))) return 'frame columns differ in length';
  }
  if (r.sound) {
    const { chunks, segments } = r.sound;
    if (!Array.isArray(chunks) || !Array.isArray(segments)) return 'sound has no chunks or segments';
    if (chunks.some((c, i) => c.name !== `audio-${String(i).padStart(3, '0')}.wav` || !(c.bytes > 0))) return 'sound chunks must be named audio-000.wav, audio-001.wav and so on';
    if (segments.some((s) => !Number.isInteger(s.chunk) || s.chunk < 0 || s.chunk >= chunks.length)) return 'a sound segment points to no chunk';
  }
  return null;
}

/** JSON Lines: one record per line. Reads in pandas, DuckDB, jq or a data lake as it is. */
export const toJsonLines = (records: SessionRecord[]) => records.map((r) => JSON.stringify(r)).join('\n') + (records.length ? '\n' : '');

/** Reads JSON Lines, or one JSON record, or a JSON list of records. Bad lines are reported, not thrown. */
export function fromJson(text: string): { records: SessionRecord[]; errors: string[] } {
  const records: SessionRecord[] = [];
  const errors: string[] = [];
  const take = (value: unknown, where: string) => {
    const problem = invalidRecord(value);
    if (problem) errors.push(`${where}: ${problem}`);
    else records.push(value as SessionRecord);
  };
  const trimmed = text.trim();
  if (!trimmed) return { records, errors };
  try {
    const whole: unknown = JSON.parse(trimmed);
    if (Array.isArray(whole)) whole.forEach((v, i) => take(v, `item ${i + 1}`));
    else take(whole, 'file');
    return { records, errors };
  } catch {
    // Not one JSON value: read it line by line.
  }
  trimmed.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    try {
      take(JSON.parse(line), `line ${i + 1}`);
    } catch {
      errors.push(`line ${i + 1}: not JSON`);
    }
  });
  return { records, errors };
}
