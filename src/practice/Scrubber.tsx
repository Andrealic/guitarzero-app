import { useEffect, useRef } from 'react';
import { useText } from '@/i18n';
import type { Timeline } from '@/music/types';
import type { Signal } from './signal';

interface Props {
  timeline: Timeline;
  beat: Signal;
  /** First and last song beat of the loop. */
  loop: [number, number];
  onSeek: (beat: number) => void;
  onRelease: () => void;
}

/** The bar under the score: drag it to move along the loop. */
export function Scrubber({ timeline, beat, loop, onSeek, onRelease }: Props) {
  const { t } = useText();
  const input = useRef<HTMLInputElement>(null);
  const [first, end] = loop;
  useEffect(() => beat.subscribe((b) => {
    const el = input.current;
    if (!el) return;
    const value = Math.max(first, Math.min(end - 1, b));
    el.value = String(value);
    el.style.setProperty('--at', `${((value - first) / Math.max(1, end - 1 - first)) * 100}%`);
  }), [beat, first, end]);
  const bars = timeline.bars.filter((b) => b.startBeat >= first && b.startBeat < end);

  return (
    <div className="scrubber">
      <input ref={input} type="range" min={first} max={end - 1} step="any" defaultValue={first} tabIndex={-1} aria-label={t.practice.position}
        onInput={(e) => onSeek(Number(e.currentTarget.value))} onPointerUp={onRelease} onPointerCancel={onRelease} onKeyUp={onRelease} />
      <div className="ticks" aria-hidden="true">
        {bars.map((b) => <span key={b.index} style={{ left: `${((b.startBeat - first) / Math.max(1, end - 1 - first)) * 100}%` }}>{b.index + 1}</span>)}
      </div>
    </div>
  );
}
