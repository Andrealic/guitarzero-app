// Shared by start-upload and finish-upload: limits, checks and clients.
// Runs on Supabase Edge Functions (Deno). The service role key comes from the
// function's environment, never from the app.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const BUCKET = 'sessions';
/** Largest session record, in bytes. A long session with frames is a few MB. */
export const MAX_RECORD_BYTES = 20 * 1024 * 1024;
/** Largest sound file. The app cuts sound into files of five minutes, about 14 MB. */
export const MAX_CHUNK_BYTES = 20 * 1024 * 1024;
/** Most sound files per session: forty minutes in five-minute files is 8. */
export const MAX_CHUNKS = 16;
/** Storage a player may fill in all, record and sound together. */
export const USER_QUOTA_BYTES = 500 * 1024 * 1024;
/** Sessions a player may start sharing in an hour. */
export const SESSIONS_PER_HOUR = 60;
/** Clocks differ: a session may start this long before the consent and still count. */
export const CLOCK_SKEW_MS = 5 * 60 * 1000;
/** Versions of the session record these functions accept. See src/data/model.ts. */
export const RECORD_VERSIONS = [1, 2];

export const ID = /^[A-Za-z0-9_-]{1,64}$/;
export const CHUNK_NAME = /^audio-\d{3}\.wav$/;
export const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};

export const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

/**
 * The secret key of the project. Supabase now gives the functions their secret keys as JSON in
 * SUPABASE_SECRET_KEYS; older projects have only the legacy SUPABASE_SERVICE_ROLE_KEY.
 */
function secretKey(): string {
  try {
    const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}')?.default;
    if (typeof key === 'string' && key) return key;
  } catch {
    // Not JSON: fall back to the legacy key.
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

export function admin(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } });
}

/** The signed-in user who called, or null. */
export async function caller(db: SupabaseClient, req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.replace(/^Bearer /, '');
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  return error || !data.user ? null : data.user.id;
}

export const folder = (user: string, id: string) => `${user}/${id}`;

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isText = (v: unknown, max = 200): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

export interface SessionRow {
  started_at: string;
  day: string;
  schema_version: number;
  app_version: string;
  piece_id: string;
  step_id: string;
  start_bar: number;
  end_bar: number;
  laps: number;
  clean_laps: number;
  stars: number;
  seconds: number;
  sound_seconds: number;
  sound_chunks: number;
}

/**
 * Checks a session record as read from Storage, and takes the columns of its
 * row from it. The same rules as invalidRecord in src/data/model.ts, plus
 * bounds: these functions trust nothing the browser sends.
 */
export function readRecord(value: unknown, id: string): { row: SessionRow; chunks: { name: string; bytes: number }[] } | string {
  if (!value || typeof value !== 'object') return 'not an object';
  // deno-lint-ignore no-explicit-any
  const r = value as any;
  if (r.schema !== 'plectrum.session') return 'schema is not "plectrum.session"';
  if (!RECORD_VERSIONS.includes(r.version)) return `version ${String(r.version)} is not supported`;
  if (r.id !== id) return 'id differs from the upload';
  if (!isNumber(r.startedAt) || !isNumber(r.endedAt) || r.endedAt < r.startedAt) return 'bad start or end';
  if (!isText(r.day) || !DAY.test(r.day)) return 'bad day';
  if (!isText(r.app, 40)) return 'bad app version';
  if (!r.piece || !isText(r.piece.id, 100) || !isText(r.piece.stepId, 100)) return 'bad piece';
  if (!r.loop || !Number.isInteger(r.loop.startBar) || !Number.isInteger(r.loop.endBar)) return 'bad loop';
  if (!Array.isArray(r.cues) || !Array.isArray(r.laps) || !Array.isArray(r.events)) return 'missing fields';
  if (r.laps.length > 10_000 || r.events.length > 100_000) return 'too many laps or events';
  if (!isNumber(r.seconds) || r.seconds < 0) return 'bad seconds';
  if (!r.outcome || !isNumber(r.outcome.clean) || !isNumber(r.outcome.stars)) return 'bad outcome';
  let chunks: { name: string; bytes: number }[] = [];
  let soundSeconds = 0;
  if (r.sound) {
    if (r.sound.format !== 'wav' || !isNumber(r.sound.sampleRate) || !Array.isArray(r.sound.chunks) || !Array.isArray(r.sound.segments)) return 'bad sound';
    if (r.sound.chunks.length > MAX_CHUNKS) return 'too many sound files';
    for (const [i, c] of r.sound.chunks.entries()) {
      if (c?.name !== `audio-${String(i).padStart(3, '0')}.wav` || !Number.isInteger(c.bytes) || c.bytes <= 44 || c.bytes > MAX_CHUNK_BYTES) return 'bad sound file';
    }
    chunks = r.sound.chunks.map((c: { name: string; bytes: number }) => ({ name: c.name, bytes: c.bytes }));
    soundSeconds = isNumber(r.sound.seconds) ? r.sound.seconds : 0;
  }
  return {
    chunks,
    row: {
      started_at: new Date(r.startedAt).toISOString(),
      day: r.day,
      schema_version: r.version,
      app_version: r.app,
      piece_id: r.piece.id,
      step_id: r.piece.stepId,
      start_bar: r.loop.startBar,
      end_bar: r.loop.endBar,
      laps: r.laps.length,
      clean_laps: Math.round(r.outcome.clean),
      stars: Math.round(r.outcome.stars),
      seconds: Math.round(r.seconds),
      sound_seconds: soundSeconds,
      sound_chunks: chunks.length,
    },
  };
}
