// Closes the upload of one practice session (issue #19, DATA.md).
//
// Reads what arrived in Storage and checks it against the record: a valid record, every sound
// file it names, with the size it declares and a WAV header. A session that does not add up is
// deleted from Storage and its row marked rejected, with the reason.
import { admin, BUCKET, caller, cors, folder, ID, readRecord, reply } from '../_shared/sharing.ts';

const PCM_MONO_16 = (h: DataView) =>
  h.byteLength >= 44 && h.getUint32(0, false) === 0x52494646 && h.getUint32(8, false) === 0x57415645 && h.getUint16(20, true) === 1 && h.getUint16(22, true) === 1 && h.getUint16(34, true) === 16;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST' });
  const db = admin();
  const user = await caller(db, req);
  if (!user) return reply(401, { error: 'sign in first' });

  let id: unknown;
  try {
    ({ id } = await req.json());
  } catch {
    return reply(400, { error: 'not JSON' });
  }
  if (typeof id !== 'string' || !ID.test(id)) return reply(400, { error: 'bad id' });

  const { data: row } = await db.from('sessions').select('status, sound_chunks').eq('user_id', user).eq('id', id).maybeSingle();
  if (!row) return reply(404, { error: 'no such upload' });
  if (row.status !== 'pending') return reply(200, { status: row.status });

  const dir = folder(user, id);
  const bucket = db.storage.from(BUCKET);
  const { data: listed, error: listError } = await bucket.list(dir, { limit: 100 });
  if (listError) return reply(500, { error: 'could not read the upload' });
  const files = new Map((listed ?? []).map((f) => [f.name, Number(f.metadata?.size ?? -1)]));

  const reject = async (problem: string) => {
    if (files.size) await bucket.remove([...files.keys()].map((name) => `${dir}/${name}`));
    await db.from('sessions').update({ status: 'rejected', problem, bytes: 0 }).eq('user_id', user).eq('id', id);
    return reply(200, { status: 'rejected', problem });
  };

  if (!files.has('record.json')) return reply(409, { error: 'record.json has not arrived yet' });
  const { data: blob, error: readError } = await bucket.download(`${dir}/record.json`);
  if (readError || !blob) return reply(500, { error: 'could not read the record' });
  let record: unknown;
  try {
    record = JSON.parse(await blob.text());
  } catch {
    return reject('record.json is not JSON');
  }
  const read = readRecord(record, id);
  if (typeof read === 'string') return reject(read);

  // The sound files start-upload allowed: the first ones the record names.
  const expected = read.chunks.slice(0, row.sound_chunks);
  if (expected.length < row.sound_chunks) return reject('the record names fewer sound files than were uploaded');
  for (const c of expected) {
    if (!files.has(c.name)) return reply(409, { error: `${c.name} has not arrived yet` });
    if (files.get(c.name) !== c.bytes) return reject(`${c.name} is not the size the record says`);
    const { data: signed } = await bucket.createSignedUrl(`${dir}/${c.name}`, 60);
    const head = signed && (await fetch(signed.signedUrl, { headers: { range: 'bytes=0-43' } }).then((r) => r.arrayBuffer()).catch(() => null));
    if (!head || !PCM_MONO_16(new DataView(head))) return reject(`${c.name} is not 16-bit mono WAV`);
  }
  const allowed = new Set(['record.json', ...expected.map((c) => c.name)]);
  const extra = [...files.keys()].filter((name) => !allowed.has(name));
  if (extra.length) await bucket.remove(extra.map((name) => `${dir}/${name}`));

  const bytes = [...allowed].reduce((n, name) => n + Math.max(0, files.get(name) ?? 0), 0);
  const { error } = await db.from('sessions').update({ ...read.row, sound_chunks: expected.length, sound_seconds: expected.length ? read.row.sound_seconds : 0, status: 'complete', problem: null, bytes }).eq('user_id', user).eq('id', id);
  if (error) return reply(500, { error: 'could not close the upload' });
  return reply(200, { status: 'complete' });
});
