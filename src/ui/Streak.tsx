import { BLUE_FIRE_DAYS, heat, todayStatus, type Today } from '@/state/progress';
import { useStore } from '@/state/store';
import { useText } from '@/i18n';
import { Fireball } from './Fireball';

export function useToday(): Today {
  const { sessions, goalMinutes } = useStore();
  return todayStatus(sessions, goalMinutes, new Date());
}

/** The streak as a ball of fire with the days inside. The ring around it is today's goal. */
export function StreakBall({ today, size }: { today: Today; size: number }) {
  return (
    <div className={today.days ? 'streak-ball lit' : 'streak-ball'} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx={50} cy={50} r={46} pathLength={1} />
        <circle className="done" cx={50} cy={50} r={46} pathLength={1} strokeDasharray={`${today.share} 1`} />
      </svg>
      <Fireball size={Math.round(size * 1.5)} heat={heat(today)} blue={today.days >= BLUE_FIRE_DAYS} />
      <b>{today.days}</b>
    </div>
  );
}

/** Always in the menu, on every page. */
export function StreakLink() {
  const { t } = useText();
  const today = useToday();
  const [days, left] = [t.progress.streak(today.days), t.progress.left(today.left)];
  return (
    <a className="streak" href="#/progress" title={`${days}. ${left}`}>
      <StreakBall today={today} size={92} />
      <span><strong>{days}</strong><small>{left}</small></span>
    </a>
  );
}
