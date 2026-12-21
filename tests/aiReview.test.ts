import assert from 'node:assert/strict';
import { test } from 'vitest';
import { LAP_RATE, LapTake, MAX_LAP_SECONDS, secondsAt, type LapSound } from '../src/listen/lapTake';
import { barRange, buildTimeline } from '../src/music/build';
import { DRILLS, SONGS } from '../src/music/catalog';
import { buildCues } from '../src/music/cues';
import type { Cue } from '../src/music/cues';
import { speedPercent, STEP_SPEEDS } from '../src/music/speeds';
import type { Trouble } from '../src/music/types';
import { freeOn, lapRequest, loopCues, MAX_CUES, type LapForAnalysis } from '../src/practice/lapRequest';
import { readLapRequest } from '../supabase/functions/_shared/lapReview';
import { lapReview } from '../src/practice/lapReview';

const RATE = 48000;
const HOP = 0.1;
const frame = (value: number) => new Float32Array(RATE * 0.2).fill(value);

test('a lap keeps its sound at 16 kHz, with the beat of every block', () => {
  const take = new LapTake();
  for (let i = 0; i < 10; i++) take.frame(0, i * 0.5, frame(0.5), RATE, HOP, true);
  const lap = take.take(0)!;
  assert.equal(lap.sampleRate, LAP_RATE);
  assert.equal(lap.samples.length, 10 * 1600);
  assert.equal(lap.samples[0], Math.round(0.5 * 32767));
  assert.equal(lap.silenced, false);
  assert.equal(secondsAt(lap, 1), 0.2);
  assert.equal(secondsAt(lap, 99), null);
});

test('a new lap closes the last one, the guide guitar becomes silence, and only two laps stay', () => {
  const take = new LapTake();
  for (const lap of [0, 1, 2]) take.frame(lap, 0, frame(0.5), RATE, HOP, lap !== 1);
  assert.equal(take.take(0), null);
  assert.equal(take.take(1)!.silenced, true);
  assert.equal(take.take(1)!.samples[0], 0);
  assert.ok(take.take(2));
  take.clear();
  assert.equal(take.take(2), null);
});

function input(): LapForAnalysis {
  const take = new LapTake();
  for (let i = 0; i < 20; i++) take.frame(0, 4 + i * 0.5, frame(0.1), RATE, HOP, true);
  return {
    language: 'it', title: 'Test', artist: 'Nobody', capo: 2, bpm: 100, tempo: 80, beatsPerBar: 4, startBar: 1, endBar: 2,
    cues: [
      { beat: 4, label: 'G', chord: 'G', notes: [{ s: 0, f: 3 }] },
      { beat: 8, label: 'D', chord: 'D', notes: [{ s: 3, f: 2 }] },
      { beat: 30, label: 'C', chord: 'C', notes: [{ s: 1, f: 3 }] },
    ],
    heard: { hits: 1, total: 2, missed: ['D'] },
    sound: take.take(0)!,
  };
}

test('a lap request carries the second of each change and the shape of each chord', () => {
  const request = lapRequest(input());
  assert.deepEqual([request.startBar, request.endBar, request.silenced, request.capo, request.tempo], [2, 3, false, 2, 80]);
  // C at beat 30 is never reached by the sound, so it is left out.
  assert.deepEqual(request.cues.map((c) => [c.seconds, c.bar, c.label]), [[0, 2, 'G'], [0.8, 3, 'D']]);
  assert.deepEqual(request.cues[0].frets, [3, 2, 0, 0, 3, 3]);
  assert.deepEqual(request.cues[0].fingers, [2, 1, null, null, 3, 4]);
  assert.deepEqual(request.cues[0].notes, [{ s: 0, f: 3 }]);
  assert.deepEqual(request.heard, { hits: 1, total: 2, missed: ['D'] });
  // The request holds no sound: it travels as a separate file.
  assert.ok(!('sound' in request));
});

test('a lap request keeps at most 64 changes, and single notes have no chord shape', () => {
  const lap = input();
  const cues: Cue[] = Array.from({ length: 100 }, (_, i) => ({ beat: 4 + i * 0.05, label: '3', notes: [{ s: 0, f: 3 }] }));
  const request = lapRequest({ ...lap, cues });
  assert.equal(request.cues.length, MAX_CUES);
  assert.equal(request.cues[0].frets, undefined);
});

/** The sound of a lap played from `startBeat` at `bpm`, one block every 0.1 s, cut at the longest lap kept. */
function playedLap(startBeat: number, endBeat: number, bpm: number): LapSound {
  const beats: number[] = [];
  for (let b = startBeat; b < endBeat && beats.length < MAX_LAP_SECONDS * 10; b += (bpm / 60) * 0.1) beats.push(b);
  return { lap: 0, sampleRate: LAP_RATE, samples: new Int16Array(0), beats, blockSize: LAP_RATE / 10, silenced: false };
}

test('the server accepts the lap request of every step of every song and drill', () => {
  const pieces = [...SONGS, ...DRILLS];
  assert.ok(pieces.length > 0);
  let checked = 0;
  for (const piece of pieces) {
    for (const step of piece.steps) {
      const timeline = buildTimeline(piece, step.arrangement);
      const [startBar, endBar] = barRange(timeline, step.sections);
      for (const tempo of STEP_SPEEDS.map(speedPercent)) {
        for (const language of ['en', 'it'] as const) {
          const sound = playedLap(startBar * timeline.beatsPerBar, (endBar + 1) * timeline.beatsPerBar, (piece.bpm * tempo) / 100);
          const request = lapRequest({
            language, title: piece.title[language], artist: piece.artist, capo: piece.capo, bpm: piece.bpm, tempo, beatsPerBar: timeline.beatsPerBar,
            startBar, endBar, cues: loopCues(buildCues(timeline), startBar, endBar, timeline.beatsPerBar), heard: { hits: 1, total: 2, missed: ['G'] }, sound,
          });
          // As it travels: JSON, then the server's check.
          assert.notEqual(readLapRequest(JSON.parse(JSON.stringify(request))), null, `${piece.id}/${step.id} at ${tempo}% (${language})`);
          checked++;
        }
      }
    }
  }
  assert.ok(checked > pieces.length);
});

test('the free period runs to the end of its last day', () => {
  assert.equal(freeOn('2027-01-02', '2027-01-02'), true);
  assert.equal(freeOn('2027-01-03', '2027-01-02'), false);
});

const trouble: Trouble = { bar: 2, label: { en: 'the D', it: 'il D' }, cause: { en: 'cause', it: 'causa' }, fix: { en: 'fix', it: 'rimedio' }, string: 3, chord: 'D' };

test('the lap review shows what the microphone missed, and no numbers without it', () => {
  const { cues } = input();
  const heard = lapReview([trouble], cues, 4, 1, 2, { hits: 1, total: 2, missed: ['D'] }, 'retry');
  assert.deepEqual([heard.bar, heard.cue?.label, heard.missed, heard.clean], [2, 'D', 'D', false]);
  assert.equal(heard.trouble, trouble);
  const deaf = lapReview([trouble], cues, 4, 1, 1, null, 'clean');
  // The song's hard spot is outside bars 1–1, and the microphone was off.
  assert.deepEqual([deaf.bar, deaf.cue?.label, deaf.heard, deaf.missed, deaf.trouble, deaf.clean], [1, 'G', null, null, null, true]);
});
