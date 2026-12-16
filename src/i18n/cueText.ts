import type { Cue } from '@/music/cues';
import { STRING_NAMES } from '@/music/theory';
import type { Text } from './en';

/** Cues carry a chord name or a fret number. Only the open string needs a word. */
export const cueLabel = (t: Text, label: string) => (label === '0' ? t.openString : label);
export const cueStrings = (t: Text, cue: Cue) => (cue.chord ? '' : t.strings(cue.notes.map((n) => STRING_NAMES[n.s])));
