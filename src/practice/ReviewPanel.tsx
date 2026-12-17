import { coach, type LapReview } from '@/coach';
import { Badge, Button, Callout, Stat, Stats } from '@/design/components';
import { useText } from '@/i18n';
import type { Cue } from '@/music/cues';
import { speedAt } from '@/music/speeds';
import { STRING_NAMES } from '@/music/theory';
import { Fretboard } from '@/ui/Fretboard';
import { Mascot } from '@/ui/Mascot';
import type { LapInput } from '@/coach/astra/review';
import { AstraPanel } from './AstraPanel';

interface Props {
  review: LapReview | null;
  lap: number;
  totalLaps: number;
  tempo: number;
  /** The numbers come from the microphone. */
  measured: boolean;
  /** The lap was rated clean, by the player or from what the microphone heard. The coach's mood follows it, not the numbers. */
  clean: boolean;
  cue: Cue | undefined;
  last: boolean;
  onNext: () => void;
  onFocus: () => void;
  /** The last lap as GPT-6.3 Astra would get it, for an analysis the player asks for. */
  astraLap: () => LapInput | null;
}

export function ReviewPanel({ review, lap, totalLaps, tempo, measured, clean, cue, last, onNext, onFocus, astraLap }: Props) {
  const { t: { review: t, demo } } = useText();
  if (!review) return <div className="full" role="status"><Mascot size={56} mood="listening" /><h2>{t.loading(lap)}</h2></div>;
  const weak = review.metrics.some((m) => m.warn);
  const states = STRING_NAMES.map((_, s) => (weak && s === review.focus.string ? ('muted' as const) : ('ok' as const)));
  return (
    <div className="two" style={{ flex: 1, alignItems: 'center', maxWidth: 1240, width: '100%', margin: '0 auto' }}>
      <div className="stack">
        <div className="row between wrap"><span className="ui-caption">{t.place(lap, review.focus.bar + 1)}{cue?.chord ? ` · ${cue.chord}` : ''}</span>{coach.demo && <Badge tone="coach">{demo}</Badge>}</div>
        <div className="panel neck"><Fretboard cue={cue} states={states} /></div>
        <Callout tone={weak ? 'danger' : 'success'} icon={weak ? 'alert' : 'check'}>{review.focus.note[0].toUpperCase() + review.focus.note.slice(1)}</Callout>
      </div>
      <div className="stack" style={{ gap: 18 }}>
        <div className="row"><Mascot size={48} mood={clean ? 'happy' : 'encouraging'} /><div><h3>{t.title(lap, totalLaps)}</h3>{coach.demo && <span className="ui-caption">{measured ? t.measured : t.sample}</span>}</div></div>
        <h1>{review.headline}</h1>
        <p><b className="accent">{t.tryThis}</b> {review.tryThis}</p>
        <p><b className="good">{t.goingWell}</b> {review.goingWell}</p>
        <Stats>{review.metrics.map((m) => <Stat key={m.label} tone={m.warn ? 'danger' : 'info'} label={m.label} value={m.value} />)}</Stats>
        <div className="row wrap"><Button onClick={onNext}>{last ? t.results : t.nextLap(lap + 1, speedAt(tempo))}</Button><Button variant="secondary" onClick={onFocus}>{t.onlyBar(review.focus.bar + 1)}</Button></div>
        <AstraPanel getLap={astraLap} />
      </div>
    </div>
  );
}
