import { useState } from 'react';
import { previewNotes } from '@/audio/engine';
import { findPiece } from '@/music/catalog';
import { chordNotes, CHORDS } from '@/music/chords';
import { fretToMidi } from '@/music/theory';
import { go } from '@/router';
import { actions } from '@/state/store';
import { ChordDiagram } from '@/ui/ChordDiagram';
import { Button, Chip } from '@/ui/kit';
import { Missing } from './Missing';

export function Shapes({ pieceId, stepId }: { pieceId: string; stepId: string }) {
  const [index, setIndex] = useState(0);
  const piece = findPiece(pieceId);
  const step = piece?.steps.find((s) => s.id === stepId);
  if (!piece || !step?.shapes) return <Missing what="chord lesson" back="songs" label="Back to songs" />;
  const name = step.shapes[index];
  const last = index === step.shapes.length - 1;
  const next = () => {
    if (!last) return setIndex(index + 1);
    actions.completeStep(piece.id, step.id, 3, 0);
    go(`song/${piece.id}`);
  };
  return (
    <div className="content">
      <div className="stack tight"><span className="eyebrow accent">{piece.title.toUpperCase()}</span><h1>{step.title}</h1>{piece.capo > 0 && <p>Capo on fret {piece.capo}</p>}</div>
      <div className="row wrap" style={{ gap: 8 }}>{step.shapes.map((c, i) => <Chip key={c} on={i === index} onClick={() => setIndex(i)}>{c}</Chip>)}</div>
      <div className="columns">
        <div className="card" style={{ alignItems: 'center', padding: 28 }}><ChordDiagram name={name} width={290} /><span className="small">1 index · 2 middle · 3 ring · 4 little finger<br />○ open string · × do not play · <a href="#/guide">all symbols</a></span></div>
        <div className="stack" style={{ gap: 20 }}>
          <h1 className="accent" style={{ fontSize: 72 }}>{name}</h1>
          {CHORDS[name].tip && <p style={{ fontSize: 17 }}>{CHORDS[name].tip}</p>}
          <div className="row wrap">
            <Button kind="outline" icon="play" onClick={() => void previewNotes(chordNotes(name).map((n) => fretToMidi(n, piece.capo)))}>Hear it</Button>
            <Button onClick={next}>{last ? 'Done' : 'Next chord'}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
