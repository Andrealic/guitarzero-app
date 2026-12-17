import { MIRROR_PATH, summarize, toJsonLines, type SessionRecord, type SessionSummary } from './model';
import { retention } from './retention';

/**
 * Where session records live in the browser: IndexedDB, which holds far more
 * than localStorage. Records never leave this computer from here. When the app
 * runs from `npm start`, each record is also written to `data/sessions/` in the
 * project folder, by the dev server on the same machine (see tools/dataMirror.ts).
 */
const DB = 'plectrum-data';
const SESSIONS = 'sessions';
const SUMMARIES = 'summaries';

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore(SESSIONS, { keyPath: 'id' });
      db.createObjectStore(SUMMARIES, { keyPath: 'id' });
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
  await run([SESSIONS, SUMMARIES], 'readwrite', (tx) => {
    tx.objectStore(SESSIONS).clear();
    tx.objectStore(SUMMARIES).clear();
  });
}

/** Saves a record, then keeps the store within its bounds. */
export async function keepSession(record: SessionRecord): Promise<void> {
  await run([SESSIONS, SUMMARIES], 'readwrite', (tx) => {
    tx.objectStore(SESSIONS).put(record);
    tx.objectStore(SUMMARIES).put(summarize(record));
  });
  const plan = retention(await listSessions());
  if (plan.remove.length || plan.dropFrames.length) {
    await run([SESSIONS, SUMMARIES], 'readwrite', (tx) => {
      const sessions = tx.objectStore(SESSIONS);
      const summaries = tx.objectStore(SUMMARIES);
      for (const id of plan.remove) {
        sessions.delete(id);
        summaries.delete(id);
      }
      for (const id of plan.dropFrames) {
        const read = sessions.get(id);
        read.onsuccess = () => {
          const r = read.result as SessionRecord | undefined;
          if (!r) return;
          const lighter = { ...r, frames: null };
          sessions.put(lighter);
          summaries.put(summarize(lighter));
        };
      }
    });
  }
  if (import.meta.env.DEV) await mirror(record);
}

/** Writes the record to the project folder through the dev server. A missing server is not an error. */
async function mirror(record: SessionRecord) {
  try {
    const response = await fetch(MIRROR_PATH, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(record) });
    if (!response.ok && response.status !== 404) console.warn('Could not copy the session to the data folder', response.status);
  } catch (e) {
    console.warn('Could not copy the session to the data folder', e);
  }
}

/** Offers every record as a JSON Lines file. */
export async function downloadSessions(fileName: string): Promise<number> {
  const records = await allSessions();
  const url = URL.createObjectURL(new Blob([toJsonLines(records)], { type: 'application/x-ndjson' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return records.length;
}
