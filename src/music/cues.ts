import { STRING_NAMES } from './theory';
import type { FrettedNote, Piece, Timeline, Trouble } from './types';

/** What the hand has to do from a given beat: a chord, or a single position. */
export interface Cue {
  beat: number;
  label: string;
  detail: string;
  chord?: string;
  notes: FrettedNote[];
}

/** One cue per change. Repeated chords are merged; riff notes stay separate. */
export function buildCues(t: Timeline): Cue[] {
  const cues: Cue[] = [];
  for (const bar of t.bars) {
    if (bar.chords.length) {
      for (const span of bar.chords) {
        if (cues[cues.length - 1]?.chord === span.chord) continue;
        const beat = bar.startBeat + span.at;
        // Upstrokes skip the low strings, so collect every note of the span.
        const notes = new Map<number, FrettedNote>();
        for (const e of t.events) if (e.beat >= beat - 1e-6 && e.beat < beat + span.dur - 1e-6) e.notes.forEach((n) => notes.set(n.s, n));
        cues.push({ beat, label: span.chord, detail: '', chord: span.chord, notes: [...notes.values()].sort((a, b) => a.s - b.s) });
      }
    } else {
      for (const e of t.events.filter((x) => x.bar === bar.index)) {
        const fret = e.notes[0].f;
        const strings = e.notes.map((n) => STRING_NAMES[n.s]).join(' + ');
        cues.push({ beat: e.beat, label: fret === 0 ? 'Open' : String(fret), detail: `${strings} string${e.notes.length > 1 ? 's' : ''}`, notes: e.notes });
      }
    }
  }
  return cues;
}

export function cueIndexAt(cues: Cue[], beat: number): number {
  let index = 0;
  for (let i = 0; i < cues.length && cues[i].beat <= beat + 1e-6; i++) index = i;
  return index;
}

/** The known hard spot inside a bar range, or the first one of the piece. */
export function troubleIn(piece: Piece, startBar: number, endBar: number): Trouble {
  return piece.troubles.find((t) => t.bar >= startBar && t.bar <= endBar) ?? piece.troubles[0];
}
