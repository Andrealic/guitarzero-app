import { DEFAULT_LANGUAGE } from '@/i18n/language';
import { DRILLS } from './drills';
import { parseSong } from './parseSong';
import type { Level, Piece } from './types';

/** Every JSON file in the songs folder becomes a song. No registration needed. */
const files = import.meta.glob<unknown>('/songs/*.json', { eager: true, import: 'default' });

export const SONGS: Piece[] = [];
/** Files that could not be read. The Songs screen shows them instead of crashing. */
export const SONG_ERRORS: string[] = [];

for (const [path, content] of Object.entries(files)) {
  const file = path.replace(/^\//, '');
  try {
    const song = parseSong(content, file);
    if (SONGS.some((s) => s.id === song.id)) throw new Error(`${file}, id: another song already uses "${song.id}"`);
    SONGS.push(song);
  } catch (e) {
    SONG_ERRORS.push(e instanceof Error ? e.message : String(e));
  }
}
const LEVEL_ORDER: Level[] = ['Beginner', 'Easy', 'Intermediate'];
SONGS.sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level) || a.title[DEFAULT_LANGUAGE].localeCompare(b.title[DEFAULT_LANGUAGE]));

export { DRILLS };
export const findPiece = (id: string | null | undefined): Piece | undefined => [...SONGS, ...DRILLS].find((p) => p.id === id);

/** First song to offer: the easiest one for absolute beginners, a chord song for everyone else. */
export const suggestedSong = (level: number): Piece | undefined => (level >= 1 ? SONGS.find((s) => s.view === 'chords') : undefined) ?? SONGS[0];
