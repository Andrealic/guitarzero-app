import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { CHUNK_NAME, invalidRecord, MIRROR_PATH, type SessionRecord } from '../src/data/model.ts';

/** Largest record accepted, in bytes. A long session with frames is a few MB. */
const LIMIT = 32 * 1024 * 1024;

/**
 * For the copy that runs on your own computer with `npm start`: every session
 * the app records is also written to `data/sessions/<day>/<id>.json` in the
 * project folder, so you can open it with any tool. Its sound, when kept, goes
 * to `data/sessions/<day>/<id>/audio-000.wav` and so on. Only the dev server has
 * this; a built copy (GitHub Pages or any static host) keeps records in the
 * browser alone. Only pages served by this same dev server may write.
 */
export function dataMirror(folder = 'data/sessions'): Plugin {
  return {
    name: 'guitarzero-data-mirror',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(MIRROR_PATH, (req, res) => {
        const reply = (status: number, message: string) => {
          res.statusCode = status;
          res.setHeader('content-type', 'text/plain');
          res.end(message);
        };
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) return reply(403, 'Only the app itself may write here');
        // PUT /<day>/<id>/audio-000.wav: a sound file of a session.
        const sound = req.method === 'PUT' && /^\/(\d{4}-\d{2}-\d{2}|undated)\/([\w-]{1,64})\/([^/]+)$/.exec(req.url ?? '');
        if (req.method === 'PUT' && (!sound || !CHUNK_NAME.test(sound[3]))) return reply(404, 'PUT /<day>/<id>/audio-000.wav');
        if (req.method !== 'POST' && !sound) return reply(405, 'POST a session record');
        if (!req.headers['content-type']?.startsWith(sound ? 'audio/wav' : 'application/json')) return reply(415, sound ? 'Send audio/wav' : 'Send JSON');
        const chunks: Buffer[] = [];
        let size = 0;
        req.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > LIMIT) {
            reply(413, 'Too large');
            req.destroy();
          } else chunks.push(chunk);
        });
        req.on('end', () => {
          if (res.writableEnded) return;
          if (sound) {
            const dir = join(server.config.root, folder, sound[1], sound[2]);
            try {
              mkdirSync(dir, { recursive: true });
              writeFileSync(join(dir, sound[3]), Buffer.concat(chunks));
            } catch (e) {
              server.config.logger.warn(`Could not write the sound of ${sound[2]}: ${String(e)}`);
              return reply(500, 'Could not write');
            }
            return reply(204, '');
          }
          let record: SessionRecord;
          try {
            record = JSON.parse(Buffer.concat(chunks).toString('utf8')) as SessionRecord;
          } catch {
            return reply(400, 'Not JSON');
          }
          const problem = invalidRecord(record);
          if (problem) return reply(400, problem);
          const day = /^\d{4}-\d{2}-\d{2}$/.test(record.day) ? record.day : 'undated';
          const dir = join(server.config.root, folder, day);
          try {
            mkdirSync(dir, { recursive: true });
            writeFileSync(join(dir, `${record.id}.json`), JSON.stringify(record));
          } catch (e) {
            server.config.logger.warn(`Could not write the session ${record.id}: ${String(e)}`);
            return reply(500, 'Could not write');
          }
          reply(204, '');
        });
      });
    },
  };
}
