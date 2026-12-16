import { pulseBar, strumBar } from './build';
import { chordNotes } from './chords';
import { speedPercent } from './speeds';
import type { BarSpec, Piece, StringIndex, Trouble } from './types';

interface DrillSpec {
  id: string;
  title: string;
  summary: string;
  bpm: number;
  view: Piece['view'];
  bars: BarSpec[];
  trouble: Trouble;
}

function drill(d: DrillSpec): Piece {
  return {
    id: d.id, kind: 'drill', title: d.title, artist: 'Exercise', summary: d.summary, bpm: d.bpm, beatsPerBar: 4, capo: 0,
    view: d.view, level: 'Beginner', colors: ['#4FD1A5', '#12382C'],
    arrangements: [{ id: 'main', label: 'Exercise' }],
    sections: [{ id: 'main', name: 'Exercise', bars: { main: d.bars } }],
    steps: [{ id: 'main', kind: 'loop', title: d.title, subtitle: d.summary, arrangement: 'main', sections: [], startTempo: speedPercent('slow'), targetTempo: speedPercent('full') }],
    troubles: [d.trouble],
  };
}

const DOWN = 'D...D...D...D...';
const EIGHTHS = 'D.U.D.U.D.U.D.U.';
const FULL = 'D.D.D.DU.UDUD.DU';
const open = (s: StringIndex) => pulseBar(['E', 'A', 'D', 'G', 'B', 'E'][s], [{ s, f: 0 }], 1);
const onString = (s: StringIndex, frets: number[]): BarSpec => ({ chords: [], events: frets.map((f, i) => ({ at: i, dur: 1, notes: [{ s, f }] })) });

const mutedG = {
  cause: 'a fretting finger lies flat and touches the next string',
  fix: 'press with the fingertip and keep the knuckles bent',
  string: 3 as StringIndex,
};

export const DRILLS: Piece[] = [
  drill({ id: 'open-strings', title: 'Open strings', summary: 'One string per bar, one stroke per beat', bpm: 80, view: 'tab', bars: [open(0), open(1), open(2), open(3)],
    trouble: { bar: 2, label: 'the move from A to D', cause: 'the picking hand lifts too far from the strings', fix: 'rest the forearm on the body and move from the wrist', string: 2 } }),
  drill({ id: 'first-shapes', title: 'Em7 and G', summary: 'Two bars for each chord', bpm: 80, view: 'chords', bars: [['Em7'], ['Em7'], ['G'], ['G']].map((c) => strumBar(DOWN, c)),
    trouble: { bar: 2, label: 'the first strum of G', chord: 'G', ...mutedG } }),
  drill({ id: 'change-em7-g', title: 'Em7 to G without stopping', summary: 'A new chord every two beats', bpm: 80, view: 'chords', bars: [strumBar(DOWN, ['Em7', 'G']), strumBar(DOWN, ['Em7', 'G'])],
    trouble: { bar: 0, label: 'the change from Em7 to G', chord: 'G', ...mutedG } }),
  drill({ id: 'change-d-a', title: 'Dsus4 to A7sus4', summary: 'A new chord every two beats', bpm: 80, view: 'chords', bars: [strumBar(DOWN, ['Dsus4', 'A7sus4']), strumBar(DOWN, ['Dsus4', 'A7sus4'])],
    trouble: { bar: 0, label: 'the change to A7sus4', chord: 'A7sus4', ...mutedG } }),
  drill({ id: 'down-up', title: 'Down and up', summary: 'Even eighth notes on Em7', bpm: 80, view: 'chords', bars: [strumBar(EIGHTHS, ['Em7']), strumBar(EIGHTHS, ['Em7'])],
    trouble: { bar: 0, label: 'the upstrokes', cause: 'the wrist stops after each downstroke', fix: 'keep the hand swinging even when it does not touch the strings', string: 4, chord: 'Em7' } }),
  drill({ id: 'full-strum', title: 'Sixteenth strumming', summary: 'The full Wonderwall pattern on one chord', bpm: 87, view: 'chords', bars: [strumBar(FULL, ['Em7']), strumBar(FULL, ['Em7'])],
    trouble: { bar: 0, label: 'the skipped downstroke on beat 3', cause: 'the hand stops where the pattern has a gap', fix: 'keep the same down and up motion and miss the strings on purpose', string: 4, chord: 'Em7' } }),
  drill({ id: 'frets-0-3-5', title: 'Frets 0, 3 and 5', summary: 'Index on 3, ring finger on 5', bpm: 90, view: 'tab', bars: [onString(3, [0, 3, 5, 3]), onString(3, [0, 3, 5, 0])],
    trouble: { bar: 0, label: 'fret 5', cause: 'the finger lands in the middle of the fret', fix: 'press right behind the metal fret', string: 3 } }),
  drill({ id: 'power-slide', title: 'Power chord moves', summary: 'G5 to F5, then C5 to Ab5', bpm: 90, view: 'tab', bars: ['G5', 'F5', 'C5', 'Ab5'].map((c) => pulseBar(c, chordNotes(c), 1)),
    trouble: { bar: 2, label: 'the move from F5 to C5', cause: 'the shape opens up while it changes string', fix: 'lift the whole hand a few millimetres and keep the fingers locked', string: 1, chord: 'C5' } }),
];
