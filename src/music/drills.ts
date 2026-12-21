import type { Localized } from '@/i18n/language';
import { pulseBar, strumBar } from './build';
import { chordNotes } from './chords';
import { speedPercent } from './speeds';
import { FULL_ARRANGEMENT, type BarSpec, type Piece, type StringIndex, type Trouble } from './types';

interface DrillSpec {
  id: string;
  title: Localized;
  summary: Localized;
  bpm: number;
  view: Piece['view'];
  bars: BarSpec[];
  trouble: Trouble;
}

const EXERCISE: Localized = { en: 'Exercise', it: 'Esercizio' };

function drill(d: DrillSpec): Piece {
  return {
    id: d.id, kind: 'drill', title: d.title, artist: '', summary: d.summary, bpm: d.bpm, beatsPerBar: 4, capo: 0,
    view: d.view, level: 'Beginner', colors: ['#4FD1A5', '#12382C'],
    arrangements: [{ id: FULL_ARRANGEMENT, label: EXERCISE }],
    sections: [{ id: 'main', name: EXERCISE, bars: { [FULL_ARRANGEMENT]: d.bars } }],
    steps: [{ id: 'main', kind: 'loop', title: d.title, subtitle: d.summary, arrangement: FULL_ARRANGEMENT, sections: [], startTempo: speedPercent('slow'), targetTempo: speedPercent('full') }],
    troubles: [d.trouble],
  };
}

const DOWN = 'D...D...D...D...';
const EIGHTHS = 'D.U.D.U.D.U.D.U.';
const FULL = 'D.D.D.DU.UDUD.DU';
const open = (s: StringIndex) => pulseBar(['E', 'A', 'D', 'G', 'B', 'E'][s], [{ s, f: 0 }], 1);
const onString = (s: StringIndex, frets: number[]): BarSpec => ({ chords: [], events: frets.map((f, i) => ({ at: i, dur: 1, notes: [{ s, f }] })) });

const mutedG = {
  cause: { en: 'a fretting finger lies flat and touches the next string', it: 'un dito della mano sinistra è troppo steso e tocca la corda vicina' },
  fix: { en: 'press with the fingertip and keep the knuckles bent', it: 'premi con la punta del dito e tieni le nocche piegate' },
  string: 3 as StringIndex,
};
const everyTwoBeats: Localized = { en: 'A new chord every two beats', it: 'Un accordo nuovo ogni due battiti' };

export const DRILLS: Piece[] = [
  drill({
    id: 'open-strings', bpm: 80, view: 'tab', bars: [open(0), open(1), open(2), open(3)],
    title: { en: 'Open strings', it: 'Corde a vuoto' },
    summary: { en: 'One string per bar, one stroke per beat', it: 'Una corda per battuta, un colpo per battito' },
    trouble: {
      bar: 2, string: 2,
      label: { en: 'the move from A to D', it: 'il passaggio da A a D' },
      cause: { en: 'the picking hand lifts too far from the strings', it: 'la mano destra si allontana troppo dalle corde' },
      fix: { en: 'rest the forearm on the body and move from the wrist', it: 'appoggia l’avambraccio sulla cassa e muovi il polso' },
    },
  }),
  drill({
    id: 'first-shapes', bpm: 80, view: 'chords', bars: [['Em7'], ['Em7'], ['G'], ['G']].map((c) => strumBar(DOWN, c)),
    title: { en: 'Em7 and G', it: 'Em7 e G' },
    summary: { en: 'Two bars for each chord', it: 'Due battute per ogni accordo' },
    trouble: { bar: 2, label: { en: 'the first strum of G', it: 'la prima pennata di G' }, chord: 'G', ...mutedG },
  }),
  drill({
    id: 'change-em7-g', bpm: 80, view: 'chords', bars: [strumBar(DOWN, ['Em7', 'G']), strumBar(DOWN, ['Em7', 'G'])],
    title: { en: 'Em7 to G without stopping', it: 'Da Em7 a G senza fermarsi' },
    summary: everyTwoBeats,
    trouble: { bar: 0, label: { en: 'the change from Em7 to G', it: 'il cambio da Em7 a G' }, chord: 'G', ...mutedG },
  }),
  drill({
    id: 'change-d-a', bpm: 80, view: 'chords', bars: [strumBar(DOWN, ['Dsus4', 'A7sus4']), strumBar(DOWN, ['Dsus4', 'A7sus4'])],
    title: { en: 'Dsus4 to A7sus4', it: 'Da Dsus4 a A7sus4' },
    summary: everyTwoBeats,
    trouble: { bar: 0, label: { en: 'the change to A7sus4', it: 'il cambio verso A7sus4' }, chord: 'A7sus4', ...mutedG },
  }),
  drill({
    id: 'down-up', bpm: 80, view: 'chords', bars: [strumBar(EIGHTHS, ['Em7']), strumBar(EIGHTHS, ['Em7'])],
    title: { en: 'Down and up', it: 'Giù e su' },
    summary: { en: 'Even eighth notes on Em7', it: 'Ottavi regolari su Em7' },
    trouble: {
      bar: 0, string: 4, chord: 'Em7',
      label: { en: 'the upstrokes', it: 'la pennata in su' },
      cause: { en: 'the wrist stops after each downstroke', it: 'il polso si ferma dopo ogni pennata in giù' },
      fix: { en: 'keep the hand swinging even when it does not touch the strings', it: 'continua a far oscillare la mano anche quando non tocca le corde' },
    },
  }),
  drill({
    id: 'full-strum', bpm: 87, view: 'chords', bars: [strumBar(FULL, ['Em7']), strumBar(FULL, ['Em7'])],
    title: { en: 'Sixteenth strumming', it: 'Ritmica in sedicesimi' },
    summary: { en: 'The full Wonderwall pattern on one chord', it: 'La ritmica completa di Wonderwall su un solo accordo' },
    trouble: {
      bar: 0, string: 4, chord: 'Em7',
      label: { en: 'the skipped downstroke on beat 3', it: 'la pennata in giù saltata sul battito 3' },
      cause: { en: 'the hand stops where the pattern has a gap', it: 'la mano si ferma dove la ritmica ha un vuoto' },
      fix: { en: 'keep the same down and up motion and miss the strings on purpose', it: 'mantieni lo stesso movimento giù e su e manca le corde di proposito' },
    },
  }),
  drill({
    id: 'frets-0-3-5', bpm: 90, view: 'tab', bars: [onString(3, [0, 3, 5, 3]), onString(3, [0, 3, 5, 0])],
    title: { en: 'Frets 0, 3 and 5', it: 'Tasti 0, 3 e 5' },
    summary: { en: 'Index on 3, ring finger on 5', it: 'Indice al 3, anulare al 5' },
    trouble: {
      bar: 0, string: 3,
      label: { en: 'fret 5', it: 'il tasto 5' },
      cause: { en: 'the finger lands in the middle of the fret', it: 'il dito cade a metà del tasto' },
      fix: { en: 'press right behind the metal fret', it: 'premi subito dietro la barretta di metallo' },
    },
  }),
  drill({
    id: 'power-slide', bpm: 90, view: 'tab', bars: ['G5', 'F5', 'C5', 'Ab5'].map((c) => pulseBar(c, chordNotes(c), 1)),
    title: { en: 'Power chord moves', it: 'Spostare i power chord' },
    summary: { en: 'G5 to F5, then C5 to Ab5', it: 'Da G5 a F5, poi da C5 a Ab5' },
    trouble: {
      bar: 2, string: 1, chord: 'C5',
      label: { en: 'the move from F5 to C5', it: 'il passaggio da F5 a C5' },
      cause: { en: 'the shape opens up while it changes string', it: 'la forma si apre mentre cambia corda' },
      fix: { en: 'lift the whole hand a few millimetres and keep the fingers locked', it: 'alza tutta la mano di pochi millimetri e tieni le dita ferme nella forma' },
    },
  }),
];
