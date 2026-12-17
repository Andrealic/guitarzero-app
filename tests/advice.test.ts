import assert from 'node:assert/strict';
import { test } from 'vitest';
import { rms } from '../src/audio/pitch';
import { renderPluck } from '../src/audio/pluck';
import { ClipWatch, isClipped, levelZone, meterPosition, peakOf } from '../src/listen/level';
import { CueMatcher } from '../src/listen/matcher';
import { MicCheck } from '../src/listen/micCheck';
import { ShiftDetector, shiftAdvice, shifted } from '../src/listen/transpose';
import { buildTimeline } from '../src/music/build';
import { findPiece } from '../src/music/catalog';
import { buildCues, type Cue } from '../src/music/cues';
import { fretToMidi, midiToFreq } from '../src/music/theory';

const RATE = 22050;
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A strum of a cue with the capo on `capo`, every string `detune` semitones off. */
function strum(cue: Cue, capo: number, next: () => number, gain = 0.2, detune = 0): Float32Array {
  const frame = new Float32Array(Math.round(RATE * 0.186));
  for (const n of cue.notes) {
    const g = gain * 10 ** (((next() - 0.5) * 10) / 20);
    const sound = renderPluck(midiToFreq(fretToMidi(n, capo) + detune), RATE, 0.5);
    for (let i = 0; i < frame.length; i++) frame[i] += g * sound[i + 1000];
  }
  for (let i = 0; i < frame.length; i++) frame[i] += (next() - 0.5) * 0.01;
  return frame;
}

/** Plays every cue of the arrangement a few frames each, as the practice screen would judge them. */
function play(pieceId: string, arrangement: string, playedCapo: number, detune = 0): (number | null)[] {
  const piece = findPiece(pieceId)!;
  const cues = buildCues(buildTimeline(piece, arrangement));
  const matcher = new CueMatcher(cues, piece.capo);
  const detector = new ShiftDetector(matcher);
  const next = random(9);
  const out: (number | null)[] = [];
  for (let round = 0; round < 2; round++) {
    cues.slice(0, 8).forEach((cue, index) => {
      for (let k = 0; k < 5; k++) {
        const frame = strum(cue, playedCapo, next, 0.2, detune);
        const notes = matcher.analyse(frame, RATE);
        const level = rms(frame);
        const direct = matcher.judge(notes, cue, level, 0.005).match;
        out.push(detector.push(notes, index, cue, level, 0.005, direct));
      }
    });
  }
  return out;
}

test('a capo left off is heard as every chord two semitones low', () => {
  const wonderwall = findPiece('wonderwall')!;
  assert.equal(wonderwall.capo, 2);
  const heard = play('wonderwall', 'simple', 0);
  assert.equal(heard.at(-1), -2);
  assert.deepEqual(shiftAdvice(-2, 2), { kind: 'capo', actual: 0, wanted: 2 });
});

test('the right capo raises no advice', () => {
  assert.ok(play('wonderwall', 'simple', 2).every((s) => s === null));
});

test('a capo on the wrong fret, or a guitar tuned off, is told apart', () => {
  assert.equal(play('wonderwall', 'simple', 4).at(-1), 2);
  assert.deepEqual(shiftAdvice(2, 2), { kind: 'capo', actual: 4, wanted: 2 });
  assert.deepEqual(shiftAdvice(-1, 0), { kind: 'tuning', semitones: -1 });
  assert.deepEqual(shiftAdvice(3, 0), { kind: 'capo', actual: 3, wanted: 0 });
});

test('silence and noise never suggest a capo', () => {
  const piece = findPiece('wonderwall')!;
  const cues = buildCues(buildTimeline(piece, 'simple'));
  const matcher = new CueMatcher(cues, piece.capo);
  const detector = new ShiftDetector(matcher);
  const next = random(4);
  for (let i = 0; i < 100; i++) {
    const noise = new Float32Array(4101).map(() => (next() - 0.5) * 0.3);
    assert.equal(detector.push(matcher.analyse(noise, RATE), i % 4, cues[i % 4], rms(noise), 0.005, false), null);
    assert.equal(detector.push(null, i % 4, cues[i % 4], 0, 0.005, false), null);
  }
});

test('shifted moves the magnitudes by semitones', () => {
  assert.deepEqual(shifted([1, 2, 3, 4], -1), [0, 1, 2, 3]);
  assert.deepEqual(shifted([1, 2, 3, 4], 2), [3, 4, 0, 0]);
});

test('clipping and level zones', () => {
  const sine = (gain: number) => Float32Array.from({ length: 4096 }, (_, i) => Math.max(-1, Math.min(1, gain * Math.sin((2 * Math.PI * 196 * i) / RATE))));
  assert.equal(isClipped(sine(0.5)), false);
  assert.equal(isClipped(sine(1.6)), true);
  assert.ok(Math.abs(peakOf(sine(0.5)) - 0.5) < 0.01);
  assert.equal(levelZone(0.002), 'quiet');
  assert.equal(levelZone(0.05), 'good');
  assert.equal(levelZone(0.4), 'loud');
  assert.equal(meterPosition(0), 0);
  assert.equal(meterPosition(1), 1);
  assert.ok(Math.abs(meterPosition(10 ** (-30 / 20)) - 0.5) < 1e-9);
});

test('the clip warning needs several distorted frames and clears once clean', () => {
  const watch = new ClipWatch();
  assert.equal(watch.push(true), false);
  for (let i = 0; i < 4; i++) watch.push(true);
  assert.equal(watch.push(false), true);
  for (let i = 0; i < 31; i++) watch.push(false);
  assert.equal(watch.push(false), false);
});

test('mic check: a hot microphone is too loud even without a full-scale peak', () => {
  const run = (play: number, peak: number, clipped = false) => {
    const check = new MicCheck();
    for (let i = 0; i < 100 && !check.result; i++) check.push(check.stage === 'room' ? 0.001 : play, check.stage === 'room' ? 0.003 : peak, 0.093, check.stage === 'play' && clipped);
    return check.result!.verdict;
  };
  assert.equal(run(0.08, 0.5), 'good');
  // The case of the first user test: no single sample at full scale, but no headroom.
  assert.equal(run(0.08, 0.93), 'loud');
  assert.equal(run(0.3, 0.7), 'loud');
  assert.equal(run(0.08, 0.6, true), 'loud');
});
