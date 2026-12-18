import { useEffect } from 'react';
import { accountsOn, useAccount, useGoogle } from '@/account/auth';
import { Button } from '@/design/components';
import { useText } from '@/i18n';
import { actions, useStore } from '@/state/store';
import { GoogleSignIn } from '@/ui/GoogleSignIn';
import { LanguagePicker } from '@/ui/LanguagePicker';
import { Mascot } from '@/ui/Mascot';
import { PrivacyLink } from '@/ui/PrivacyLink';
import { ThemePicker } from '@/ui/ThemePicker';

/**
 * Whether the app opens on the offer to sign in. `wait` while the saved session is
 * being read, so a signed-in player never sees it flash. Offered until the player
 * signs in or goes on without an account; after that, only the account page signs in.
 */
export function useSignInPrompt(): 'show' | 'wait' | null {
  const { signInOffered } = useStore();
  const account = useAccount();
  const google = useGoogle();
  const signedIn = account.status === 'in';
  useEffect(() => {
    if (signedIn && !signInOffered) actions.set({ signInOffered: true });
  }, [signedIn, signInOffered]);
  if (!accountsOn || signInOffered) return null;
  if (account.status === 'loading') return 'wait';
  // Without Google turned on in the project there is nothing to offer.
  return account.status === 'out' && google !== false ? 'show' : null;
}

/** The first screen for a player who is not signed in: sign in with Google, or go on without an account. */
export function SignInPrompt() {
  const { t: { signIn: t } } = useText();
  const account = useAccount();
  return (
    <main className="page welcome" style={{ height: '100%' }}>
      <div className="corner"><ThemePicker /><LanguagePicker /></div>
      <div className="full sign-in">
        <Mascot size={96} />
        <h1>{t.title}</h1>
        <p>{t.body}</p>
        <div className="stack sign-in-choices">
          <GoogleSignIn size="lg" cameBackFailed={account.status === 'out' && account.failed} />
          <Button variant="ghost" size="lg" block onClick={() => actions.set({ signInOffered: true })}>{t.skip}</Button>
        </div>
        <p className="ui-caption">{t.later}</p>
        <PrivacyLink />
      </div>
    </main>
  );
}
