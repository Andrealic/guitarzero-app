import assert from 'node:assert/strict';
import { test } from 'vitest';
import { detectPitch } from '../src/audio/pitch';
import { renderPluck } from '../src/audio/pluck';
import { barRange, buildTimeline } from '../src/music/build';
import { DRILLS, findPiece, SONGS } from '../src/music/catalog';
import { COURSE } from '../src/music/course';
import { buildCues, cueIndexAt } from '../src/music/cues';
import { baseFret, CHORDS } from '../src/music/chords';
import { speedAt } from '../src/music/speeds';
import { centsBetween, fretToMidi, midiToFreq, nearestString, TUNINGS } from '../src/music/theory';
import { lapLength, leadClicks, leadStart, locate, locateWithLead, loopFromBars, scheduleWindow, transportBeat } from '../src/music/transport';
import { BLUE_FIRE_DAYS, chordsLeft, dayKey, changeGoal, firstSpeed, FLAME_DAYS, flameLit, flameTier, goalMoment, groupState, nextFlame, shiftDay, speedDone, songMastery, starsFor, stepPath, streak, todayStatus, type SessionLog } from '../src/state/progress';

const smoke = findPiece('smoke-on-the-water')!;
const wonderwall = findPiece('wonderwall')!;

const pieces = [...SONGS, ...DRILLS];

test('every piece builds in every arrangement and stays inside its bars', () => {
  for (const piece of pieces) {
    for (const { id } of piece.arrangements) {
      const t = buildTimeline(piece, id);
      assert.equal(t.totalBeats, t.bars.length * piece.beatsPerBar);
      assert.ok(t.events.length > 0);
      for (const e of t.events) {
        assert.ok(e.at >= 0 && e.at < piece.beatsPerBar, `${piece.id} event at ${e.at}`);
        assert.ok(e.dur > 0 && e.notes.length > 0);
      }
      for (const bar of t.bars) for (const c of bar.chords) if (piece.view === 'chords') assert.ok(CHORDS[c.chord], c.chord);
    }
    for (const step of piece.steps) {
      const t = buildTimeline(piece, step.arrangement);
      const [a, b] = barRange(t, step.sections);
      assert.ok(a <= b && Number.isFinite(a));
      for (const s of step.shapes ?? []) assert.ok(CHORDS[s]);
    }
  }
});

test('Smoke riff is G Bb C, G Bb Db C, G Bb C, Bb G', () => {
  const t = buildTimeline(smoke, 'single');
  const riff = t.events.filter((e) => e.bar < 4).map((e) => fretToMidi(e.notes[0]) - 55);
  assert.deepEqual(riff, [0, 3, 5, 0, 3, 6, 5, 0, 3, 5, 3, 0]);
});

test('Wonderwall sounds in F# minor with the capo on 2', () => {
  const w = wonderwall;
  const first = buildTimeline(w, 'simple').events[0];
  assert.equal(fretToMidi(first.notes[0], w.capo) % 12, 6);
});

test('diagrams fit four frets', () => {
  for (const c of Object.values(CHORDS)) {
    assert.ok(Math.max(...c.frets) - baseFret(c) < 4, c.name);
    c.frets.forEach((f, i) => assert.equal(f > 0, c.fingers[i] > 0, `${c.name} string ${i}`));
  }
});

test('transport: count-in, laps and end', () => {
  const t = buildTimeline(smoke, 'single');
  const spec = loopFromBars(t, 0, 3, 4, 2);
  assert.equal(lapLength(spec), 20);
  assert.deepEqual([locate(0, spec).phase, locate(0, spec).countBeat], ['countIn', 1]);
  assert.equal(locate(3.9, spec).countBeat, 4);
  assert.deepEqual([locate(4, spec).phase, locate(4, spec).beat], ['play', 0]);
  assert.deepEqual([locate(20, spec).phase, locate(20, spec).lap], ['countIn', 1]);
  assert.equal(locate(40, spec).phase, 'done');
});

test('scheduling in small windows gives each sound exactly once', () => {
  for (const piece of pieces) {
    const t = buildTimeline(piece, piece.arrangements[0].id);
    const spec = loopFromBars(t, 0, t.bars.length - 1, 4, 3);
    const end = lapLength(spec) * 3;
    const whole = scheduleWindow(0, end, spec, t.events, 4);
    const parts = [];
    let from = 0;
    while (from < end) {
      const to = Math.min(end, from + 0.137);
      parts.push(...scheduleWindow(from, to, spec, t.events, 4));
      from = to;
    }
    assert.equal(parts.length, whole.length, piece.id);
    assert.equal(whole.filter((x) => x.type === 'event').length, t.events.length * 3);
  }
});

test('synth and pitch detection agree within 3 cents on all tunings', () => {
  for (const tuning of TUNINGS) {
    tuning.midis.forEach((midi, i) => {
      const freq = midiToFreq(midi);
      for (const rate of [22050, 44100, 48000]) {
        const sound = renderPluck(freq, rate, 0.6).subarray(Math.floor(rate * 0.1), Math.floor(rate * 0.1) + Math.floor(rate * 0.186));
        const found = detectPitch(sound, rate);
        assert.ok(found, `${tuning.id} ${midi} @${rate}`);
        assert.ok(Math.abs(centsBetween(found.freq, freq)) < 3, `${midi}@${rate}: ${centsBetween(found.freq, freq)}`);
        assert.equal(nearestString(found.freq, tuning), i);
      }
    });
  }
});

test('pitch detection measures a detuned string and ignores silence and noise', () => {
  const found = detectPitch(renderPluck(110 * 2 ** (12 / 1200), 22050, 0.4).subarray(2000, 6096), 22050)!;
  assert.ok(Math.abs(centsBetween(found.freq, 110) - 12) < 2);
  assert.equal(detectPitch(new Float32Array(4096), 22050), null);
  let seed = 1;
  const noise = Float32Array.from({ length: 4096 }, () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1);
  assert.equal(detectPitch(noise, 22050), null);
});

test('stars follow the best clean speed; the slow tab is done with one star, the full tab with three', () => {
  assert.deepEqual([0, 60, 80, 100].map((t) => starsFor(t)), [0, 1, 2, 3]);
  assert.deepEqual([0, 1, 2, 3].map((n) => [speedDone(n, 'slow'), speedDone(n, 'full')]), [[false, false], [true, false], [true, false], [true, true]]);
  // A step opens on the first tab not done, and on full once both are.
  assert.deepEqual([0, 1, 2, 3].map(firstSpeed), ['slow', 'full', 'full', 'full']);
  // Progress saved before the three speeds.
  assert.equal(speedAt(65), 'slow');
  assert.equal(speedAt(95), 'medium');
  assert.equal(speedAt(50), 'slow');
});

test('streak counts goal days and survives an unfinished today', () => {
  const today = new Date(2026, 2, 30, 9);
  const log = (back: number, minutes: number): SessionLog => ({ day: dayKey(shiftDay(today, -back)), at: 0, pieceId: 'x', stepId: 'y', seconds: minutes * 60, laps: 1, clean: 1, bestTempo: 60 });
  assert.equal(streak([log(1, 10), log(2, 10), log(4, 10)], 10, today), 2);
  assert.equal(streak([log(0, 10), log(1, 6), log(1, 4)], 10, today), 2);
  assert.equal(streak([log(0, 3)], 10, today), 0);
});

test('a new goal does not judge the days played with another one', () => {
  const today = new Date(2026, 2, 30, 9);
  const log = (back: number, minutes: number, goal?: number): SessionLog => ({ day: dayKey(shiftDay(today, -back)), at: 0, pieceId: 'x', stepId: 'y', seconds: minutes * 60, laps: 1, clean: 1, bestTempo: 60, ...(goal ? { goal } : {}) });
  const tomorrow = shiftDay(today, 1);
  // Raised from 10 to 15: the past days stay, also those logged with no goal. Today has to reach the new one.
  const raised = changeGoal([log(3, 11), log(2, 11), log(1, 11, 10), log(0, 11, 10)], 10, 15, today);
  assert.equal(streak(raised, 15, today), 3);
  assert.equal(streak([...raised, log(0, 4, 15)], 15, today), 4);
  // Today was complete before the goal went up: tomorrow it still is.
  assert.equal(streak(raised, 15, tomorrow), 4);
  // Lowered from 10 to 5: today is complete, and stays so. A past day that fell short does not become complete.
  const lowered = changeGoal([log(2, 8, 10), log(1, 11, 10), log(0, 8, 10)], 10, 5, today);
  assert.equal(streak(lowered, 5, today), 2);
  assert.equal(streak(lowered, 5, tomorrow), 2);
});

test('cues follow the changes and hard spots sit inside the piece', () => {
  for (const piece of pieces) {
    for (const { id } of piece.arrangements) {
      const t = buildTimeline(piece, id);
      const cues = buildCues(t);
      assert.equal(cues[0].beat, 0);
      cues.forEach((c, i) => {
        assert.ok(c.notes.length > 0);
        if (i) assert.ok(c.beat > cues[i - 1].beat);
        assert.equal(cueIndexAt(cues, c.beat), i);
      });
      for (const trouble of piece.troubles) {
        const bar = t.bars[trouble.bar];
        assert.ok(bar, piece.id);
        if (trouble.chord) assert.ok(bar.chords.some((c) => c.chord === trouble.chord), `${piece.id} ${trouble.chord}`);
      }
    }
  }
});

test('course lessons point to real exercises', () => {
  for (const unit of COURSE) {
    for (const l of unit.lessons) if (l.kind === 'drill') assert.ok(findPiece(l.pieceId), l.pieceId);
    if (unit.leadsTo) assert.ok(findPiece(unit.leadsTo.pieceId));
  }
});

test('chord cues list every string of the chord, even when the change lands on an upstroke', () => {
  const cues = buildCues(buildTimeline(wonderwall, 'full'));
  for (const cue of cues) {
    const played = CHORDS[cue.chord!].frets.flatMap((f, s) => (f < 0 ? [] : [s]));
    assert.deepEqual(cue.notes.map((n) => n.s), played, cue.chord);
  }
});

test('playback picks up at the exact beat, after a short lead-in', () => {
  const t = buildTimeline(smoke, 'single');
  const spec = loopFromBars(t, 4, 7, 4, 3);
  const start = transportBeat(spec, 1, 25);
  assert.deepEqual(locate(start, spec), { phase: 'play', lap: 1, beat: 25, countBeat: 0 });
  assert.deepEqual(locateWithLead(start - 2, spec, start, 2), { phase: 'countIn', lap: 1, beat: 25, countBeat: 1 });
  assert.equal(locateWithLead(start - 0.5, spec, start, 2).countBeat, 2);
  assert.deepEqual(locateWithLead(start + 1, spec, start, 2), locate(start + 1, spec));
  assert.deepEqual(leadClicks(0, 100, start, 2), [start - 2, start - 1]);
  assert.equal(locate(transportBeat(spec, 1, null), spec).phase, 'countIn');
  // The position waits at the loop start during the count-in of every lap.
  assert.deepEqual([0, 1.5, 3.9].map((t) => locate(t, spec).beat), [16, 16, 16]);
  // Stopped between two beats: same point, clicks on the beats before it.
  const between = transportBeat(spec, 0, 25.7);
  assert.deepEqual(leadClicks(0, 100, between, 2), [Math.floor(between) - 1, Math.floor(between)]);
  assert.ok(Math.abs(locateWithLead(leadStart(between, 2), spec, between, 2).beat - 25.7) < 1e-6);
});

test('the streak flame: days, what is missing today, and the session that reaches the goal', () => {
  const today = new Date(2026, 2, 30, 9);
  const log = (back: number, minutes: number): SessionLog => ({ day: dayKey(shiftDay(today, -back)), at: 0, pieceId: 'x', stepId: 'y', seconds: minutes * 60, laps: 1, clean: 1, bestTempo: 60 });
  const none = todayStatus([], 10, today);
  assert.deepEqual(none, { days: 0, seconds: 0, left: 10, share: 0, justMet: false });
  const waiting = todayStatus([log(1, 10), log(0, 4)], 10, today);
  assert.deepEqual(waiting, { days: 1, seconds: 240, left: 6, share: 0.4, justMet: false });
  const met = todayStatus([log(1, 10), log(0, 4), log(0, 7)], 10, today);
  assert.deepEqual(met, { days: 2, seconds: 660, left: 0, share: 1, justMet: true });
  assert.equal(todayStatus([log(0, 12), log(0, 3)], 10, today).justMet, false);
  // Bright once today's goal is met; a streak waiting for today is dimmer, and no streak is unlit.
  assert.deepEqual([none, waiting, met].map(flameLit), [false, false, true]);
});

test('the flame grows at 1, 3, 7, 15 and 30 days in a row, and turns blue at the last', () => {
  assert.deepEqual([0, 1, 2, 3, 6, 7, 14, 15, 29, 30, 365].map(flameTier), [0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(flameTier(BLUE_FIRE_DAYS), 5);
  assert.equal(flameTier(BLUE_FIRE_DAYS - 1), 4);
  assert.deepEqual(nextFlame(0), { missing: 1, blue: false });
  assert.deepEqual(nextFlame(4), { missing: 3, blue: false });
  assert.deepEqual(nextFlame(15), { missing: 15, blue: true });
  assert.deepEqual(nextFlame(29), { missing: 1, blue: true });
  assert.equal(nextFlame(30), null);
  // Every tier reached is the one its days ask for.
  FLAME_DAYS.forEach((days, i) => assert.equal(flameTier(days), i + 1));
});

test('the goal moment comes once a day, for the session that crosses the goal, and is bigger at a new tier', () => {
  const today = new Date(2026, 2, 30, 9);
  const day = dayKey(today);
  const log = (back: number, minutes: number): SessionLog => ({ day: dayKey(shiftDay(today, -back)), at: 0, pieceId: 'x', stepId: 'y', seconds: minutes * 60, laps: 1, clean: 1, bestTempo: 60 });
  const days = (n: number) => Array.from({ length: n }, (_, i) => log(n - i, 10));
  // Short of the goal: nothing yet.
  assert.equal(goalMoment([...days(2), log(0, 2)], log(0, 4), 10, today, null), null);
  // The session that crosses it: from 2 to 3 days, a new tier, and the ring closes from 6 of 10 minutes.
  assert.deepEqual(goalMoment([...days(2), log(0, 6)], log(0, 5), 10, today, null), { day, from: 2, to: 3, share: 0.6, grew: true });
  // Today's goal was already met, for example in another browser: the next session brings nothing.
  assert.equal(goalMoment([...days(2), log(0, 11)], log(0, 5), 10, today, null), null);
  // Once a day in this browser, even after a reload; another day can have it again.
  assert.equal(goalMoment([...days(2), log(0, 6)], log(0, 5), 10, today, day), null);
  assert.ok(goalMoment([...days(2), log(0, 6)], log(0, 5), 10, today, dayKey(shiftDay(today, -1))));
  // The first day lights the flame, but only 3, 7, 15 and 30 days are a new tier.
  const grew = (n: number) => goalMoment(days(n - 1), log(0, 10), 10, today, null)!.grew;
  assert.deepEqual([1, 2, 3, 4, 7, 8, 15, 30, 31].map(grew), [false, false, true, false, true, false, true, true, false]);
  assert.deepEqual(goalMoment([], log(0, 10), 10, today, null), { day, from: 0, to: 1, share: 0, grew: false });
});

test('a part of the song is done when all its steps are, and next when it holds the next step', () => {
  const step = (id: string) => ({ id, kind: 'loop' });
  const groups = [{ id: 'g1', steps: [step('a'), step('b')] }, { id: 'g2', steps: [step('c')] }];
  const piece = { id: 'p', steps: groups.flatMap((g) => g.steps), groups } as unknown as Parameters<typeof groupState>[0];
  const states = (stars: Record<string, number>) => groups.map((g) => groupState(piece, g as never, Object.fromEntries(Object.entries(stars).map(([k, n]) => [`p/${k}`, { stars: n, bestTempo: 60 }]))));
  assert.deepEqual(states({}), ['next', 'todo']);
  assert.deepEqual(states({ a: 1 }), ['next', 'todo']);
  assert.deepEqual(states({ a: 1, b: 1 }), ['done', 'next']);
  assert.deepEqual(states({ a: 3, b: 1, c: 1 }), ['done', 'done']);
});

test('the song ring counts listening and shapes once, and every other step by its stars', () => {
  const piece = { id: 'p', steps: [{ id: 'l', kind: 'listen' }, { id: 's', kind: 'shapes' }, { id: 'a', kind: 'loop' }, { id: 'b', kind: 'full' }] } as unknown as Parameters<typeof songMastery>[0];
  assert.equal(songMastery(piece, {}), 0);
  assert.equal(songMastery(piece, { 'p/l': { stars: 3 }, 'p/s': { stars: 1 } } as never), 0.5);
  assert.equal(songMastery(piece, { 'p/l': { stars: 3 }, 'p/s': { stars: 3 }, 'p/a': { stars: 3 }, 'p/b': { stars: 3 } } as never), 1);
  assert.equal(songMastery(piece, { 'p/a': { stars: 3 }, 'p/b': { stars: 0 } } as never), 0.25);
});

test('the chord shapes open on the song page, the other steps on the practice screen', () => {
  const step = (kind: string) => ({ id: 's', kind }) as unknown as Parameters<typeof stepPath>[1];
  assert.equal(stepPath('p', step('shapes')), 'song/p/s');
  assert.equal(stepPath('p', step('shapes'), 'full'), 'song/p/s');
  assert.equal(stepPath('p', step('listen'), 'full'), 'practice/p/s');
  assert.equal(stepPath('p', step('loop')), 'practice/p/s');
  assert.equal(stepPath('p', step('loop'), 'full'), 'practice/p/s/full');
});

test('the chords step is done when every chord was heard once', () => {
  assert.deepEqual(chordsLeft(['G', 'C', 'D'], new Set()), ['G', 'C', 'D']);
  assert.deepEqual(chordsLeft(['G', 'C', 'D'], new Set(['C', 'Em'])), ['G', 'D']);
  assert.deepEqual(chordsLeft(['G', 'C'], new Set(['G', 'C'])), []);
});
