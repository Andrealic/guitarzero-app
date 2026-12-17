import { Card, Kbd } from '@/design/components';
import { useText } from '@/i18n';
import { ALL_GROUPS } from '@/ui/symbols';
import { SymbolGuide } from '@/ui/SymbolGuide';

export function Guide() {
  const { t } = useText();
  const k = t.guide.keys;
  const keys: [string[], string][] = [
    [[t.spaceKey], k.play], [['←', '→'], k.move], [['B'], k.bar], [['↑', '↓'], k.speed], [['L'], k.loop], [['M'], k.metronome],
    [['G'], k.guitar], [['V'], k.camera], [['H'], k.legend], [['T'], k.tour], [['1', '2'], k.rate], [['Esc'], k.leave],
  ];
  return (
    <div className="content">
      <div className="stack tight"><h1>{t.guide.title}</h1><p>{t.guide.body}</p></div>
      <h2>{t.guide.symbols}</h2>
      <SymbolGuide groups={ALL_GROUPS} />
      <h2>{t.guide.keyboard}</h2>
      <Card padding="lg"><dl className="keys">{keys.map(([names, text]) => <div key={text}><dt>{names.map((n) => <Kbd key={n}>{n}</Kbd>)}</dt><dd>{text}</dd></div>)}</dl></Card>
    </div>
  );
}
