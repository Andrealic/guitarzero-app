import { useEffect, useState } from 'react';
import { findPiece } from '@/music/catalog';
import type { Piece, Step } from '@/music/types';
import { go } from '@/router';
import { nextStep, stepKey } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';
import { Button, Choice, RoundButton, Stars } from '@/ui/kit';
import { SongDisc } from '@/ui/SongDisc';
import { Missing } from './Missing';

export const openStep = (piece: Piece, step: Step) => go(`${step.kind === 'shapes' ? 'shapes' : 'practice'}/${piece.id}/${step.id}`);

export function Song({ id }: { id: string }) {
  const { favorites, steps } = useStore();
  const [version, setVersion] = useState(0);
  const piece = findPiece(id);
  useEffect(() => { if (piece) actions.set({ lastPieceId: piece.id }); }, [piece]);
  if (!piece) return <Missing what="song" back="songs" label="Back to songs" />;
  const next = nextStep(piece, steps);
  const liked = favorites.includes(piece.id);

  return (
    <div className="content">
      <div className="row" style={{ gap: 26 }}>
        <SongDisc colors={piece.colors} size={140} />
        <div className="grow stack tight">
          <h1>{piece.title}</h1>
          <p>{piece.artist} · {piece.bpm} BPM</p>
          <p className="small">{piece.summary}</p>
          {piece.capo > 0 && <p className="small accent">Put your capo on fret {piece.capo}. Fret numbers count from the capo.</p>}
        </div>
        <RoundButton icon="heart" label={liked ? 'Remove from favourites' : 'Add to favourites'} on={liked} fill={liked} onClick={() => actions.toggleFavorite(piece.id)} />
      </div>
      <div className="columns">
        <div className="stack">
          <h2>Step by step</h2>
          <div className="card list">
            {piece.steps.map((step, i) => {
              const stars = steps[stepKey(piece.id, step.id)]?.stars ?? 0;
              return (
                <button key={step.id} type="button" onClick={() => openStep(piece, step)}>
                  <span className={`mark ${stars ? 'done' : step === next ? 'next' : ''}`}>{stars ? <Icon name="check" size={14} width={3} /> : i + 1}</span>
                  <span className="grow"><h3 className={step === next ? 'accent' : undefined}>{step.title}</h3><span className="small">{step.subtitle}</span></span>
                  {step.kind !== 'listen' && step.kind !== 'shapes' && <Stars n={stars} />}
                </button>
              );
            })}
          </div>
          <div><Button icon="play" onClick={() => openStep(piece, next)}>Continue: {next.title}</Button></div>
        </div>
        <div className="stack">
          <h2>Free play</h2>
          <div className="stack" role="radiogroup" aria-label="Version">{piece.arrangements.map((a, i) => <Choice key={a.id} title={a.label} body={`${piece.bpm} BPM, the whole song`} checked={i === version} onSelect={() => setVersion(i)} />)}</div>
          <p className="small">Change tempo, loop any bars or turn on the guide guitar while you play.</p>
          <div><Button kind="outline" icon="play" onClick={() => go(`practice/${piece.id}/free/${piece.arrangements[version].id}`)}>Play the song</Button></div>
        </div>
      </div>
    </div>
  );
}
