import assert from 'node:assert/strict';
import { test } from 'vitest';
import { buildTimeline, strumBar } from '../src/music/build';
import { SONG_ERRORS, SONGS } from '../src/music/catalog';
import { CHORDS } from '../src/music/chords';
import { parseNotes, parseSong } from '../src/music/parseSong';
import { readStepSpeed } from '../src/music/speeds';
import { filterChoices, found, matches, NO_FILTER, usesBarre } from '../src/music/filters';

const minimal = () => ({
  id: 'test-song', title: 'Test', artist: 'Nobody', summary: 'Two bars', level: 'Easy', view: 'chords', bpm: 90,
  arrangements: [{ id: 'full', label: 'Full' }],
  sections: [{ id: 'a', name: 'A', bars: { full: [{ strum: 'D...D...D...D...', chords: ['Em', 'G'] }, { notes: [[0, 1, 'D0 G0'], [1.5, 2, 'e3']] }] as unknown[] } }],
  groups: [{ id: 'verse', title: 'Verse', steps: [{ id: 'loop', kind: 'loop', title: 'Loop', subtitle: 'Both bars', arrangement: 'full' }] as Record<string, unknown>[] }],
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
  assert.match(errorOf((s) => { s.groups[0].steps[0].arrangement = 'other'; }), /step 1, arrangement: expected one of: full/);
  assert.match(errorOf((s) => { s.hardSpots[0].bar = 9; }), /hard spot 1, bar: expected a number from 1 to 2/);
  assert.match(errorOf((s) => { (s as { bpm: unknown }).bpm = 'fast'; }), /bpm: expected a number/);
  assert.equal(errorOf((s) => { s.arrangements[0].id = 'simple'; (s.sections[0] as { bars: unknown }).bars = { simple: s.sections[0].bars.full }; s.groups[0].steps[0].arrangement = 'simple'; }), 'songs/test.json, arrangements: every song needs an arrangement with id "full"');
  assert.match(errorOf((s) => { s.arrangements.push({ id: 'full', label: 'Again' }); }), /arrangement 2, id: "full" is used twice/);
});

test('a song can bring its own chord, but not redefine a known one', () => {
  const song = { ...minimal(), shapes: { Gmaj7: { frets: [3, 2, 0, 0, 0, 2], fingers: [3, 2, 0, 0, 0, 1] } } };
  song.sections[0].bars.full[0] = { pulse: 'Gmaj7' };
  parseSong(song, 'songs/test.json');
  assert.ok(CHORDS.Gmaj7);
  assert.throws(() => parseSong({ ...minimal(), shapes: { G: { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] } } }, 'songs/test.json'), /shapes, G: chord "G" already exists/);
});

test('steps sit in groups, one for each part of the song', () => {
  const song = minimal();
  song.groups.push({ id: 'end', title: { en: 'The end', it: 'La fine' } as never, steps: [{ id: 'full', kind: 'full', title: 'All', subtitle: 'Both bars', new: { en: 'sixteenths', it: 'sedicesimi' }, arrangement: 'full' }] });
  const piece = parseSong(song, 'songs/test.json');
  assert.deepEqual(piece.groups.map((g) => [g.id, g.steps.map((s) => s.id)]), [['verse', ['loop']], ['end', ['full']]]);
  assert.deepEqual(piece.steps.map((s) => s.id), ['loop', 'full']);
  assert.equal(piece.steps[1].new?.it, 'sedicesimi');
  assert.equal(piece.steps[0].new, undefined);
  assert.match(errorOf((s) => { s.groups.push({ ...s.groups[0], steps: [{ ...s.groups[0].steps[0], id: 'other' }] }); }), /group 2, id: "verse" is used twice/);
  assert.match(errorOf((s) => { s.groups.push({ id: 'b', title: 'B', steps: [{ ...s.groups[0].steps[0] }] }); }), /steps: two steps have the same id/);
  assert.match(errorOf((s) => { s.groups[0].steps = []; }), /group 1, steps: expected a list/);
});

test('song files from before the groups and the two speeds say what changed', () => {
  assert.match(errorOf((s) => { (s as Record<string, unknown>).steps = s.groups[0].steps; }), /, steps: steps now sit in "groups"/);
  assert.match(errorOf((s) => { s.groups[0].steps[0].speed = ['slow', 'full']; }), /step 1, speed: remove it: every step you play has two speeds/);
});

// User test #10: full speed opened at the medium speed. The speed now comes from the address, and only full or slow.
test('a step opens at the speed of its address: full, or slow without one', () => {
  assert.deepEqual([readStepSpeed('full'), readStepSpeed(undefined), readStepSpeed('slow'), readStepSpeed('medium')], ['full', 'slow', 'slow', 'slow']);
});

test('one step per thing to learn: no two steps play the same bars the same way', () => {
  for (const song of SONGS) {
    const seen = new Set<string>();
    for (const s of song.steps.filter((x) => x.kind === 'loop')) {
      const key = `${s.arrangement}/${[...s.sections].sort().join()}`;
      assert.ok(!seen.has(key), `${song.id}/${s.id}`);
      seen.add(key);
    }
    assert.deepEqual(song.groups.flatMap((g) => g.steps), song.steps, song.id);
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

test('the search finds a song typed on a plain keyboard, with its words in any order', () => {
  assert.ok(found("l'anno che verra", 'L’anno che verrà Lucio Dalla'));
  assert.ok(found('de andre', 'Bocca di Rosa Fabrizio De André'));
  assert.ok(found('MANESKIN zitti', 'Zitti e buoni Måneskin'));
  assert.ok(found('dont look', "Don't Look Back in Anger Oasis"));
  assert.ok(found('verrà', 'L’anno che verrà Lucio Dalla'));
  assert.ok(found('', 'Anything'));
  assert.ok(!found('oasis zombie', 'Wonderwall Oasis'));
  const typed = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘]/g, "'");
  for (const s of SONGS) for (const title of Object.values(s.title)) assert.ok(found(typed(`${s.artist} ${title}`), `${title} ${s.artist}`), s.id);
});
