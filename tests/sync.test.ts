import assert from 'node:assert/strict';
import { test } from 'vitest';
import { mergeSaved, readSaved, type Saved, type SessionLog } from '../src/state/progress';

const session = (at: number, pieceId = 'wonderwall'): SessionLog => ({ day: '2026-12-17', at, pieceId, stepId: 'loop', seconds: 60, laps: 3, clean: 2, bestTempo: 70 });
const saved = (patch: Partial<Saved>): Saved => ({ steps: {}, lessons: {}, sessions: [], favorites: [], level: 0, goalMinutes: 10, lastPieceId: null, choicesAt: {}, ...patch });

test('merging keeps the best of each step, every lesson and every session once', () => {
  const a = saved({ steps: { 'x/1': { stars: 3, bestTempo: 70 }, 'x/2': { stars: 1, bestTempo: 50 } }, lessons: { a: true }, sessions: [session(1), session(2)] });
  const b = saved({ steps: { 'x/1': { stars: 2, bestTempo: 100 } }, lessons: { b: true }, sessions: [session(2), session(3)] });
  const merged = mergeSaved(a, b);
  assert.deepEqual(merged.steps, { 'x/1': { stars: 3, bestTempo: 100 }, 'x/2': { stars: 1, bestTempo: 50 } });
  assert.deepEqual(merged.lessons, { a: true, b: true });
  assert.deepEqual(merged.sessions.map((s) => s.at), [1, 2, 3]);
});

test('each choice comes from the side that changed it last', () => {
  // A new browser chose a level but never touched the favorites: they must not be emptied.
  const account = saved({ favorites: ['wonderwall'], level: 1, choicesAt: { favorites: 100, level: 100 } });
  const fresh = saved({ level: 2, choicesAt: { level: 200 } });
  const merged = mergeSaved(fresh, account);
  assert.deepEqual(merged.favorites, ['wonderwall']);
  assert.equal(merged.level, 2);
  assert.deepEqual(merged.choicesAt, { favorites: 100, level: 200 });
});

test('the order of the two sides does not matter, and merging again changes nothing', () => {
  const a = saved({ steps: { 'b/1': { stars: 1, bestTempo: 50 }, 'a/1': { stars: 2, bestTempo: 70 } }, sessions: [session(5, 'b'), session(5, 'a')], level: 1, choicesAt: { level: 10 } });
  const b = saved({ lessons: { z: true, y: true }, sessions: [session(4)], level: 2, choicesAt: { level: 10 } });
  const ab = mergeSaved(a, b);
  assert.equal(JSON.stringify(ab), JSON.stringify(mergeSaved(b, a)));
  assert.equal(JSON.stringify(mergeSaved(ab, b)), JSON.stringify(ab));
});

test('a saved document from elsewhere loses what does not fit', () => {
  const read = readSaved({
    steps: { ok: { stars: 2, bestTempo: 70 }, bad: { stars: '2' } },
    lessons: { a: true, b: 'yes' },
    sessions: [session(1), { at: 2 }, null],
    favorites: ['a', 3],
    level: 'high',
    choicesAt: { level: 5, mood: 1 },
    extra: 'ignored',
  });
  assert.deepEqual(read, saved({ steps: { ok: { stars: 2, bestTempo: 70 } }, lessons: { a: true }, sessions: [session(1)], favorites: ['a'], choicesAt: { level: 5 } }));
  assert.deepEqual(readSaved(null), saved({}));
});
