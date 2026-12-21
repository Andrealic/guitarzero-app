import assert from 'node:assert/strict';
import { test } from 'vitest';
import { rms } from '../src/audio/pitch';
import { renderPluck } from '../src/audio/pluck';
import { ChordTryJudge, chordCue, chordMatcher, IDLE_SECONDS, NOTHING_SECONDS } from '../src/listen/chordTry';
import type { Heard } from '../src/listen/matcher';
import '../src/music/catalog';
import type { Cue } from '../src/music/cues';
import { fretToMidi, midiToFreq } from '../src/music/theory';

const HOP = 0.093;
/** Em7 plays all six strings. */
const ALL = [0, 1, 2, 3, 4, 5];

const quiet = (): Heard => ({ sounding: false, match: false, similarity: 0, strings: Array(6).fill(false) });
const sound = (match: boolean, missing: number[] = []): Heard => ({ sounding: true, match, similarity: match ? 0.9 : 0.5, strings: ALL.map((s) => !missing.includes(s)) });

/** Feeds frames as [heard, level] and returns whether the judge asked to stop. */
function feed(judge: ChordTryJudge, frames: [Heard, number][]): boolean {
  let stop = false;
  for (const [heard, level] of frames) stop = judge.push(heard, level, HOP) || stop;
  return stop;
}

const silence = (n: number): [Heard, number][] => Array.from({ length: n }, () => [quiet(), 0.001]);
/** A strum: a jump in loudness, then a ring that fades. */
const strum = (make: () => Heard, n = 6): [Heard, number][] => Array.from({ length: n }, (_, i) => [make(), 0.1 * 0.85 ** i]);

test('chord try: a strum of the right chord is right', () => {
  const judge = new ChordTryJudge(ALL);
  feed(judge, [...silence(3), ...strum(() => sound(true))]);
  assert.deepEqual(judge.answer, { kind: 'right' });
  assert.equal(judge.strums, 1);
});

test('chord try: one string missing gives a hint, two give none', () => {
  const one = new ChordTryJudge(ALL);
  feed(one, [...silence(3), ...strum(() => sound(false, [2]))]);
  assert.deepEqual(one.answer, { kind: 'wrong', missing: 2 });
  const two = new ChordTryJudge(ALL);
  feed(two, [...silence(3), ...strum(() => sound(false, [2, 4]))]);
  assert.deepEqual(two.answer, { kind: 'wrong', missing: null });
  // A string the chord does not play is not a missing string.
  const dsus4 = new ChordTryJudge([2, 3, 4, 5]);
  feed(dsus4, [...silence(3), ...strum(() => sound(false, [0, 1, 3]))]);
  assert.deepEqual(dsus4.answer, { kind: 'wrong', missing: 3 });
});

test('chord try: every strum gets its own answer, even while the last one rings', () => {
  const judge = new ChordTryJudge(ALL);
  feed(judge, [...silence(3), ...strum(() => sound(false, [5]))]);
  assert.deepEqual(judge.answer, { kind: 'wrong', missing: 5 });
  // The next strum comes before the first one has faded.
  feed(judge, strum(() => sound(true)));
  assert.deepEqual(judge.answer, { kind: 'right' });
  feed(judge, [...silence(2), ...strum(() => sound(true))]);
  assert.equal(judge.strums, 3);
});

test('chord try: a click is too short to judge', () => {
  const judge = new ChordTryJudge(ALL);
  feed(judge, [...silence(3), [sound(false), 0.1], ...silence(3)]);
  assert.deepEqual(judge.answer, { kind: 'listening' });
  assert.equal(judge.strums, 0);
});

test('chord try: silence says nothing comes in, then stops', () => {
  const judge = new ChordTryJudge(ALL);
  assert.equal(feed(judge, silence(Math.floor(NOTHING_SECONDS / HOP) - 1)), false);
  assert.deepEqual(judge.answer, { kind: 'listening' });
  feed(judge, silence(2));
  assert.deepEqual(judge.answer, { kind: 'nothing' });
  assert.equal(feed(judge, silence(Math.ceil((IDLE_SECONDS - NOTHING_SECONDS) / HOP) + 2)), true);
  // After an answer, a pause keeps the answer on screen.
  const played = new ChordTryJudge(ALL);
  feed(played, [...silence(3), ...strum(() => sound(true)), ...silence(Math.ceil(NOTHING_SECONDS / HOP) + 2)]);
  assert.deepEqual(played.answer, { kind: 'right' });
});

test('chord try: the chord played from the speaker is not judged', () => {
  const judge = new ChordTryJudge(ALL);
  feed(judge, silence(3));
  judge.ignore(2.8);
  // The preview, loud and right, then its tail.
  feed(judge, [...strum(() => sound(true), Math.ceil(2.8 / HOP)), ...strum(() => sound(true)).map(([h, l]): [Heard, number] => [h, l * 0.2])]);
  assert.deepEqual(judge.answer, { kind: 'listening' });
  assert.equal(judge.strums, 0);
  feed(judge, [...silence(3), ...strum(() => sound(true))]);
  assert.deepEqual(judge.answer, { kind: 'right' });
});

const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A rough stand-in for a real strum, as in listen.test.ts. */
function play(cue: Cue, rate: number, next: () => number): Float32Array {
  const frame = new Float32Array(Math.round(rate * 0.186));
  const detune = (next() - 0.5) * 20;
  for (const n of cue.notes) {
    const gain = 0.2 * 10 ** (((next() - 0.5) * 10) / 20);
    const pluck = renderPluck(midiToFreq(fretToMidi(n) + detune / 100), rate, 0.5);
    const offset = Math.floor(rate * (0.06 + n.s * 0.012));
    for (let i = 0; i < frame.length; i++) frame[i] += gain * pluck[i + offset];
  }
  for (let i = 0; i < frame.length; i++) frame[i] += (next() - 0.5) * 0.01;
  return frame;
}

test('chord try: Em7 is recognised, and Em is mostly not taken for it', () => {
  const next = random(9);
  const matcher = chordMatcher('Em7', 0);
  const em7 = chordCue('Em7');
  const count = (played: Cue) => Array.from({ length: 20 }, () => play(played, 48000, next)).filter((f) => matcher.listen(f, 48000, em7, rms(f), 0.005).match).length;
  const right = count(em7);
  assert.ok(right >= 17, `Em7 ${right}`);
  // Frame by frame Em can pass now and then; a strum needs two frames that pass.
  const em = count(chordCue('Em'));
  assert.ok(em <= 5, `Em ${em}`);
});
