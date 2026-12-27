import assert from 'node:assert/strict';
import { afterEach, beforeEach, test, vi } from 'vitest';

/** One saved text and several tabs: each tab is its own copy of the store. */
const KEY = 'plectrum/v1';
let disk: Map<string, string>;
let tabs: ((e: { key: string }) => void)[];

beforeEach(() => {
  disk = new Map();
  tabs = [];
  vi.stubGlobal('localStorage', { getItem: (k: string) => disk.get(k) ?? null, setItem: (k: string, v: string) => void disk.set(k, v) });
  vi.stubGlobal('window', { addEventListener: (_: string, l: (e: { key: string }) => void) => tabs.push(l) });
});
afterEach(() => vi.unstubAllGlobals());

async function openTab() {
  vi.resetModules();
  return import('../src/state/store');
}
const onDisk = () => JSON.parse(disk.get(KEY)!);
const session = (at: number) => ({ day: '2026-12-17', at, pieceId: 'wonderwall', stepId: 'loop', seconds: 660, laps: 3, clean: 2, bestTempo: 70 });

test('two tabs do not erase the progress of each other', async () => {
  const a = await openTab();
  const b = await openTab();
  a.actions.completeStep('wonderwall', 'loop', 3, 100);
  a.actions.logSession(session(1));
  a.actions.toggleFavorite('wonderwall');
  // Choices are dated in ms: two in the same one would be a tie, which no player can do.
  await new Promise((r) => setTimeout(r, 5));
  // No event reached the second tab yet: it reads before it writes.
  b.actions.logSession(session(2));
  b.actions.toggleFavorite('zombie');
  b.actions.completeLesson('u/l');
  assert.deepEqual(onDisk().steps, { 'wonderwall/loop': { stars: 3, bestTempo: 100 } });
  assert.deepEqual(onDisk().sessions.map((s: { at: number }) => s.at), [1, 2]);
  assert.deepEqual(onDisk().favorites, ['wonderwall', 'zombie']);
  a.actions.set({ theme: 'dark' });
  assert.deepEqual(onDisk().lessons, { 'u/l': true });
  // Something taken away in one tab does not come back from the other.
  await new Promise((r) => setTimeout(r, 5));
  a.actions.toggleFavorite('zombie');
  b.actions.set({ mirror: false });
  assert.deepEqual(onDisk().favorites, ['wonderwall']);
  assert.equal(onDisk().theme, 'dark');
});

test('a tab shows what another one saved, and ignores its own text and broken ones', async () => {
  const a = await openTab();
  const b = await openTab();
  let drawn = 0;
  b.subscribe(() => drawn++);
  a.actions.completeLesson('u/l');
  tabs[1]({ key: KEY });
  assert.deepEqual(b.getState().lessons, { 'u/l': true });
  assert.equal(drawn, 1);
  tabs[1]({ key: KEY });
  tabs[1]({ key: 'other' });
  assert.equal(drawn, 1);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  disk.set(KEY, '{broken');
  tabs[1]({ key: KEY });
  warn.mockRestore();
  assert.deepEqual(b.getState().lessons, { 'u/l': true });
});

test('changing the goal keeps the old one on the sessions already played', async () => {
  const a = await openTab();
  a.actions.logSession(session(1));
  a.actions.set({ goalMinutes: 15 });
  assert.equal(onDisk().goalMinutes, 15);
  assert.equal(onDisk().sessions[0].goal, 10);
});
