import { coach, type LapReview } from '@/coach';
import type { Cue } from '@/music/cues';
import { speedLabel } from '@/music/speeds';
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
  if (!review) return <div className="full" role="status"><Avatar /><h2>Looking back at lap {lap}</h2></div>;
  const weak = review.metrics.some((m) => m.warn);
  const states = STRING_NAMES.map((_, s) => (weak && s === review.focus.string ? ('muted' as const) : ('ok' as const)));
  return (
    <div className="two" style={{ flex: 1, alignItems: 'center', maxWidth: 1240, width: '100%', margin: '0 auto' }}>
      <div className="stack">
        <div className="row between"><span className="small">Lap {lap} · bar {review.focus.bar + 1}{cue?.chord ? ` · ${cue.chord}` : ''}</span>{coach.demo && <span className="tag">Demo</span>}</div>
        <div className="panel neck"><Fretboard cue={cue} states={states} /></div>
        <div className={weak ? 'note-box weak' : 'note-box'}>{review.focus.note[0].toUpperCase() + review.focus.note.slice(1)}</div>
      </div>
      <div className="stack" style={{ gap: 18 }}>
        <div className="row"><Avatar /><div><h3>Coach · lap {lap}{Number.isFinite(totalLaps) ? ` of ${totalLaps}` : ''}</h3>{coach.demo && <span className="small">{measured ? 'The numbers are real. The advice is a sample.' : 'Sample feedback: the mic was off for this lap.'}</span>}</div></div>
        <h1>{review.headline}</h1>
        <p><b className="accent">Try this:</b> {review.tryThis}</p>
        <p><b className="good">Going well:</b> {review.goingWell}</p>
        <div className="metrics">{review.metrics.map((m) => <div key={m.label}><span className="small">{m.label}</span><b className={m.warn ? 'accent' : undefined}>{m.value}</b></div>)}</div>
        <div className="row wrap"><Button onClick={onNext}>{last ? 'See results' : `Lap ${lap + 1} · ${speedLabel(tempo)} speed`}</Button><Button kind="outline" onClick={onFocus}>Only bar {review.focus.bar + 1}</Button></div>
      </div>
    </div>
  );
}
