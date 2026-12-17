import { coach, type LapReview } from '@/coach';
import { Avatar, Badge, Button, Callout, Stat } from '@/design/components';
import { useText } from '@/i18n';
import type { Cue } from '@/music/cues';
import { speedAt } from '@/music/speeds';
import { STRING_NAMES } from '@/music/theory';
import { Fretboard } from '@/ui/Fretboard';

interface Props {
  review: LapReview | null;
  lap: number;
  totalLaps: number;
  tempo: number;
  /** The numbers come from the microphone. */
  measured: boolean;
  cue: Cue | undefined;
  last: boolean;
  onNext: () => void;
  onFocus: () => void;
}

export function ReviewPanel({ review, lap, totalLaps, tempo, measured, cue, last, onNext, onFocus }: Props) {
  const { t: { review: t, demo } } = useText();
  if (!review) return <div className="full" role="status"><Avatar size={56} /><h2>{t.loading(lap)}</h2></div>;
  const weak = review.metrics.some((m) => m.warn);
  const states = STRING_NAMES.map((_, s) => (weak && s === review.focus.string ? ('muted' as const) : ('ok' as const)));
  return (
    <div className="two" style={{ flex: 1, alignItems: 'center', maxWidth: 1240, width: '100%', margin: '0 auto' }}>
      <div className="stack">
        <div className="row between"><span className="ui-caption">{t.place(lap, review.focus.bar + 1)}{cue?.chord ? ` · ${cue.chord}` : ''}</span>{coach.demo && <Badge tone="coach">{demo}</Badge>}</div>
        <div className="panel neck"><Fretboard cue={cue} states={states} /></div>
        <Callout tone={weak ? 'danger' : 'success'} icon={weak ? 'alert' : 'check'}>{review.focus.note[0].toUpperCase() + review.focus.note.slice(1)}</Callout>
      </div>
      <div className="stack" style={{ gap: 18 }}>
        <div className="row"><Avatar size={48} /><div><h3>{t.title(lap, totalLaps)}</h3>{coach.demo && <span className="ui-caption">{measured ? t.measured : t.sample}</span>}</div></div>
        <h1>{review.headline}</h1>
        <p><b className="accent">{t.tryThis}</b> {review.tryThis}</p>
        <p><b className="good">{t.goingWell}</b> {review.goingWell}</p>
        <div className="stats">{review.metrics.map((m) => <Stat key={m.label} tone={m.warn ? 'danger' : 'info'} label={m.label} value={m.value} />)}</div>
        <div className="row wrap"><Button onClick={onNext}>{last ? t.results : t.nextLap(lap + 1, speedAt(tempo))}</Button><Button variant="secondary" onClick={onFocus}>{t.onlyBar(review.focus.bar + 1)}</Button></div>
      </div>
    </div>
  );
}
