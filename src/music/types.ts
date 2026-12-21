import type { Localized } from '@/i18n/language';

/** String index: 0 = low E (6th string) … 5 = high E (1st string). */
export type StringIndex = 0 | 1 | 2 | 3 | 4 | 5;

/** Frets are always relative to the capo. */
export interface FrettedNote {
  s: StringIndex;
  f: number;
}

export type StrumDirection = 'D' | 'U';

export interface EventSpec {
  /** Beats from the start of the bar. */
  at: number;
  /** Length in beats. */
  dur: number;
  notes: FrettedNote[];
  dir?: StrumDirection;
}

export interface ChordSpan {
  chord: string;
  at: number;
  dur: number;
}

export interface BarSpec {
  chords: ChordSpan[];
  events: EventSpec[];
}

export interface SectionSpec {
  id: string;
  name: Localized;
  /** Bars for each arrangement id. */
  bars: Record<string, BarSpec[]>;
}

export interface Arrangement {
  id: string;
  label: Localized;
}

/** Every piece has one arrangement with this id. Free play always plays it. */
export const FULL_ARRANGEMENT = 'full';

export type StepKind = 'listen' | 'shapes' | 'loop' | 'full';

export interface Step {
  id: string;
  kind: StepKind;
  title: Localized;
  subtitle: Localized;
  arrangement: string;
  /** Section ids covered by the step. Empty means the whole piece. */
  sections: string[];
  /** Percent of the original tempo, always one of SPEEDS. */
  startTempo: number;
  targetTempo: number;
  /** Chord names shown by a 'shapes' step. */
  shapes?: string[];
}

export interface Trouble {
  /** Bar index from the start of the piece. */
  bar: number;
  label: Localized;
  cause: Localized;
  fix: Localized;
  string: StringIndex;
  chord?: string;
}

export type Level = 'Beginner' | 'Easy' | 'Intermediate';

export const GENRES = ['rock', 'indie', 'pop', 'folk'] as const;
export type Genre = (typeof GENRES)[number];

export interface Piece {
  id: string;
  kind: 'song' | 'drill';
  title: Localized;
  artist: string;
  summary: Localized;
  bpm: number;
  beatsPerBar: number;
  capo: number;
  /** Which lane the practice screen shows. */
  view: 'tab' | 'chords';
  level: Level;
  /** Songs only, for the filters of the Songs screen. */
  genre?: Genre;
  /** Year of the recording the arrangement follows. Traditional songs have none. */
  year?: number;
  colors: [string, string];
  arrangements: Arrangement[];
  sections: SectionSpec[];
  steps: Step[];
  /** Spots learners usually struggle with. The demo coach talks about them. */
  troubles: Trouble[];
}

export interface TimelineEvent extends EventSpec {
  /** Beats from the start of the piece. */
  beat: number;
  bar: number;
}

export interface TimelineBar {
  index: number;
  startBeat: number;
  chords: ChordSpan[];
  sectionId: string;
}

export interface Timeline {
  beatsPerBar: number;
  totalBeats: number;
  bars: TimelineBar[];
  events: TimelineEvent[];
  sections: { id: string; name: Localized; startBar: number; endBar: number }[];
}
