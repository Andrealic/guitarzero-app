import type { FrettedNote } from './types';

export const OPEN_STRINGS = [40, 45, 50, 55, 59, 64] as const;
export const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'E'] as const;
const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export const midiToFreq = (midi: number, a4 = 440) => a4 * 2 ** ((midi - 69) / 12);
export const freqToMidi = (freq: number, a4 = 440) => 69 + 12 * Math.log2(freq / a4);
export const noteName = (midi: number) => NOTE_NAMES[((midi % 12) + 12) % 12];
export const noteOctave = (midi: number) => Math.floor(midi / 12) - 1;
export const fretToMidi = (n: FrettedNote, capo = 0) => OPEN_STRINGS[n.s] + n.f + capo;
export const centsBetween = (freq: number, target: number) => 1200 * Math.log2(freq / target);

export interface Tuning {
  id: string;
  name: string;
  midis: number[];
}

export const TUNINGS: Tuning[] = [
  { id: 'standard', name: 'Standard', midis: [40, 45, 50, 55, 59, 64] },
  { id: 'half-down', name: 'Half step down', midis: [39, 44, 49, 54, 58, 63] },
  { id: 'drop-d', name: 'Drop D', midis: [38, 45, 50, 55, 59, 64] },
];

/** Index of the tuning string closest in pitch to the given frequency. */
export function nearestString(freq: number, tuning: Tuning): number {
  let best = 0;
  let bestDistance = Infinity;
  tuning.midis.forEach((midi, i) => {
    const distance = Math.abs(centsBetween(freq, midiToFreq(midi)));
    if (distance < bestDistance) {
      best = i;
      bestDistance = distance;
    }
  });
  return best;
}
