import { useText } from '@/i18n';
import { baseFret, CHORDS } from '@/music/chords';

export function ChordDiagram({ name, width = 96, color = 'var(--color-finger)' }: { name: string; width?: number; color?: string }) {
  const { t } = useText();
  const chord = CHORDS[name];
  if (!chord) return null;
  const base = baseFret(chord);
  const x = (s: number) => 20 + s * 14;
  const row = 25;
  return (
    <svg width={width} height={width * 1.3} viewBox="0 0 100 130" role="img" aria-label={t.diagram(name, chord.frets.map((fret, s) => ({ string: 6 - s, fret })))}>
      {base === 1 ? <rect x={19} y={17} width={72} height={5} rx={1} fill="var(--color-text-strong)" /> : <text x={14} y={36} fontSize={11} fontWeight={900} fill="var(--color-text-muted)" textAnchor="end">{base}</text>}
      {[0, 1, 2, 3, 4].map((r) => <line key={r} x1={20} x2={90} y1={22 + r * row} y2={22 + r * row} stroke="var(--color-border-strong)" strokeWidth={1.6} />)}
      {chord.frets.map((f, s) => (
        <g key={s}>
          <line x1={x(s)} x2={x(s)} y1={22} y2={122} stroke="var(--color-text-muted)" strokeWidth={1.4} />
          {f < 0 && <path d={`M${x(s) - 4} 6l8 8M${x(s) + 4} 6l-8 8`} stroke="var(--color-text-muted)" strokeWidth={2} strokeLinecap="round" />}
          {f === 0 && <circle cx={x(s)} cy={10} r={4} stroke="var(--color-text)" strokeWidth={1.8} fill="none" />}
        </g>
      ))}
      {chord.frets.map((f, s) => f > 0 && (
        <g key={s}>
          <circle cx={x(s)} cy={22 + (f - base + 0.5) * row} r={7.2} fill={color} />
          <text x={x(s)} y={26 + (f - base + 0.5) * row} fontSize={10} fontWeight={900} fill="var(--color-on-fill)" textAnchor="middle">{chord.fingers[s]}</text>
        </g>
      ))}
    </svg>
  );
}
