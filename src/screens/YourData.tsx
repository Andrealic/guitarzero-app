import { useCallback, useEffect, useState } from 'react';
import { clearSessions, downloadSessions, listSessions } from '@/data/journal';
import { dayKey } from '@/state/progress';
import { Button, Card, Switch } from '@/design/components';
import { useText } from '@/i18n';
import { actions, useStore } from '@/state/store';

/** The session records kept in this browser: keep them or not, download them, delete them. */
export function YourData() {
  const { t } = useText();
  const { record } = useStore();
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
      {failed ? <p className="ui-caption">{t.data.failed}</p> : count !== null && <span className="ui-caption">{t.data.count(count)}</span>}
      {import.meta.env.DEV && <span className="ui-caption">{t.data.folder}</span>}
      <div className="row wrap" style={{ gap: 8 }}>
        <Button variant="secondary" icon="download" disabled={!count} onClick={() => void downloadSessions(`plectrum-sessions-${dayKey(new Date())}.jsonl`)}>{t.data.download}</Button>
        <Button variant="ghost" disabled={!count} onClick={erase}>{t.data.erase}</Button>
      </div>
    </Card>
  );
}
