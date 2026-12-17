import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { invalidRecord, MIRROR_PATH, type SessionRecord } from '../src/data/model.ts';

/** Largest record accepted, in bytes. A long session with frames is a few MB. */
const LIMIT = 32 * 1024 * 1024;

/**
 * For the copy that runs on your own computer with `npm start`: every session
 * the app records is also written to `data/sessions/<day>/<id>.json` in the
 * project folder, so you can open it with any tool. Only the dev server has
 * this; a built copy (GitHub Pages or any static host) keeps records in the
 * browser alone. Only pages served by this same dev server may write.
 */
export function dataMirror(folder = 'data/sessions'): Plugin {
  return {
    name: 'plectrum-data-mirror',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(MIRROR_PATH, (req, res) => {
        const reply = (status: number, message: string) => {
          res.statusCode = status;
          res.setHeader('content-type', 'text/plain');
          res.end(message);
        };
        if (req.method !== 'POST') return reply(405, 'POST a session record');
        const origin = req.headers.origin;
        if (origin && new URL(origin).host !== req.headers.host) return reply(403, 'Only the app itself may write here');
        if (!req.headers['content-type']?.startsWith('application/json')) return reply(415, 'Send JSON');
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
