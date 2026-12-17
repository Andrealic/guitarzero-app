import { useId, type CSSProperties } from 'react';

/** Generated artwork: a record in the colours of the song. The app does not use original covers. */
export function SongDisc({ colors, size = 120, spin = false }: { colors: [string, string]; size?: number; spin?: boolean }) {
  const id = useId();
  return (
    <div className={spin ? 'disc spin' : 'disc'} style={{ width: size, height: size, '--shine': colors[0] } as CSSProperties} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 120 120">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={colors[0]} />
            <stop offset="0.55" stopColor={colors[1]} />
            <stop offset="1" stopColor={colors[0]} stopOpacity={0.7} />
          </linearGradient>
        </defs>
        <circle cx={60} cy={60} r={57} fill={`url(#${id})`} stroke={colors[0]} strokeWidth={3} />
        {[28, 36, 44].map((r) => <circle key={r} cx={60} cy={60} r={r} fill="none" stroke="var(--color-on-fill)" strokeOpacity={0.2} strokeWidth={1.2} />)}
        {/* The label in the middle, and the hole */}
        <circle cx={60} cy={60} r={17} fill={colors[0]} />
        <circle cx={60} cy={60} r={3.5} fill={colors[1]} />
      </svg>
    </div>
  );
}
