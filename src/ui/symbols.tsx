import type { ReactNode } from 'react';
import { Flame } from '@/design/components';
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
const Wires = ({ n = 6, gap = 11, top = 8 }: { n?: number; gap?: number; top?: number }) => Array.from({ length: n }, (_, i) => <line key={i} x1={18} x2={116} y1={top + i * gap} y2={top + i * gap} stroke="var(--color-border-strong)" strokeWidth={1.4} />);
const Label = ({ x, y, children, color = 'var(--color-text-strong)', size = 12 }: { x: number; y: number; children: ReactNode; color?: string; size?: number }) => <text x={x} y={y} fontSize={size} fontWeight={900} fill={color} textAnchor="middle">{children}</text>;
const Dot = ({ x, y, n }: { x: number; y: number; n: number }) => <><circle cx={x} cy={y} r={11} fill="var(--color-finger)" /><Label x={x} y={y + 4.5} color="var(--color-on-fill)" size={13}>{n}</Label></>;
const Pill = ({ x, y, w, n, on }: { x: number; y: number; w: number; n: number; on?: boolean }) => <><rect x={x} y={y - 8} width={w} height={16} rx={8} fill={on ? 'var(--color-brand)' : 'var(--color-brand-tint)'} stroke="var(--color-brand)" strokeWidth={1.6} /><Label x={x + 9} y={y + 4} size={11} color={on ? 'var(--color-on-fill)' : 'var(--color-brand-text)'}>{n}</Label></>;
const Arrow = ({ x, up, on }: { x: number; up?: boolean; on?: boolean }) => <path transform={`translate(${x} 18)`} d={up ? 'M9 30V12M2 13L9 2l7 11z' : 'M9 2v18M2 19l7 11 7-11z'} stroke={on ? 'var(--color-brand)' : 'var(--color-text-muted)'} fill={on ? 'var(--color-brand)' : 'var(--color-text-muted)'} strokeWidth={3.4} strokeLinejoin="round" />;
const Letters = ({ children, mark }: { children: string; mark: string }) => <Box><text x={60} y={48} fontSize={38} textAnchor="middle" fill="var(--color-text-strong)" style={{ fontFamily: 'var(--font-sans)', fontWeight: 900 }}>{children}<tspan fill="var(--color-brand-text)">{mark}</tspan></text></Box>;

const GotIt = () => <Label x={60} y={28} size={9} color="var(--color-success-text)">{useText().t.practice.gotIt.toUpperCase()}</Label>;

/** Every sign used in the app. The legend and the Guide page both read this list. */
export const SYMBOLS: SymbolInfo[] = [
  { id: 'diagram', group: 'diagram', drawing: <ChordDiagram name="Em" width={96} />, sound: { midis: EM } },
  { id: 'finger', group: 'diagram', drawing: <Box><line x1={60} x2={60} y1={4} y2={66} stroke="var(--color-text-muted)" strokeWidth={1.6} /><line x1={30} x2={90} y1={10} y2={10} stroke="var(--color-border-strong)" strokeWidth={1.4} /><line x1={30} x2={90} y1={60} y2={60} stroke="var(--color-border-strong)" strokeWidth={1.4} /><Dot x={60} y={35} n={2} /></Box> },
  { id: 'open', group: 'diagram', drawing: <Box><circle cx={60} cy={20} r={9} fill="none" stroke="var(--color-text)" strokeWidth={3} /><line x1={60} x2={60} y1={38} y2={68} stroke="var(--color-text-muted)" strokeWidth={1.6} /></Box>, sound: { midis: [55] } },
  { id: 'skip', group: 'diagram', drawing: <Box><path d="M51 11l18 18M69 11l-18 18" stroke="var(--color-text-muted)" strokeWidth={3.4} strokeLinecap="round" /><line x1={60} x2={60} y1={38} y2={68} stroke="var(--color-text-muted)" strokeWidth={1.6} /></Box> },
  { id: 'base', group: 'diagram', drawing: <Box><Label x={26} y={30} color="var(--color-text-muted)" size={15}>3</Label>{[0, 1, 2].map((i) => <line key={i} x1={40} x2={96} y1={12 + i * 24} y2={12 + i * 24} stroke="var(--color-border-strong)" strokeWidth={1.4} />)}{[0, 1, 2, 3].map((i) => <line key={i} x1={40 + i * 18.6} x2={40 + i * 18.6} y1={12} y2={60} stroke="var(--color-text-muted)" />)}</Box> },

  { id: 'down', group: 'strumming', drawing: <Box><Arrow x={51} on /></Box>, sound: { midis: EM, gap: 0.035 } },
  { id: 'up', group: 'strumming', drawing: <Box><Arrow x={51} up on /></Box>, sound: { midis: EM.slice(-4).reverse(), gap: 0.035 } },
  { id: 'gap', group: 'strumming', drawing: <Box><Arrow x={8} /><Arrow x={34} up /><rect x={58} y={18} width={22} height={32} rx={6} fill="none" stroke="var(--color-brand)" strokeWidth={1.6} strokeDasharray="4 3" /><Arrow x={88} up /></Box> },

  { id: 'tab', group: 'tab', drawing: <Box w={120} h={74}><Wires /><Label x={10} y={12} size={10}>e</Label><Label x={10} y={67} size={10}>E</Label></Box> },
  { id: 'fret', group: 'tab', drawing: <Box w={120} h={74}><Wires /><Pill x={20} y={41} w={30} n={3} on /><Pill x={54} y={41} w={56} n={5} /></Box>, sound: { midis: [58, 60], gap: 0.45 } },
  { id: 'zero', group: 'tab', drawing: <Box w={120} h={74}><Wires /><Pill x={38} y={41} w={44} n={0} /></Box>, sound: { midis: [55] } },
  { id: 'stack', group: 'tab', drawing: <Box w={120} h={74}><Wires /><Pill x={42} y={30} w={36} n={5} /><Pill x={42} y={48} w={36} n={5} /></Box>, sound: { midis: [55, 60], gap: 0 } },

  { id: 'neck', group: 'neck', drawing: <Box><rect x={22} y={6} width={96} height={56} fill="var(--color-wood)" /><rect x={20} y={6} width={4} height={56} fill="var(--color-nut)" />{[54, 86, 117].map((x) => <rect key={x} x={x} y={6} width={2} height={56} fill="var(--color-fret)" />)}{[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={22} x2={118} y1={11 + i * 9} y2={11 + i * 9} stroke="var(--color-string)" strokeWidth={2.4 - i * 0.35} />)}<Label x={10} y={15} size={11}>E</Label><Label x={10} y={60} size={11}>E</Label></Box> },
  { id: 'ring', group: 'neck', drawing: <Box><rect x={40} y={8} width={78} height={54} fill="var(--color-wood)" /><line x1={40} x2={118} y1={35} y2={35} stroke="var(--color-string)" strokeWidth={2.4} /><rect x={38} y={8} width={5} height={54} fill="var(--color-nut)" /><circle cx={22} cy={35} r={7} fill="none" stroke="var(--color-brand-text)" strokeWidth={3} /></Box> },
  { id: 'red', group: 'neck', drawing: <Box><rect x={4} y={6} width={112} height={58} rx={4} fill="var(--color-wood)" /><line x1={4} x2={116} y1={20} y2={20} stroke="var(--color-string)" strokeWidth={2.4} /><line x1={4} x2={116} y1={48} y2={48} stroke="var(--color-danger)" strokeWidth={3} /></Box> },

  { id: 'playhead', group: 'screen', drawing: <Box><rect x={4} y={10} width={112} height={50} rx={8} fill="var(--color-surface-sunken)" stroke="var(--color-border)" strokeWidth={2} /><Label x={84} y={40} size={17}>G</Label><line x1={48} x2={48} y1={6} y2={64} stroke="var(--color-text-strong)" strokeWidth={3} strokeLinecap="round" /></Box> },
  { id: 'count', group: 'screen', drawing: <Box><circle cx={60} cy={35} r={27} fill="var(--color-surface-raised)" stroke="var(--color-brand)" strokeWidth={3.5} /><Label x={60} y={44} size={26}>2</Label></Box>, sound: 'count' },
  { id: 'loop', group: 'screen', drawing: <Box><rect x={26} y={10} width={68} height={50} fill="var(--color-brand-tint)" /><rect x={24} y={10} width={4} height={50} fill="var(--color-brand)" /><rect x={92} y={10} width={4} height={50} fill="var(--color-brand)" /><Label x={60} y={40} size={13} color="var(--color-brand-text)">1 – 4</Label></Box> },
  { id: 'beats', group: 'screen', drawing: <Box>{[0, 1, 2, 3].map((i) => <circle key={i} cx={27 + i * 22} cy={35} r={8} fill={i < 3 ? 'var(--color-brand)' : 'var(--color-track)'} />)}</Box> },
  { id: 'hit', group: 'screen', drawing: <Box><rect x={14} y={8} width={92} height={54} rx={10} fill="var(--color-success-tint)" stroke="var(--color-success)" strokeWidth={2} /><GotIt /><Label x={60} y={51} size={20} color="var(--color-brand-text)">Em7</Label></Box> },
  { id: 'songRing', group: 'screen', drawing: <Box><circle cx={60} cy={35} r={26} fill="none" stroke="var(--color-track)" strokeWidth={7} /><circle cx={60} cy={35} r={26} fill="none" stroke="var(--color-success)" strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray="0.66 1" transform="rotate(-90 60 35)" /><circle cx={60} cy={35} r={15} fill="var(--color-text-muted)" /><circle cx={60} cy={35} r={3} fill="var(--color-surface)" /></Box> },
  { id: 'stars', group: 'screen', drawing: <Stars n={2} size={28} /> },
  { id: 'flame', group: 'screen', drawing: <Flame tier={3} lit goal={1}>7</Flame> },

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
