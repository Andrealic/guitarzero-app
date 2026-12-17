import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { test } from 'vitest';
import { rms } from '../src/audio/pitch';
import { renderPluck } from '../src/audio/pluck';
import { anomalies, report } from '../src/data/analyze';
import { parseArgs, run } from '../src/data/cli';
import { fromJson, invalidRecord, MIRROR_PATH, summarize, toJsonLines, type SessionRecord } from '../src/data/model';
import { MAX_FRAMES, SessionRecorder, type SessionStart } from '../src/data/recorder';
import { replay } from '../src/data/replay';
import { retention } from '../src/data/retention';
import { CLEAN_SHARE, GRACE, LapScore } from '../src/listen/lapScore';
import { CueMatcher, MATCH_TUNING } from '../src/listen/matcher';
import { buildTimeline } from '../src/music/build';
import { findPiece } from '../src/music/catalog';
import { buildCues, cueIndexAt, type Cue } from '../src/music/cues';
import { fretToMidi, midiToFreq } from '../src/music/theory';
import { encodeWav } from '../src/data/wav';
import { dataMirror } from '../tools/dataMirror';

const wonderwall = findPiece('wonderwall')!;
const timeline = buildTimeline(wonderwall, 'simple');
const cues = buildCues(timeline);
const RATE = 22050;
const HOP = 0.093;
const LATENCY = 0.15;
const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function strum(cue: Cue, next: () => number, capo = wonderwall.capo): Float32Array {
  const frame = new Float32Array(Math.round(RATE * 0.186));
  for (const n of cue.notes) {
    const gain = 0.2 * 10 ** (((next() - 0.5) * 10) / 20);
    const sound = renderPluck(midiToFreq(fretToMidi(n, capo)), RATE, 0.5);
    for (let i = 0; i < frame.length; i++) frame[i] += gain * sound[i + 1000];
  }
  for (let i = 0; i < frame.length; i++) frame[i] += (next() - 0.5) * 0.01;
  return frame;
}

const start = (id = 'session-1'): SessionStart => ({
  id, app: 'test', day: '2026-12-17', language: 'en',
  piece: { id: wonderwall.id, stepId: 'loop', stepKind: 'loop', arrangement: 'simple', capo: wonderwall.capo, bpm: wonderwall.bpm, beatsPerBar: timeline.beatsPerBar, targetTempo: 100 },
  loop: { startBar: 0, endBar: 1, startBeat: 0, endBeat: 8, laps: 5, ramp: true, coachMode: 'mistake' },
  cues,
  tuning: { ...MATCH_TUNING, cleanShare: CLEAN_SHARE, grace: GRACE, latency: LATENCY },
});

/**
 * Plays laps of the first two bars as the practice screen would, with the same
 * scoring, and records them. `skip` cue indexes are not played in that lap.
 */
function session(laps: { skip: number[]; rating: 'clean' | 'retry' | null; quiet?: boolean; capo?: number; clipped?: boolean }[], id?: string): { record: SessionRecord; live: number[] } {
  const next = random(7);
  const matcher = new CueMatcher(cues, wonderwall.capo);
  const recorder = new SessionRecorder(start(id), 1_000_000);
  const perSecond = wonderwall.bpm / 60;
  const live: number[] = [];
  let now = 1_000_000;
  recorder.event(now, { type: 'play', tempo: 100, fromBeat: 0, microphone: true, guide: false, metronome: true });
  laps.forEach(({ skip, rating, quiet, capo, clipped }, lap) => {
    const score = new LapScore(cues, 0, 8);
    for (let t = 0; t * perSecond < 8; t += HOP) {
      now += HOP * 1000;
      const heardBeat = t * perSecond - LATENCY * perSecond;
      const playing = cueIndexAt(cues, Math.max(0, heardBeat));
      const frame = quiet || skip.includes(playing) ? new Float32Array(4101) : strum(cues[playing], next, capo);
      const level = rms(frame);
      const notes = matcher.analyse(frame, RATE);
      const options = score.candidates(heardBeat, GRACE * perSecond);
      let first = null;
      for (const [i, index] of options.entries()) {
        if (i > 0 && score.has(index)) continue;
        const result = matcher.judge(notes, cues[index], level, 0.005);
        if (result.match) score.vote(index, 1 / (perSecond * HOP));
        if (i === 0) first = result;
      }
      recorder.frame(now, { lap, tempo: 100, beat: heardBeat, level, gate: 0.005, cue: options[0] ?? -1, similarity: first?.similarity ?? 0, match: first?.match ?? false, notes, clipped: !!clipped && level > 0.005 }, { sampleRate: RATE, frameSize: frame.length, hopSeconds: HOP });
    }
    const recognised = score.recognised();
    const heard = score.finish();
    live.push(heard.hits);
    recorder.lap(now, lap, 100, { ...heard, recognised });
    if (rating) recorder.rate(lap, rating, 'player');
  });
  return { record: recorder.finish(now, (now - 1_000_000) / 1000, 2), live };
}

test('a recorded session is a valid, self-contained record', () => {
  const { record } = session([{ skip: [], rating: 'clean' }, { skip: [1], rating: 'retry' }]);
  assert.equal(invalidRecord(record), null);
  assert.equal(record.laps.length, 2);
  assert.deepEqual(record.laps.map((l) => [l.rating, l.ratedBy]), [['clean', 'player'], ['retry', 'player']]);
  assert.equal(record.outcome.clean, 1);
  assert.equal(record.outcome.bestTempo, 100);
  assert.equal(record.events[0].type, 'play');
  assert.ok(record.frames && record.frames.t.length > 20);
  assert.equal(record.frames.notes[0]?.length, 37);
  assert.deepEqual(record.audio, { sampleRate: RATE, frameSize: 4101, hopSeconds: HOP });
  assert.deepEqual(summarize(record), { id: 'session-1', startedAt: 1_000_000, pieceId: 'wonderwall', stepId: 'loop', laps: 2, frames: record.frames.t.length, sound: 0 });
  // The record survives JSON: a copy on disk is the same as the one in the browser.
  assert.deepEqual(JSON.parse(JSON.stringify(record)), record);
});

test('JSON Lines go out and come back, and bad lines are reported', () => {
  const a = session([{ skip: [], rating: 'clean' }], 'a').record;
  const b = { ...a, id: 'b' };
  const text = toJsonLines([a, b]);
  assert.equal(text.split('\n').length, 3);
  assert.deepEqual(fromJson(text).records.map((r) => r.id), ['a', 'b']);
  assert.deepEqual(fromJson(JSON.stringify([a])).records.map((r) => r.id), ['a']);
  assert.deepEqual(fromJson(JSON.stringify(a)).records.map((r) => r.id), ['a']);
  const broken = fromJson(`${JSON.stringify(a)}\n{nope\n${JSON.stringify({ ...a, version: 9 })}\n`);
  assert.equal(broken.records.length, 1);
  assert.deepEqual(broken.errors, ['line 2: not JSON', 'line 3: version 9 is not supported, expected 1 or 2']);
  assert.equal(invalidRecord({ ...a, version: 1 }), null);
  assert.match(invalidRecord({ ...a, id: '../../etc' }) ?? '', /id must be/);
  assert.match(invalidRecord({ ...a, frames: { ...a.frames!, t: [] } }) ?? '', /frame columns/);
  assert.deepEqual(toJsonLines([]), '');
});

test('replay with the recorded tuning finds what was heard while playing', () => {
  const { record, live } = session([{ skip: [], rating: 'clean' }, { skip: [1], rating: 'retry' }, { skip: [], rating: null, quiet: true }]);
  assert.ok(live[0] > live[1], `${live}`);
  const same = replay(record);
  assert.deepEqual(same.laps?.map((l) => l.hits), live);
  assert.deepEqual(same.laps?.map((l) => l.before?.hits), live);
  assert.equal(same.laps?.[0].suggestion, 'clean');
  assert.equal(same.laps?.[2].suggestion, null);
  // A stricter threshold recognises less of the same playing.
  const strict = replay(record, { match: 0.995 });
  assert.ok(strict.laps!.reduce((s, l) => s + l.hits, 0) < live.reduce((s, h) => s + h, 0));
  assert.equal(strict.tuning.match, 0.995);
  assert.equal(replay({ ...record, frames: null }).laps, null);
});

test('the report counts changes and finds what deserves a look', () => {
  const { record } = session([{ skip: [], rating: 'retry' }, { skip: [1, 2, 3], rating: 'clean' }, { skip: [], rating: null, quiet: true }]);
  const r = report([record]);
  assert.equal(r.sessions, 1);
  assert.equal(r.laps, 3);
  assert.equal(r.pieces[0].pieceId, 'wonderwall');
  assert.ok(r.cues.length > 0 && r.cues.every((c) => c.seen === 3));
  // Least recognised first.
  assert.ok(r.cues[0].recognised <= r.cues[r.cues.length - 1].recognised);
  assert.deepEqual(r.agreement, { compared: 2, agreed: 0 });
  const codes = anomalies(record).map((a) => `${a.code}@${a.lap}`).sort();
  assert.deepEqual(codes, ['rating-disagrees@0', 'rating-disagrees@1', 'silent-microphone@2']);
  const unrated = session([{ skip: [], rating: null }, { skip: [], rating: null }, { skip: [], rating: null }], 'u').record;
  assert.deepEqual(anomalies(session([{ skip: [], rating: null }], 'v').record), []);
  assert.deepEqual(anomalies(unrated).map((a) => a.code), ['unrated']);
});

test('the recorder stops adding frames past its limit', () => {
  const recorder = new SessionRecorder(start(), 0);
  const audio = { sampleRate: RATE, frameSize: 4101, hopSeconds: HOP };
  for (let i = 0; i < MAX_FRAMES + 10; i++) recorder.frame(i, { lap: 0, tempo: 100, beat: 0, level: 0, gate: 0.005, cue: 0, similarity: 0, match: false, notes: null, clipped: false }, audio);
  assert.equal(recorder.finish(1, 1, 0).frames?.t.length, MAX_FRAMES);
  assert.equal(new SessionRecorder(start(), 0).finish(1, 0, 0).frames, null);
});

test('retention deletes the oldest sessions and drops the frames and sound of older ones', () => {
  const s = (i: number, frames = 10, sound = 100) => ({ id: `s${i}`, startedAt: i, pieceId: 'p', stepId: 'x', laps: 1, frames, sound });
  const all = [s(1), s(5, 0), s(2), s(4, 10, 0), s(3)];
  assert.deepEqual(retention(all, 4, 2, 1), { remove: ['s1'], dropFrames: ['s3', 's2'], dropSound: ['s3', 's2'] });
  assert.deepEqual(retention(all), { remove: [], dropFrames: [], dropSound: [] });
  // Older summaries have no sound field.
  assert.deepEqual(retention([{ id: 'old', startedAt: 0, pieceId: 'p', stepId: 'x', laps: 1, frames: 0 }], 5, 5, 0).dropSound, []);
});

test('the dev server writes records from the app to the data folder', async () => {
  const root = mkdtempSync(join(tmpdir(), 'guitarzero-'));
  type Handler = (req: PassThrough & { method: string; headers: Record<string, string> }, res: Response) => void;
  type Response = { statusCode: number; ended: Promise<string>; setHeader: () => void; end: (body: string) => void; writableEnded: boolean };
  let handler: Handler | null = null;
  const plugin = dataMirror();
  const server = { middlewares: { use: (path: string, h: Handler) => { assert.equal(path, MIRROR_PATH); handler = h; } }, config: { root, logger: { warn: () => {} } } };
  (plugin.configureServer as (s: unknown) => void)(server);
  const send = async (body: string | Uint8Array, headers: Record<string, string> = {}, method = 'POST', url = '/') => {
    const req = Object.assign(new PassThrough(), { method, url, headers: { host: 'localhost:5273', 'content-type': 'application/json', ...headers } });
    let done: (s: string) => void = () => {};
    const res: Response = { statusCode: 200, ended: new Promise((r) => (done = r)), setHeader: () => {}, end: (b: string) => { res.writableEnded = true; done(b); }, writableEnded: false };
    handler!(req, res);
    req.end(body);
    await res.ended;
    return res.statusCode;
  };
  try {
    const { record } = session([{ skip: [], rating: 'clean' }], 'mirrored');
    assert.equal(await send(JSON.stringify(record)), 204);
    const written = JSON.parse(readFileSync(join(root, 'data/sessions/2026-12-17/mirrored.json'), 'utf8')) as SessionRecord;
    assert.deepEqual(written, record);
    assert.equal(await send(JSON.stringify(record), { origin: 'https://elsewhere.example' }), 403);
    assert.equal(await send(JSON.stringify({ ...record, id: '../escape' })), 400);
    assert.equal(await send('{nope'), 400);
    assert.equal(await send(JSON.stringify(record), { 'content-type': 'text/plain' }), 415);
    assert.equal(await send('', {}, 'GET'), 405);
    // The sound goes next to the record, one folder per session.
    const wav = encodeWav(new Int16Array([1, -1, 2]), 22050);
    assert.equal(await send(wav, { 'content-type': 'audio/wav' }, 'PUT', '/2026-12-17/mirrored/audio-000.wav'), 204);
    assert.deepEqual(new Uint8Array(readFileSync(join(root, 'data/sessions/2026-12-17/mirrored/audio-000.wav'))), wav);
    assert.equal(await send(wav, { 'content-type': 'audio/wav' }, 'PUT', '/2026-12-17/mirrored/../../escape.wav'), 404);
    assert.equal(await send(wav, { 'content-type': 'audio/wav' }, 'PUT', '/2026-12-17/mirrored/notes.txt'), 404);
    assert.equal(await send(wav, {}, 'PUT', '/2026-12-17/mirrored/audio-001.wav'), 415);
    assert.deepEqual(readdirSync(join(root, 'data/sessions')), ['2026-12-17']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('npm run data reports on files and replays them with other thresholds', () => {
  const a = session([{ skip: [], rating: 'clean' }, { skip: [1], rating: 'clean' }], 'a').record;
  const files = [{ name: 'a.json', text: JSON.stringify(a) }, { name: 'all.jsonl', text: `${toJsonLines([a])}not json\n` }];
  const plain = run([], files);
  assert.match(plain.output, /^1 session, \d+ min played, 2 laps, 2 clean/);
  assert.match(plain.output, /Changes the microphone recognised least\n {2}wonderwall /);
  assert.deepEqual(plain.errors, ['all.jsonl, line 2: not JSON']);
  const replayed = run(['--match', '0.995', '--json'], files);
  const parsed = JSON.parse(replayed.output) as { report: { sessions: number }; replay: { tuning: { match: number }; hitsAfter: number; hitsBefore: number } };
  assert.equal(parsed.report.sessions, 1);
  assert.equal(parsed.replay.tuning.match, 0.995);
  assert.ok(parsed.replay.hitsAfter < parsed.replay.hitsBefore);
  assert.throws(() => parseArgs(['--match', 'x']), /--match needs a number/);
  assert.throws(() => parseArgs(['--nope']), /Unknown option --nope/);
  if (process.env.GUITARZERO_SAMPLE) writeFileSync(process.env.GUITARZERO_SAMPLE, toJsonLines([a]));
});

test('the report finds a missing capo and a distorting microphone in the frames', () => {
  const capoOff = session([{ skip: [], rating: 'retry', capo: 0 }, { skip: [], rating: 'retry', capo: 0 }], 'capo-off').record;
  assert.deepEqual(anomalies(capoOff).filter((a) => a.code === 'transposed').map((a) => a.detail), ['chords heard 2 semitones low, capo 2']);
  const hot = session([{ skip: [], rating: 'clean', clipped: true }], 'hot').record;
  assert.deepEqual(anomalies(hot).map((a) => a.code), ['clipping']);
  const fine = session([{ skip: [], rating: 'clean' }], 'fine').record;
  assert.deepEqual(anomalies(fine), []);
  // Records from before the clipping column still read.
  assert.equal(invalidRecord({ ...fine, frames: { ...fine.frames!, clipped: undefined } }), null);
  assert.match(invalidRecord({ ...fine, frames: { ...fine.frames!, clipped: [1] } }) ?? '', /frame columns/);
});
