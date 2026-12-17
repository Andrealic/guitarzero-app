import { Button, Progress } from '@/design/components';
import { useText } from '@/i18n';
import type { Listener } from '@/listen/useListener';
import { Icon } from '@/ui/Icon';

export function MicCheckPanel({ check, onRetry, onContinue, onOff }: { check: NonNullable<Listener['check']>; onRetry: () => void; onContinue: () => void; onOff: () => void }) {
  const { t: { micCheck: t, setup } } = useText();
  const verdict = check.result?.verdict;
  const good = verdict === 'good';
  const { title, body } = t[verdict ?? (check.stage === 'room' ? 'room' : 'play')];
  return (
    <div className="full" role="status">
      <div className="verdict" data-tone={good ? 'success' : verdict ? 'danger' : 'brand'}><Icon name={good ? 'check' : verdict ? 'alert' : 'mic'} size={36} width={2.6} /></div>
      <h1>{title}</h1>
      <p style={{ maxWidth: 520, fontSize: 17 }}>{body}</p>
      {verdict ? (
        <div className="row">{!good && <Button variant="secondary" onClick={onRetry}>{setup.checkAgain}</Button>}<Button onClick={onContinue}>{good ? t.start : t.anyway}</Button></div>
      ) : (
        <>
          <div className="stack" style={{ width: 340 }}><Progress value={check.progress} /><Progress tone="success" value={check.level * 8} /></div>
          <div className="row"><Button variant="ghost" onClick={onContinue}>{t.skip}</Button><Button variant="ghost" onClick={onOff}>{t.without}</Button></div>
        </>
      )}
    </div>
  );
}
