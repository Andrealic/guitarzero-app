// Opens the upload of one practice session (issue #19, DATA.md).
//
// Checks the player's consent, the sizes the app declares and the player's quota, writes the
// session's row as pending, and returns one signed upload URL per file: record.json, and the
// sound files when the player shares sound too. The files go straight to Storage; finish-upload
// then checks what arrived.
import { admin, BUCKET, caller, CHUNK_NAME, CLOCK_SKEW_MS, cors, DAY, folder, ID, MAX_CHUNK_BYTES, MAX_CHUNKS, MAX_RECORD_BYTES, RECORD_VERSIONS, reply, SESSIONS_PER_HOUR, USER_QUOTA_BYTES } from '../_shared/sharing.ts';

interface Start {
  id: string;
  startedAt: number;
  day: string;
  version: number;
  app: string;
  pieceId: string;
  stepId: string;
  startBar: number;
  endBar: number;
  recordBytes: number;
  sound: { name: string; bytes: number }[];
}

function invalid(b: Partial<Start>): string | null {
  if (typeof b.id !== 'string' || !ID.test(b.id)) return 'bad id';
  if (typeof b.startedAt !== 'number' || !Number.isFinite(b.startedAt)) return 'bad start';
  if (typeof b.day !== 'string' || !DAY.test(b.day)) return 'bad day';
  if (!RECORD_VERSIONS.includes(b.version as number)) return 'record version not supported';
  for (const text of [b.app, b.pieceId, b.stepId]) if (typeof text !== 'string' || !text || text.length > 100) return 'bad piece or app';
  if (!Number.isInteger(b.startBar) || !Number.isInteger(b.endBar)) return 'bad loop';
  if (!Number.isInteger(b.recordBytes) || b.recordBytes! <= 0 || b.recordBytes! > MAX_RECORD_BYTES) return 'record too large';
  if (!Array.isArray(b.sound) || b.sound.length > MAX_CHUNKS) return 'too many sound files';
  for (const [i, c] of b.sound.entries()) {
    if (c?.name !== `audio-${String(i).padStart(3, '0')}.wav` || !CHUNK_NAME.test(c.name)) return 'bad sound file name';
    if (!Number.isInteger(c.bytes) || c.bytes <= 44 || c.bytes > MAX_CHUNK_BYTES) return 'bad sound file size';
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST' });
  const db = admin();
  const user = await caller(db, req);
  if (!user) return reply(401, { error: 'sign in first' });

  let body: Partial<Start>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: 'not JSON' });
  }
  const problem = invalid(body);
  if (problem) return reply(400, { error: problem });
  const b = body as Start;

  const { data: consent, error: consentError } = await db.from('data_consent').select('share_sessions, share_sound, granted_at').eq('user_id', user).maybeSingle();
  if (consentError) return reply(500, { error: 'could not read the consent' });
  if (!consent?.share_sessions || !consent.granted_at) return reply(403, { error: 'sharing is off' });
  if (b.startedAt < Date.parse(consent.granted_at) - CLOCK_SKEW_MS) return reply(403, { error: 'session started before sharing was turned on' });
  // Sound only with its own consent. Without it the record still goes, its sound stays in the browser.
  const sound = consent.share_sound ? b.sound : [];

  const { data: existing } = await db.from('sessions').select('status').eq('user_id', user).eq('id', b.id).maybeSingle();
  if (existing && existing.status !== 'pending') return reply(200, { status: existing.status, uploads: [] });

  const declared = b.recordBytes + sound.reduce((n, c) => n + c.bytes, 0);
  const { data: used, error: usedError } = await db.from('sessions').select('id, bytes, uploaded_at').eq('user_id', user).neq('id', b.id);
  if (usedError) return reply(500, { error: 'could not read the quota' });
  const total = (used ?? []).reduce((n, r) => n + Number(r.bytes), 0);
  if (total + declared > USER_QUOTA_BYTES) return reply(413, { error: 'storage quota reached' });
  const hourAgo = Date.now() - 3600_000;
  if ((used ?? []).filter((r) => Date.parse(r.uploaded_at) > hourAgo).length >= SESSIONS_PER_HOUR) return reply(429, { error: 'too many sessions this hour' });

  const { error: rowError } = await db.from('sessions').upsert({
    user_id: user, id: b.id, status: 'pending', problem: null,
    started_at: new Date(b.startedAt).toISOString(), day: b.day, schema_version: b.version, app_version: b.app,
    piece_id: b.pieceId, step_id: b.stepId, start_bar: b.startBar, end_bar: b.endBar,
    sound_chunks: sound.length, bytes: declared, uploaded_at: new Date().toISOString(),
  });
  if (rowError) return reply(500, { error: 'could not write the session' });

  const uploads = [];
  for (const name of ['record.json', ...sound.map((c) => c.name)]) {
    const path = `${folder(user, b.id)}/${name}`;
    const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path, { upsert: true });
    if (error || !data) return reply(500, { error: 'could not prepare the upload' });
    uploads.push({ name, path, token: data.token });
  }
  return reply(200, { status: 'pending', uploads });
});
