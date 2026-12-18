import type { ReactNode } from 'react';
import { acceptCoachPolicy } from '@/account/coach';
import { Button } from '@/design/components';
import { useText } from '@/i18n';
import { POLICY_VERSION, policyAccepted } from '@/state/policy';
import { actions, useStore } from '@/state/store';
import { PrivacyLink } from './PrivacyLink';

/**
 * Asks the player to accept the privacy policy in force, when they turn to the coach.
 * Nothing reaches the coach's AI provider before they accept.
 * `onAccept` runs after the consent is saved in this browser and, when there is an account, in the account too.
 * `onDecline` goes on without the coach.
 */
export function PolicyPrompt({ onAccept, onDecline, decline }: { onAccept?: () => void; onDecline?: () => void; decline?: string }) {
  const { t } = useText();
  return (
    <div className="stack" style={{ gap: 12, alignItems: 'flex-start' }}>
      <h3>{t.policy.title}</h3>
      <p>{t.policy.body}</p>
      <PrivacyLink />
      <div className="row wrap" style={{ gap: 8 }}>
        <Button onClick={async () => { actions.acceptPolicy(POLICY_VERSION); await acceptCoachPolicy(); onAccept?.(); }}>{t.policy.accept}</Button>
        {onDecline && <Button variant="ghost" onClick={onDecline}>{decline ?? t.policy.skip}</Button>}
      </div>
    </div>
  );
}

/**
 * Shows its content only after the player accepts the privacy policy in force:
 * for content that only the coach's AI provider can make.
 * `onSkip`: a way on without the coach, where the coach would stop the player.
 */
export function PolicyGate({ children, onSkip }: { children: ReactNode; onSkip?: () => void }) {
  const { policyAccepted: accepted } = useStore();
  if (policyAccepted(accepted)) return children;
  return <PolicyPrompt onDecline={onSkip} />;
}
