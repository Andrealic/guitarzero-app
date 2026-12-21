import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildTimeline, strumBar } from '../src/music/build';
import { SONG_ERRORS, SONGS } from '../src/music/catalog';
import { CHORDS } from '../src/music/chords';
import { parseNotes, parseSong } from '../src/music/parseSong';
import { speedPercent } from '../src/music/speeds';
import { CLEAN_TO_SPEED_UP, nextTempo } from '../src/state/progress';
import { filterChoices, matches, NO_FILTER, usesBarre } from '../src/music/filters';

const minimal = () => ({
  id: 'test-song', title: 'Test', artist: 'Nobody', summary: 'Two bars', level: 'Easy', view: 'chords', bpm: 90,
  arrangements: [{ id: 'full', label: 'Full' }],
  sections: [{ id: 'a', name: 'A', bars: { full: [{ strum: 'D...D...D...D...', chords: ['Em', 'G'] }, { notes: [[0, 1, 'D0 G0'], [1.5, 2, 'e3']] }] as unknown[] } }],
  steps: [{ id: 'loop', kind: 'loop', title: 'Loop', subtitle: 'Both bars', arrangement: 'full', speed: ['slow', 'full'] }],
  hardSpots: [{ bar: 1, string: 'G', label: 'the change', cause: 'slow fingers', fix: 'move earlier' }],
});
const errorOf = (change: (s: ReturnType<typeof minimal>) => void): string => {
  const song = minimal();
  change(song);
  try {
    parseSong(song, 'songs/test.json');
  } catch (e) {
    return (e as Error).message;
  }
  return 'no error';
};

test('every file in the songs folder loads', () => {
  assert.deepEqual(SONG_ERRORS, []);
  assert.ok(SONGS.length >= 2);
});

test('a small song file becomes a playable piece', () => {
  const t = buildTimeline(parseSong(minimal(), 'songs/test.json'), 'full');
  assert.equal(t.bars.length, 2);
  assert.deepEqual(t.events.map((e) => e.beat), [0, 1, 2, 3, 4, 5.5]);
  assert.deepEqual(t.events[5].notes, [{ s: 5, f: 3 }]);
});

test('notes: E is the low string, e the high one', () => {
  assert.deepEqual(parseNotes('E3 e0', 'x'), [{ s: 0, f: 3 }, { s: 5, f: 0 }]);
});

test('mistakes are reported with their place', () => {
  assert.equal(errorOf((s) => { s.sections[0].bars.full[0] = { strum: 'D...', chords: ['G'] }; }), 'songs/test.json, section 1, full, bar 1, strum: the pattern has 4 characters, it needs 16 (four per beat)');
  assert.match(errorOf((s) => { s.sections[0].bars.full[0] = { pulse: 'Hm7' }; }), /bar 1, pulse: unknown chord "Hm7"/);
  assert.match(errorOf((s) => { s.sections[0].bars.full[1] = { notes: [[0, 1, 'H2']] }; }), /bar 2, note 1: "H2" is not a note/);
  assert.match(errorOf((s) => { s.sections[0].bars.full[1] = { notes: [[1, 1, 'G2'], [0, 1, 'G2']] }; }), /must be in order/);
  assert.match(errorOf((s) => { s.steps[0].arrangement = 'other'; }), /step 1, arrangement: expected one of: full/);
  assert.match(errorOf((s) => { s.steps[0].speed = ['full', 'slow']; }), /step 1, speed: expected \[start, goal\]/);
  assert.match(errorOf((s) => { s.steps[0].speed = ['fast']; }), /speed: expected one of: slow, medium, full/);
  assert.match(errorOf((s) => { s.hardSpots[0].bar = 9; }), /hard spot 1, bar: expected a number from 1 to 2/);
  assert.match(errorOf((s) => { (s as { bpm: unknown }).bpm = 'fast'; }), /bpm: expected a number/);
  assert.equal(errorOf((s) => { s.arrangements[0].id = 'simple'; (s.sections[0] as { bars: unknown }).bars = { simple: s.sections[0].bars.full }; s.steps[0].arrangement = 'simple'; }), 'songs/test.json, arrangements: every song needs an arrangement with id "full"');
  assert.match(errorOf((s) => { s.arrangements.push({ id: 'full', label: 'Again' }); }), /arrangement 2, id: "full" is used twice/);
});

test('a song can bring its own chord, but not redefine a known one', () => {
  const song = { ...minimal(), shapes: { Gmaj7: { frets: [3, 2, 0, 0, 0, 2], fingers: [3, 2, 0, 0, 0, 1] } } };
  song.sections[0].bars.full[0] = { pulse: 'Gmaj7' };
  parseSong(song, 'songs/test.json');
  assert.ok(CHORDS.Gmaj7);
  assert.throws(() => parseSong({ ...minimal(), shapes: { G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] } } }, 'songs/test.json'), /shapes, G: chord "G" already exists/);
});

test('a step starts at the first speed of its file, and at full speed without one', () => {
  const step = (speed?: string[]) => {
    const song = minimal();
    if (speed) song.steps[0].speed = speed;
    else delete (song.steps[0] as { speed?: string[] }).speed;
    return parseSong(song, 'songs/test.json').steps[0];
  };
  assert.deepEqual([step(['full', 'full']).startTempo, step(['full', 'full']).targetTempo], [100, 100]);
  assert.deepEqual([step(['medium', 'full']).startTempo, step(['medium', 'full']).targetTempo], [80, 100]);
  assert.equal(step().startTempo, 100);
});

// User test #10: "Verse, full speed" opened at the medium speed.
test('a step called full speed starts at full speed', () => {
  const steps = SONGS.flatMap((s) => s.steps).filter((s) => typeof s.title !== 'string' && /full speed/i.test(s.title.en));
  assert.ok(steps.length >= 2);
  for (const s of steps) assert.equal(s.startTempo, speedPercent('full'), s.id);
});

test('clean laps take every song step from its start to its goal', () => {
  for (const s of SONGS.flatMap((p) => p.steps)) {
    const laps: { tempo: number; rating: 'clean' }[] = [];
    let tempo = s.startTempo;
    for (let i = 0; i < 10 * CLEAN_TO_SPEED_UP; i++) {
      laps.push({ tempo, rating: 'clean' });
      tempo = nextTempo(laps, tempo, s.targetTempo);
    }
    assert.equal(tempo, s.targetTempo, s.id);
  }
});

test('songs can be filtered by genre, level, decade and barre chords', () => {
  const song = (extra: object) => parseSong({ ...minimal(), ...extra }, 'songs/test.json');
  const rock90 = song({ genre: 'rock', year: 1994 });
  const folk = song({ genre: 'folk', level: 'Beginner' });
  const barre = song({ year: 2007 });
  barre.sections[0].bars.full[0] = strumBar('D...D...D...D...', ['F']);
  assert.ok(matches(rock90, { ...NO_FILTER, genre: 'rock', decade: 1990 }));
  assert.ok(!matches(folk, { ...NO_FILTER, genre: 'rock' }));
  assert.ok(!matches(folk, { ...NO_FILTER, decade: 1990 }), 'a song without a year fits no decade');
  assert.ok(matches(folk, { ...NO_FILTER, level: 'Beginner', noBarre: true }));
  assert.ok(usesBarre(barre) && !matches(barre, { ...NO_FILTER, noBarre: true }));
  assert.deepEqual(filterChoices([rock90, folk, barre]), { genres: ['rock', 'folk'], levels: ['Beginner', 'Easy'], decades: [1990, 2000] });
  assert.match(errorOf((s) => { (s as Record<string, unknown>).genre = 'jazz'; }), /genre: expected one of: rock, indie, pop, folk/);
});

test('every song in the library has a genre', () => {
  for (const s of SONGS) assert.ok(s.genre, s.id);
});
