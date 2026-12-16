import type { Listener } from '@/listen/useListener';
import { VERDICTS } from '@/screens/Setup';
import { Icon } from '@/ui/Icon';
import { Bar, Button } from '@/ui/kit';

export function MicCheckPanel({ check, onRetry, onContinue, onOff }: { check: NonNullable<Listener['check']>; onRetry: () => void; onContinue: () => void; onOff: () => void }) {
  const verdict = check.result?.verdict;
  const good = verdict === 'good';
  const [title, body] = verdict ? VERDICTS[verdict] : check.stage === 'room' ? ['Mic check: keep quiet', 'Listening to the room for a moment.'] : ['Now strum a few times', 'Any chord or open strings, as loud as you usually play.'];
  const color = good ? 'var(--mint)' : verdict ? 'var(--amber)' : 'var(--accent)';
  return (
    <div className="full" role="status">
      <div style={{ width: 76, height: 76, borderRadius: '50%', border: `2px solid ${color}`, display: 'grid', placeItems: 'center' }}><Icon name={good ? 'check' : verdict ? 'alert' : 'mic'} size={34} color={color} width={2.4} /></div>
      <h1>{title}</h1>
      <p style={{ maxWidth: 520, fontSize: 17 }}>{body}</p>
      {verdict ? (
        <div className="row">{!good && <Button kind="outline" onClick={onRetry}>Check again</Button>}<Button onClick={onContinue}>{good ? 'Start playing' : 'Play anyway'}</Button></div>
      ) : (
        <>
          <div className="stack" style={{ width: 340 }}><Bar value={check.progress} /><Bar mint value={check.level * 8} /></div>
          <div className="row"><Button kind="quiet" onClick={onContinue}>Skip check</Button><Button kind="quiet" onClick={onOff}>Play without mic</Button></div>
        </>
      )}
    </div>
  );
}
