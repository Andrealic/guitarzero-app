import { useEffect, useState, type FormEvent } from 'react';
import { deleteAccount, enabledProviders, sendLoginLink, signInWith, signOut, useAccount, type Provider, type SendResult } from '@/account/auth';
import { Button, Callout, Card, Field } from '@/design/components';
import { useText } from '@/i18n';
import { PrivacyLink } from '@/ui/PrivacyLink';
import googleLogo from '@/assets/google.svg';

/** Official provider marks. They keep their own colours, as each provider asks. */
const LOGOS: Partial<Record<Provider, string>> = { google: googleLogo };

/** One button for each provider turned on in Supabase. Nothing while none is. */
function Providers() {
  const { t } = useText();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [leaving, setLeaving] = useState<Provider | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void enabledProviders().then((list) => live && setProviders(list));
    return () => {
      live = false;
    };
  }, []);

  const open = async (provider: Provider) => {
    setLeaving(provider);
    setFailed(false);
    // On success the browser leaves the page, so only a failure comes back here.
    if (!(await signInWith(provider))) {
      setLeaving(null);
      setFailed(true);
    }
  };

  if (!providers.length) return null;
  return (
    <div className="stack">
      {providers.map((p) => <Button key={p} variant="secondary" block disabled={leaving !== null} onClick={() => void open(p)}>{LOGOS[p] && <img src={LOGOS[p]} alt="" width={20} height={20} />}{t.account.continueWith(t.account.providers[p])}</Button>)}
      {failed && <Callout tone="danger" icon="alert" role="alert">{t.account.providerFailed}</Callout>}
      <p className="ui-caption">{t.account.or}</p>
    </div>
  );
}

/** Login with a link by email. Optional: the app works the same without it. */
function SignIn({ linkFailed }: { linkFailed: boolean }) {
  const { t } = useText();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SendResult | null>(null);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    setSending(true);
    setResult(await sendLoginLink(email));
    setSending(false);
  };

  if (result === 'sent') {
    return (
      <Card padding="lg">
        <h3>{t.account.sentTitle}</h3>
        <p role="status">{t.account.sent(email.trim())}</p>
        <div className="row">
          <Button variant="secondary" disabled={sending} onClick={() => void send()}>{t.account.sendAgain}</Button>
          <Button variant="secondary" onClick={() => setResult(null)}>{t.account.otherEmail}</Button>
        </div>
      </Card>
    );
  }

  const problem = result === 'invalid' || result === 'wait' || result === 'failed' ? t.account[result] : linkFailed ? t.account.linkFailed : null;
  return (
    <Card padding="lg">
      <Providers />
      <form className="stack" onSubmit={(e) => void send(e)}>
        <p>{t.account.linkBody}</p>
        <label className="stack tight">
          <span className="ui-caption">{t.account.email}</span>
          <Field type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {problem && <Callout tone="danger" icon="alert" role="alert">{problem}</Callout>}
        <div><Button type="submit" icon="send" disabled={sending || !email.trim()}>{sending ? t.account.sending : t.account.send}</Button></div>
      </form>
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
      {account.status === 'out' && <SignIn linkFailed={account.failed} />}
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
