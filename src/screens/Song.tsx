import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Badge, Button, Card, IconButton, StepNode } from '@/design/components';
import { useText } from '@/i18n';
import { findPiece } from '@/music/catalog';
import type { StepSpeed } from '@/music/speeds';
import type { Piece, Step } from '@/music/types';
import { go } from '@/router';
import { firstSpeed, groupState, nextStep, songMastery, stepKey } from '@/state/progress';
import { actions, useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';
import { SpeedTabs, Stars } from '@/ui/kit';
import { useMedia } from '@/ui/useMedia';
import { throwSparks } from '@/ui/sparks';
import { SongDisc } from '@/ui/SongDisc';
import { SongRing } from '@/ui/SongRing';
import { Missing } from './Missing';

/** The id that picks the whole song in the list, next to the step ids. */
const FREE = 'free';
/** Nothing open: only on a narrow screen, after closing the open line. */
const NONE = 'none';

/** Listening and the chord shapes have one speed: the rest is the slow or the full tab. */
const scored = (step: Step) => step.kind !== 'listen' && step.kind !== 'shapes';

/** Opens a step: practice/<song>/<step> at slow speed, with /full at the end at full speed. */
export const openStep = (piece: Piece, step: Step, speed: StepSpeed = 'slow') =>
  go(step.kind === 'shapes' ? `shapes/${piece.id}/${step.id}` : `practice/${piece.id}/${step.id}${scored(step) && speed === 'full' ? '/full' : ''}`);

export function Song({ id }: { id: string }) {
  const { t, say } = useText();
  const { favorites, steps } = useStore();
  // What the right column shows: the whole song, or one step. Nothing chosen yet means the next step.
  const [chosen, setChosen] = useState<string | null>(null);
  // The speed tab picked for the open step. Nothing picked means the first tab not done yet.
  const [speed, setSpeed] = useState<StepSpeed | null>(null);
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
  const choose = (id: string, on: boolean) => {
    setChosen(narrow && on ? NONE : id);
    setSpeed(null);
  };
  const starsOf = (s: Step) => steps[stepKey(piece.id, s.id)]?.stars ?? 0;
  const stepStars = starsOf(step);
  const tab = speed ?? firstSpeed(stepStars);
  const group = piece.groups.find((g) => g.steps.includes(step));

  // The detail sits in a card beside the list, or in a drawer inside the open line.
  const frame = (children: ReactNode) => (narrow ? <div className="stack song-drawer">{children}</div> : <Card padding="lg" className="stack song-detail">{children}</Card>);
  const detail = free ? frame(
    <>
      {!narrow && <h2>{t.freePlay}</h2>}
      {!narrow && <p className="ui-caption">{t.song.wholeSong(piece.bpm)}</p>}
      <p className="ui-caption">{t.song.freeHint}</p>
      <div><Button icon="play" onClick={() => go(`practice/${piece.id}/${FREE}`)}>{t.song.play}</Button></div>
    </>
  ) : frame(
    <>
      {!narrow && group && <span className="ui-eyebrow accent">{say(group.title)}</span>}
      {!narrow && <h2>{say(step.title)}</h2>}
      {!narrow && <p>{say(step.subtitle)}</p>}
      {!narrow && step.new && <p className="accent"><b>{t.song.fresh(say(step.new))}</b></p>}
      {scored(step) && <div className="row wrap"><SpeedTabs bpm={piece.bpm} stars={stepStars} value={tab} onChange={setSpeed} /><Stars n={stepStars} /></div>}
      {scored(step) && <p className="ui-caption">{t.song.speedHint}</p>}
      <div><Button icon="play" onClick={() => openStep(piece, step, tab)}>{stepStars ? t.song.again : t.song.start}</Button></div>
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
          {/* The steps in parts of the song, like the units of the course. */}
          {piece.groups.map((g, i) => (
            <section key={g.id} className="stack" style={{ gap: 12 }}>
              <div className="row"><StepNode state={groupState(piece, g, steps)}>{i + 1}</StepNode><h2>{say(g.title)}</h2></div>
              <Card padding="none" className="ui-list song-steps">
                {g.steps.map((s) => {
                  const stars = starsOf(s);
                  const isNext = s === next;
                  const open = !free && !closed && s === step;
                  return (
                    <Fragment key={s.id}>
                      <button type="button" onClick={() => choose(s.id, open)} aria-pressed={open} aria-current={isNext ? 'step' : undefined}>
                        <span className="grow">
                          <h3 className={isNext ? 'accent' : undefined}>{say(s.title)}</h3>
                          <span className="ui-caption">{s.new && <><b className="accent">{t.song.fresh(say(s.new))}</b>{' · '}</>}{say(s.subtitle)}</span>
                        </span>
                        {isNext ? <Badge tone="brand">{t.course.next}</Badge> : !scored(s) && stars > 0 ? <Badge tone="success">{t.course.done}</Badge> : null}
                        {scored(s) && <Stars n={stars} />}
                      </button>
                      {narrow && open && detail}
                    </Fragment>
                  );
                })}
              </Card>
            </section>
          ))}
        </div>
        {!narrow && detail}
      </div>
    </div>
  );
}
