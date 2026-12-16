import { useText } from '@/i18n';
import type { Listener } from '@/listen/useListener';
import { Icon } from '@/ui/Icon';
import { Bar, Button } from '@/ui/kit';

export function MicCheckPanel({ check, onRetry, onContinue, onOff }: { check: NonNullable<Listener['check']>; onRetry: () => void; onContinue: () => void; onOff: () => void }) {
  const { t: { micCheck: t, setup } } = useText();
  const verdict = check.result?.verdict;
  const good = verdict === 'good';
  const { title, body } = t[verdict ?? (check.stage === 'room' ? 'room' : 'play')];
  const color = good ? 'var(--mint)' : verdict ? 'var(--amber)' : 'var(--accent)';
  return (
    <div className="full" role="status">
      <div style={{ width: 76, height: 76, borderRadius: '50%', border: `2px solid ${color}`, display: 'grid', placeItems: 'center' }}><Icon name={good ? 'check' : verdict ? 'alert' : 'mic'} size={34} color={color} width={2.4} /></div>
      <h1>{title}</h1>
      <p style={{ maxWidth: 520, fontSize: 17 }}>{body}</p>
      {verdict ? (
        <div className="row">{!good && <Button kind="outline" onClick={onRetry}>{setup.checkAgain}</Button>}<Button onClick={onContinue}>{good ? t.start : t.anyway}</Button></div>
      ) : (
        <>
          <div className="stack" style={{ width: 340 }}><Bar value={check.progress} /><Bar mint value={check.level * 8} /></div>
          <div className="row"><Button kind="quiet" onClick={onContinue}>{t.skip}</Button><Button kind="quiet" onClick={onOff}>{t.without}</Button></div>
        </>
      )}
    </div>
  );
}
