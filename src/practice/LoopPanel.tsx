import { useState } from 'react';
import { troubleIn } from '@/music/cues';
import type { Piece, Timeline } from '@/music/types';
import { speedLabel } from '@/music/speeds';
import { CLEAN_TO_SPEED_UP } from '@/state/progress';
import { Button, Chip, Switch } from '@/ui/kit';
import type { CoachMode, LoopSettings } from './usePractice';

const LAPS: [string, number][] = [['3 laps', 3], ['5 laps', 5], ['Until clean', Infinity]];
const MODES: [string, CoachMode][] = [['Every lap', 'lap'], ['If I miss', 'mistake'], ['At the end', 'end']];

interface Props {
  piece: Piece;
  timeline: Timeline;
  settings: LoopSettings;
  target: number;
  onClose: () => void;
  onApply: (s: LoopSettings) => void;
}

export function LoopPanel({ piece, timeline, settings, target, onClose, onApply }: Props) {
  const [draft, setDraft] = useState(settings);
  const [anchor, setAnchor] = useState<number | null>(null);
  const patch = (p: Partial<LoopSettings>) => setDraft((d) => ({ ...d, ...p }));
  const range = (startBar: number, endBar: number) => {
    setAnchor(null);
    patch({ startBar, endBar });
  };
  const pickBar = (i: number) => {
    if (anchor !== null) return range(Math.min(anchor, i), Math.max(anchor, i));
    setAnchor(i);
    patch({ startBar: i, endBar: i });
  };
  const hard = troubleIn(piece, settings.startBar, settings.endBar).bar;

  return (
    <div className="card" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 26, gap: 22 }}>
      <div className="row between"><h1>Loop</h1><div className="row"><Button kind="quiet" onClick={onClose}>Cancel</Button><Button onClick={() => onApply(draft)}>Set loop · {draft.startBar === draft.endBar ? `bar ${draft.startBar + 1}` : `bars ${draft.startBar + 1}–${draft.endBar + 1}`}</Button></div></div>
      <div className="two">
        <div className="stack">
          <h3>Bars to repeat</h3>
          <p className="small">{anchor === null ? 'Click the first bar, then the last.' : 'Now click the last bar.'}</p>
          <div className="bars">
            {timeline.bars.map((bar) => {
              const on = bar.index >= draft.startBar && bar.index <= draft.endBar;
              const name = bar.chords.map((c) => c.chord).join(' ') || 'Riff';
              return <button key={bar.index} type="button" className={on ? 'on' : undefined} aria-pressed={on} aria-label={`Bar ${bar.index + 1}, ${name}`} onClick={() => pickBar(bar.index)}><small>{bar.index + 1}</small>{name}</button>;
            })}
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            {timeline.sections.length > 1 && timeline.sections.map((s) => <Chip key={s.id} onClick={() => range(s.startBar, s.endBar)}>{s.name}</Chip>)}
            <Chip onClick={() => range(hard, hard)}>Hard spot: bar {hard + 1}</Chip>
          </div>
        </div>
        <div className="stack" style={{ gap: 18 }}>
          <div className="stack"><h3>Repeats</h3><div className="row wrap" style={{ gap: 8 }}>{LAPS.map(([label, value]) => <Chip key={label} on={draft.laps === value} onClick={() => patch({ laps: value })}>{label}</Chip>)}</div></div>
          <div className="stack tight"><Switch checked={draft.ramp} onChange={(ramp) => patch({ ramp })}><b>Speed up as I go</b></Switch><p className="small">{CLEAN_TO_SPEED_UP} clean laps in a row take you to the next speed, up to {speedLabel(target).toLowerCase()}.</p></div>
          <div className="stack"><h3>When the coach steps in</h3><div className="row wrap" style={{ gap: 8 }}>{MODES.map(([label, value]) => <Chip key={value} on={draft.coachMode === value} onClick={() => patch({ coachMode: value })}>{label}</Chip>)}</div></div>
        </div>
      </div>
    </div>
  );
}
