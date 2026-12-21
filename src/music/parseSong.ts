import { DEFAULT_LANGUAGE, isLanguage, LANGUAGE_IDS, sameText, type Localized } from '@/i18n/language';
import { pulseBar, strumBar } from './build';
import { addChord, chordNotes, CHORDS } from './chords';
import { FULL_ARRANGEMENT, GENRES } from './types';
import type { Arrangement, BarSpec, FrettedNote, Level, Piece, SectionSpec, Step, StepGroup, StepKind, StringIndex, Trouble } from './types';

/**
 * Turns a song file into a Piece. Song files are written by hand or by an
 * assistant, so every error says where it is and what was expected.
 * The format is described in CUSTOMIZE.md.
 */

type Json = Record<string, unknown>;

const STRINGS = 'EADGBe';
const STEP_KINDS: StepKind[] = ['listen', 'shapes', 'loop', 'full'];
const LEVELS: Level[] = ['Beginner', 'Easy', 'Intermediate'];

function fail(where: string, message: string): never {
  throw new Error(`${where}: ${message}`);
}

function object(v: unknown, where: string): Json {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : fail(where, 'expected an object { … }');
}
function list(v: unknown, where: string): unknown[] {
  return Array.isArray(v) && v.length > 0 ? v : fail(where, 'expected a list with at least one item');
}
function text(v: unknown, where: string): string {
  return typeof v === 'string' && v.trim() ? v : fail(where, 'expected some text');
}
/** Text shown to the player: "Verse", or { "en": "Verse", "it": "Strofa" }. A missing language falls back to English. */
function words(v: unknown, where: string): Localized {
  if (typeof v !== 'object' || v === null) return sameText(text(v, where));
  const byLanguage = object(v, where);
  for (const key of Object.keys(byLanguage)) if (!isLanguage(key)) fail(where, `unknown language "${key}". Use: ${LANGUAGE_IDS.join(', ')}`);
  const fallback = text(byLanguage[DEFAULT_LANGUAGE], `${where}, ${DEFAULT_LANGUAGE}`);
  return { ...sameText(fallback), ...Object.fromEntries(Object.entries(byLanguage).map(([key, value]) => [key, text(value, `${where}, ${key}`)])) };
}
function number(v: unknown, where: string, min: number, max: number): number {
  return typeof v === 'number' && v >= min && v <= max ? v : fail(where, `expected a number from ${min} to ${max}`);
}
function oneOf<T extends string>(v: unknown, options: readonly T[], where: string): T {
  return options.includes(v as T) ? (v as T) : fail(where, `expected one of: ${options.join(', ')}`);
}
function chordName(v: unknown, where: string): string {
  const name = text(v, where);
  return CHORDS[name] ? name : fail(where, `unknown chord "${name}". Add it under "shapes" in this file`);
}

/** "G3" = third fret on the G string. "D0 G0" = two strings together. Low E is E, high E is e. */
export function parseNotes(v: unknown, where: string): FrettedNote[] {
  return text(v, where).trim().split(/\s+/).map((token) => {
    const match = /^([EADGBe])(\d{1,2})$/.exec(token);
    if (!match) fail(where, `"${token}" is not a note. Write a string (E A D G B e) and a fret, like G3`);
    return { s: STRINGS.indexOf(match[1]) as StringIndex, f: Number(match[2]) };
  });
}

function parseBar(v: unknown, where: string, beats: number, patterns: Json): BarSpec {
  const bar = object(v, where);
  if (bar.strum !== undefined) {
    const name = text(bar.strum, `${where}, strum`);
    const pattern = typeof patterns[name] === 'string' ? (patterns[name] as string) : name;
    if (!/^[DU.]+$/.test(pattern)) fail(`${where}, strum`, `"${name}" is not a pattern of D, U and dots, nor the name of one under "patterns"`);
    if (pattern.length !== beats * 4) fail(`${where}, strum`, `the pattern has ${pattern.length} characters, it needs ${beats * 4} (four per beat)`);
    return strumBar(pattern, list(bar.chords, `${where}, chords`).map((c) => chordName(c, `${where}, chords`)), beats);
  }
  if (bar.pulse !== undefined) {
    const chord = chordName(bar.pulse, `${where}, pulse`);
    const every = number(bar.every ?? 1, `${where}, every`, 0.25, beats);
    return pulseBar(chord, bar.notes === undefined ? chordNotes(chord) : parseNotes(bar.notes, `${where}, notes`), every, beats);
  }
  if (bar.notes !== undefined) {
    const events = list(bar.notes, `${where}, notes`).map((n, i) => {
      const at = `${where}, note ${i + 1}`;
      const [beat, length, notes] = list(n, at);
      return { at: number(beat, `${at}, beat`, 0, beats - 0.01), dur: number(length, `${at}, length`, 0.1, 64), notes: parseNotes(notes, at) };
    });
    events.forEach((e, i) => { if (i && e.at <= events[i - 1].at) fail(`${where}, note ${i + 1}`, 'notes must be in order, each later than the one before'); });
    return { chords: [], events };
  }
  return fail(where, 'expected "strum", "pulse" or "notes"');
}

export function parseSong(input: unknown, file: string): Piece {
  const song = object(input, file);
  const id = text(song.id, `${file}, id`);
  if (!/^[a-z0-9-]+$/.test(id)) fail(`${file}, id`, 'use lowercase letters, numbers and dashes only');
  const beatsPerBar = number(song.beatsPerBar ?? 4, `${file}, beatsPerBar`, 2, 12);

  for (const [name, v] of Object.entries(object(song.shapes ?? {}, `${file}, shapes`))) {
    const where = `${file}, shapes, ${name}`;
    const shape = object(v, where);
    const six = (key: string, min: number, max: number) => {
      const values = list(shape[key], `${where}, ${key}`);
      if (values.length !== 6) fail(`${where}, ${key}`, 'expected six numbers, from low E to high E');
      return values.map((n) => number(n, `${where}, ${key}`, min, max));
    };
    try {
      addChord({ name, frets: six('frets', -1, 15), fingers: six('fingers', 0, 4), tip: shape.tip === undefined ? undefined : words(shape.tip, `${where}, tip`) });
    } catch (e) {
      throw e instanceof Error && e.message.startsWith(file) ? e : new Error(`${where}: ${(e as Error).message}`, { cause: e });
    }
  }

  const arrangements: Arrangement[] = list(song.arrangements, `${file}, arrangements`).map((v, i) => {
    const where = `${file}, arrangement ${i + 1}`;
    const a = object(v, where);
    return { id: text(a.id, `${where}, id`), label: words(a.label, `${where}, label`) };
  });
  const arrangementIds = arrangements.map((a) => a.id);
  arrangementIds.forEach((id, i) => { if (arrangementIds.indexOf(id) < i) fail(`${file}, arrangement ${i + 1}, id`, `"${id}" is used twice`); });
  // Free play always plays the full arrangement.
  if (!arrangementIds.includes(FULL_ARRANGEMENT)) fail(`${file}, arrangements`, `every song needs an arrangement with id "${FULL_ARRANGEMENT}"`);
  const patterns = object(song.patterns ?? {}, `${file}, patterns`);

  const sections: SectionSpec[] = list(song.sections, `${file}, sections`).map((v, i) => {
    const where = `${file}, section ${i + 1}`;
    const s = object(v, where);
    const bars = object(s.bars, `${where}, bars`);
    return {
      id: text(s.id, `${where}, id`),
      name: words(s.name, `${where}, name`),
      bars: Object.fromEntries(arrangementIds.map((a) => [a, list(bars[a], `${where}, bars, ${a}`).map((b, k) => parseBar(b, `${where}, ${a}, bar ${k + 1}`, beatsPerBar, patterns))])),
    };
  });
  const lengths = arrangementIds.map((a) => sections.map((s) => s.bars[a].length).join());
  if (new Set(lengths).size > 1) fail(`${file}, sections`, 'every arrangement needs the same number of bars in each section');
  const barCount = sections.reduce((n, s) => n + s.bars[arrangementIds[0]].length, 0);
  const sectionIds = sections.map((s) => s.id);

  if (song.steps !== undefined) fail(`${file}, steps`, 'steps now sit in "groups": a list of { "id", "title", "steps" }, one for each part of the song. See CUSTOMIZE.md');
  let count = 0;
  const groups: StepGroup[] = list(song.groups, `${file}, groups`).map((v, g) => {
    const at = `${file}, group ${g + 1}`;
    const group = object(v, at);
    const steps = list(group.steps, `${at}, steps`).map((v): Step => {
      const where = `${file}, step ${++count}`;
      const s = object(v, where);
      if (s.speed !== undefined) fail(`${where}, speed`, 'remove it: every step you play has two speeds, slow and full, and the player picks one');
      const kind = oneOf(s.kind, STEP_KINDS, `${where}, kind`);
      return {
        id: text(s.id, `${where}, id`), kind, title: words(s.title, `${where}, title`), subtitle: words(s.subtitle, `${where}, subtitle`),
        new: s.new === undefined ? undefined : words(s.new, `${where}, new`),
        arrangement: oneOf(s.arrangement, arrangementIds, `${where}, arrangement`),
        sections: s.sections === undefined ? [] : list(s.sections, `${where}, sections`).map((x) => oneOf(x as string, sectionIds, `${where}, sections`)),
        shapes: kind === 'shapes' ? list(s.shapes, `${where}, shapes`).map((c) => chordName(c, `${where}, shapes`)) : undefined,
      };
    });
    return { id: text(group.id, `${at}, id`), title: words(group.title, `${at}, title`), steps };
  });
  groups.forEach((g, i) => { if (groups.findIndex((x) => x.id === g.id) < i) fail(`${file}, group ${i + 1}, id`, `"${g.id}" is used twice`); });
  const steps = groups.flatMap((g) => g.steps);
  if (new Set(steps.map((s) => s.id)).size !== steps.length) fail(`${file}, steps`, 'two steps have the same id');

  const troubles: Trouble[] = list(song.hardSpots, `${file}, hardSpots`).map((v, i) => {
    const where = `${file}, hard spot ${i + 1}`;
    const t = object(v, where);
    return {
      // Bars are counted from 1 in song files, from 0 in the code.
      bar: number(t.bar, `${where}, bar`, 1, barCount) - 1,
      label: words(t.label, `${where}, label`), cause: words(t.cause, `${where}, cause`), fix: words(t.fix, `${where}, fix`),
      string: STRINGS.indexOf(oneOf(t.string, [...STRINGS], `${where}, string`)) as StringIndex,
      chord: t.chord === undefined ? undefined : chordName(t.chord, `${where}, chord`),
    };
  });

  const colors = list(song.colors ?? ['#FFB08A', '#7A2E12'], `${file}, colors`).map((c) => text(c, `${file}, colors`));
  return {
    id, kind: 'song', title: words(song.title, `${file}, title`), artist: text(song.artist, `${file}, artist`), summary: words(song.summary, `${file}, summary`),
    bpm: number(song.bpm, `${file}, bpm`, 30, 260), beatsPerBar, capo: number(song.capo ?? 0, `${file}, capo`, 0, 11),
    view: oneOf(song.view, ['tab', 'chords'] as const, `${file}, view`), level: oneOf(song.level, LEVELS, `${file}, level`),
    genre: song.genre === undefined ? undefined : oneOf(song.genre, GENRES, `${file}, genre`),
    year: song.year === undefined ? undefined : number(song.year, `${file}, year`, 1000, 2100),
    colors: [colors[0], colors[1] ?? colors[0]], arrangements, sections, steps, groups, troubles,
  };
}
