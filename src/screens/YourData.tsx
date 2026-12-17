import { useCallback, useEffect, useState } from 'react';
import { capture } from '@/analytics';
import { setConsent, useConsent } from '@/account/share';
import { clearSessions, downloadSessions, listSessions } from '@/data/journal';
import { KEEP_SOUND } from '@/data/retention';
import { dayKey } from '@/state/progress';
import { Button, Card, Switch } from '@/design/components';
import { useText } from '@/i18n';
import { actions, useStore } from '@/state/store';
import { PrivacyLink } from '@/ui/PrivacyLink';

/** The session records kept in this browser: keep them or not, with their sound or not, download them, delete them, share them. */
export function YourData() {
  const { t } = useText();
  const { record, recordSound } = useStore();
  const consent = useConsent();
  const saving = consent.status === 'ready' && consent.on;
  const [count, setCount] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(() => {
    listSessions().then((list) => setCount(list.length), (e: unknown) => {
      console.warn('Could not read the session records', e);
      setFailed(true);
    });
  }, []);
  useEffect(refresh, [refresh]);

  const erase = () => {
    if (!window.confirm(t.data.confirm)) return;
    capture('session_records_erased', { count });
    clearSessions().then(refresh, (e: unknown) => console.warn('Could not delete the session records', e));
  };

  return (
    <Card>
      <h3>{t.data.title}</h3>
      <p>{t.data.body}</p>
      <Switch checked={record} onChange={(v) => actions.set({ record: v })}>{t.data.keep}</Switch>
      {/* Saving sessions with us keeps the sound too: see Sharing. */}
      {record && !saving && <Switch checked={recordSound} onChange={(v) => actions.set({ recordSound: v })}>{t.data.keepSound}</Switch>}
      {record && (recordSound || saving) && <span className="ui-caption">{t.data.soundNote(KEEP_SOUND)}</span>}
      {failed ? <p className="ui-caption">{t.data.failed}</p> : count !== null && <span className="ui-caption">{t.data.count(count)}</span>}
      {import.meta.env.DEV && <span className="ui-caption">{t.data.folder}</span>}
      <div className="row wrap" style={{ gap: 8 }}>
        <Button variant="secondary" icon="download" disabled={!count} onClick={() => { capture('session_records_downloaded', { count }); void downloadSessions(`guitarzero-sessions-${dayKey(new Date())}.jsonl`); }}>{t.data.download}</Button>
        <Button variant="ghost" disabled={!count} onClick={erase}>{t.data.erase}</Button>
      </div>
      <Sharing />
    </Card>
  );
}

/** Saving sessions, with their sound, with the GuitarZero team: only for a signed-in player, off unless they turn it on. */
function Sharing() {
  const { t } = useText();
  const consent = useConsent();
  const [failed, setFailed] = useState(false);
  if (consent.status !== 'ready' && consent.status !== 'failed') return null;
  const on = consent.status === 'ready' && consent.on;
  const choose = (next: boolean) => {
    setFailed(false);
    // Only what is recorded can be saved: the record and its sound.
    if (next) actions.set({ record: true, recordSound: true });
    void setConsent(next).then((ok) => {
      setFailed(!ok);
      if (ok) capture('session_sharing_changed', { enabled: next });
    });
  };
  return (
    <>
      <h3>{t.data.shareTitle}</h3>
      <p>{t.data.shareBody}</p>
      <Switch checked={on} onChange={choose}>{t.data.shareSessions}</Switch>
      <span className="ui-caption">{t.data.shareSoundNote}</span>
      {(failed || consent.status === 'failed') && <span className="ui-caption">{t.data.shareFailed}</span>}
      <PrivacyLink />
    </>
  );
}
