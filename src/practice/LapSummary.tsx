import { useEffect, useState } from 'react';
import { useText } from '@/i18n';
import type { LapSummary } from './usePractice';

/** How long the summary stays on the stage. */
const SHOWN_MS = 5000;

/** A short word on the lap just rated, at the top of the stage. Give it a new key for each lap. */
export function LapSummaryBar({ summary, bpm }: { summary: LapSummary; bpm: number }) {
  const { t: { practice: { summary: t } } } = useText();
  const [shown, setShown] = useState(true);
  useEffect(() => {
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
    </div>
  );
}
