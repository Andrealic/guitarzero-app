import { useEffect, useRef, useState } from 'react';
import { signInWithGoogle, signInWithGoogleToken } from '@/account/auth';
import { googleClientId, renderGoogleButton } from '@/account/google';
import { Button, Callout } from '@/design/components';
import { useText } from '@/i18n';
import googleLogo from '@/assets/google.svg';

type Problem = 'provider' | 'token' | null;

/**
 * Google's own button, drawn by Google's script, which signs in without leaving the page.
 * The script is loaded only when this button is on screen.
 */
function GoogleButton({ size, onProblem }: { size?: 'lg'; onProblem: (p: Problem) => void }) {
  const { language } = useText();
  const parent = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = parent.current;
    if (!element) return;
    let live = true;
    renderGoogleButton({
      parent: element,
      large: size === 'lg',
      locale: language,
      onToken: (token, nonce) => {
        onProblem(null);
        void signInWithGoogleToken(token, nonce).then((ok) => {
          if (live && !ok) onProblem('token');
        });
      },
    }).catch((e: unknown) => {
      console.warn('Could not show the Google button', e);
      if (live) onProblem('provider');
    });
    return () => {
      live = false;
    };
  }, [size, language, onProblem]);

  return <div ref={parent} className="google-button" />;
}

/** Without a Google client id in the build: the app's own button, which goes to Google's page and back. */
function RedirectButton({ size, onProblem }: { size?: 'lg'; onProblem: (p: Problem) => void }) {
  const { t } = useText();
  const [leaving, setLeaving] = useState(false);

  const open = async () => {
    setLeaving(true);
    onProblem(null);
    // On success the browser leaves the page, so only a failure comes back here.
    if (!(await signInWithGoogle())) {
      setLeaving(false);
      onProblem('provider');
    }
  };

  return <Button variant="secondary" size={size} block disabled={leaving} onClick={() => void open()}><img src={googleLogo} alt="" width={20} height={20} />{t.account.google}</Button>;
}

/**
 * The one way to sign in. The official Google mark keeps its own colours, as Google asks.
 * `cameBackFailed`: the player came back from a Google page that did not sign them in.
 */
export function GoogleSignIn({ cameBackFailed = false, size }: { cameBackFailed?: boolean; size?: 'lg' }) {
  const { t } = useText();
  const [problem, setProblem] = useState<Problem>(null);

  const message = problem === 'provider' ? t.account.providerFailed : problem === 'token' || cameBackFailed ? t.account.signInFailed : null;
  return (
    <div className="stack">
      {googleClientId ? <GoogleButton size={size} onProblem={setProblem} /> : <RedirectButton size={size} onProblem={setProblem} />}
      {message && <Callout tone="danger" icon="alert" role="alert">{message}</Callout>}
    </div>
  );
}
