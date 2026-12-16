import type { ReactNode } from 'react';
import { chordNotes } from '@/music/chords';
import { fretToMidi } from '@/music/theory';
import { ChordDiagram } from './ChordDiagram';
import { Stars } from './kit';

export type SymbolGroup = 'Chord diagram' | 'Strumming' | 'Tablature' | 'Neck' | 'On the screen' | 'Chord names';

export interface SymbolInfo {
  id: string;
  group: SymbolGroup;
  name: string;
  text: string;
  drawing: ReactNode;
  /** Notes for the "Hear it" button, and the pause between them in seconds. */
  sound?: { midis: number[]; gap?: number } | 'count';
}

const EM = chordNotes('Em').map((n) => fretToMidi(n));
const Box = ({ children, w = 120, h = 70 }: { children: ReactNode; w?: number; h?: number }) => <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">{children}</svg>;
const Wires = ({ n = 6, gap = 11, top = 8 }: { n?: number; gap?: number; top?: number }) => Array.from({ length: n }, (_, i) => <line key={i} x1={18} x2={116} y1={top + i * gap} y2={top + i * gap} stroke="var(--line)" strokeWidth={1.2} />);
const Label = ({ x, y, children, color = 'var(--text)', size = 12 }: { x: number; y: number; children: ReactNode; color?: string; size?: number }) => <text x={x} y={y} fontSize={size} fontWeight={800} fill={color} textAnchor="middle">{children}</text>;
const Dot = ({ x, y, n }: { x: number; y: number; n: number }) => <><circle cx={x} cy={y} r={11} fill="var(--blue)" /><Label x={x} y={y + 4.5} color="var(--bg)" size={13}>{n}</Label></>;
const Pill = ({ x, y, w, n, on }: { x: number; y: number; w: number; n: number; on?: boolean }) => <><rect x={x} y={y - 8} width={w} height={16} rx={8} fill={on ? 'var(--accent)' : '#5a3424'} stroke="var(--accent)" /><Label x={x + 9} y={y + 4} size={11} color={on ? 'var(--ink)' : 'var(--text)'}>{n}</Label></>;
const Arrow = ({ x, up, on }: { x: number; up?: boolean; on?: boolean }) => <path transform={`translate(${x} 18)`} d={up ? 'M9 30V12M2 13L9 2l7 11z' : 'M9 2v18M2 19l7 11 7-11z'} stroke={on ? 'var(--accent)' : 'var(--text-3)'} fill={on ? 'var(--accent)' : 'var(--text-3)'} strokeWidth={3.4} strokeLinejoin="round" />;
const Letters = ({ children, mark }: { children: string; mark: string }) => <Box><text x={60} y={48} fontSize={38} textAnchor="middle" fill="var(--text)" style={{ fontFamily: 'var(--serif)', fontWeight: 600 }}>{children}<tspan fill="var(--accent)">{mark}</tspan></text></Box>;

/** Every sign used in the app, in plain words. The legend and the Guide page both read this list. */
export const SYMBOLS: SymbolInfo[] = [
  { id: 'diagram', group: 'Chord diagram', name: 'The grid', drawing: <ChordDiagram name="Em" width={96} />, sound: { midis: EM },
    text: 'The neck standing upright. Vertical lines are the strings, with the thick low E on the left. Horizontal lines are the frets. The thick bar on top is the nut, or your capo.' },
  { id: 'finger', group: 'Chord diagram', name: 'Blue dot with a number', drawing: <Box><line x1={60} x2={60} y1={4} y2={66} stroke="var(--text-2)" strokeWidth={1.6} /><line x1={30} x2={90} y1={10} y2={10} stroke="var(--line)" /><line x1={30} x2={90} y1={60} y2={60} stroke="var(--line)" /><Dot x={60} y={35} n={2} /></Box>,
    text: 'Press here. The number is the finger of your left hand: 1 index, 2 middle, 3 ring, 4 little finger.' },
  { id: 'open', group: 'Chord diagram', name: 'Empty circle', drawing: <Box><circle cx={60} cy={20} r={9} fill="none" stroke="var(--text-2)" strokeWidth={3} /><line x1={60} x2={60} y1={38} y2={68} stroke="var(--text-2)" strokeWidth={1.6} /></Box>, sound: { midis: [55] },
    text: 'Open string. Play it without pressing any fret.' },
  { id: 'skip', group: 'Chord diagram', name: 'Cross', drawing: <Box><path d="M51 11l18 18M69 11l-18 18" stroke="var(--text-4)" strokeWidth={3.4} strokeLinecap="round" /><line x1={60} x2={60} y1={38} y2={68} stroke="var(--text-2)" strokeWidth={1.6} /></Box>,
    text: 'Do not play this string. Start the strum after it, or mute it with a fingertip.' },
  { id: 'base', group: 'Chord diagram', name: 'Number beside the grid', drawing: <Box><Label x={26} y={30} color="var(--text-3)" size={15}>3</Label>{[0, 1, 2].map((i) => <line key={i} x1={40} x2={96} y1={12 + i * 24} y2={12 + i * 24} stroke="var(--line)" />)}{[0, 1, 2, 3].map((i) => <line key={i} x1={40 + i * 18.6} x2={40 + i * 18.6} y1={12} y2={60} stroke="var(--text-2)" />)}</Box>,
    text: 'The chord sits higher up the neck. The number is the fret of the first row.' },

  { id: 'down', group: 'Strumming', name: 'Arrow down', drawing: <Box><Arrow x={51} on /></Box>, sound: { midis: EM, gap: 0.035 },
    text: 'Strum down, from the thick strings to the thin ones.' },
  { id: 'up', group: 'Strumming', name: 'Arrow up', drawing: <Box><Arrow x={51} up on /></Box>, sound: { midis: EM.slice(-4).reverse(), gap: 0.035 },
    text: 'Strum up, from the thin strings. Three or four strings are enough.' },
  { id: 'gap', group: 'Strumming', name: 'Empty space between arrows', drawing: <Box><Arrow x={8} /><Arrow x={34} up /><rect x={58} y={18} width={22} height={32} rx={6} fill="none" stroke="var(--accent)" strokeDasharray="4 3" /><Arrow x={88} up /></Box>,
    text: 'Keep the hand moving, but miss the strings. This is what keeps you in time.' },

  { id: 'tab', group: 'Tablature', name: 'Six lines', drawing: <Box w={120} h={74}><Wires /><Label x={10} y={12} size={10}>e</Label><Label x={10} y={67} size={10}>E</Label></Box>,
    text: 'One line for each string. The thin high e is on top, the thick low E at the bottom: upside down from the neck picture.' },
  { id: 'fret', group: 'Tablature', name: 'Number in a bar', drawing: <Box w={120} h={74}><Wires /><Pill x={20} y={41} w={30} n={3} on /><Pill x={54} y={41} w={56} n={5} /></Box>, sound: { midis: [58, 60], gap: 0.45 },
    text: 'The fret to press on that string. The longer the bar, the longer the note rings.' },
  { id: 'zero', group: 'Tablature', name: 'Zero', drawing: <Box w={120} h={74}><Wires /><Pill x={38} y={41} w={44} n={0} /></Box>, sound: { midis: [55] },
    text: 'Open string: play it without pressing.' },
  { id: 'stack', group: 'Tablature', name: 'Numbers in a column', drawing: <Box w={120} h={74}><Wires /><Pill x={42} y={30} w={36} n={5} /><Pill x={42} y={48} w={36} n={5} /></Box>, sound: { midis: [55, 60], gap: 0 },
    text: 'Play these strings together, in one stroke.' },

  { id: 'neck', group: 'Neck', name: 'The neck picture', drawing: <Box><rect x={22} y={6} width={96} height={56} fill="var(--wood)" /><rect x={20} y={6} width={4} height={56} fill="var(--nut)" />{[54, 86, 117].map((x) => <rect key={x} x={x} y={6} width={2} height={56} fill="var(--fret)" />)}{[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={22} x2={118} y1={11 + i * 9} y2={11 + i * 9} stroke="var(--string)" strokeWidth={2.4 - i * 0.35} />)}<Label x={10} y={15} size={11}>E</Label><Label x={10} y={60} size={11}>E</Label></Box>,
    text: 'The guitar as you see it when you look down at your hand. The thick low E is on top, the nut or capo on the left.' },
  { id: 'ring', group: 'Neck', name: 'Orange ring', drawing: <Box><line x1={40} x2={116} y1={35} y2={35} stroke="var(--string)" strokeWidth={2.4} /><rect x={38} y={8} width={5} height={54} fill="var(--nut)" /><circle cx={22} cy={35} r={7} fill="none" stroke="var(--accent-soft)" strokeWidth={3} /></Box>,
    text: 'Open string to play now. The numbered blue dots work as in the chord diagram.' },
  { id: 'red', group: 'Neck', name: 'Red string', drawing: <Box><line x1={6} x2={114} y1={20} y2={20} stroke="var(--string)" strokeWidth={2.4} /><line x1={6} x2={114} y1={48} y2={48} stroke="var(--red)" strokeWidth={2.4} /></Box>,
    text: 'The coach points at this string after a lap that needs work. For now its advice is a demo.' },

  { id: 'playhead', group: 'On the screen', name: 'White line', drawing: <Box><rect x={4} y={10} width={112} height={50} rx={8} fill="#24150e" /><Label x={84} y={40} size={17}>G</Label><line x1={48} x2={48} y1={6} y2={64} stroke="var(--text)" strokeWidth={2.4} /></Box>,
    text: 'Now. Play each sign when it reaches this line. You can drag the score to move along the song.' },
  { id: 'count', group: 'On the screen', name: 'Number in a circle', drawing: <Box><circle cx={60} cy={35} r={27} fill="var(--bg)" stroke="var(--accent)" strokeWidth={3} /><Label x={60} y={44} size={26}>2</Label></Box>, sound: 'count',
    text: 'Get ready. The score waits while you hear wooden taps, different from the metronome. Start when they end.' },
  { id: 'loop', group: 'On the screen', name: 'Orange edges', drawing: <Box><rect x={26} y={10} width={68} height={50} fill="#24150e" /><rect x={24} y={10} width={4} height={50} fill="var(--accent)" /><rect x={92} y={10} width={4} height={50} fill="var(--accent)" /><Label x={60} y={40} size={13} color="var(--text-3)">1 – 4</Label></Box>,
    text: 'Start and end of the loop. Small numbers count the bars.' },
  { id: 'beats', group: 'On the screen', name: 'Row of dots', drawing: <Box>{[0, 1, 2, 3].map((i) => <circle key={i} cx={27 + i * 22} cy={35} r={8} fill={i < 3 ? 'var(--accent)' : 'var(--raised-line)'} />)}</Box>,
    text: 'The beats of the bar. Here you are on the third of four.' },
  { id: 'hit', group: 'On the screen', name: 'Green card', drawing: <Box><rect x={14} y={8} width={92} height={54} rx={10} fill="var(--mint-bg)" stroke="var(--mint)" strokeWidth={2} /><Label x={60} y={28} size={9} color="var(--text-3)">GOT IT</Label><Label x={60} y={51} size={20} color="var(--accent-soft)">Em7</Label></Box>,
    text: 'The microphone recognised the chord or the note. A green check on a string means its note was heard.' },
  { id: 'stars', group: 'On the screen', name: 'Stars', drawing: <Stars n={2} size={28} />,
    text: 'Three stars for a clean lap at the speed the step asks for. One less for each speed below it.' },

  { id: 'minor', group: 'Chord names', name: 'm', drawing: <Letters mark="m">E</Letters>, sound: { midis: EM }, text: 'Minor. It sounds darker than the plain letter, which is major.' },
  { id: 'seven', group: 'Chord names', name: '7', drawing: <Letters mark="7">Em</Letters>, sound: { midis: chordNotes('Em7').map((n) => fretToMidi(n)) }, text: 'One more note, the seventh. The chord sounds softer and less finished.' },
  { id: 'sus', group: 'Chord names', name: 'sus4', drawing: <Letters mark="sus4">D</Letters>, sound: { midis: chordNotes('Dsus4').map((n) => fretToMidi(n)) }, text: 'Suspended. Neither major nor minor: it sounds as if it wants to move on.' },
  { id: 'add', group: 'Chord names', name: 'add9', drawing: <Letters mark="add9">C</Letters>, sound: { midis: chordNotes('Cadd9').map((n) => fretToMidi(n)) }, text: 'The plain chord with one note added on top.' },
  { id: 'five', group: 'Chord names', name: '5', drawing: <Letters mark="5">G</Letters>, sound: { midis: chordNotes('G5').map((n) => fretToMidi(n)) }, text: 'Power chord. Only two different notes, on two or three strings.' },
];

/** What the practice screen needs: tablature for riffs, strumming for chord songs. */
export const groupsFor = (view: 'tab' | 'chords'): SymbolGroup[] => view === 'tab'
  ? ['Tablature', 'Neck', 'On the screen', 'Chord diagram', 'Chord names']
  : ['Strumming', 'Chord diagram', 'Neck', 'On the screen', 'Chord names'];
export const ALL_GROUPS: SymbolGroup[] = ['Chord diagram', 'Chord names', 'Strumming', 'Tablature', 'Neck', 'On the screen'];
