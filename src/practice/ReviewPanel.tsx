import { Button, Callout, Stat, Stats } from '@/design/components';
import { useText } from '@/i18n';
import { cueLabel } from '@/i18n/cueText';
import { speedAt } from '@/music/speeds';
import { Fretboard } from '@/ui/Fretboard';
import { CoachFace } from '@/ui/CoachFace';
import { AiReviewPanel } from './AiReviewPanel';
import type { LapReview } from './lapReview';
import type { AiReviewLap } from './usePractice';

interface Props {
  review: LapReview;
  lap: number;
  totalLaps: number;
  tempo: number;
  last: boolean;
  onNext: () => void;
  onFocus: () => void;
  /** The last lap, for an advanced analysis the player asks for. */
  aiReviewLap: () => AiReviewLap | null;
}

/** After a lap: what the microphone heard, and the song's own tip for the hard spot. No numbers without the microphone. */
export function ReviewPanel({ review, lap, totalLaps, tempo, last, onNext, onFocus, aiReviewLap }: Props) {
  const { t, say } = useText();
  const r = t.review;
  const { heard, trouble, cue } = review;
  return (
    <div className="two" style={{ flex: 1, alignItems: 'center', maxWidth: 1240, width: '100%', margin: '0 auto' }}>
      <div className="stack">
        <span className="ui-caption">{r.place(review.bar + 1)}{cue?.chord ? ` · ${cue.chord}` : ''}</span>
        <div className="panel neck"><Fretboard cue={cue} /></div>
        {trouble && <Callout tone="info">{say(trouble.cause)}</Callout>}
      </div>
      <div className="stack" style={{ gap: 18 }}>
        <div className="row"><CoachFace size={48} mood={review.clean ? 'happy' : 'encouraging'} /><h3>{r.title(lap, totalLaps)}</h3></div>
        <h1>{heard ? r.heard(heard.hits, heard.total) : r.done(lap)}</h1>
        {!heard && <p>{r.noMic}</p>}
        {trouble && <p><b className="accent">{r.tryThis}</b> {say(trouble.fix)}</p>}
        {heard && (
          <Stats>
            <Stat tone={review.clean ? 'info' : 'danger'} label={r.stats.heard} value={r.stats.heardValue(heard.hits, heard.total)} />
            <Stat tone="info" label={r.stats.missed} value={review.missed ? cueLabel(t, review.missed) : r.stats.nothing} />
            <Stat tone="info" label={r.stats.speed} value={t.speeds[speedAt(tempo)]} />
          </Stats>
        )}
        <div className="row wrap"><Button onClick={onNext}>{last ? r.results : r.nextLap(lap + 1, speedAt(tempo))}</Button><Button variant="secondary" onClick={onFocus}>{r.onlyBar(review.bar + 1)}</Button></div>
        <AiReviewPanel getLap={aiReviewLap} />
      </div>
    </div>
  );
}
