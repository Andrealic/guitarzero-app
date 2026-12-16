import { useEffect, useRef } from 'react';
import { useText } from '@/i18n';
import { speedAt } from '@/music/speeds';
import type { Piece, Step } from '@/music/types';
import { starsFor, stepKey } from '@/state/progress';
import { useStore } from '@/state/store';
import { Button, Stars } from '@/ui/kit';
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
  const fire = useRef<HTMLDivElement>(null);
  const clean = p.laps.filter((l) => l.rating === 'clean');
  const best = Math.max(0, ...clean.map((l) => l.tempo));
  const stars = step && !p.listen ? starsFor(best, step.targetTempo) : 0;
  const earlier = step ? steps[stepKey(piece.id, step.id)]?.stars ?? 0 : 0;
  const { title, body } = p.listen ? r.listened : !step ? r.song : stars === 3 ? r.target : stars > 0 ? { ...r.close, body: r.close.body(speedAt(step.targetTempo)) } : r.keepGoing;

  // After the last star has landed.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (stars === 3) throwSparks(top.current, 'confetti', 110);
      else if (stars > 0) throwSparks(top.current, 'ember', 40);
      if (today.justMet) throwSparks(fire.current, 'confetti', 90);
    }, 750);
    return () => clearTimeout(timer);
  }, [stars, today.justMet]);

  return (
    <div className="full results">
      <div ref={top}>{step && !p.listen && <Stars n={Math.max(stars, earlier)} size={54} />}</div>
      <h1>{title}</h1>
      <p>{body}</p>
      {!p.listen && <div className="metrics" style={{ width: 480 }}><div><span className="small">{r.laps}</span><b>{p.laps.length}</b></div><div><span className="small">{r.clean}</span><b>{clean.length}</b></div><div><span className="small">{r.best}</span><b>{best ? t.speeds[speedAt(best)] : '–'}</b></div></div>}
      <div className={today.justMet ? 'row fire met' : 'row fire'}>
        <div ref={fire}><StreakBall today={today} size={78} /></div>
        <div><h3>{today.justMet ? t.progress.goalMet : t.progress.streak(today.days)}</h3><span className="small">{today.justMet ? t.progress.streak(today.days) : t.progress.left(today.left)}</span></div>
      </div>
      <div className="row"><Button kind="outline" onClick={() => p.applySettings(p.settings)}>{r.again}</Button><Button onClick={onLeave}>{r.next}</Button></div>
    </div>
  );
}
