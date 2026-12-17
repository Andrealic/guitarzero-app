import { MIRROR_PATH, summarize, toJsonLines, type SessionRecord, type SessionSummary } from './model';
import { retention } from './retention';
import { zip } from './zip';

/**
 * Where session records live in the browser: IndexedDB, which holds far more
 * than localStorage. Records never leave this computer from here: sharing them
 * is `src/account/share.ts`, and only with the player's consent. When the app
 * runs from `npm start`, each record and its sound are also written to
 * `data/sessions/` in the project folder, by the dev server on the same
 * machine (see tools/dataMirror.ts).
 */
// Named after the app's first name, Plectrum. Kept as it is: a new name would lose the saved sessions.
const DB = 'plectrum-data';
const SESSIONS = 'sessions';
const SUMMARIES = 'summaries';
/** WAV files of the sound, keyed `<session id>/<file name>`. */
const SOUND = 'sound';
const ALL = [SESSIONS, SUMMARIES, SOUND];

const soundKey = (id: string, name: string) => `${id}/${name}`;
/** Every key of one session's sound files. */
const soundRange = (id: string) => IDBKeyRange.bound(`${id}/`, `${id}/\uffff`);

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 2);
    request.onupgradeneeded = (e) => {
      const db = request.result;
      if (e.oldVersion < 1) {
        db.createObjectStore(SESSIONS, { keyPath: 'id' });
        db.createObjectStore(SUMMARIES, { keyPath: 'id' });
      }
      if (e.oldVersion < 2) db.createObjectStore(SOUND);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((e: unknown) => {
    opening = null;
    throw e;
  });
  return opening;
}

function run<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  return open().then((db) => new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = work(tx);
    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export async function listSessions(): Promise<SessionSummary[]> {
  return (await run<SessionSummary[]>([SUMMARIES], 'readonly', (tx) => tx.objectStore(SUMMARIES).getAll())) ?? [];
}

export async function allSessions(): Promise<SessionRecord[]> {
  const records = (await run<SessionRecord[]>([SESSIONS], 'readonly', (tx) => tx.objectStore(SESSIONS).getAll())) ?? [];
  return records.sort((a, b) => a.startedAt - b.startedAt);
}

export async function clearSessions(): Promise<void> {
  await run(ALL, 'readwrite', (tx) => {
    for (const name of ALL) tx.objectStore(name).clear();
  });
}

export async function readSession(id: string): Promise<SessionRecord | undefined> {
  return run<SessionRecord>([SESSIONS], 'readonly', (tx) => tx.objectStore(SESSIONS).get(id));
}

/** The sound files of a session still in this browser, in the order of its record. Missing ones are left out. */
export async function readSound(record: SessionRecord): Promise<{ name: string; data: Blob }[]> {
  const names = record.sound?.chunks.map((c) => c.name) ?? [];
  if (!names.length) return [];
  const found = (await run<Blob[]>([SOUND], 'readonly', (tx) => tx.objectStore(SOUND).getAll(soundRange(record.id)))) ?? [];
  const keys = (await run<IDBValidKey[]>([SOUND], 'readonly', (tx) => tx.objectStore(SOUND).getAllKeys(soundRange(record.id)))) ?? [];
  const byName = new Map(keys.map((k, i) => [String(k).slice(record.id.length + 1), found[i]]));
  return names.flatMap((name) => (byName.has(name) ? [{ name, data: byName.get(name)! }] : []));
}

/** Sessions started at `since` or later that have not reached the account's store yet, oldest first. */
export async function unshared(since: number): Promise<SessionSummary[]> {
  return (await listSessions()).filter((s) => !s.shared && s.startedAt >= since).sort((a, b) => a.startedAt - b.startedAt);
}

/** Notes that a session reached the account's store, so it is not sent again. */
export async function markShared(id: string): Promise<void> {
  await run([SUMMARIES], 'readwrite', (tx) => {
    const summaries = tx.objectStore(SUMMARIES);
    const read = summaries.get(id);
    read.onsuccess = () => {
      const s = read.result as SessionSummary | undefined;
      if (s) summaries.put({ ...s, shared: true });
    };
  });
}

/** Saves a record and its sound files, then keeps the store within its bounds. */
export async function keepSession(record: SessionRecord, sound: Uint8Array[] = []): Promise<void> {
  await run(ALL, 'readwrite', (tx) => {
    tx.objectStore(SESSIONS).put(record);
    tx.objectStore(SUMMARIES).put(summarize(record));
    record.sound?.chunks.forEach((c, i) => {
      if (sound[i]) tx.objectStore(SOUND).put(new Blob([sound[i] as Uint8Array<ArrayBuffer>], { type: 'audio/wav' }), soundKey(record.id, c.name));
    });
  });
  const plan = retention(await listSessions());
  if (plan.remove.length || plan.dropFrames.length || plan.dropSound.length) {
    await run(ALL, 'readwrite', (tx) => {
      const sessions = tx.objectStore(SESSIONS);
      const summaries = tx.objectStore(SUMMARIES);
      const files = tx.objectStore(SOUND);
      for (const id of plan.remove) {
        sessions.delete(id);
        summaries.delete(id);
        files.delete(soundRange(id));
      }
      for (const id of plan.dropSound) {
        files.delete(soundRange(id));
        const read = summaries.get(id);
        read.onsuccess = () => {
          const s = read.result as SessionSummary | undefined;
          if (s) summaries.put({ ...s, sound: 0 });
        };
      }
      for (const id of plan.dropFrames) {
        const read = sessions.get(id);
        read.onsuccess = () => {
          const r = read.result as SessionRecord | undefined;
          if (!r) return;
          sessions.put({ ...r, frames: null });
          const summary = summaries.get(id);
          summary.onsuccess = () => {
            const s = summary.result as SessionSummary | undefined;
            if (s) summaries.put({ ...s, frames: 0 });
          };
        };
      }
    });
  }
  if (import.meta.env.DEV) await mirror(record, sound);
}

/** Writes the record and its sound to the project folder through the dev server. A missing server is not an error. */
async function mirror(record: SessionRecord, sound: Uint8Array[]) {
  try {
    const response = await fetch(MIRROR_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(record) });
    if (!response.ok && response.status !== 404) console.warn('Could not copy the session to the data folder', response.status);
    for (const [i, chunk] of (record.sound?.chunks ?? []).entries()) {
      if (!response.ok || !sound[i]) break;
      const put = await fetch(`${MIRROR_PATH}/${record.day}/${record.id}/${chunk.name}`, { method: 'PUT', headers: { 'content-type': 'audio/wav' }, body: sound[i] as Uint8Array<ArrayBuffer> });
      if (!put.ok) console.warn('Could not copy the sound to the data folder', put.status);
    }
  } catch (e) {
    console.warn('Could not copy the session to the data folder', e);
  }
}

/**
 * Offers every record as a JSON Lines file. With sound in the browser, a ZIP
 * instead: sessions.jsonl, and the sound as <session id>/audio-000.wav.
 */
export async function downloadSessions(fileName: string): Promise<number> {
  const records = await allSessions();
  const lines = toJsonLines(records);
  const sound = (await Promise.all(records.map(async (r) => (await readSound(r)).map((f) => ({ name: `${r.id}/${f.name}`, data: f.data }))))).flat();
  const blob = sound.length
    ? new Blob([zip([
      { name: 'sessions.jsonl', data: new TextEncoder().encode(lines) },
      ...(await Promise.all(sound.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.data.arrayBuffer()) })))),
    ]) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
    : new Blob([lines], { type: 'application/x-ndjson' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = sound.length ? fileName.replace(/\.jsonl$/, '.zip') : fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return records.length;
}
