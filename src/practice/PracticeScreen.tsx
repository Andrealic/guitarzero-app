import { useEffect, useRef, useState } from 'react';
import type { StringState } from '@/coach';
import { Button, Callout, Card, IconButton, Kbd, Segmented } from '@/design/components';
import { useText } from '@/i18n';
import { cueLabel, cueStrings } from '@/i18n/cueText';
import { findPiece } from '@/music/catalog';
import { COURSE, lessonKey } from '@/music/course';
import { cueIndexAt, troubleIn } from '@/music/cues';
import { SPEEDS } from '@/music/speeds';
import { STRING_NAMES } from '@/music/theory';
import type { Piece, Step } from '@/music/types';
import { go } from '@/router';
import { actions, getState } from '@/state/store';
import { Camera } from '@/ui/Camera';
import { ChordDiagram } from '@/ui/ChordDiagram';
import { Fretboard } from '@/ui/Fretboard';
import { Icon } from '@/ui/Icon';
import { Lane } from '@/ui/Lane';
import { throwSparks } from '@/ui/sparks';
import { groupsFor } from '@/ui/symbols';
import { SymbolGuide } from '@/ui/SymbolGuide';
import { Missing } from '@/screens/Missing';
import { stageLayers } from './layers';
import { GoalPanel } from './GoalPanel';
import { LoopPanel } from './LoopPanel';
import { MicCheckPanel } from './MicCheckPanel';
import { PracticeTour } from './PracticeTour';
import { ResultsPanel } from './ResultsPanel';
import { ReviewPanel } from './ReviewPanel';
import { PolicyGate } from '@/ui/PolicyGate';
import { Scrubber } from './Scrubber';
import { usePractice } from './usePractice';
import { useShortcuts } from './useShortcuts';
import { useLandscape } from './useLandscape';

/** Address: practice/<piece>/<step>, or practice/<piece>/free/<version>. */
export function PracticeScreen({ pieceId, stepId, arrangementId }: { pieceId: string; stepId?: string; arrangementId?: string }) {
  const piece = findPiece(pieceId);
  const free = !stepId || stepId === 'free';
  const step = piece?.steps.find((s) => s.id === stepId) ?? null;
  if (!piece || (!free && !step)) return <Missing what="exercise" back="songs" />;
  const arrangement = step?.arrangement ?? piece.arrangements.find((a) => a.id === arrangementId)?.id ?? piece.arrangements[0].id;
  return <Practice piece={piece} step={step} arrangement={arrangement} />;
}

const noop = () => {};

/** Keeps the display awake while the practice screen is open. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let closed = false;
    const request = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = (await navigator.wakeLock?.request('screen')) ?? null;
        if (closed) await lock?.release();
      } catch {
        // Not essential: refused on low battery, for example.
      }
    };
    void request();
    const onVisible = () => void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release();
    };
  }, []);
}

function Practice({ piece, step, arrangement }: { piece: Piece; step: Step | null; arrangement: string }) {
  useWakeLock();
  const turn = useLandscape();
  const { t, say } = useText();
  const p = usePractice(piece, step, arrangement);
  const [camera, setCamera] = useState(false);
  const [showLoop, setShowLoop] = useState(false);
  const [showLegend, setShowLegend] = useState(false);
  const [tour, setTour] = useState(false);
  const screen = useRef<HTMLElement>(null);

  const leave = () => go(piece.kind === 'drill' ? 'course' : `song/${piece.id}`);
  const perBar = p.timeline.beatsPerBar;
  const clean = p.laps.filter((l) => l.rating === 'clean');
  const finished = p.phase === 'finished';
  const playing = p.phase === 'playing';
  const waiting = p.phase === 'idle' || p.phase === 'paused';
  const { countingIn, asking, question } = stageLayers(p.phase, p.live.phase, p.pendingLap);
  const reviewing = p.phase === 'reviewing' || p.phase === 'review';

  const passed = finished && clean.length > 0;
  useEffect(() => {
    if (!passed) return;
    for (const unit of COURSE) for (const l of unit.lessons) if (l.kind === 'drill' && l.pieceId === piece.id) actions.completeLesson(lessonKey(unit.id, l.id));
  }, [passed, piece.id]);

  // The first song anyone opens starts with the tour. It points at the screen, so the screen comes first.
  useEffect(() => {
    if (!getState().tourDone) setTour(true);
  }, []);

  const hearing = playing && p.live.phase === 'play' && p.listening;
  const hit = hearing && p.cueHit;
  useEffect(() => {
    if (hit) throwSparks(screen.current?.querySelector('.playhead') ?? null, 'success');
  }, [hit]);

  const openTour = () => {
    p.pause();
    setTour(true);
  };
  const openLoop = () => {
    p.pause();
    setShowLoop(true);
  };
  const openLegend = () => {
    p.pause();
    setShowLegend(true);
  };
  const nextLap = () => (p.lastLapDone ? p.finish() : void p.start());
  const onStage = !showLoop && !showLegend && !reviewing && !finished && !p.check;
  // Between laps the next step is the rating, not the position.
  const canMove = onStage && p.phase !== 'rate';
  useShortcuts(tour ? {} : {
    Escape: showLegend ? () => setShowLegend(false) : showLoop ? () => setShowLoop(false) : finished && p.moment ? p.closeMoment : leave,
    h: showLegend ? () => setShowLegend(false) : onStage && p.phase !== 'rate' ? openLegend : undefined,
    ' ': showLoop || showLegend || p.check ? undefined : p.phase === 'review' ? nextLap : finished ? (p.moment ? p.closeMoment : leave) : playing || p.phase === 'loading' || waiting ? p.toggle : undefined,
    ArrowLeft: canMove ? () => p.move(-1) : undefined,
    ArrowRight: canMove ? () => p.move(1) : undefined,
    b: canMove ? p.previousBar : undefined,
    ArrowUp: onStage ? p.faster : undefined,
    ArrowDown: onStage ? p.slower : undefined,
    m: onStage ? p.toggleMetronome : undefined,
    g: onStage ? p.toggleGuide : undefined,
    v: onStage ? () => setCamera((c) => !c) : undefined,
    l: onStage ? openLoop : undefined,
    t: canMove ? openTour : undefined,
    '1': asking ? () => p.rate('clean') : undefined,
    '2': asking ? () => p.rate('retry') : undefined,
  });

  if (showLoop) return <main className="practice"><LoopPanel piece={piece} timeline={p.timeline} settings={p.settings} target={p.target} onClose={() => setShowLoop(false)} onApply={(s) => { p.applySettings(s); setShowLoop(false); }} /></main>;
  if (showLegend) {
    return (
      <main className="practice">
        <Card padding="lg" style={{ flex: 1, minHeight: 0, overflowY: 'auto', gap: 20 }}>
          <div className="row between wrap"><div><h1>{t.practice.legendTitle}</h1><p>{t.practice.legendBody}</p></div><Button onClick={() => setShowLegend(false)}>{t.practice.legendClose}</Button></div>
          <SymbolGuide groups={groupsFor(piece.view)} />
        </Card>
      </main>
    );
  }
  if (p.check) return <main className="practice"><MicCheckPanel check={p.check} level={p.micLevel} onRetry={p.retryCheck} onContinue={p.closeCheck} onOff={p.playWithoutMic} /></main>;

  if (reviewing) {
    const bar = p.review?.focus.bar ?? p.settings.startBar;
    const hard = troubleIn(piece, p.settings.startBar, p.settings.endBar);
    const inBar = p.cues.filter((c) => c.beat >= bar * perBar && c.beat < (bar + 1) * perBar);
    const cue = inBar.find((c) => c.chord && c.chord === hard.chord) ?? inBar[Math.floor(inBar.length / 2)] ?? p.cues[cueIndexAt(p.cues, bar * perBar)];
    return <main className="practice"><PolicyGate onSkip={nextLap}><ReviewPanel review={p.review} lap={p.laps.length} totalLaps={p.settings.laps} tempo={p.tempo} measured={!!p.heard} clean={p.laps.at(-1)?.rating === 'clean'} cue={cue} last={p.lastLapDone} onNext={nextLap} onFocus={() => p.applySettings({ ...p.settings, startBar: bar, endBar: bar, laps: 5 })} /></PolicyGate></main>;
  }

  if (finished) return <main className="practice">{p.moment ? <GoalPanel moment={p.moment} onContinue={p.closeMoment} /> : <ResultsPanel piece={piece} step={step} practice={p} onLeave={leave} />}</main>;

  const loopStart = p.settings.startBar * perBar;
  const loopEnd = (p.settings.endBar + 1) * perBar;
  const firstCue = cueIndexAt(p.cues, loopStart);
  const index = p.live.cue;
  const cue = p.cues[index];
  const label = cueLabel(t, cue.label);
  const following = p.cues[index + 1];
  const next = following && following.beat < loopEnd ? following : p.cues[firstCue];
  const states = hearing ? STRING_NAMES.map((_, s): StringState => (!cue.notes.some((n) => n.s === s) ? 'skip' : p.strings?.[s] ? 'ok' : 'wait')) : undefined;
  const range = t.practice.range(p.settings.startBar + 1, p.settings.endBar + 1);
  const lapText = p.listen ? range : `${range} · ${t.practice.lap(Math.min(p.laps.length + 1, p.settings.laps), p.settings.laps)}`;
  const a = t.practice.advice;
  const advice = !p.advice ? null : p.advice.kind === 'loud' ? a.loud : p.advice.kind === 'capo' ? a.capo(p.advice.actual, p.advice.wanted) : a.tuning(p.advice.semitones);
  const h = t.practice.hints;
  const askText = p.pendingLap === null ? '' : p.heard && p.heard.hits > 0 ? t.practice.heard(p.pendingLap + 1, p.heard.hits, p.heard.total) : t.practice.howWas(p.pendingLap + 1);
  const rateButtons = (size: 'md' | 'lg') => (
    <>
      <Button size={size} variant="success" onClick={(e) => { throwSparks(e.currentTarget, 'success', 34); p.rate('clean'); }}><Kbd>1</Kbd>{t.practice.clean}</Button>
      <Button size={size} variant="secondary" onClick={() => p.rate('retry')}><Kbd>2</Kbd>{t.tryAgain}</Button>
    </>
  );
  const hints: [string[], string][] = [
    [[t.spaceKey], h.play], [['←', '→'], h.move], [['B'], h.bar], [['↑', '↓'], h.speed], [['L'], h.loop], [['M'], h.metronome],
    [['G'], h.guitar], [['V'], h.camera], [['H'], h.legend], [['Esc'], h.leave],
  ];

  return (
    <main className="practice" ref={screen}>
      <div className="toolbar">
        <IconButton icon="close" label={t.practice.leave} onClick={leave} />
        <div className="grow" style={{ paddingLeft: 8 }}><h3>{step ? say(step.title) : t.freePlay}</h3><span className="ui-caption">{piece.kind === 'drill' ? t.exercise : say(piece.title)}</span></div>
        <Segmented data-tour="speed" title={t.practice.speedHint} label={t.practice.speed} value={p.tempo} onChange={p.setTempo}
          options={SPEEDS.map((x) => ({ value: x.percent, label: t.speeds[x.id], hint: `${Math.round((piece.bpm * x.percent) / 100)} BPM` }))} />
        <div className="group" data-tour="sounds">
          <IconButton icon="metronome" label={t.practice.metronome(p.metronome)} pressed={p.metronome} onClick={p.toggleMetronome} />
          <IconButton icon="sound" label={t.practice.guitar(p.guide)} pressed={p.guide} onClick={p.toggleGuide} />
        </div>
        {!p.listen && <IconButton data-tour="mic" icon="mic" label={t.practice.listening(p.listening)} pressed={p.listening} onClick={p.toggleListening} />}
        <IconButton data-tour="camera" icon="camera" label={t.practice.camera(camera)} pressed={camera} onClick={() => setCamera(!camera)} />
        <div className="group" data-tour="help">
          <IconButton icon="help" label={t.practice.legend} disabled={p.phase === 'rate'} onClick={openLegend} />
          <Button className="tour-button" variant="secondary" title={t.tour.again} aria-label={t.tour.again} disabled={!canMove} onClick={openTour}><Icon name="course" size={18} /><span>{t.tour.button}</span></Button>
        </div>
        <Button variant="secondary" icon="loop" data-tour="loop" aria-label={t.practice.loopSettings(lapText)} onClick={openLoop}>{lapText}</Button>
        {playing && <IconButton className="pause" icon="pause" label={t.practice.pause} variant="primary" onClick={p.pause} />}
      </div>

      <div className="stage">
        {/* The camera takes the place of the neck: hands need a wide picture. */}
        {camera ? <Camera /> : <div className="panel neck" data-tour="neck"><Fretboard cue={cue} states={states} /></div>}
        <div className={hit ? 'panel now hit' : 'panel now'} data-tour="now">
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <div>
              <span className="ui-eyebrow">{countingIn ? t.practice.ready : hit ? t.practice.gotIt : t.practice.now}</span>
              <div key={`${index}/${label}`} className={label.length > 3 ? 'label long' : 'label'}>{label}</div>
              {!cue.chord && <span className="ui-caption">{cueStrings(t, cue)}</span>}
            </div>
            <div style={{ textAlign: 'right' }}><span className="ui-eyebrow">{t.practice.next}</span><div className="next">{cueLabel(t, next.label)}</div></div>
          </div>
          <div className="beats" aria-hidden="true">{Array.from({ length: perBar }, (_, i) => <i key={i} className={(countingIn ? i < p.live.countBeat : i <= p.live.beatInBar) ? 'on' : undefined} />)}</div>
          <div className="diagram">{cue.chord && <ChordDiagram name={cue.chord} width={180} />}</div>
          {piece.view === 'chords' && <div className="strings">{STRING_NAMES.map((n, i) => <span key={i} className={states?.[i]}>{n}{states?.[i] === 'ok' ? ' ✓' : states?.[i] === 'skip' ? ' –' : ''}</span>)}</div>}
        </div>

        {advice && !asking && <Callout className="advice" role="alert" tone={p.advice?.kind === 'loud' ? 'danger' : 'info'} icon="alert" title={advice.title}>{advice.body}</Callout>}
        {countingIn && <div className="count"><span key={p.live.countBeat}>{p.live.countBeat}</span></div>}
        {question === 'cover' && (
          <div className="overlay">
            <h1>{askText}</h1>
            <div className="row">{rateButtons('lg')}</div>
          </div>
        )}
        {/* The count-in of the next lap: the stage stays in view, the question waits below. */}
        {question === 'bar' && (
          <div className="prompt">
            <p role="status"><b>{askText}</b> {t.practice.countdown(p.suggestion, perBar - p.live.countBeat + 1)}</p>
            {rateButtons('md')}
          </div>
        )}
        {(waiting || p.phase === 'loading') && (
          <div className="prompt" data-tour="start">
            <p role="status" className={p.error ? 'danger' : undefined}>
              {p.phase === 'loading' ? t.practice.loading : p.error ? t.practice.errors[p.error] : p.phase === 'paused' ? t.practice.stopped : p.listen ? t.practice.justListen : t.practice.countIn(piece.capo)}
            </p>
            {p.phase === 'paused' && <Button variant="secondary" onClick={p.previousBar}><Kbd>B</Kbd>{t.practice.previousBar}</Button>}
            {waiting && p.phase === 'paused' && p.laps.length > 0 && !p.listen && <Button variant="secondary" onClick={p.finish}>{t.practice.finish}</Button>}
            {waiting && <Button icon="play" onClick={() => void p.start()}>{p.phase === 'paused' ? t.practice.resume : p.listen ? t.practice.listen : t.practice.start}</Button>}
          </div>
        )}
      </div>

      <div className="score" data-tour="score">
        <Lane timeline={p.timeline} view={piece.view} beat={p.beat} activeBeat={p.live.activeBeat} loop={[loopStart, loopEnd]} onSeek={canMove ? p.seek : noop} onRelease={canMove ? p.release : noop} />
        <Scrubber timeline={p.timeline} beat={p.beat} loop={[loopStart, loopEnd]} onSeek={canMove ? p.seek : noop} onRelease={canMove ? p.release : noop} />
      </div>
      <div className="hints">{hints.map(([keys, text]) => <span key={text}>{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}{text}</span>)}</div>
      {tour && <PracticeTour practice={p} onClose={() => setTour(false)} />}
      {turn.ask && (
        <div className="turn" role="dialog" aria-modal="true" aria-labelledby="turn-title">
          <Icon name="rotate" size={64} />
          <h2 id="turn-title">{t.practice.turn.title}</h2>
          <p>{t.practice.turn.body}</p>
          <Button variant="secondary" data-upright onClick={turn.keepUpright}>{t.practice.turn.keep}</Button>
        </div>
      )}
    </main>
  );
}
