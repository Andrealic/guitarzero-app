import { Button } from '@/design/components';
import { useText } from '@/i18n';
import { RIGHTS_VERSION } from '@/state/rights';
import { actions, useStore } from '@/state/store';
import { RightsLink } from './RightsLink';

/** Shown at the start until the player has read the notice in force: the songs are not ours. */
export function RightsNotice() {
  const { t } = useText();
  const { rightsSeen } = useStore();
  if (rightsSeen === RIGHTS_VERSION) return null;
  return (
    <div className="notice-scrim">
      <section className="notice" role="dialog" aria-modal="true" aria-labelledby="rights-title">
        <h2 id="rights-title">{t.rights.title}</h2>
        <p>{t.rights.body}</p>
        <RightsLink />
        <Button size="lg" autoFocus onClick={() => actions.set({ rightsSeen: RIGHTS_VERSION })}>{t.rights.ok}</Button>
      </section>
    </div>
  );
}
