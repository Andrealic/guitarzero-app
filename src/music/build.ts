import { chordNotes } from './chords';
import type { BarSpec, ChordSpan, EventSpec, Piece, StrumDirection, Timeline } from './types';

/** Splits a 4-beat bar evenly between the given chords. */
export function spans(chords: string[], beats = 4): ChordSpan[] {
  const dur = beats / chords.length;
  return chords.map((chord, i) => ({ chord, at: i * dur, dur }));
}

/**
 * Builds a strummed bar. The pattern has one character per sixteenth note:
 * D = down, U = up, anything else = keep the hand moving without touching.
 */
export function strumBar(pattern: string, chords: string[], beats = 4): BarSpec {
  const cells = beats * 4;
  if (pattern.length !== cells) throw new Error(`Pattern must have ${cells} cells: "${pattern}"`);
  const chordSpans = spans(chords, beats);
  const hits = [...pattern].flatMap((c, i) => (c === 'D' || c === 'U' ? [{ cell: i, dir: c as StrumDirection }] : []));
  const events: EventSpec[] = hits.map((hit, i) => {
    const at = hit.cell / 4;
    const end = (hits[i + 1]?.cell ?? cells) / 4;
    const span = chordSpans.find((s) => at >= s.at && at < s.at + s.dur)!;
    const notes = chordNotes(span.chord);
    return { at, dur: end - at, dir: hit.dir, notes: hit.dir === 'U' ? notes.slice(-4) : notes };
  });
  return { chords: chordSpans, events };
}

/** Repeats one note or chord at a fixed rate for a whole bar. */
export function pulseBar(chord: string, notes: EventSpec['notes'], every: number, beats = 4): BarSpec {
  const events: EventSpec[] = [];
  for (let at = 0; at < beats; at += every) events.push({ at, dur: every, notes });
  return { chords: spans([chord], beats), events };
}

export function buildTimeline(piece: Piece, arrangement: string): Timeline {
  const timeline: Timeline = { beatsPerBar: piece.beatsPerBar, totalBeats: 0, bars: [], events: [], sections: [] };
  for (const section of piece.sections) {
    const bars = section.bars[arrangement];
    if (!bars) throw new Error(`${piece.id}/${section.id} has no arrangement "${arrangement}"`);
    const startBar = timeline.bars.length;
    for (const bar of bars) {
      const index = timeline.bars.length;
      const startBeat = index * piece.beatsPerBar;
      timeline.bars.push({ index, startBeat, chords: bar.chords, sectionId: section.id });
      for (const e of bar.events) timeline.events.push({ ...e, beat: startBeat + e.at, bar: index });
    }
    timeline.sections.push({ id: section.id, name: section.name, startBar, endBar: timeline.bars.length - 1 });
  }
  timeline.totalBeats = timeline.bars.length * piece.beatsPerBar;
  return timeline;
}

/** Bar range (inclusive) covered by a list of sections. Empty list = whole piece. */
export function barRange(timeline: Timeline, sectionIds: string[]): [number, number] {
  const picked = sectionIds.length ? timeline.sections.filter((s) => sectionIds.includes(s.id)) : timeline.sections;
  return [Math.min(...picked.map((s) => s.startBar)), Math.max(...picked.map((s) => s.endBar))];
}
