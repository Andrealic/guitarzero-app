import assert from 'node:assert/strict';
import { test } from 'vitest';
import { rms } from '../src/audio/pitch';
import { renderPluck } from '../src/audio/pluck';
import { GateTracker } from '../src/listen/gateTracker';
import { isClipped, peakOf } from '../src/listen/level';
import { MicCheck } from '../src/listen/micCheck';
import { PcmBuffer } from '../src/listen/pcmBuffer';
import { midiToFreq } from '../src/music/theory';

const RATE = 22050;
const E_MINOR = [40, 47, 52, 55, 59, 64];
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Room noise with a given rms. */
function hiss(seconds: number, level: number, next: () => number): Float32Array {
  return Float32Array.from({ length: Math.round(RATE * seconds) }, () => (next() - 0.5) * 2 * Math.sqrt(3) * level);
}

/** E minor strummed every half second over room noise, cut at full scale like a converter. */
function strumming(seconds: number, gain: number, noise: number, next: () => number): Float32Array {
  const out = hiss(seconds, noise, next);
  const strings = E_MINOR.map((m) => renderPluck(midiToFreq(m), RATE, 1));
  for (let t = 0; t < seconds; t += 0.5) {
    strings.forEach((sound, k) => {
      const at = Math.round((t + k * 0.008) * RATE);
      for (let i = 0; i < sound.length && at + i < out.length; i++) out[at + i] += gain * sound[i];
    });
  }
  return out.map((x) => Math.max(-1, Math.min(1, x)));
}

interface Frame { level: number; peak: number; clipped: boolean }

/** The frames the listener would make of a recording. */
function frames(...parts: Float32Array[]): Frame[] {
  const out: Frame[] = [];
  const buffer = new PcmBuffer(0.186, 0.093, (f) => out.push({ level: rms(f), peak: peakOf(f), clipped: isClipped(f) }));
  for (const part of parts) buffer.push(part, RATE);
  return out;
}

const track = (start: number, levels: Frame[]) => {
  const tracker = new GateTracker(start);
  return levels.map((f) => tracker.push(f.level, f.peak));
};

test('mic check: a hot input is too loud even when it also lifts the room', () => {
  const next = random(17);
  const run = new MicCheck();
  for (const f of frames(hiss(1.7, 0.04, next), strumming(8, 3, 0.04, next))) if (!run.result) run.push(f.level, f.peak, 0.093, f.clipped);
  assert.equal(run.result!.verdict, 'loud');
});

test('the gate follows the input down by 12 dB and stays under the playing', () => {
  const next = random(23);
  // Checked at a high input volume, then the player turns it down by 12 dB: noise and guitar both drop.
  const before = frames(hiss(2, 0.02, next), strumming(20, 0.6, 0.02, next));
  const after = frames(strumming(20, 0.15, 0.005, next), hiss(1, 0.005, next), strumming(10, 0.15, 0.005, next));
  const gates = track(0.049, [...before, ...after]).slice(before.length);
  const settled = Math.round(3 / 0.093);
  after.forEach((f, i) => {
    if (i < settled || f.level < 0.02) return;
    assert.ok(gates[i] < f.level, `frame ${i}: gate ${gates[i]}, level ${f.level}`);
  });
  // With nobody playing, the gate sits over the new room noise.
  const pause = after.findIndex((f) => f.level < 0.01);
  assert.ok(gates[pause + 5] > 0.005 && gates[pause + 5] < 0.02, `${gates[pause + 5]}`);
});

test('the gate never falls to zero in silence', () => {
  const zero = { level: 0, peak: 0, clipped: false };
  assert.ok(track(0.02, Array.from({ length: 600 }, () => zero)).every((g) => g >= 0.003));
  const quiet = track(0.02, frames(hiss(30, 0.002, random(5))));
  assert.ok(quiet.slice(50).every((g) => g > 0.002 && g < 0.01), `${Math.min(...quiet)} ${Math.max(...quiet)}`);
});

test('the gate does not climb into steady playing', () => {
  for (const start of [0.006, 0.02, 0.06]) {
    const playing = frames(strumming(60, 0.1, 0.002, random(9)));
    const gates = track(start, playing);
    playing.forEach((f, i) => assert.ok(i < 32 || gates[i] < f.level, `start ${start}, frame ${i}: gate ${gates[i]}, level ${f.level}`));
    assert.ok(gates.at(-1)! <= Math.max(gates[32], start) * 1.01, `start ${start}: ${gates[32]} → ${gates.at(-1)}`);
  }
});
