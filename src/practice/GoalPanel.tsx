import { useEffect, useRef, useState } from 'react';
import { playCheer } from '@/audio/engine';
import { Button, Flame } from '@/design/components';
import { useText } from '@/i18n';
import { flameTier, nextFlame, type GoalMoment } from '@/state/progress';
import { Mascot } from '@/ui/Mascot';
import { calm } from '@/ui/motion';
import { throwSparks } from '@/ui/sparks';
import { lightUpMenuFlame } from '@/ui/Streak';

/** How the moment unfolds: the ring closes, the old number leaves, then the flame lights up. */
type Step = 'wait' | 'close' | 'turn' | 'lit';
const STEPS: [Step, number][] = [['close', 300], ['turn', 1400], ['lit', 1600]];

/** Today's goal is met. Once a day, before the results, the streak flame lights up and the mascot cheers. DESIGN.md: Goal moment. */
export function GoalPanel({ moment, onContinue }: { moment: GoalMoment; onContinue: () => void }) {
  const { t } = useText();
  const fire = t.progress.fire;
  const [step, setStep] = useState<Step>(() => (calm() ? 'lit' : 'wait'));
  const flame = useRef<HTMLDivElement>(null);
  const lit = step === 'lit';
  const days = lit ? moment.to : moment.from;
  const next = nextFlame(moment.to);
  const title = !moment.grew ? t.progress.streak(moment.to) : flameTier(moment.to) === 5 ? t.goal.blue(moment.to) : t.goal.grows(moment.to);
  const then = moment.grew ? (next ? t.goal.again(next.missing, next.blue) : t.goal.keep) : next ? fire.next(next.missing, next.blue) : fire.top;

  useEffect(() => {
    lightUpMenuFlame();
    if (calm()) return;
    const timers = STEPS.map(([to, ms]) => window.setTimeout(() => setStep(to), ms));
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (!lit) return;
    throwSparks(flame.current, 'confetti', moment.grew ? 150 : 90);
    void playCheer();
  }, [lit, moment.grew]);

  return (
    <div className="full goal" data-step={step}>
      <div className="goal-scene">
        <Mascot size={112} mood={lit ? 'cheering' : 'neutral'} extras />
        <div ref={flame}><Flame tier={flameTier(days)} lit={lit} ignite goal={step === 'wait' ? moment.share : 1} size={moment.grew ? 232 : 176}>{days}</Flame></div>
      </div>
      <div className="goal-words">
        <span className="ui-eyebrow">{t.progress.goalMet}</span>
        <h1>{title}</h1>
        <p>{then}</p>
      </div>
      <Button size="lg" onClick={onContinue}>{t.results.next}</Button>
    </div>
  );
}
