import assert from 'node:assert/strict';
import { test } from 'vitest';
import { mergeConsent, mergeSaved, readSaved, type Saved, type SessionLog } from '../src/state/progress';

const session = (at: number, pieceId = 'wonderwall'): SessionLog => ({ day: '2026-12-17', at, pieceId, stepId: 'loop', seconds: 60, laps: 3, clean: 2, bestTempo: 70 });
const saved = (patch: Partial<Saved>): Saved => ({ steps: {}, lessons: {}, sessions: [], favorites: [], level: 0, goalMinutes: 10, lastPieceId: null, choicesAt: {}, policyAccepted: null, policyAcceptedAt: null, ...patch });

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

test('a session keeps the goal it was played with, the lower one when two copies differ', () => {
  const a = saved({ sessions: [session(1), { ...session(2), goal: 10 }] });
  const b = saved({ sessions: [{ ...session(1), goal: 10 }, { ...session(2), goal: 5 }] });
  assert.deepEqual(mergeSaved(a, b).sessions.map((s) => s.goal), [10, 5]);
  assert.equal(JSON.stringify(mergeSaved(a, b)), JSON.stringify(mergeSaved(b, a)));
  assert.deepEqual(readSaved({ sessions: [{ ...session(1), goal: 10 }, { ...session(2), goal: 'x' }] }).sessions, [{ ...session(1), goal: 10 }, session(2)]);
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

test('the consent to the privacy policy follows the account, newest version first, never taken away', () => {
  const none = { policyAccepted: null, policyAcceptedAt: null };
  const old = { policyAccepted: '2026-01-01', policyAcceptedAt: 100 };
  const now = { policyAccepted: '2026-12-18', policyAcceptedAt: 200 };
  // A browser that never accepted does not take the consent away from the account.
  assert.deepEqual(mergeConsent(none, now), now);
  assert.deepEqual(mergeConsent(now, none), now);
  // The newest version wins, whichever side it is on.
  assert.deepEqual(mergeConsent(old, now), now);
  assert.deepEqual(mergeConsent(now, old), now);
  // The same version accepted twice keeps the first acceptance.
  assert.deepEqual(mergeConsent(now, { policyAccepted: '2026-12-18', policyAcceptedAt: 300 }), now);
  assert.deepEqual(mergeConsent({ policyAccepted: '2026-12-18', policyAcceptedAt: null }, now), now);
  assert.deepEqual(mergeConsent(none, none), none);
  // Through the whole document too.
  const merged = mergeSaved(saved({ policyAccepted: '2026-12-18', policyAcceptedAt: 200 }), saved({}));
  assert.equal(merged.policyAccepted, '2026-12-18');
  assert.equal(merged.policyAcceptedAt, 200);
});

test('a consent read from elsewhere keeps its version and date, and a date alone means nothing', () => {
  assert.deepEqual(readSaved({ policyAccepted: '2026-12-18', policyAcceptedAt: 5 }), saved({ policyAccepted: '2026-12-18', policyAcceptedAt: 5 }));
  assert.deepEqual(readSaved({ policyAccepted: 3, policyAcceptedAt: 5 }), saved({}));
});
