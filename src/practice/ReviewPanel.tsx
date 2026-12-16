import { coach, type LapReview } from '@/coach';
import { useText } from '@/i18n';
import type { Cue } from '@/music/cues';
import { speedAt } from '@/music/speeds';
import { STRING_NAMES } from '@/music/theory';
import { Fretboard } from '@/ui/Fretboard';
import { Avatar, Button } from '@/ui/kit';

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
  if (!review) return <div className="full" role="status"><Avatar /><h2>{t.loading(lap)}</h2></div>;
  const weak = review.metrics.some((m) => m.warn);
  const states = STRING_NAMES.map((_, s) => (weak && s === review.focus.string ? ('muted' as const) : ('ok' as const)));
  return (
    <div className="two" style={{ flex: 1, alignItems: 'center', maxWidth: 1240, width: '100%', margin: '0 auto' }}>
      <div className="stack">
        <div className="row between"><span className="small">{t.place(lap, review.focus.bar + 1)}{cue?.chord ? ` · ${cue.chord}` : ''}</span>{coach.demo && <span className="tag">{demo}</span>}</div>
        <div className="panel neck"><Fretboard cue={cue} states={states} /></div>
        <div className={weak ? 'note-box weak' : 'note-box'}>{review.focus.note[0].toUpperCase() + review.focus.note.slice(1)}</div>
      </div>
      <div className="stack" style={{ gap: 18 }}>
        <div className="row"><Avatar /><div><h3>{t.title(lap, totalLaps)}</h3>{coach.demo && <span className="small">{measured ? t.measured : t.sample}</span>}</div></div>
        <h1>{review.headline}</h1>
        <p><b className="accent">{t.tryThis}</b> {review.tryThis}</p>
        <p><b className="good">{t.goingWell}</b> {review.goingWell}</p>
        <div className="metrics">{review.metrics.map((m) => <div key={m.label}><span className="small">{m.label}</span><b className={m.warn ? 'accent' : undefined}>{m.value}</b></div>)}</div>
        <div className="row wrap"><Button onClick={onNext}>{last ? t.results : t.nextLap(lap + 1, speedAt(tempo))}</Button><Button kind="outline" onClick={onFocus}>{t.onlyBar(review.focus.bar + 1)}</Button></div>
      </div>
    </div>
  );
}
