import assert from 'node:assert/strict';
import { test } from 'vitest';
import { invalidRecord, type SessionRecord } from '../src/data/model';
import { SessionRecorder } from '../src/data/recorder';
import { CHUNK_SECONDS, POST_ROLL, PRE_ROLL, SoundTake } from '../src/data/soundTake';
import { decodeWav, encodeWav, joinWav } from '../src/data/wav';
import { crc32, zip } from '../src/data/zip';

const RATE = 48000;
const HOP = 0.093;
const FRAME = Math.round(RATE * 0.186);

/** Feeds `seconds` of frames from `from`, sounding or not, as the listener would. Returns the time after the last frame. */
function feed(take: SoundTake, from: number, seconds: number, sounding: boolean, value = 0.25): number {
  const frame = new Float32Array(FRAME).fill(value);
  let t = from;
  for (let i = 0; i < Math.round(seconds / HOP); i++) {
    t += HOP;
    take.frame(t, frame, RATE, HOP, sounding);
  }
  return t;
}

test('a WAV file keeps every sample, and chunks join into one file', () => {
  const a = new Int16Array([0, 1, -1, 32767, -32768]);
  const file = encodeWav(a, 24000);
  assert.equal(file.length, 44 + a.length * 2);
  assert.deepEqual(decodeWav(file), { sampleRate: 24000, samples: a });
  const joined = decodeWav(joinWav([file, encodeWav(new Int16Array([7, 8]), 24000)])!);
  assert.deepEqual([...joined!.samples], [0, 1, -1, 32767, -32768, 7, 8]);
  assert.equal(joinWav([file, encodeWav(a, 22050)]), null, 'different rates do not join');
  assert.equal(decodeWav(new Uint8Array(10)), null);
});

test('silence is not kept', () => {
  const take = new SoundTake();
  feed(take, 0, 10, false);
  assert.deepEqual(take.finish(), { index: null, files: [] });
});

test('a click alone is not playing: one sounding frame keeps nothing', () => {
  const take = new SoundTake();
  let t = feed(take, 0, 2, false);
  t = feed(take, t, HOP, true);
  feed(take, t, 2, false);
  assert.equal(take.finish().index, null);
});

test('playing is kept from half a second before to a second after, at about 24 kHz', () => {
  const take = new SoundTake();
  let t = feed(take, 0, 3, false);
  t = feed(take, t, 2, true);
  feed(take, t, 5, false);
  const { index, files } = take.finish();
  assert.ok(index);
  assert.equal(index.sampleRate, 24000);
  assert.equal(index.segments.length, 1);
  const [segment] = index.segments;
  // The pre-roll reaches back about half a second before the first note.
  assert.ok(Math.abs(segment.t - (3 - PRE_ROLL)) < 0.25, `starts at ${segment.t}`);
  // Two seconds of notes, half a second before, a second after, give or take a frame.
  assert.ok(Math.abs(segment.seconds - (2 + PRE_ROLL + POST_ROLL)) < 0.3, `lasts ${segment.seconds}`);
  assert.equal(files.length, 1);
  const wav = decodeWav(files[0]);
  assert.equal(wav?.samples.length, Math.round(segment.seconds * 24000));
  assert.equal(wav?.samples[0], Math.round(0.25 * 32767));
  assert.equal(index.chunks[0].bytes, files[0].length);
  assert.equal(index.seconds, segment.seconds);
});

test('a pause closes a stretch, and the next notes open a new one', () => {
  const take = new SoundTake();
  let t = feed(take, 0, 1, true);
  take.pause();
  t = feed(take, t + 10, 1, true);
  feed(take, t, 3, false);
  const { index } = take.finish();
  assert.equal(index?.segments.length, 2);
  assert.ok(index!.segments[1].t > 10);
  assert.equal(index!.segments[1].chunk, 0);
  assert.ok(Math.abs(index!.segments[1].at - index!.segments[0].seconds) < 1e-2, 'the second stretch follows the first in the file');
});

test('long playing is cut into five-minute files, and the stretch goes on across them', () => {
  const take = new SoundTake();
  feed(take, 0, CHUNK_SECONDS + 30, true, 0.1);
  const { index, files } = take.finish();
  assert.equal(files.length, 2);
  assert.deepEqual(index!.chunks.map((c) => c.name), ['audio-000.wav', 'audio-001.wav']);
  assert.equal(index!.chunks[0].seconds, CHUNK_SECONDS);
  assert.equal(index!.segments.length, 2);
  assert.equal(index!.segments[1].chunk, 1);
  assert.equal(index!.segments[1].at, 0);
  assert.ok(Math.abs(index!.segments[1].t - (index!.segments[0].t + CHUNK_SECONDS)) < 0.01);
  const whole = decodeWav(joinWav(files)!);
  assert.ok(Math.abs(whole!.samples.length / 24000 - index!.seconds) < 0.01);
});

test('the recorder keeps sound only when asked, and never while the guide guitar is on the speakers', () => {
  const start = { id: 's', app: 'test', day: '2026-12-18', language: 'en', piece: { id: 'p', stepId: 'x', stepKind: null, arrangement: 'a', capo: 0, bpm: 80, beatsPerBar: 4, targetTempo: 100 }, loop: { startBar: 0, endBar: 1, startBeat: 0, endBeat: 8, laps: 1, ramp: false, coachMode: 'mistake' }, cues: [], tuning: { match: 0.7, margin: 0.1, standOut: 3, cleanShare: 0.7, grace: 0.3, latency: 0.15 } };
  const frame = new Float32Array(FRAME).fill(0.2);
  const play = (recorder: SessionRecorder, keep: boolean) => {
    for (let i = 1; i <= 30; i++) recorder.sound(i * HOP * 1000, frame, RATE, HOP, true, keep);
    return recorder.finish(4000, 3, 0);
  };
  assert.equal(play(new SessionRecorder(start, 0), true).sound, null);
  const guided = new SessionRecorder(start, 0, { sound: true });
  assert.equal(play(guided, false).sound, null);
  assert.deepEqual(guided.soundFiles, []);
  const kept = new SessionRecorder(start, 0, { sound: true });
  const record = play(kept, true);
  assert.equal(record.sound?.chunks.length, 1);
  assert.equal(kept.soundFiles.length, 1);
  assert.equal(invalidRecord(record), null);
});

test('a record whose sound points nowhere is not valid', () => {
  const sound = { format: 'wav' as const, sampleRate: 24000, seconds: 1, chunks: [{ name: 'audio-000.wav', seconds: 1, bytes: 48044 }], segments: [{ t: 0, seconds: 1, chunk: 0, at: 0 }], truncated: false };
  const base = { schema: 'plectrum.session', version: 2, id: 'x', startedAt: 0, piece: {}, loop: {}, cues: [], laps: [], events: [], frames: null } as unknown as SessionRecord;
  assert.equal(invalidRecord({ ...base, sound }), null);
  assert.match(invalidRecord({ ...base, sound: { ...sound, segments: [{ t: 0, seconds: 1, chunk: 1, at: 0 }] } })!, /no chunk/);
  assert.match(invalidRecord({ ...base, sound: { ...sound, chunks: [{ name: '../x.wav', seconds: 1, bytes: 10 }] } })!, /named/);
});

test('a ZIP holds its files as they are', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const data = new TextEncoder().encode('hello');
  const file = zip([{ name: 'a/b.txt', data }]);
  const view = new DataView(file.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(14, true), crc32(data));
  assert.equal(new TextDecoder().decode(file.subarray(30, 37)), 'a/b.txt');
  assert.equal(new TextDecoder().decode(file.subarray(37, 42)), 'hello');
  const end = new DataView(file.buffer, file.length - 22);
  assert.equal(end.getUint32(0, true), 0x06054b50);
  assert.equal(end.getUint16(10, true), 1);
});
