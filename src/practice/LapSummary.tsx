import { useEffect, useRef, useState } from 'react';
import { useText } from '@/i18n';
import { Icon } from '@/ui/Icon';
import { throwSparks } from '@/ui/sparks';
import type { LapSummary } from './usePractice';

/** How long the summary stays on the stage. */
const SHOWN_MS = 5000;

/** A short word on the lap just rated, at the top of the stage. Give it a new key for each lap. */
export function LapSummaryBar({ summary, bpm }: { summary: LapSummary; bpm: number }) {
  const { t: { practice: { summary: t } } } = useText();
  const up = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(true);
  useEffect(() => {
    // Sparks check calm() themselves: nothing flies for people who ask for less movement.
    if (summary.tempoUp) throwSparks(up.current, 'reward', 30);
    const id = setTimeout(() => setShown(false), SHOWN_MS);
    return () => clearTimeout(id);
  }, [summary]);
  if (!shown) return null;
  const at = (percent: number) => Math.round((bpm * percent) / 100);
  const heard = summary.heard && summary.heard.total > 0 ? summary.heard : null;
  return (
    <div className="lap-summary" role="status" data-rating={summary.rating}>
      <span className="ui-eyebrow">{t.lap(summary.lap + 1)}</span>
      <b>{summary.rating === 'clean' ? t.clean : t.retry}</b>
      {heard && <span>{t.heard(heard.hits, heard.total)}</span>}
      <span>{t.tempo(at(summary.tempo))}</span>
      {summary.tempoUp && <span ref={up} className="tempo-up"><Icon name="star" size={16} width={2.4} />{t.tempoUp(at(summary.tempoUp))}</span>}
    </div>
  );
}
