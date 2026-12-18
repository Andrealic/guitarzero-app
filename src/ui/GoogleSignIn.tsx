import { useState } from 'react';
import { signInWithGoogle } from '@/account/auth';
import { Button, Callout } from '@/design/components';
import { useText } from '@/i18n';
import googleLogo from '@/assets/google.svg';

/**
 * The one way to sign in. The official Google mark keeps its own colours, as Google asks.
 * `cameBackFailed`: the player came back from a Google page that did not sign them in.
 */
export function GoogleSignIn({ cameBackFailed = false, size }: { cameBackFailed?: boolean; size?: 'lg' }) {
  const { t } = useText();
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const open = async () => {
    setLeaving(true);
    setFailed(false);
    // On success the browser leaves the page, so only a failure comes back here.
    if (!(await signInWithGoogle())) {
      setLeaving(false);
      setFailed(true);
    }
  };

  const problem = failed ? t.account.providerFailed : cameBackFailed ? t.account.signInFailed : null;
  return (
    <div className="stack">
      <Button variant="secondary" size={size} block disabled={leaving} onClick={() => void open()}><img src={googleLogo} alt="" width={20} height={20} />{t.account.google}</Button>
      {problem && <Callout tone="danger" icon="alert" role="alert">{problem}</Callout>}
    </div>
  );
}
