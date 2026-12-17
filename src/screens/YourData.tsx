import { useCallback, useEffect, useState } from 'react';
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
    clearSessions().then(refresh, (e: unknown) => console.warn('Could not delete the session records', e));
  };

  return (
    <Card>
      <h3>{t.data.title}</h3>
      <p>{t.data.body}</p>
      <Switch checked={record} onChange={(v) => actions.set({ record: v })}>{t.data.keep}</Switch>
      {record && <Switch checked={recordSound} onChange={(v) => actions.set({ recordSound: v })}>{t.data.keepSound}</Switch>}
      {record && recordSound && <span className="ui-caption">{t.data.soundNote(KEEP_SOUND)}</span>}
      {failed ? <p className="ui-caption">{t.data.failed}</p> : count !== null && <span className="ui-caption">{t.data.count(count)}</span>}
      {import.meta.env.DEV && <span className="ui-caption">{t.data.folder}</span>}
      <div className="row wrap" style={{ gap: 8 }}>
        <Button variant="secondary" icon="download" disabled={!count} onClick={() => void downloadSessions(`plectrum-sessions-${dayKey(new Date())}.jsonl`)}>{t.data.download}</Button>
        <Button variant="ghost" disabled={!count} onClick={erase}>{t.data.erase}</Button>
      </div>
      <Sharing />
    </Card>
  );
}

/** Sharing with the Plectrum team: only for a signed-in player, off unless they turn it on. */
function Sharing() {
  const { t } = useText();
  const consent = useConsent();
  const [failed, setFailed] = useState(false);
  if (consent.status !== 'ready' && consent.status !== 'failed') return null;
  const sessions = consent.status === 'ready' && consent.sessions;
  const sound = consent.status === 'ready' && consent.sound;
  const choose = (nextSessions: boolean, nextSound: boolean) => {
    setFailed(false);
    // Only what is recorded can be shared.
    if (nextSessions) actions.set({ record: true, ...(nextSound ? { recordSound: true } : {}) });
    void setConsent(nextSessions, nextSound).then((ok) => setFailed(!ok));
  };
  return (
    <>
      <h3>{t.data.shareTitle}</h3>
      <p>{t.data.shareBody}</p>
      <Switch checked={sessions} onChange={(v) => choose(v, v && sound)}>{t.data.shareSessions}</Switch>
      {sessions && <Switch checked={sound} onChange={(v) => choose(true, v)}>{t.data.shareSound}</Switch>}
      {sessions && <span className="ui-caption">{t.data.shareSoundNote}</span>}
      {(failed || consent.status === 'failed') && <span className="ui-caption">{t.data.shareFailed}</span>}
      <PrivacyLink />
    </>
  );
}
