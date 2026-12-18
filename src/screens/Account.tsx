import { useState } from 'react';
import { deleteAccount, signOut, useAccount, useGoogle } from '@/account/auth';
import { Button, Callout, Card } from '@/design/components';
import { useText } from '@/i18n';
import { GoogleSignIn } from '@/ui/GoogleSignIn';
import { PrivacyLink } from '@/ui/PrivacyLink';

/** Sign-in with Google, the only way in. Optional: the app works the same without it. */
function SignIn({ failed }: { failed: boolean }) {
  const { t } = useText();
  const google = useGoogle();
  return (
    <Card padding="lg">
      {google === false ? <p role="status">{t.account.unavailable}</p> : (
        <>
          <p>{t.account.googleBody}</p>
          <GoogleSignIn cameBackFailed={failed} />
        </>
      )}
      <PrivacyLink />
    </Card>
  );
}

/** Deletes the account for good, after a confirmation. Kept apart from signing out. */
function DeleteAccount({ onDeleted }: { onDeleted: () => void }) {
  const { t } = useText();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);

  const erase = async () => {
    if (!window.confirm(t.account.deleteConfirm)) return;
    setDeleting(true);
    setFailed(false);
    if (await deleteAccount()) {
      onDeleted();
      return;
    }
    setDeleting(false);
    setFailed(true);
  };

  return (
    <Card padding="lg">
      <h3>{t.account.deleteTitle}</h3>
      <p>{t.account.deleteBody}</p>
      {failed && <Callout tone="danger" icon="alert" role="alert">{t.account.deleteFailed}</Callout>}
      <div><Button variant="secondary" disabled={deleting} onClick={() => void erase()}>{deleting ? t.account.deleting : t.account.delete}</Button></div>
    </Card>
  );
}

export function Account() {
  const { t } = useText();
  const account = useAccount();
  const [deleted, setDeleted] = useState(false);
  return (
    <div className="content narrow">
      <div className="stack tight"><h1>{t.account.title}</h1><p>{t.account.body}</p></div>
      {account.status === 'loading' && <p role="status">{t.account.loading}</p>}
      {account.status === 'out' && deleted && <Callout tone="success" icon="check" role="status">{t.account.deleted}</Callout>}
      {account.status === 'out' && <SignIn failed={account.failed} />}
      {account.status === 'in' && (
        <>
          <Card padding="lg">
            <h3>{t.account.signedIn(account.email)}</h3>
            <p>{t.account.signedInBody}</p>
            <div><Button variant="secondary" onClick={() => void signOut()}>{t.account.signOut}</Button></div>
            <PrivacyLink />
          </Card>
          <DeleteAccount onDeleted={() => setDeleted(true)} />
        </>
      )}
    </div>
  );
}
