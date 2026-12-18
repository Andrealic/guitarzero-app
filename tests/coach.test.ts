import assert from 'node:assert/strict';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { test } from 'vitest';
import { errorCode } from '../src/account/coach';
import { freePeriod } from '../src/coach/free';
import { FREE_UNTIL } from '../src/coach/launch';
import { buildSummary, MAX_HARD, MAX_PIECES, MAX_RECENT, MAX_SUMMARY_BYTES, type SummaryInput } from '../src/coach/summary';
import type { CueStats } from '../src/data/analyze';
import type { SessionRecord } from '../src/data/model';
import { TEXTS } from '../src/i18n';
import type { SessionLog } from '../src/state/progress';

const NOW = new Date(2026, 11, 18, 18);

const session = (day: string, at: number, extra: Partial<SessionLog> = {}): SessionLog => ({ day, at, pieceId: 'wonderwall', stepId: 'free', seconds: 300, laps: 4, clean: 2, bestTempo: 70, ...extra });

const input = (extra: Partial<SummaryInput> = {}): SummaryInput => ({ language: 'en', now: NOW, level: 1, goalMinutes: 10, sessions: [], steps: {}, cues: [], ...extra });

test('the summary counts today, the goal and the streak', () => {
  const sessions = [session('2026-12-16', 1, { seconds: 600 }), session('2026-12-17', 2, { seconds: 600 }), session('2026-12-18', 3, { seconds: 330 })];
  const s = buildSummary(input({ sessions }));
  assert.equal(s.minutesToday, 5.5);
  assert.equal(s.goalMinutes, 10);
  assert.equal(s.streakDays, 2);
  assert.equal(s.level, 1);
  assert.equal(s.recent.length, 3);
  // Newest first, with the song's name in the player's language.
  assert.equal(s.recent[0].day, '2026-12-18');
  assert.equal(s.recent[0].piece, 'Wonderwall');
  assert.equal(s.lastLap, undefined);
});

test('the summary keeps the last sessions, pieces and hardest changes only', () => {
  const sessions = Array.from({ length: 30 }, (_, i) => session('2026-12-01', i));
  const steps = Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`piece-${i}/loop`, { stars: 2, bestTempo: 80 }]));
  const cues: CueStats[] = Array.from({ length: 12 }, (_, i) => ({ pieceId: 'wonderwall', label: `C${i}`, seen: i === 0 ? 0 : 10, recognised: i }));
  const s = buildSummary(input({ sessions, steps, cues }));
  assert.equal(s.recent.length, MAX_RECENT);
  assert.equal(s.pieces.length, MAX_PIECES);
  assert.equal(s.hardChanges.length, MAX_HARD);
  // A change never heard says nothing.
  assert.equal(s.hardChanges[0].chord, 'C1');
});

test('the pieces add up their stars, the most recently played first', () => {
  const steps = { 'a/one': { stars: 3, bestTempo: 100 }, 'a/two': { stars: 1, bestTempo: 70 }, 'wonderwall/loop': { stars: 2, bestTempo: 85 } };
  const s = buildSummary(input({ steps, sessions: [session('2026-12-18', 5, { pieceId: 'wonderwall' })] }));
  assert.deepEqual(s.pieces, [{ piece: 'Wonderwall', stars: 2, bestTempo: 85 }, { piece: 'a', stars: 4, bestTempo: 100 }]);
});

test('the last lap reads bars from 1', () => {
  const last = {
    piece: { id: 'wonderwall' },
    loop: { startBar: 4, endBar: 7 },
    laps: [{ lap: 0, tempo: 60, heard: null }, { lap: 1, tempo: 70, heard: { hits: 7, total: 10, missed: ['Em7', 'G', 'Dsus4', 'A7sus4', 'Cadd9', 'X', 'Y'], recognised: [] } }],
  } as unknown as SessionRecord;
  const s = buildSummary(input({ last }));
  assert.deepEqual(s.lastLap, { piece: 'Wonderwall', bars: '5-8', tempo: 70, heard: { hits: 7, total: 10, missed: ['Em7', 'G', 'Dsus4', 'A7sus4', 'Cadd9'] } });
});

test('a summary never grows past the size the server accepts', () => {
  const long = 'x'.repeat(500);
  const sessions = Array.from({ length: 30 }, (_, i) => session('2026-12-01', i, { pieceId: `${long}${i}`, stepId: long }));
  const steps = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`${long}${i}/loop`, { stars: 1, bestTempo: 50 }]));
  const cues = Array.from({ length: 30 }, (_, i) => ({ pieceId: `${long}${i}`, label: long, seen: 3, recognised: 1 }));
  const s = buildSummary(input({ sessions, steps, cues }));
  assert.ok(new TextEncoder().encode(JSON.stringify(s)).length <= MAX_SUMMARY_BYTES);
  assert.ok(s.recent.length > 0);
});

test('refusals from the server keep their code, and a network failure is busy', async () => {
  const refusal = (body: unknown) => new FunctionsHttpError(new Response(JSON.stringify(body), { status: 403 }));
  assert.equal(await errorCode(refusal({ error: 'spent' })), 'spent');
  assert.equal(await errorCode(refusal({ error: 'hourly' })), 'hourly');
  assert.equal(await errorCode(refusal({ error: 'something else' })), 'failed');
  assert.equal(await errorCode(new FunctionsHttpError(new Response('not json', { status: 500 }))), 'failed');
  assert.equal(await errorCode(new FunctionsFetchError(new TypeError('offline'))), 'busy');
});

test('the launch badge names the last free day in each language', () => {
  assert.equal(FREE_UNTIL, '2027-01-02');
  assert.equal(TEXTS.en.launch.freeUntil(FREE_UNTIL), 'Free until 2 January');
  assert.equal(TEXTS.it.launch.freeUntil(FREE_UNTIL), 'Gratis fino al 2 gennaio');
  assert.ok(freePeriod(new Date('2027-01-02T23:59:59Z')));
  assert.ok(!freePeriod(new Date('2027-01-03T00:00:00Z')));
});

/** Every string of the interface text, with the source of every function that writes one. */
function allText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'function') return String(value);
  if (value && typeof value === 'object') return Object.values(value).map(allText).join('\n');
  return '';
}

test('no interface text names the model or its provider', () => {
  for (const texts of Object.values(TEXTS)) {
    assert.doesNotMatch(allText(texts), /astra|gpt|openai/i);
    // No price either, where the AI is shown. Functions are left out here: their source has `${`.
    assert.doesNotMatch(JSON.stringify([texts.chat, texts.launch, texts.aiReview]), /\$|dollar/i);
  }
});
