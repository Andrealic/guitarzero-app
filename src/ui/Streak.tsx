import { Flame } from '@/design/components';
import { flameLit, flameTier, todayStatus, type Today } from '@/state/progress';
import { useStore } from '@/state/store';
import { useText } from '@/i18n';

export function useToday(): Today {
  const { sessions, goalMinutes } = useStore();
  return todayStatus(sessions, goalMinutes, new Date());
}

/** The streak as a flame with the days on it. The ring around it is today's goal. */
export function StreakBall({ today, size }: { today: Today; size: number }) {
  return <Flame className="streak-ball" tier={flameTier(today.days)} lit={flameLit(today)} goal={today.share} size={size}>{today.days}</Flame>;
}

/** Always in the menu, on every page. It is the way to the progress page. */
export function StreakLink({ current = false }: { current?: boolean }) {
  const { t } = useText();
  const today = useToday();
  const [days, left] = [t.progress.streak(today.days), t.progress.left(today.left)];
  return (
    <a className="streak" href="#/progress" title={`${days}. ${left}`} aria-current={current ? 'page' : undefined}>
      <StreakBall today={today} size={92} />
      <span><strong>{days}</strong><small>{left}</small></span>
    </a>
  );
}
