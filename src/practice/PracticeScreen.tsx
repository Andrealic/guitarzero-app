import { useEffect, useRef, useState } from 'react';
import type { StringState } from '@/coach';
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
import { Button, RoundButton } from '@/ui/kit';
import { Lane } from '@/ui/Lane';
import { throwSparks } from '@/ui/sparks';
import { groupsFor } from '@/ui/symbols';
import { SymbolGuide } from '@/ui/SymbolGuide';
import { Missing } from '@/screens/Missing';
import { LoopPanel } from './LoopPanel';
import { MicCheckPanel } from './MicCheckPanel';
import { PracticeTour } from './PracticeTour';
import { ResultsPanel } from './ResultsPanel';
import { ReviewPanel } from './ReviewPanel';
import { Scrubber } from './Scrubber';
import { usePractice } from './usePractice';
import { useShortcuts } from './useShortcuts';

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
  const countingIn = playing && p.live.phase === 'countIn';
  const asking = p.pendingLap !== null && (countingIn || p.phase === 'rate');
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
    if (hit) throwSparks(screen.current?.querySelector('.playhead') ?? null, 'mint');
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
    Escape: showLegend ? () => setShowLegend(false) : showLoop ? () => setShowLoop(false) : leave,
    h: showLegend ? () => setShowLegend(false) : onStage && p.phase !== 'rate' ? openLegend : undefined,
    ' ': showLoop || showLegend || p.check ? undefined : p.phase === 'review' ? nextLap : finished ? leave : playing || p.phase === 'loading' || waiting ? p.toggle : undefined,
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
        <div className="card" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 26, gap: 20 }}>
          <div className="row between"><div><h1>{t.practice.legendTitle}</h1><p>{t.practice.legendBody}</p></div><Button onClick={() => setShowLegend(false)}>{t.practice.legendClose}</Button></div>
          <SymbolGuide groups={groupsFor(piece.view)} />
        </div>
      </main>
    );
  }
  if (p.check) return <main className="practice"><MicCheckPanel check={p.check} onRetry={p.retryCheck} onContinue={p.closeCheck} onOff={p.playWithoutMic} /></main>;

  if (reviewing) {
    const bar = p.review?.focus.bar ?? p.settings.startBar;
    const hard = troubleIn(piece, p.settings.startBar, p.settings.endBar);
    const inBar = p.cues.filter((c) => c.beat >= bar * perBar && c.beat < (bar + 1) * perBar);
    const cue = inBar.find((c) => c.chord && c.chord === hard.chord) ?? inBar[Math.floor(inBar.length / 2)] ?? p.cues[cueIndexAt(p.cues, bar * perBar)];
    return <main className="practice"><ReviewPanel review={p.review} lap={p.laps.length} totalLaps={p.settings.laps} tempo={p.tempo} measured={!!p.heard} cue={cue} last={p.lastLapDone} onNext={nextLap} onFocus={() => p.applySettings({ ...p.settings, startBar: bar, endBar: bar, laps: 5 })} /></main>;
  }

  if (finished) return <main className="practice"><ResultsPanel piece={piece} step={step} practice={p} onLeave={leave} /></main>;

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
  const h = t.practice.hints;
  const hints: [string[], string][] = [
    [[t.spaceKey], h.play], [['←', '→'], h.move], [['B'], h.bar], [['↑', '↓'], h.speed], [['L'], h.loop], [['M'], h.metronome],
    [['G'], h.guitar], [['V'], h.camera], [['H'], h.legend], [['Esc'], h.leave],
  ];

  return (
    <main className="practice" ref={screen}>
      <div className="toolbar">
        <RoundButton icon="close" label={t.practice.leave} onClick={leave} />
        <div className="grow" style={{ paddingLeft: 8 }}><h3>{step ? say(step.title) : t.freePlay}</h3><span className="small">{piece.kind === 'drill' ? t.exercise : say(piece.title)}</span></div>
        <div className="speed" data-tour="speed" role="radiogroup" aria-label={t.practice.speed} title={t.practice.speedHint}>
          {SPEEDS.map((x) => <button key={x.id} type="button" role="radio" aria-checked={p.tempo === x.percent} onClick={() => p.setTempo(x.percent)}>{t.speeds[x.id]}<small>{Math.round((piece.bpm * x.percent) / 100)} BPM</small></button>)}
        </div>
        <div className="group" data-tour="sounds">
          <RoundButton icon="metronome" label={t.practice.metronome(p.metronome)} on={p.metronome} onClick={p.toggleMetronome} />
          <RoundButton icon="sound" label={t.practice.guitar(p.guide)} on={p.guide} onClick={p.toggleGuide} />
        </div>
        {!p.listen && <RoundButton data-tour="mic" icon="mic" label={t.practice.listening(p.listening)} on={p.listening} onClick={p.toggleListening} />}
        <RoundButton data-tour="camera" icon="camera" label={t.practice.camera(camera)} on={camera} onClick={() => setCamera(!camera)} />
        <div className="group" data-tour="help">
          <RoundButton icon="help" label={t.practice.legend} disabled={p.phase === 'rate'} onClick={openLegend} />
          <button type="button" className="tour-button" title={t.tour.again} aria-label={t.tour.again} disabled={!canMove} onClick={openTour}><Icon name="course" size={18} /><span>{t.tour.button}</span></button>
        </div>
        <button type="button" className="loop-button" data-tour="loop" aria-label={t.practice.loopSettings(lapText)} onClick={openLoop}><Icon name="loop" size={17} />{lapText}</button>
        {playing && <RoundButton icon="pause" label={t.practice.pause} solid onClick={p.pause} />}
      </div>

      <div className="stage">
        {/* The camera takes the place of the neck: hands need a wide picture. */}
        {camera ? <Camera /> : <div className="panel neck" data-tour="neck"><Fretboard cue={cue} states={states} /></div>}
        <div className={hit ? 'panel now hit' : 'panel now'} data-tour="now">
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <div>
              <span className="eyebrow">{countingIn ? t.practice.ready : hit ? t.practice.gotIt : t.practice.now}</span>
              <div key={`${index}/${label}`} className={label.length > 3 ? 'label long' : 'label'}>{label}</div>
              {!cue.chord && <span className="small">{cueStrings(t, cue)}</span>}
            </div>
            <div style={{ textAlign: 'right' }}><span className="eyebrow">{t.practice.next}</span><div className="next">{cueLabel(t, next.label)}</div></div>
          </div>
          <div className="beats" aria-hidden="true">{Array.from({ length: perBar }, (_, i) => <i key={i} className={(countingIn ? i < p.live.countBeat : i <= p.live.beatInBar) ? 'on' : undefined} />)}</div>
          <div className="diagram">{cue.chord && <ChordDiagram name={cue.chord} width={180} />}</div>
          {piece.view === 'chords' && <div className="strings">{STRING_NAMES.map((n, i) => <span key={i} className={states?.[i]}>{n}{states?.[i] === 'ok' ? ' ✓' : states?.[i] === 'skip' ? ' –' : ''}</span>)}</div>}
        </div>

        {countingIn && !asking && <div className="count"><span key={p.live.countBeat}>{p.live.countBeat}</span></div>}
        {asking && (
          <div className="overlay">
            <h1>{p.heard && p.heard.hits > 0 ? t.practice.heard(p.pendingLap! + 1, p.heard.hits, p.heard.total) : t.practice.howWas(p.pendingLap! + 1)}</h1>
            <div className="row"><Button big kind="mint" onClick={(e) => { throwSparks(e.currentTarget, 'mint', 34); p.rate('clean'); }}><kbd>1</kbd>{t.practice.clean}</Button><Button big kind="outline" onClick={() => p.rate('retry')}><kbd>2</kbd>{t.tryAgain}</Button></div>
            {countingIn && <p>{t.practice.countdown(p.suggestion, perBar - p.live.countBeat + 1)}</p>}
          </div>
        )}
        {(waiting || p.phase === 'loading') && (
          <div className="prompt" data-tour="start">
            <p role="status" style={{ color: p.error ? 'var(--red-soft)' : undefined }}>
              {p.phase === 'loading' ? t.practice.loading : p.error ? t.practice.errors[p.error] : p.phase === 'paused' ? t.practice.stopped : p.listen ? t.practice.justListen : t.practice.countIn(piece.capo)}
            </p>
            {p.phase === 'paused' && <Button kind="outline" onClick={p.previousBar}><kbd>B</kbd>{t.practice.previousBar}</Button>}
            {waiting && p.phase === 'paused' && p.laps.length > 0 && !p.listen && <Button kind="outline" onClick={p.finish}>{t.practice.finish}</Button>}
            {waiting && <Button icon="play" onClick={() => void p.start()}>{p.phase === 'paused' ? t.practice.resume : p.listen ? t.practice.listen : t.practice.start}</Button>}
          </div>
        )}
      </div>

      <div className="score" data-tour="score">
        <Lane timeline={p.timeline} view={piece.view} beat={p.beat} activeBeat={p.live.activeBeat} loop={[loopStart, loopEnd]} onSeek={canMove ? p.seek : noop} onRelease={canMove ? p.release : noop} />
        <Scrubber timeline={p.timeline} beat={p.beat} loop={[loopStart, loopEnd]} onSeek={canMove ? p.seek : noop} onRelease={canMove ? p.release : noop} />
      </div>
      <div className="hints">{hints.map(([keys, text]) => <span key={text}>{keys.map((k) => <kbd key={k}>{k}</kbd>)}{text}</span>)}</div>
      {tour && <PracticeTour practice={p} onClose={() => setTour(false)} />}
    </main>
  );
}
