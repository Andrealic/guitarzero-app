import { ALL_GROUPS } from '@/ui/symbols';
import { SymbolGuide } from '@/ui/SymbolGuide';

const KEYS: [string[], string][] = [
  [['Space'], 'Play, stop, play on from the same beat'], [['←', '→'], 'Move by a beat. Hold to keep moving'], [['B'], 'Go back one bar'], [['↑', '↓'], 'Faster or slower: Slow, Medium, Full'],
  [['L'], 'Choose the bars to loop'], [['M'], 'Metronome on or off'], [['G'], 'Guide guitar on or off'], [['V'], 'Camera on or off'], [['H'], 'Legend of the symbols'], [['1', '2'], 'After a lap: clean, or try again'], [['Esc'], 'Close or leave'],
];

export function Guide() {
  return (
    <div className="content">
      <div className="stack tight"><h1>Guide</h1><p>What the signs mean and which keys to use. While you practise, press H to open the legend.</p></div>
      <h2>Symbols</h2>
      <SymbolGuide groups={ALL_GROUPS} />
      <h2>Keyboard</h2>
      <div className="card"><dl className="keys">{KEYS.map(([keys, text]) => <div key={text}><dt>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt><dd>{text}</dd></div>)}</dl></div>
    </div>
  );
}
