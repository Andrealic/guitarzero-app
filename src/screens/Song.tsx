import { useEffect, useState } from 'react';
import { useText } from '@/i18n';
import { findPiece } from '@/music/catalog';
import type { Piece, Step } from '@/music/types';
import { go } from '@/router';
import { nextStep, stepKey } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';
import { Button, Choice, RoundButton, Stars } from '@/ui/kit';
import { throwSparks } from '@/ui/sparks';
import { SongDisc } from '@/ui/SongDisc';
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
      <div className="row" style={{ gap: 26 }}>
        <SongDisc colors={piece.colors} size={140} spin />
        <div className="grow stack tight">
          <h1>{say(piece.title)}</h1>
          <p>{piece.artist} · {piece.bpm} BPM</p>
          <p className="small">{say(piece.summary)}</p>
          {piece.capo > 0 && <p className="small accent">{t.song.capoNote(piece.capo)}</p>}
        </div>
        <Button kind="outline" icon="course" onClick={tour}>{t.tour.button}</Button>
        <RoundButton icon="heart" label={liked ? t.removeFavourite : t.addFavourite} on={liked} fill={liked} onClick={(e) => { if (!liked) throwSparks(e.currentTarget, 'ember'); actions.toggleFavorite(piece.id); }} />
      </div>
      <div className="columns">
        <div className="stack">
          <h2>{t.song.steps}</h2>
          <div className="card list">
            {piece.steps.map((step, i) => {
              const stars = steps[stepKey(piece.id, step.id)]?.stars ?? 0;
              return (
                <button key={step.id} type="button" onClick={() => openStep(piece, step)}>
                  <span className={`mark ${stars ? 'done' : step === next ? 'next' : ''}`}>{stars ? <Icon name="check" size={14} width={3} /> : i + 1}</span>
                  <span className="grow"><h3 className={step === next ? 'accent' : undefined}>{say(step.title)}</h3><span className="small">{say(step.subtitle)}</span></span>
                  {step.kind !== 'listen' && step.kind !== 'shapes' && <Stars n={stars} />}
                </button>
              );
            })}
          </div>
          <div><Button icon="play" onClick={() => openStep(piece, next)}>{t.song.resume(say(next.title))}</Button></div>
        </div>
        <div className="stack">
          <h2>{t.freePlay}</h2>
          <div className="stack" role="radiogroup" aria-label={t.song.version}>{piece.arrangements.map((a, i) => <Choice key={a.id} title={say(a.label)} body={t.song.wholeSong(piece.bpm)} checked={i === version} onSelect={() => setVersion(i)} />)}</div>
          <p className="small">{t.song.freeHint}</p>
          <div><Button kind="outline" icon="play" onClick={() => go(`practice/${piece.id}/free/${piece.arrangements[version].id}`)}>{t.song.play}</Button></div>
        </div>
      </div>
    </div>
  );
}
