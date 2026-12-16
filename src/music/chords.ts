import type { FrettedNote, StringIndex } from './types';

export interface ChordShape {
  name: string;
  /** Low E to high E. -1 = not played. Relative to the capo. */
  frets: number[];
  /** 0 = open or muted, 1 index, 2 middle, 3 ring, 4 little finger. */
  fingers: number[];
  tip?: string;
}

const shape = (name: string, frets: number[], fingers: number[], tip?: string): ChordShape => ({ name, frets, fingers, tip });

export const CHORDS: Record<string, ChordShape> = Object.fromEntries(
  [
    shape('Em7', [0, 2, 2, 0, 3, 3], [0, 1, 2, 0, 3, 4], 'Ring and little finger stay on the third fret. They will not move for the whole verse.'),
    shape('G', [3, 2, 0, 0, 3, 3], [2, 1, 0, 0, 3, 4], 'Only the index and middle finger move over from Em7.'),
    shape('Dsus4', [-1, -1, 0, 2, 3, 3], [0, 0, 0, 1, 3, 4], 'Strum from the open D string. Leave the two low strings out.'),
    shape('A7sus4', [-1, 0, 2, 0, 3, 3], [0, 0, 2, 0, 3, 4], 'Let the open G ring: keep the middle finger arched.'),
    shape('Cadd9', [-1, 3, 2, 0, 3, 3], [0, 2, 1, 0, 3, 4], 'The same hand as G, one string over.'),
    shape('G5', [3, 5, 5, -1, -1, -1], [1, 3, 4, 0, 0, 0], 'Index on the root, ring and little finger two frets up.'),
    shape('F5', [1, 3, 3, -1, -1, -1], [1, 3, 4, 0, 0, 0], 'The G5 shape, two frets down. Slide without lifting.'),
    shape('C5', [-1, 3, 5, 5, -1, -1], [0, 1, 3, 4, 0, 0], 'The G5 shape, one string over. Mute the low E with the index tip.'),
    shape('C', [-1, 3, 2, 0, 1, 0], [0, 3, 2, 0, 1, 0]),
    shape('D', [-1, -1, 0, 2, 3, 2], [0, 0, 0, 1, 3, 2]),
    shape('Dm', [-1, -1, 0, 2, 3, 1], [0, 0, 0, 2, 3, 1]),
    shape('D7', [-1, -1, 0, 2, 1, 2], [0, 0, 0, 2, 1, 3]),
    shape('E', [0, 2, 2, 1, 0, 0], [0, 2, 3, 1, 0, 0]),
    shape('Em', [0, 2, 2, 0, 0, 0], [0, 2, 3, 0, 0, 0]),
    shape('E7', [0, 2, 0, 1, 0, 0], [0, 2, 0, 1, 0, 0]),
    shape('F', [1, 3, 3, 2, 1, 1], [1, 3, 4, 2, 1, 1]),
    shape('G7', [3, 2, 0, 0, 0, 1], [3, 2, 0, 0, 0, 1]),
    shape('A', [-1, 0, 2, 2, 2, 0], [0, 0, 1, 2, 3, 0]),
    shape('Am', [-1, 0, 2, 2, 1, 0], [0, 0, 2, 3, 1, 0]),
    shape('A7', [-1, 0, 2, 0, 2, 0], [0, 0, 2, 0, 3, 0]),
    shape('Bm', [-1, 2, 4, 4, 3, 2], [0, 1, 3, 4, 2, 1]),
    shape('B7', [-1, 2, 1, 2, 0, 2], [0, 2, 1, 3, 0, 4]),
    shape('Ab5', [4, 6, 6, -1, -1, -1], [1, 3, 4, 0, 0, 0], 'The G5 shape, one fret up.'),
  ].map((c) => [c.name, c]),
);

export function chordNotes(name: string): FrettedNote[] {
  const chord = CHORDS[name];
  if (!chord) throw new Error(`Unknown chord: ${name}`);
  return chord.frets.flatMap((f, s) => (f < 0 ? [] : [{ s: s as StringIndex, f }]));
}

/** First fret drawn in a diagram: 1 when the shape fits the first four frets. */
export function baseFret(chord: ChordShape): number {
  const played = chord.frets.filter((f) => f > 0);
  return Math.max(...played) <= 4 ? 1 : Math.min(...played);
}

/** Adds a chord from a song file. Two songs cannot give one name to different shapes. */
export function addChord(chord: ChordShape): void {
  const known = CHORDS[chord.name];
  if (known && known.frets.join() !== chord.frets.join()) throw new Error(`chord "${chord.name}" already exists with another shape; pick a different name`);
  CHORDS[chord.name] ??= chord;
}
