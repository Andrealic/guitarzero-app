import { baseFret, CHORDS } from '@/music/chords';

export function ChordDiagram({ name, width = 96, color = 'var(--blue)' }: { name: string; width?: number; color?: string }) {
  const chord = CHORDS[name];
  if (!chord) return null;
  const base = baseFret(chord);
  const x = (s: number) => 20 + s * 14;
  const row = 25;
  const played = chord.frets.map((f, s) => (f < 0 ? `string ${6 - s} not played` : f === 0 ? `string ${6 - s} open` : `string ${6 - s} fret ${f}`));
  return (
    <svg width={width} height={width * 1.3} viewBox="0 0 100 130" role="img" aria-label={`${name}: ${played.join(', ')}`}>
      {base === 1 ? <rect x={19} y={18} width={72} height={4} fill="var(--nut)" /> : <text x={14} y={36} fontSize={11} fontWeight={800} fill="var(--text-3)" textAnchor="end">{base}</text>}
      {[0, 1, 2, 3, 4].map((r) => <line key={r} x1={20} x2={90} y1={22 + r * row} y2={22 + r * row} stroke="var(--line)" strokeWidth={1.4} />)}
      {chord.frets.map((f, s) => (
        <g key={s}>
          <line x1={x(s)} x2={x(s)} y1={22} y2={122} stroke="var(--text-2)" strokeWidth={1.3} />
          {f < 0 && <path d={`M${x(s) - 4} 6l8 8M${x(s) + 4} 6l-8 8`} stroke="var(--text-4)" strokeWidth={1.8} strokeLinecap="round" />}
          {f === 0 && <circle cx={x(s)} cy={10} r={4} stroke="var(--text-2)" strokeWidth={1.6} fill="none" />}
        </g>
      ))}
      {chord.frets.map((f, s) => f > 0 && (
        <g key={s}>
          <circle cx={x(s)} cy={22 + (f - base + 0.5) * row} r={7.2} fill={color} />
          <text x={x(s)} y={26 + (f - base + 0.5) * row} fontSize={10} fontWeight={800} fill="var(--bg)" textAnchor="middle">{chord.fingers[s]}</text>
        </g>
      ))}
    </svg>
  );
}
