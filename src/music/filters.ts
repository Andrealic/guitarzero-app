import { CHORDS } from './chords';
import { GENRES, type Genre, type Level, type Piece } from './types';

/** What the Songs screen can narrow the list by. `null` means any. */
export interface SongFilter {
  genre: Genre | null;
  level: Level | null;
  /** First year of a decade: 1990 for the nineties. */
  decade: number | null;
  /** Only songs that need no barre chord. */
  noBarre: boolean;
}

export const NO_FILTER: SongFilter = { genre: null, level: null, decade: null, noBarre: false };

export const decadeOf = (year: number): number => Math.floor(year / 10) * 10;

/** A chord is a barre when the index lies across two strings or more. */
export const isBarre = (chord: string): boolean => (CHORDS[chord]?.fingers.filter((f) => f === 1).length ?? 0) >= 2;

export function usesBarre(piece: Piece): boolean {
  return piece.sections.some((s) => Object.values(s.bars).some((bars) => bars.some((b) => b.chords.some((c) => isBarre(c.chord)))));
}

export function matches(piece: Piece, f: SongFilter): boolean {
  return (f.genre === null || piece.genre === f.genre)
    && (f.level === null || piece.level === f.level)
    && (f.decade === null || (piece.year !== undefined && decadeOf(piece.year) === f.decade))
    && (!f.noBarre || !usesBarre(piece));
}

/** Letters only as a plain keyboard types them: no case, accents or apostrophes, straight or curly. */
const plain = (text: string): string => text.normalize('NFD').replace(/[\p{M}'’‘`´]/gu, '').toLowerCase();

/** Whether every word of the search is somewhere in the text, in any order. */
export function found(query: string, text: string): boolean {
  const inside = plain(text);
  return plain(query).split(/\s+/).every((word) => inside.includes(word));
}

export const isFiltered = (f: SongFilter): boolean => f.genre !== null || f.level !== null || f.decade !== null || f.noBarre;

/** The choices worth offering: only values that at least one song has. */
export function filterChoices(songs: Piece[]): { genres: Genre[]; levels: Level[]; decades: number[] } {
  const levels: Level[] = ['Beginner', 'Easy', 'Intermediate'];
  return {
    genres: GENRES.filter((g) => songs.some((s) => s.genre === g)),
    levels: levels.filter((l) => songs.some((s) => s.level === l)),
    decades: [...new Set(songs.flatMap((s) => (s.year === undefined ? [] : [decadeOf(s.year)])))].sort((a, b) => a - b),
  };
}
