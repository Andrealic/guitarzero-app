import assert from 'node:assert/strict';
import { test } from 'vitest';
import { rms } from '../src/audio/pitch';
import { renderCount, renderPluck } from '../src/audio/pluck';
import { LOW_MIDI, NoteAnalyser } from '../src/listen/goertzel';
import { LapScore, suggestRating } from '../src/listen/lapScore';
import { CueMatcher, cueId } from '../src/listen/matcher';
import { MicCheck } from '../src/listen/micCheck';
import { PcmBuffer } from '../src/listen/pcmBuffer';
import { buildTimeline } from '../src/music/build';
import { DRILLS, findPiece, SONGS } from '../src/music/catalog';
import { buildCues, type Cue } from '../src/music/cues';
import { fretToMidi, midiToFreq } from '../src/music/theory';

const wonderwall = findPiece('wonderwall')!;

const FRAME = 0.186;
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A rough stand-in for a real strum: uneven strings, small detuning, noise. */
function strum(cue: Cue, capo: number, rate: number, next: () => number): Float32Array {
  const frame = new Float32Array(Math.round(rate * FRAME));
  const detune = (next() - 0.5) * 20;
  for (const n of cue.notes) {
    const gain = 0.2 * 10 ** (((next() - 0.5) * 10) / 20);
    const sound = renderPluck(midiToFreq(fretToMidi(n, capo) + detune / 100), rate, 0.5);
    const offset = Math.floor(rate * (0.06 + n.s * 0.012));
    for (let i = 0; i < frame.length; i++) frame[i] += gain * sound[i + offset];
  }
  for (let i = 0; i < frame.length; i++) frame[i] += (next() - 0.5) * 0.01;
  return frame;
}

test('PCM buffer turns irregular packets into steady overlapping frames', () => {
  const frames: number[][] = [];
  const buffer = new PcmBuffer(0.008, 0.004, (f) => frames.push([f[0], f[f.length - 1]]));
  let n = 0;
  for (const size of [1, 3, 10, 2, 17, 5, 2]) buffer.push(Float32Array.from({ length: size }, () => n++), 1000);
  assert.deepEqual(frames, [[0, 7], [4, 11], [8, 15], [12, 19], [16, 23], [20, 27], [24, 31], [28, 35], [32, 39]]);
});

test('Goertzel finds the right semitone at any capture rate', () => {
  for (const rate of [16000, 22050, 44100, 48000]) {
    for (const midi of [45, 52, 60, 71]) {
      const frame = Float32Array.from({ length: Math.round(rate * FRAME) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * midiToFreq(midi) * i) / rate));
      const out = new NoteAnalyser().analyse(frame, rate);
      assert.equal(out.indexOf(Math.max(...out)) + LOW_MIDI, midi);
      assert.ok(Math.abs(out[midi - LOW_MIDI] - 0.5) < 0.05, `${out[midi - LOW_MIDI]}`);
    }
  }
});

/**
 * A sample of the arrangements, not all of them: each one is kept only if it
 * brings a chord, at its capo, that no earlier one had. Every chord in the
 * library is still tried, and a new song with only known chords costs nothing.
 */
function chordSample() {
  const seen = new Set<string>();
  const sample: { piece: (typeof SONGS)[number]; id: string; cues: Cue[] }[] = [];
  for (const piece of [...DRILLS, ...SONGS]) {
    for (const { id } of piece.arrangements) {
      const cues = buildCues(buildTimeline(piece, id));
      const fresh = [...new Map(cues.map((c) => [cueId(c), c])).values()].filter((c) => !seen.has(`${piece.capo}/${cueId(c)}`));
      if (!fresh.length) continue;
      fresh.forEach((c) => seen.add(`${piece.capo}/${cueId(c)}`));
      sample.push({ piece, id, cues });
    }
  }
  return sample;
}

test('the right chord is accepted at least 9 times out of 10', { timeout: 30_000 }, () => {
  const next = random(11);
  for (const { piece, id, cues } of chordSample()) {
    const matcher = new CueMatcher(cues, piece.capo);
    let right = 0;
    let total = 0;
    for (const cue of new Map(cues.map((c) => [cueId(c), c])).values()) {
      for (const rate of [22050, 48000]) {
        for (let i = 0; i < 5; i++) {
          const frame = strum(cue, piece.capo, rate, next);
          total++;
          if (matcher.listen(frame, rate, cue, rms(frame), 0.005).match) right++;
        }
      }
    }
    assert.ok(right / total >= 0.9, `${piece.id}/${id}: ${right}/${total}`);
  }
});

test('a different Wonderwall chord is mostly rejected', () => {
  const next = random(5);
  const cues = buildCues(buildTimeline(wonderwall, 'full'));
  const chords = [...new Map(cues.map((c) => [cueId(c), c])).values()];
  const matcher = new CueMatcher(cues, wonderwall.capo);
  let wrong = 0;
  let total = 0;
  for (const played of chords) {
    for (let i = 0; i < 10; i++) {
      const frame = strum(played, 2, 22050, next);
      for (const expected of chords) {
        if (expected === played) continue;
        total++;
        if (matcher.listen(frame, 22050, expected, rms(frame), 0.005).match) wrong++;
      }
    }
  }
  assert.ok(wrong / total < 0.1, `${wrong}/${total}`);
});

test('silence, noise, the metronome and the count never count as a chord', () => {
  const next = random(3);
  const cues = buildCues(buildTimeline(wonderwall, 'simple'));
  const matcher = new CueMatcher(cues, 2);
  const silence = new Float32Array(4101);
  for (const cue of cues) {
    assert.equal(matcher.listen(silence, 22050, cue, 0, 0.005).sounding, false);
    const noise = silence.map(() => (next() - 0.5) * 0.4);
    assert.equal(matcher.listen(noise, 22050, cue, rms(noise), 0.005).match, false);
    const click = silence.map((_, i) => (i > 500 && i < 1600 ? 0.5 * Math.sin((2 * Math.PI * 1600 * i) / 22050) * Math.exp(-(i - 500) / 245) : 0));
    assert.equal(matcher.listen(click, 22050, cue, rms(click), 0.005).match, false);
    const count = silence.slice();
    count.set(renderCount(22050), 500);
    assert.equal(matcher.listen(count, 22050, cue, rms(count), 0.005).match, false);
  }
});

test('lap score: grace around changes, summary and suggestion', () => {
  const cues = buildCues(buildTimeline(wonderwall, 'simple'));
  const lap = new LapScore(cues, 0, 8);
  assert.deepEqual(lap.candidates(1, 0.3), [0]);
  assert.deepEqual(lap.candidates(1.8, 0.3), [0, 1]);
  assert.deepEqual(lap.candidates(2.1, 0.3), [1, 0]);
  // Two beats at 8 frames each need four matching frames.
  [0, 1, 2].forEach((i) => { for (let k = 0; k < 4; k++) lap.vote(i, 8); });
  for (let k = 0; k < 3; k++) lap.vote(3, 8);
  const heard = lap.finish();
  assert.deepEqual(heard, { hits: 3, total: 4, missed: ['A7sus4'] });
  assert.equal(suggestRating(heard), 'clean');
  assert.equal(lap.finish().hits, 0);
  assert.equal(suggestRating({ hits: 1, total: 4, missed: [] }), 'retry');
  assert.equal(suggestRating({ hits: 0, total: 4, missed: [] }), null);
  assert.equal(suggestRating(null), null);
});

test('mic check tells a good setup from a bad one', () => {
  const run = (room: number, play: number, peak = 0.4) => {
    const check = new MicCheck();
    for (let i = 0; i < 100 && !check.result; i++) check.push(check.stage === 'room' ? room : play, peak, 0.093);
    return check.result!;
  };
  assert.equal(run(0.001, 0.08).verdict, 'good');
  assert.equal(run(0.05, 0.1).verdict, 'noisy');
  assert.equal(run(0.001, 0.005).verdict, 'quiet');
  assert.equal(run(0.001, 0.4, 1).verdict, 'loud');
  assert.equal(run(0, 0, 0).verdict, 'silent');
  assert.ok(run(0.004, 0.08).gate > 0.004);
});
