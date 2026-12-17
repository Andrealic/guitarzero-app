import { useState } from 'react';
import { Button, Card, Chip, Switch } from '@/design/components';
import { useText } from '@/i18n';
import { troubleIn } from '@/music/cues';
import type { Piece, Timeline } from '@/music/types';
import { speedAt } from '@/music/speeds';
import { CLEAN_TO_SPEED_UP } from '@/state/progress';
import type { CoachMode, LoopSettings } from './usePractice';

const LAPS = [3, 5, Infinity];
const MODES: CoachMode[] = ['lap', 'mistake', 'end'];

interface Props {
  piece: Piece;
  timeline: Timeline;
  settings: LoopSettings;
  target: number;
  onClose: () => void;
  onApply: (s: LoopSettings) => void;
}

export function LoopPanel({ piece, timeline, settings, target, onClose, onApply }: Props) {
  const { t: { loop: t }, say } = useText();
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
    <Card padding="lg" style={{ flex: 1, minHeight: 0, overflowY: 'auto', gap: 24 }}>
      <div className="row between wrap"><h1>{t.title}</h1><div className="row wrap"><Button variant="ghost" onClick={onClose}>{t.cancel}</Button><Button onClick={() => onApply(draft)}>{t.apply(draft.startBar + 1, draft.endBar + 1)}</Button></div></div>
      <div className="two">
        <div className="stack">
          <h3>{t.bars}</h3>
          <p className="ui-caption">{anchor === null ? t.pickFirst : t.pickLast}</p>
          <div className="bars">
            {timeline.bars.map((bar) => {
              const on = bar.index >= draft.startBar && bar.index <= draft.endBar;
              const name = bar.chords.map((c) => c.chord).join(' ') || t.riff;
              return <button key={bar.index} type="button" aria-pressed={on} aria-label={t.bar(bar.index + 1, name)} onClick={() => pickBar(bar.index)}><small>{bar.index + 1}</small>{name}</button>;
            })}
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            {timeline.sections.length > 1 && timeline.sections.map((s) => <Chip key={s.id} onClick={() => range(s.startBar, s.endBar)}>{say(s.name)}</Chip>)}
            <Chip onClick={() => range(hard, hard)}>{t.hardSpot(hard + 1)}</Chip>
          </div>
        </div>
        <div className="stack" style={{ gap: 18 }}>
          <div className="stack"><h3>{t.repeats}</h3><div className="row wrap" style={{ gap: 8 }}>{LAPS.map((value) => <Chip key={value} selected={draft.laps === value} onClick={() => patch({ laps: value })}>{t.laps(value)}</Chip>)}</div></div>
          <div className="stack tight"><Switch checked={draft.ramp} onChange={(ramp) => patch({ ramp })}><b>{t.ramp}</b></Switch><p className="ui-caption">{t.rampBody(CLEAN_TO_SPEED_UP, speedAt(target))}</p></div>
          <div className="stack"><h3>{t.coach}</h3><div className="row wrap" style={{ gap: 8 }}>{MODES.map((value) => <Chip key={value} selected={draft.coachMode === value} onClick={() => patch({ coachMode: value })}>{t.coachModes[value]}</Chip>)}</div></div>
        </div>
      </div>
    </Card>
  );
}
