import type { ReactNode } from 'react';
import { Button } from '@/design/components';
import { useText } from '@/i18n';
import { POLICY_VERSION, policyAccepted } from '@/state/policy';
import { actions, useStore } from '@/state/store';
import { PrivacyLink } from './PrivacyLink';

/**
 * The coach shows only after the player accepts the privacy policy in force.
 * `onSkip`: a way on without the coach, where the coach would stop the player.
 */
export function PolicyGate({ children, onSkip }: { children: ReactNode; onSkip?: () => void }) {
  const { t } = useText();
  const { policyAccepted: accepted } = useStore();
  if (policyAccepted(accepted)) return children;
  return (
    <div className="stack" style={{ gap: 12, alignItems: 'flex-start' }}>
      <h3>{t.policy.title}</h3>
      <p>{t.policy.body}</p>
      <PrivacyLink />
      <div className="row wrap" style={{ gap: 8 }}>
        <Button onClick={() => actions.set({ policyAccepted: POLICY_VERSION })}>{t.policy.accept}</Button>
        {onSkip && <Button variant="ghost" onClick={onSkip}>{t.policy.skip}</Button>}
      </div>
    </div>
  );
}
