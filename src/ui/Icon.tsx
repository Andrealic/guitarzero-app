
const PATHS = {
  close: 'M6 6l12 12M18 6L6 18', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', check: 'M5 13l4 4L19 7',
  home: 'M3 11 12 3l9 8v10h-6v-6H9v6H3z', course: 'M2 7l10-4 10 4-10 4zM6 9v6c3 3 9 3 12 0V9',
  hand: 'M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v7M14 10.5V6a1.5 1.5 0 0 1 3 0v8c0 4-2 7-6 7-3 0-4.5-1.5-6-4l-2-3.5a1.5 1.5 0 0 1 2.5-1.6L8 14',
  globe: 'M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18',
  tuner: 'M4 16a8 8 0 1 1 16 0M12 16l4-6', progress: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  book: 'M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z',
  metronome: 'M8 3h8l4 18H4zM12 15l5-8', loop: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
  send: 'M5 12h14M13 6l6 6-6 6', camera: 'M3 7h12v10H3zM15 11l6-3v8l-6-3', sound: 'M4 10v4h4l5 4V6L8 10zM17 9a4 4 0 0 1 0 6',
  pause: 'M9 5v14M15 5v14', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', alert: 'M12 7v6M12 17v.01', search: 'M16 16l5 5', help: 'M8.5 9a3.5 3.5 0 1 1 5 3.2c-1 .6-1.5 1.1-1.5 2.3M12 18.5v.01', setup: 'M4 7h10M18 7h2M4 17h4M12 17h8M14 4.5v5M8 14.5v5', headphones: 'M4 15v-3a8 8 0 0 1 16 0v3M4 15h3v5H5a1 1 0 0 1-1-1zM20 15h-3v5h2a1 1 0 0 0 1-1z', phone: 'M8 3h8v18H8zM11 18h2',
  down: 'M6 9l6 6 6-6', info: 'M12 11v5.5M12 7.5v.01', moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  sun: 'M12 2.5v2M12 19.5v2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M2.5 12h2M19.5 12h2M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
} as const;
const FILLED = {
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z', play: 'M8 5l12 7-12 7z',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z',
  star: 'M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z',
  /** Half light, half dark: the theme that follows the system. */
  contrast: 'M12 3a9 9 0 0 1 0 18z',
} as const;
/** Icons that also have a ring: [cx, cy, r]. */
const RINGS: Partial<Record<string, [number, number, number]>> = { search: [10.5, 10.5, 6.5], sun: [12, 12, 4], info: [12, 12, 9], contrast: [12, 12, 9] };

export type IconName = keyof typeof PATHS | keyof typeof FILLED | 'songs' | 'mic';

export function Icon({ name, size = 20, color = 'currentColor', fill = false, width = 2 }: { name: IconName; size?: number; color?: string; fill?: boolean; width?: number }) {
  const stroke = { stroke: color, strokeWidth: width, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  const ring = RINGS[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {name === 'songs' ? (
        <>
          <path d="M9 18V5l12-2v13" {...stroke} />
          <circle cx={6} cy={18} r={3} {...stroke} />
          <circle cx={18} cy={16} r={3} {...stroke} />
        </>
      ) : name === 'mic' ? (
        <>
          <rect x={9} y={3} width={6} height={12} rx={3} {...stroke} />
          <path d="M5 11a7 7 0 0 0 14 0M12 18v3" {...stroke} />
        </>
      ) : (
        <>
          {name in FILLED ? <path d={FILLED[name as keyof typeof FILLED]} {...stroke} fill={fill ? color : 'none'} /> : <path d={PATHS[name as keyof typeof PATHS]} {...stroke} />}
          {ring && <circle cx={ring[0]} cy={ring[1]} r={ring[2]} {...stroke} />}
        </>
      )}
    </svg>
  );
}

export function Pick({ size = 26, color = 'var(--color-brand)', lines }: { size?: number; color?: string; lines?: string }) {
  return (
    <svg width={size} height={size * 1.1} viewBox="0 0 40 44" aria-hidden="true">
      <path d="M20 42C9 31 2 21 2 12 2 5 10 2 20 2s18 3 18 10c0 9-7 19-18 30z" fill={color} />
      {lines && <path d="M13 13h14M13 19h14M13 25h14" stroke={lines} strokeWidth={3} strokeLinecap="round" />}
    </svg>
  );
}
