import assert from 'node:assert/strict';
import { test } from 'vitest';
import { AstraError, askAstra, outputText } from '../src/coach/astra/client';
import { estimateCents, lapPrompt, parseReview, type LapInput } from '../src/coach/astra/review';
import { LAP_RATE, LapTake, secondsAt } from '../src/listen/lapTake';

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

function input(): LapInput {
  const take = new LapTake();
  for (let i = 0; i < 20; i++) take.frame(0, 4 + i * 0.5, frame(0.1), RATE, HOP, true);
  return {
    language: 'it', title: 'Test', artist: 'Nobody', capo: 2, bpm: 100, tempo: 80, beatsPerBar: 4, startBar: 2, endBar: 3,
    cues: [{ beat: 4, label: 'G', chord: 'G', notes: [{ s: 0, f: 3 }] }, { beat: 8, label: 'D', chord: 'D', notes: [{ s: 3, f: 2 }] }],
    heard: { hits: 1, total: 2, missed: ['D'] },
    sound: take.take(0)!,
  };
}

test('the prompt says what to play, when, and how to answer', () => {
  const prompt = lapPrompt(input());
  assert.match(prompt, /- 0\.0 s · bar 2 · G · strings low E fret 3 shape low E:3\(finger 2\)/);
  assert.match(prompt, /- 0\.8 s · bar 3 · D/);
  assert.match(prompt, /Capo: fret 2/);
  assert.match(prompt, /80 BPM \(80% of the song's 100\)/);
  assert.match(prompt, /it missed D/);
  assert.match(prompt, /Write every text in Italian/);
});

test('an answer is checked against the schema and the loop', () => {
  const review = parseReview({
    summary: 'Buono', goingWell: 'Il tempo', tryNext: 'Più piano',
    findings: [
      { kind: 'muted-string', bar: 3, string: 3, confidence: 'high', heard: 'G muta', advice: 'Curva il dito' },
      { kind: 'timing', bar: 9, string: 7, confidence: 'low', heard: 'In ritardo', advice: 'Anticipa' },
      { kind: 'invented', bar: 2, string: 0, confidence: 'high', heard: 'x', advice: 'y' },
    ],
  }, 2, 3);
  assert.equal(review.findings.length, 2);
  assert.deepEqual([review.findings[1].bar, review.findings[1].string], [null, null]);
  assert.throws(() => parseReview({ summary: '' }, 2, 3), /unexpected shape/);
});

test('the cost estimate grows with the length of the lap', () => {
  assert.ok(estimateCents(60, 2000) >= estimateCents(10, 2000));
  assert.ok(estimateCents(30, 2000) < 20);
});

const reply = (status: number, body: unknown): typeof fetch => async () => new Response(JSON.stringify(body), { status });
const answer = (text: string) => ({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text }] }] });
const ask = (fetcher: typeof fetch) => askAstra({ key: 'sk-test', prompt: 'p', wav: new Uint8Array([1, 2, 3]), fetcher });

test('Astra is called with the key, the prompt, the sound and the schema', async () => {
  let sent: { url: string; init: RequestInit } | null = null;
  const fetcher: typeof fetch = async (url, init) => {
    sent = { url: String(url), init: init! };
    return new Response(JSON.stringify(answer('{"ok":true}')), { status: 200 });
  };
  assert.deepEqual(await ask(fetcher), { ok: true });
  const body = JSON.parse(sent!.init.body as string);
  assert.equal(sent!.url, 'https://api.openai.com/v1/responses');
  assert.equal((sent!.init.headers as Record<string, string>).authorization, 'Bearer sk-test');
  assert.equal(body.model, 'gpt-6.3-astra');
  assert.equal(body.store, false);
  assert.equal(body.input[0].content[1].audio_url, 'data:audio/wav;base64,AQID');
  assert.equal(body.text.format.type, 'json_schema');
});

test('failures say what went wrong', async () => {
  const reason = (p: Promise<unknown>) => p.then(() => 'none', (e: unknown) => (e instanceof AstraError ? e.reason : 'other'));
  assert.equal(await reason(ask(reply(401, { error: { message: 'bad key' } }))), 'key');
  assert.equal(await reason(ask(reply(429, { error: { code: 'insufficient_quota' } }))), 'quota');
  assert.equal(await reason(ask(reply(429, { error: { code: 'rate_limit_exceeded' } }))), 'busy');
  assert.equal(await reason(ask(reply(200, answer('not json')))), 'failed');
  assert.equal(await reason(ask(async () => { throw new TypeError('offline'); })), 'network');
  assert.throws(() => outputText({ output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] }), AstraError);
});
