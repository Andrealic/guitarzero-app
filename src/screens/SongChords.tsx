import { useState } from 'react';
import { Button, Callout, Chip } from '@/design/components';
import { useText } from '@/i18n';
import { CHORDS } from '@/music/chords';
import type { Piece, Step } from '@/music/types';
import { chordsLeft } from '@/state/progress';
import { ChordDiagram } from '@/ui/ChordDiagram';
import { ChordTry } from '@/ui/ChordTry';
import { Icon } from '@/ui/Icon';

export interface SongChordsProps {
  piece: Piece;
  /** A shapes step: its chords are the ones to learn. */
  step: Step;
  /** The step was done before. */
  done: boolean;
  /** Marks the step as done. Called once, when the last chord is heard or the player says they know them. */
  onDone: () => void;
  /** Opens the next step, when there is one. */
  onNext?: () => void;
}

/**
 * The chords of a song, in the panel of the song page: pick one, look at the
 * shape, hear it and try it. The step is done when every chord was heard once.
 * What was heard counts only while the panel is open, and the sound is not kept.
 */
export function SongChords({ piece, step, done, onDone, onNext }: SongChordsProps) {
  const { t, say } = useText();
  const shapes = step.shapes ?? [];
  const [name, setName] = useState(shapes[0]);
  const [heard, setHeard] = useState<ReadonlySet<string>>(new Set());
  const [finished, setFinished] = useState(false);

  const finish = () => {
    setFinished(true);
    onDone();
  };
  const recognised = (chord: string) => {
    if (heard.has(chord)) return;
    const now = new Set(heard).add(chord);
    setHeard(now);
    if (!finished && chordsLeft(shapes, now).length === 0) finish();
  };

  if (!name) return null;
  const { tip } = CHORDS[name];
  return (
    <div className="stack">
      {piece.capo > 0 && <p className="ui-caption accent">{t.capo(piece.capo)}</p>}
      <div className="row wrap" style={{ gap: 8 }}>
        {shapes.map((c) => (
          <Chip key={c} selected={c === name} onClick={() => setName(c)} aria-label={heard.has(c) ? t.shapes.heard(c) : undefined}>
            {heard.has(c) && <Icon name="check" size={16} />}{c}
          </Chip>
        ))}
      </div>
      <div className="stack tight" style={{ alignItems: 'center' }}>
        <h2 className="accent">{name}</h2>
        <ChordDiagram name={name} width={200} />
        <span className="ui-caption">{t.shapes.fingers}<br />{t.shapes.marks} · <a href="#/guide">{t.shapes.allSymbols}</a></span>
      </div>
      {tip && <p>{say(tip)}</p>}
      <ChordTry chord={name} capo={piece.capo} onRecognised={recognised} />
      {finished ? (
        <Callout tone="success" icon="check" title={t.shapes.allHeard}>
          {onNext && <div><Button icon="next" onClick={onNext}>{t.shapes.nextStep}</Button></div>}
        </Callout>
      ) : !done && (
        <>
          <p className="ui-caption">{t.shapes.hint}</p>
          <div><Button variant="secondary" icon="check" onClick={finish}>{t.shapes.knowThem}</Button></div>
        </>
      )}
    </div>
  );
}
