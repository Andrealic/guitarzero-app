import { useEffect, useRef, type CSSProperties } from 'react';
import { useText } from '@/i18n';
import { levelZone, LOUD_LEVEL, meterPosition, QUIET_LEVEL, type LevelZone } from '@/listen/level';
import type { Signal } from '@/practice/signal';

const ZONES: LevelZone[] = ['quiet', 'good', 'loud'];
/** Each frame the needle falls back by this much at most, so a strum can be read. */
const FALL = 0.8;

/** Live microphone level, with the zone it is in. Updates the page directly, without a React render. */
export function LevelMeter({ level }: { level: Signal }) {
  const { t } = useText();
  const root = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let shown = 0;
    return level.subscribe((value) => {
      shown = Math.max(value, shown * FALL);
      if (fill.current) fill.current.style.width = `${meterPosition(shown) * 100}%`;
      if (root.current) root.current.dataset.zone = levelZone(shown);
    });
  }, [level]);

  const quiet = meterPosition(QUIET_LEVEL) * 100;
  const loud = meterPosition(LOUD_LEVEL) * 100;
  return (
    <div ref={root} className="level-meter" data-zone="quiet" role="group" aria-label={t.setup.level}>
      <div className="row between"><span className="ui-caption">{t.setup.level}</span>{ZONES.map((z) => <span key={z} className="level-zone" data-for={z}>{t.setup.zones[z]}</span>)}</div>
      <div className="level-track" style={{ '--quiet': `${quiet}%`, '--loud': `${loud}%` } as CSSProperties}>
        <div ref={fill} className="level-fill" />
      </div>
    </div>
  );
}
