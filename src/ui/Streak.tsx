import { useEffect, useLayoutEffect, useState } from 'react';
import { Flame } from '@/design/components';
import { flameLit, flameTier, todayStatus, type Today } from '@/state/progress';
import { useStore } from '@/state/store';
import { useText } from '@/i18n';
import { calm } from './motion';

export function useToday(): Today {
  const { sessions, goalMinutes } = useStore();
  return todayStatus(sessions, goalMinutes, new Date());
}

/** The streak as a flame with the days on it. The ring around it is today's goal. `ignite` lights it up with a burst. */
export function StreakBall({ today, size, ignite }: { today: Today; size: number; ignite?: boolean }) {
  return <Flame className="streak-ball" tier={flameTier(today.days)} lit={flameLit(today)} goal={today.share} ignite={ignite} size={size}>{today.days}</Flame>;
}

/** Set by the moment for today's goal. In this page only: a reload or another browser does not repeat it. */
let lightUp = false;

/** The flame in the menu lights up once, the next time it is drawn. */
export function lightUpMenuFlame() {
  lightUp = true;
}

/** How long the light-up lasts, so a later change of the flame does not play it again. */
const IGNITE_MS = 1500;

/** Always in the menu, on every page. It is the way to the progress page. */
export function StreakLink({ current = false }: { current?: boolean }) {
  const { t } = useText();
  const today = useToday();
  const [days, left] = [t.progress.streak(today.days), t.progress.left(today.left)];
  const [ignite, setIgnite] = useState(false);
  // Before the first paint, so the flame does not show lit and then start again.
  useLayoutEffect(() => {
    const due = lightUp;
    lightUp = false;
    if (due && !calm()) setIgnite(true);
  }, []);
  useEffect(() => {
    if (!ignite) return;
    const timer = window.setTimeout(() => setIgnite(false), IGNITE_MS);
    return () => clearTimeout(timer);
  }, [ignite]);
  return (
    <a className="streak" href="#/progress" title={`${days}. ${left}`} aria-current={current ? 'page' : undefined}>
      <StreakBall today={today} size={92} ignite={ignite} />
      <span><strong>{days}</strong><small>{left}</small></span>
    </a>
  );
}
