import { useEffect, useRef } from 'react';
import { Button, Stat, Stats } from '@/design/components';
import { useText } from '@/i18n';
import { speedAt, speedPercent } from '@/music/speeds';
import type { Piece, Step } from '@/music/types';
import { starsFor, stepKey } from '@/state/progress';
import { useStore } from '@/state/store';
import { Stars } from '@/ui/kit';
import { throwSparks } from '@/ui/sparks';
import { StreakBall, useToday } from '@/ui/Streak';
import type { Practice } from './usePractice';

/** The end of a session: stars, numbers and what it did for the streak. */
export function ResultsPanel({ piece, step, practice: p, onLeave }: { piece: Piece; step: Step | null; practice: Practice; onLeave: () => void }) {
  const { t } = useText();
  const r = t.results;
  const today = useToday();
  const { steps } = useStore();
  const top = useRef<HTMLDivElement>(null);
  const clean = p.laps.filter((l) => l.rating === 'clean');
  const best = Math.max(0, ...clean.map((l) => l.tempo));
  const stars = step && !p.listen ? starsFor(best) : 0;
  const earlier = step ? steps[stepKey(piece.id, step.id)]?.stars ?? 0 : 0;
  const { title, body } = p.listen ? r.listened : !step ? r.song : stars === 3 ? r.target : stars > 0 ? r.close : r.keepGoing;
  // Clean, but not yet at full speed: the next try is offered at full speed. The speed never changes by itself.
  const toFull = stars > 0 && stars < 3 ? () => {
    p.setTempo(speedPercent('full'));
    p.applySettings(p.settings);
  } : null;

  // After the last star has landed.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (stars === 3) throwSparks(top.current, 'confetti', 110);
      else if (stars > 0) throwSparks(top.current, 'ember', 40);
    }, 750);
    return () => clearTimeout(timer);
  }, [stars]);

  return (
    <div className="full results">
      <div ref={top}>{step && !p.listen && <Stars n={Math.max(stars, earlier)} size={54} />}</div>
      <h1>{title}</h1>
      <p>{body}</p>
      {!p.listen && <Stats style={{ width: 480, maxWidth: '100%' }}><Stat tone="reward" icon="loop" label={r.laps} value={p.laps.length} /><Stat tone="success" icon="check" label={r.clean} value={clean.length} /><Stat tone="info" icon="metronome" label={r.best} value={best ? t.speeds[speedAt(best)] : '–'} /></Stats>}
      <div className={today.justMet ? 'row fire met' : 'row fire'}>
        <StreakBall today={today} size={78} />
        <div><h3>{today.justMet ? t.progress.goalMet : t.progress.streak(today.days)}</h3><span className="ui-caption">{today.justMet ? t.progress.streak(today.days) : t.progress.left(today.left)}</span></div>
      </div>
      <div className="row wrap">
        <Button size="lg" variant="secondary" onClick={() => p.applySettings(p.settings)}>{r.again}</Button>
        {toFull && <Button size="lg" icon="play" onClick={toFull}>{r.toFull}</Button>}
        <Button size="lg" variant={toFull ? 'secondary' : 'primary'} onClick={onLeave}>{r.next}</Button>
      </div>
    </div>
  );
}
