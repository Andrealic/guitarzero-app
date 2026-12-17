import { Button, Progress } from '@/design/components';
import { useText } from '@/i18n';
import type { Listener } from '@/listen/useListener';
import type { Signal } from './signal';
import { LevelMeter } from '@/ui/LevelMeter';
import { Icon } from '@/ui/Icon';

export function MicCheckPanel({ check, level, onRetry, onContinue, onOff }: { check: NonNullable<Listener['check']>; level: Signal; onRetry: () => void; onContinue: () => void; onOff: () => void }) {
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
        <div className="row wrap">{!good && <Button variant="secondary" onClick={onRetry}>{setup.checkAgain}</Button>}<Button onClick={onContinue}>{good ? t.start : t.anyway}</Button></div>
      ) : (
        <>
          <div className="stack" style={{ width: 340, maxWidth: '100%' }}><Progress value={check.progress} /><LevelMeter level={level} /></div>
          <div className="row wrap"><Button variant="ghost" onClick={onContinue}>{t.skip}</Button><Button variant="ghost" onClick={onOff}>{t.without}</Button></div>
        </>
      )}
    </div>
  );
}
