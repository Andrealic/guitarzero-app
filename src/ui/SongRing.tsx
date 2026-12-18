import type { ReactNode } from 'react';
import { useText } from '@/i18n';

/** The one sign of progress for a song: a ring around its record that closes as the steps earn their stars. Gold once closed. */
export function SongRing({ value, size, children }: { value: number; size: number; children?: ReactNode }) {
  const { t } = useText();
  const share = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const stroke = Math.max(5, Math.round(size / 18));
  const r = (size - stroke) / 2;
  return (
    <div className="song-ring" style={{ width: size, height: size }} role="img" aria-label={t.songRing(Math.round(share * 100))}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-track)" strokeWidth={stroke} />
        {share > 0 && <circle className="arc" cx={size / 2} cy={size / 2} r={r} fill="none" stroke={share >= 1 ? 'var(--color-reward)' : 'var(--color-success)'} strokeWidth={stroke} strokeLinecap="round" pathLength={1} strokeDasharray={`${share} 1`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      {children}
    </div>
  );
}
