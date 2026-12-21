import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Button, Card, IconButton, Segmented, StepNode } from '@/design/components';
import { useText } from '@/i18n';
import { findPiece } from '@/music/catalog';
import { speedAt } from '@/music/speeds';
import type { Piece, Step } from '@/music/types';
import { go } from '@/router';
import { nextStep, songMastery, stepKey } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';
import { Stars } from '@/ui/kit';
import { useMedia } from '@/ui/useMedia';
import { throwSparks } from '@/ui/sparks';
import { SongDisc } from '@/ui/SongDisc';
import { SongRing } from '@/ui/SongRing';
import { Missing } from './Missing';

/** The id that picks the whole song in the list, next to the step ids. */
const FREE = 'free';
/** Nothing open: only on a narrow screen, after closing the open line. */
const NONE = 'none';

export const openStep = (piece: Piece, step: Step) => go(`${step.kind === 'shapes' ? 'shapes' : 'practice'}/${piece.id}/${step.id}`);

export function Song({ id }: { id: string }) {
  const { t, say } = useText();
  const { favorites, steps } = useStore();
  const [version, setVersion] = useState(0);
  // What the right column shows: the whole song, or one step. Nothing chosen yet means the next step.
  const [chosen, setChosen] = useState<string | null>(null);
  // On a narrow screen the detail opens under the chosen line, and a second tap closes it.
  const narrow = useMedia('(max-width: 900px)');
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
  const free = chosen === FREE;
  const closed = chosen === NONE;
  const step = piece.steps.find((s) => s.id === chosen) ?? next;
  const choose = (id: string, on: boolean) => setChosen(narrow && on ? NONE : id);
  const stepStars = steps[stepKey(piece.id, step.id)]?.stars ?? 0;
  const scored = step.kind !== 'listen' && step.kind !== 'shapes';

  // The detail sits in a card beside the list, or in a drawer inside the open line.
  const frame = (children: ReactNode) => (narrow ? <div className="stack song-drawer">{children}</div> : <Card padding="lg" className="stack song-detail">{children}</Card>);
  const detail = free ? frame(
    <>
      {!narrow && <h2>{t.freePlay}</h2>}
      {!narrow && <p className="ui-caption">{t.song.wholeSong(piece.bpm)}</p>}
      {piece.arrangements.length > 1 && <Segmented label={t.song.version} value={version} onChange={setVersion} options={piece.arrangements.map((a, i) => ({ value: i, label: say(a.label) }))} />}
      <p className="ui-caption">{t.song.freeHint}</p>
      <div><Button icon="play" onClick={() => go(`practice/${piece.id}/free/${piece.arrangements[version].id}`)}>{t.song.play}</Button></div>
    </>
  ) : frame(
    <>
      {!narrow && <span className="ui-caption">{t.song.stepOf(piece.steps.indexOf(step) + 1, piece.steps.length)}</span>}
      {!narrow && <h2>{say(step.title)}</h2>}
      {!narrow && <p>{say(step.subtitle)}</p>}
      {scored && <p className="ui-caption">{t.song.tempo(speedAt(step.startTempo), speedAt(step.targetTempo))}</p>}
      {scored && <Stars n={stepStars} />}
      <div><Button icon="play" onClick={() => openStep(piece, step)}>{stepStars ? t.song.again : t.song.start}</Button></div>
    </>
  );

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
          <ul className="song-path">
            <li data-open={narrow && free ? '' : undefined}>
              <button type="button" onClick={() => choose(FREE, free)} aria-pressed={free}>
                <StepNode size="lg"><Icon name="play" /></StepNode>
                <span className="grow"><h3>{t.freePlay}</h3><span className="ui-caption">{t.song.wholeSong(piece.bpm)}</span></span>
              </button>
              {narrow && free && detail}
            </li>
          </ul>
          <h2>{t.song.steps}</h2>
          {/* The steps as a path: the line between two stops turns green once the first is done. */}
          <ol className="song-path">
            {piece.steps.map((s, i) => {
              const stars = steps[stepKey(piece.id, s.id)]?.stars ?? 0;
              const state = stars ? 'done' : s === next ? 'next' : 'todo';
              const open = !free && !closed && s === step;
              return (
                <li key={s.id} data-state={state} data-open={narrow && open ? '' : undefined}>
                  <button type="button" onClick={() => choose(s.id, open)} aria-pressed={open} aria-current={s === next ? 'step' : undefined}>
                    <StepNode size="lg" state={state}>{i + 1}</StepNode>
                    <span className="grow"><h3 className={s === next ? 'accent' : undefined}>{say(s.title)}</h3><span className="ui-caption">{say(s.subtitle)}</span></span>
                    {s.kind !== 'listen' && s.kind !== 'shapes' && <Stars n={stars} />}
                  </button>
                  {narrow && open && detail}
                </li>
              );
            })}
          </ol>
        </div>
        {!narrow && detail}
      </div>
    </div>
  );
}
