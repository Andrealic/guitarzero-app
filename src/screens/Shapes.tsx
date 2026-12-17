import { useState } from 'react';
import { previewNotes } from '@/audio/engine';
import { Button, Card, Chip } from '@/design/components';
import { useText } from '@/i18n';
import { findPiece } from '@/music/catalog';
import { chordNotes, CHORDS } from '@/music/chords';
import { fretToMidi } from '@/music/theory';
import { go } from '@/router';
import { actions } from '@/state/store';
import { ChordDiagram } from '@/ui/ChordDiagram';
import { Missing } from './Missing';

export function Shapes({ pieceId, stepId }: { pieceId: string; stepId: string }) {
  const { t, say } = useText();
  const [index, setIndex] = useState(0);
  const piece = findPiece(pieceId);
  const step = piece?.steps.find((s) => s.id === stepId);
  if (!piece || !step?.shapes) return <Missing what="shapes" back="songs" />;
  const name = step.shapes[index];
  const { tip } = CHORDS[name];
  const last = index === step.shapes.length - 1;
  const next = () => {
    if (!last) return setIndex(index + 1);
    actions.completeStep(piece.id, step.id, 3, 0);
    go(`song/${piece.id}`);
  };
  return (
    <div className="content">
      <div className="stack tight"><span className="ui-eyebrow accent">{say(piece.title)}</span><h1>{say(step.title)}</h1>{piece.capo > 0 && <p>{t.capo(piece.capo)}</p>}</div>
      <div className="row wrap" style={{ gap: 8 }}>{step.shapes.map((c, i) => <Chip key={c} selected={i === index} onClick={() => setIndex(i)}>{c}</Chip>)}</div>
      <div className="columns">
        <Card padding="lg" style={{ alignItems: 'center' }}><ChordDiagram name={name} width={290} /><span className="ui-caption">{t.shapes.fingers}<br />{t.shapes.marks} · <a href="#/guide">{t.shapes.allSymbols}</a></span></Card>
        <div className="stack" style={{ gap: 20 }}>
          <h1 className="ui-display accent" style={{ fontSize: 72 }}>{name}</h1>
          {tip && <p style={{ fontSize: 17 }}>{say(tip)}</p>}
          <div className="row wrap">
            <Button variant="secondary" icon="play" onClick={() => void previewNotes(chordNotes(name).map((n) => fretToMidi(n, piece.capo)))}>{t.hear}</Button>
            <Button onClick={next}>{last ? t.shapes.done : t.shapes.next}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
