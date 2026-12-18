import assert from 'node:assert/strict';
import { test } from 'vitest';
import { rms } from '../src/audio/pitch';
import { renderCount, renderPluck } from '../src/audio/pluck';
import { LOW_MIDI, NoteAnalyser } from '../src/listen/goertzel';
import { LapScore, suggestRating } from '../src/listen/lapScore';
import { CueMatcher, cueId } from '../src/listen/matcher';
import { MicCheck } from '../src/listen/micCheck';
import { PcmBuffer } from '../src/listen/pcmBuffer';
import { PLAY_GRACE, PlayClock } from '../src/listen/playClock';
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

/** Every arrangement of every song and exercise, so a failure names the one that broke. */
const ARRANGEMENTS = [...SONGS, ...DRILLS].flatMap((piece) => piece.arrangements.map(({ id }) => ({ name: `${piece.id}/${id}`, piece, id })));

test.each(ARRANGEMENTS)('$name: the right chord is accepted at least 9 times out of 10', ({ name, piece, id }) => {
  // Seeded by name: the sounds of one arrangement do not depend on the others.
  const next = random([...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483646, 11) + 1);
  const cues = buildCues(buildTimeline(piece, id));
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
  assert.ok(right / total >= 0.9, `${right}/${total}`);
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

test('lap score: a move back forgets what will be played again', () => {
  const cues = buildCues(buildTimeline(wonderwall, 'simple'));
  assert.deepEqual(cues.slice(0, 4).map((c) => c.beat), [0, 2, 4, 6]);
  /** Changes 0, 1 and 2 recognised, change 3 halfway, play stopped at beat 7. */
  const played = () => {
    const lap = new LapScore(cues, 0, 8);
    [0, 1, 2].forEach((i) => { for (let k = 0; k < 4; k++) lap.vote(i, 8); });
    for (let k = 0; k < 2; k++) lap.vote(3, 8);
    return lap;
  };
  const rest = (lap: LapScore, from: number) => { for (let i = from; i < 4; i++) for (let k = 0; k < 2; k++) lap.vote(i, 8); };

  // A plain pause, resumed on the same beat: the half-heard change completes.
  const paused = played();
  paused.moved(7, 7);
  rest(paused, 3);
  assert.equal(paused.finish().hits, 4);

  // Back to beat 2: changes 1, 2 and 3 are judged on the new attempt only.
  const back = played();
  back.moved(7, 2);
  assert.deepEqual(back.recognised(), [0]);
  rest(back, 1);
  assert.deepEqual(back.recognised(), [0]);
  const heard = back.finish();
  assert.equal(heard.hits, 1);
  assert.equal(heard.total, 4);

  // Forward to beat 6: nothing is forgotten.
  const forward = played();
  forward.moved(5, 6);
  assert.deepEqual(forward.recognised(), [0, 1, 2]);
  rest(forward, 3);
  assert.equal(forward.finish().hits, 4);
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

test('a note sounds, a click or a hiss does not', () => {
  const cues = buildCues(buildTimeline(wonderwall, 'full'));
  const matcher = new CueMatcher(cues, wonderwall.capo);
  const next = random(11);
  const rate = 22050;
  const note = strum(cues[0], wonderwall.capo, rate, next);
  assert.equal(matcher.sounds(matcher.analyse(note, rate), rms(note), 0.005), true);
  const click = new Float32Array(note.length);
  click[100] = 0.9;
  assert.equal(matcher.sounds(matcher.analyse(click, rate), rms(click), 0.005), false);
  const hiss = Float32Array.from({ length: note.length }, () => (next() - 0.5) * 0.2);
  assert.equal(matcher.sounds(matcher.analyse(hiss, rate), rms(hiss), 0.005), false);
  assert.equal(matcher.sounds(matcher.analyse(note, rate), rms(note), 1), false);
  assert.equal(matcher.sounds(null, 1, 0.005), false);
});

test('practice time counts only while the guitar is heard', () => {
  const HOP = 0.093;
  /** Feeds frames from `from` for `seconds`; `sounding` says which frames sound. */
  const feed = (clock: PlayClock, from: number, seconds: number, sounding: (i: number) => boolean) => {
    const n = Math.round(seconds / HOP);
    for (let i = 0; i < n; i++) clock.frame(from + i * HOP, sounding(i));
    return from + n * HOP;
  };
  const near = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 0.3, `${actual} is not about ${expected}`);

  // The song runs for a minute and nobody plays.
  const silent = new PlayClock();
  feed(silent, 0, 60, () => false);
  assert.equal(silent.seconds, 0);

  // Only the metronome: one loud frame on each beat.
  const clicks = new PlayClock();
  feed(clicks, 0, 60, (i) => i % 6 === 0);
  assert.equal(clicks.seconds, 0);

  // Ten seconds of strumming, with a two second rest in the middle that still counts.
  const playing = new PlayClock();
  let t = feed(playing, 0, 4, () => true);
  t = feed(playing, t, 2, () => false);
  feed(playing, t, 4, () => true);
  near(playing.seconds, 10);

  // The player stops and the song goes on: only the grace after the last note counts.
  const stopped = new PlayClock();
  t = feed(stopped, 0, 5, () => true);
  feed(stopped, t, 60, () => false);
  near(stopped.seconds, 5 + PLAY_GRACE);

  // A pause stops the frames: the minute away does not count, and the next frames start fresh.
  const paused = new PlayClock();
  t = feed(paused, 0, 3, () => true);
  paused.pause();
  feed(paused, t + 60, 3, () => true);
  near(paused.seconds, 6);

  paused.reset();
  assert.equal(paused.seconds, 0);
});
