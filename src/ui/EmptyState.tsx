import type { ReactNode } from 'react';
import { Mascot, type Mood } from './Mascot';

/**
 * When a page has nothing to show yet: the mascot over soft shapes, a sentence, and what to do next.
 * The shapes are tints of the tones, so they suit both themes and carry no meaning.
 */
export function EmptyState({ mood = 'neutral', children, action }: { mood?: Mood; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-art" aria-hidden="true">
        <svg viewBox="0 0 160 120" width={160} height={120}>
          <circle cx={46} cy={70} r={40} fill="var(--color-info-tint)" />
          <circle cx={116} cy={52} r={30} fill="var(--color-success-tint)" />
          <circle cx={98} cy={98} r={16} fill="var(--color-reward-tint)" />
          {/* Two notes floating by */}
          <g fill="var(--color-on-art)" stroke="var(--color-art-shadow)" strokeWidth={1.5} paintOrder="stroke">
            <path d="M128 30v18.5a5.5 5.5 0 1 1-3-4.9V34l12-3v13.5a5.5 5.5 0 1 1-3-4.9V27z" />
            <path d="M24 30v14.5a5 5 0 1 1-3-4.6V28h8v3z" />
          </g>
        </svg>
        <Mascot className="empty-mascot" size={64} mood={mood} />
      </div>
      <p>{children}</p>
      {action}
    </div>
  );
}
