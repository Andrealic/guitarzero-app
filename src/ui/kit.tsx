import { Segmented, Stars as StarRow } from '@/design/components';
import { useText } from '@/i18n';
import { speedPercent, STEP_SPEEDS, type StepSpeed } from '@/music/speeds';
import { speedDone } from '@/state/progress';
import { Icon } from './Icon';

/** Stars with their words. The other components come from the design system in src/design, which holds no words. */
export function Stars({ n, size = 16 }: { n: number; size?: number }) {
  const { t } = useText();
  return <StarRow n={n} size={size} label={t.stars(n)} />;
}

/** The two speeds of a step, as tabs. A speed already played clean shows a check. */
export function SpeedTabs({ bpm, stars, value, onChange }: { bpm: number; stars: number; value: StepSpeed; onChange: (speed: StepSpeed) => void }) {
  const { t } = useText();
  return (
    <Segmented className="speed-tabs" label={t.practice.speed} value={value} onChange={onChange}
      options={STEP_SPEEDS.map((id) => ({
        value: id,
        label: <>{speedDone(stars, id) && <Icon name="check" size={14} width={3} color="var(--color-success-text)" />}{t.speeds[id]}</>,
        hint: `${Math.round((bpm * speedPercent(id)) / 100)} BPM`,
      }))} />
  );
}
