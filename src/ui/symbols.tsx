import type { ReactNode } from 'react';
import { useText, type Text } from '@/i18n';
import { chordNotes } from '@/music/chords';
import { fretToMidi } from '@/music/theory';
import { ChordDiagram } from './ChordDiagram';
import { Stars } from './kit';

export type SymbolGroup = keyof Text['symbolGroups'];

export interface SymbolInfo {
  /** Name and explanation are in the language files, under `symbols`. */
  id: keyof Text['symbols'];
  group: SymbolGroup;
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

const GotIt = () => <Label x={60} y={28} size={9} color="var(--text-3)">{useText().t.practice.gotIt.toUpperCase()}</Label>;

/** Every sign used in the app. The legend and the Guide page both read this list. */
export const SYMBOLS: SymbolInfo[] = [
  { id: 'diagram', group: 'diagram', drawing: <ChordDiagram name="Em" width={96} />, sound: { midis: EM } },
  { id: 'finger', group: 'diagram', drawing: <Box><line x1={60} x2={60} y1={4} y2={66} stroke="var(--text-2)" strokeWidth={1.6} /><line x1={30} x2={90} y1={10} y2={10} stroke="var(--line)" /><line x1={30} x2={90} y1={60} y2={60} stroke="var(--line)" /><Dot x={60} y={35} n={2} /></Box> },
  { id: 'open', group: 'diagram', drawing: <Box><circle cx={60} cy={20} r={9} fill="none" stroke="var(--text-2)" strokeWidth={3} /><line x1={60} x2={60} y1={38} y2={68} stroke="var(--text-2)" strokeWidth={1.6} /></Box>, sound: { midis: [55] } },
  { id: 'skip', group: 'diagram', drawing: <Box><path d="M51 11l18 18M69 11l-18 18" stroke="var(--text-4)" strokeWidth={3.4} strokeLinecap="round" /><line x1={60} x2={60} y1={38} y2={68} stroke="var(--text-2)" strokeWidth={1.6} /></Box> },
  { id: 'base', group: 'diagram', drawing: <Box><Label x={26} y={30} color="var(--text-3)" size={15}>3</Label>{[0, 1, 2].map((i) => <line key={i} x1={40} x2={96} y1={12 + i * 24} y2={12 + i * 24} stroke="var(--line)" />)}{[0, 1, 2, 3].map((i) => <line key={i} x1={40 + i * 18.6} x2={40 + i * 18.6} y1={12} y2={60} stroke="var(--text-2)" />)}</Box> },

  { id: 'down', group: 'strumming', drawing: <Box><Arrow x={51} on /></Box>, sound: { midis: EM, gap: 0.035 } },
  { id: 'up', group: 'strumming', drawing: <Box><Arrow x={51} up on /></Box>, sound: { midis: EM.slice(-4).reverse(), gap: 0.035 } },
  { id: 'gap', group: 'strumming', drawing: <Box><Arrow x={8} /><Arrow x={34} up /><rect x={58} y={18} width={22} height={32} rx={6} fill="none" stroke="var(--accent)" strokeDasharray="4 3" /><Arrow x={88} up /></Box> },

  { id: 'tab', group: 'tab', drawing: <Box w={120} h={74}><Wires /><Label x={10} y={12} size={10}>e</Label><Label x={10} y={67} size={10}>E</Label></Box> },
  { id: 'fret', group: 'tab', drawing: <Box w={120} h={74}><Wires /><Pill x={20} y={41} w={30} n={3} on /><Pill x={54} y={41} w={56} n={5} /></Box>, sound: { midis: [58, 60], gap: 0.45 } },
  { id: 'zero', group: 'tab', drawing: <Box w={120} h={74}><Wires /><Pill x={38} y={41} w={44} n={0} /></Box>, sound: { midis: [55] } },
  { id: 'stack', group: 'tab', drawing: <Box w={120} h={74}><Wires /><Pill x={42} y={30} w={36} n={5} /><Pill x={42} y={48} w={36} n={5} /></Box>, sound: { midis: [55, 60], gap: 0 } },

  { id: 'neck', group: 'neck', drawing: <Box><rect x={22} y={6} width={96} height={56} fill="var(--wood)" /><rect x={20} y={6} width={4} height={56} fill="var(--nut)" />{[54, 86, 117].map((x) => <rect key={x} x={x} y={6} width={2} height={56} fill="var(--fret)" />)}{[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={22} x2={118} y1={11 + i * 9} y2={11 + i * 9} stroke="var(--string)" strokeWidth={2.4 - i * 0.35} />)}<Label x={10} y={15} size={11}>E</Label><Label x={10} y={60} size={11}>E</Label></Box> },
  { id: 'ring', group: 'neck', drawing: <Box><line x1={40} x2={116} y1={35} y2={35} stroke="var(--string)" strokeWidth={2.4} /><rect x={38} y={8} width={5} height={54} fill="var(--nut)" /><circle cx={22} cy={35} r={7} fill="none" stroke="var(--accent-soft)" strokeWidth={3} /></Box> },
  { id: 'red', group: 'neck', drawing: <Box><line x1={6} x2={114} y1={20} y2={20} stroke="var(--string)" strokeWidth={2.4} /><line x1={6} x2={114} y1={48} y2={48} stroke="var(--red)" strokeWidth={2.4} /></Box> },

  { id: 'playhead', group: 'screen', drawing: <Box><rect x={4} y={10} width={112} height={50} rx={8} fill="#24150e" /><Label x={84} y={40} size={17}>G</Label><line x1={48} x2={48} y1={6} y2={64} stroke="var(--text)" strokeWidth={2.4} /></Box> },
  { id: 'count', group: 'screen', drawing: <Box><circle cx={60} cy={35} r={27} fill="var(--bg)" stroke="var(--accent)" strokeWidth={3} /><Label x={60} y={44} size={26}>2</Label></Box>, sound: 'count' },
  { id: 'loop', group: 'screen', drawing: <Box><rect x={26} y={10} width={68} height={50} fill="#24150e" /><rect x={24} y={10} width={4} height={50} fill="var(--accent)" /><rect x={92} y={10} width={4} height={50} fill="var(--accent)" /><Label x={60} y={40} size={13} color="var(--text-3)">1 – 4</Label></Box> },
  { id: 'beats', group: 'screen', drawing: <Box>{[0, 1, 2, 3].map((i) => <circle key={i} cx={27 + i * 22} cy={35} r={8} fill={i < 3 ? 'var(--accent)' : 'var(--raised-line)'} />)}</Box> },
  { id: 'hit', group: 'screen', drawing: <Box><rect x={14} y={8} width={92} height={54} rx={10} fill="var(--mint-bg)" stroke="var(--mint)" strokeWidth={2} /><GotIt /><Label x={60} y={51} size={20} color="var(--accent-soft)">Em7</Label></Box> },
  { id: 'stars', group: 'screen', drawing: <Stars n={2} size={28} /> },

  { id: 'minor', group: 'names', drawing: <Letters mark="m">E</Letters>, sound: { midis: EM } },
  { id: 'seven', group: 'names', drawing: <Letters mark="7">Em</Letters>, sound: { midis: chordNotes('Em7').map((n) => fretToMidi(n)) } },
  { id: 'sus', group: 'names', drawing: <Letters mark="sus4">D</Letters>, sound: { midis: chordNotes('Dsus4').map((n) => fretToMidi(n)) } },
  { id: 'add', group: 'names', drawing: <Letters mark="add9">C</Letters>, sound: { midis: chordNotes('Cadd9').map((n) => fretToMidi(n)) } },
  { id: 'five', group: 'names', drawing: <Letters mark="5">G</Letters>, sound: { midis: chordNotes('G5').map((n) => fretToMidi(n)) } },
];

/** What the practice screen needs: tablature for riffs, strumming for chord songs. */
export const groupsFor = (view: 'tab' | 'chords'): SymbolGroup[] => view === 'tab'
  ? ['tab', 'neck', 'screen', 'diagram', 'names']
  : ['strumming', 'diagram', 'neck', 'screen', 'names'];
export const ALL_GROUPS: SymbolGroup[] = ['diagram', 'names', 'strumming', 'tab', 'neck', 'screen'];
