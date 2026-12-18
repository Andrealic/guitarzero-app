import { useEffect, useState, type CSSProperties } from 'react';
import { Button, IconButton, Option, StepNode } from '@/design/components';
import { useText } from '@/i18n';
import { findPiece } from '@/music/catalog';
import type { Piece, Step } from '@/music/types';
import { go } from '@/router';
import { nextStep, songMastery, stepKey } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Stars } from '@/ui/kit';
import { throwSparks } from '@/ui/sparks';
import { SongDisc } from '@/ui/SongDisc';
import { SongRing } from '@/ui/SongRing';
import { Missing } from './Missing';

export const openStep = (piece: Piece, step: Step) => go(`${step.kind === 'shapes' ? 'shapes' : 'practice'}/${piece.id}/${step.id}`);

export function Song({ id }: { id: string }) {
  const { t, say } = useText();
  const { favorites, steps } = useStore();
  const [version, setVersion] = useState(0);
  const piece = findPiece(id);
  useEffect(() => { if (piece) actions.set({ lastPieceId: piece.id }); }, [piece]);
  if (!piece) return <Missing what="song" back="songs" />;
  const next = nextStep(piece, steps);
  // The tour opens by itself on the practice screen while it is not marked as seen.
  const tour = () => {
    actions.set({ tourDone: false });
    openStep(piece, next.kind === 'shapes' ? piece.steps.find((s) => s.kind !== 'shapes') ?? next : next);
  };
  const liked = favorites.includes(piece.id);

  return (
    <div className="content">
      <div className="row song-head" style={{ '--song': piece.colors[0] } as CSSProperties}>
        <SongRing value={songMastery(piece, steps)} size={164}><SongDisc colors={piece.colors} size={140} spin /></SongRing>
        <div className="grow stack tight">
          <h1>{say(piece.title)}</h1>
          <p>{piece.artist} · {piece.bpm} BPM</p>
          <p className="ui-caption">{say(piece.summary)}</p>
          {piece.capo > 0 && <p className="ui-caption accent">{t.song.capoNote(piece.capo)}</p>}
        </div>
        <Button variant="secondary" icon="course" onClick={tour}>{t.tour.button}</Button>
        <IconButton icon="heart" shape="circle" label={liked ? t.removeFavourite : t.addFavourite} pressed={liked} fill={liked} onClick={(e) => { if (!liked) throwSparks(e.currentTarget, 'ember'); actions.toggleFavorite(piece.id); }} />
      </div>
      <div className="columns">
        <div className="stack">
          <h2>{t.song.steps}</h2>
          {/* The steps as a path: the line between two stops turns green once the first is done. */}
          <ol className="song-path">
            {piece.steps.map((step, i) => {
              const stars = steps[stepKey(piece.id, step.id)]?.stars ?? 0;
              const state = stars ? 'done' : step === next ? 'next' : 'todo';
              return (
                <li key={step.id} data-state={state}>
                  <button type="button" onClick={() => openStep(piece, step)} aria-current={step === next ? 'step' : undefined}>
                    <StepNode size="lg" state={state}>{i + 1}</StepNode>
                    <span className="grow"><h3 className={step === next ? 'accent' : undefined}>{say(step.title)}</h3><span className="ui-caption">{say(step.subtitle)}</span></span>
                    {step.kind !== 'listen' && step.kind !== 'shapes' && <Stars n={stars} />}
                  </button>
                </li>
              );
            })}
          </ol>
          <div><Button icon="play" onClick={() => openStep(piece, next)}>{t.song.resume(say(next.title))}</Button></div>
        </div>
        <div className="stack">
          <h2>{t.freePlay}</h2>
          <div className="stack" role="radiogroup" aria-label={t.song.version}>{piece.arrangements.map((a, i) => <Option key={a.id} title={say(a.label)} body={t.song.wholeSong(piece.bpm)} checked={i === version} onSelect={() => setVersion(i)} />)}</div>
          <p className="ui-caption">{t.song.freeHint}</p>
          <div><Button variant="secondary" icon="play" onClick={() => go(`practice/${piece.id}/free/${piece.arrangements[version].id}`)}>{t.song.play}</Button></div>
        </div>
      </div>
    </div>
  );
}
