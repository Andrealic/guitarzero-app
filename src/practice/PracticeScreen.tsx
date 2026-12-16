import { useEffect, useState } from 'react';
import type { StringState } from '@/coach';
import { findPiece } from '@/music/catalog';
import { COURSE, lessonKey } from '@/music/course';
import { cueIndexAt, troubleIn } from '@/music/cues';
import { SPEEDS, speedLabel } from '@/music/speeds';
import { STRING_NAMES } from '@/music/theory';
import type { Piece, Step } from '@/music/types';
import { go } from '@/router';
import { starsFor, stepKey } from '@/state/progress';
import { actions, getState } from '@/state/store';
import { Camera } from '@/ui/Camera';
import { ChordDiagram } from '@/ui/ChordDiagram';
import { Fretboard } from '@/ui/Fretboard';
import { Icon } from '@/ui/Icon';
import { Button, RoundButton, Stars } from '@/ui/kit';
import { Lane } from '@/ui/Lane';
import { groupsFor } from '@/ui/symbols';
import { SymbolGuide } from '@/ui/SymbolGuide';
import { Missing } from '@/screens/Missing';
import { LoopPanel } from './LoopPanel';
import { MicCheckPanel } from './MicCheckPanel';
import { ReviewPanel } from './ReviewPanel';
import { Scrubber } from './Scrubber';
import { usePractice } from './usePractice';
import { useShortcuts } from './useShortcuts';

/** Address: practice/<piece>/<step>, or practice/<piece>/free/<version>. */
export function PracticeScreen({ pieceId, stepId, arrangementId }: { pieceId: string; stepId?: string; arrangementId?: string }) {
  const piece = findPiece(pieceId);
  const free = !stepId || stepId === 'free';
  const step = piece?.steps.find((s) => s.id === stepId) ?? null;
  if (!piece || (!free && !step)) return <Missing what="exercise" back="songs" label="Back to songs" />;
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
  const p = usePractice(piece, step, arrangement);
  const [camera, setCamera] = useState(false);
  const [showLoop, setShowLoop] = useState(false);
  const [showLegend, setShowLegend] = useState(false);

  const leave = () => go(piece.kind === 'drill' ? 'course' : `song/${piece.id}`);
  const perBar = p.timeline.beatsPerBar;
  const clean = p.laps.filter((l) => l.rating === 'clean');
  const best = Math.max(0, ...clean.map((l) => l.tempo));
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
  useShortcuts({
    Escape: showLegend ? () => setShowLegend(false) : showLoop ? () => setShowLoop(false) : leave,
    h: showLegend ? () => setShowLegend(false) : onStage && p.phase !== 'rate' ? openLegend : undefined,
    ' ': showLoop || showLegend || p.check ? undefined : p.phase === 'review' ? nextLap : finished ? leave : playing || p.phase === 'loading' ? p.pause : waiting ? () => void p.start() : undefined,
    ArrowLeft: canMove ? () => p.move(-1) : undefined,
    ArrowRight: canMove ? () => p.move(1) : undefined,
    b: canMove ? p.previousBar : undefined,
    ArrowUp: onStage ? p.faster : undefined,
    ArrowDown: onStage ? p.slower : undefined,
    m: onStage ? p.toggleMetronome : undefined,
    g: onStage ? p.toggleGuide : undefined,
    v: onStage ? () => setCamera((c) => !c) : undefined,
    l: onStage ? openLoop : undefined,
    '1': asking ? () => p.rate('clean') : undefined,
    '2': asking ? () => p.rate('retry') : undefined,
  });

  if (showLoop) return <main className="practice"><LoopPanel piece={piece} timeline={p.timeline} settings={p.settings} target={p.target} onClose={() => setShowLoop(false)} onApply={(s) => { p.applySettings(s); setShowLoop(false); }} /></main>;
  if (showLegend) {
    return (
      <main className="practice">
        <div className="card" style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 26, gap: 20 }}>
          <div className="row between"><div><h1>Legend</h1><p>Click a sign to see what it means.</p></div><Button onClick={() => setShowLegend(false)}>Back to practice</Button></div>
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

  if (finished) {
    const stars = step && !p.listen ? starsFor(best, step.targetTempo) : 0;
    const earlier = step ? getState().steps[stepKey(piece.id, step.id)]?.stars ?? 0 : 0;
    const [title, advice] = p.listen ? ['Now it is your turn', 'You have heard how it goes. Next you play it slowly, in a loop.']
      : !step ? ['Song finished', 'Loop the bars that felt uncertain, or play it again.']
      : stars === 3 ? ['Clean at the target speed', 'You can move on to the next step.']
      : stars > 0 ? ['This passage is coming together', `Play it clean at ${speedLabel(step.targetTempo).toLowerCase()} speed for three stars.`]
      : ['Good practice, keep looping', 'Mark at least one lap as clean to earn a star. A slower speed helps.'];
    return (
      <main className="practice"><div className="full">
        {step && !p.listen && <Stars n={Math.max(stars, earlier)} size={54} />}
        <h1>{title}</h1>
        <p>{advice}</p>
        {!p.listen && <div className="metrics" style={{ width: 480 }}><div><span className="small">Laps</span><b>{p.laps.length}</b></div><div><span className="small">Clean</span><b>{clean.length}</b></div><div><span className="small">Best clean speed</span><b>{best ? speedLabel(best) : '–'}</b></div></div>}
        <div className="row"><Button kind="outline" onClick={() => p.applySettings(p.settings)}>Play again</Button><Button onClick={leave}>Continue</Button></div>
      </div></main>
    );
  }

  const loopStart = p.settings.startBar * perBar;
  const loopEnd = (p.settings.endBar + 1) * perBar;
  const firstCue = cueIndexAt(p.cues, loopStart);
  const index = p.live.cue;
  const cue = p.cues[index];
  const following = p.cues[index + 1];
  const next = following && following.beat < loopEnd ? following : p.cues[firstCue];
  const hearing = playing && p.live.phase === 'play' && p.listening;
  const states = hearing ? STRING_NAMES.map((_, s): StringState => (!cue.notes.some((n) => n.s === s) ? 'skip' : p.strings?.[s] ? 'ok' : 'wait')) : undefined;
  const range = p.settings.startBar === p.settings.endBar ? `Bar ${p.settings.startBar + 1}` : `Bars ${p.settings.startBar + 1}–${p.settings.endBar + 1}`;
  const lapText = p.listen ? range : `${range} · lap ${Math.min(p.laps.length + 1, p.settings.laps)}${Number.isFinite(p.settings.laps) ? ` of ${p.settings.laps}` : ''}`;

  return (
    <main className="practice">
      <div className="toolbar">
        <RoundButton icon="close" label="Leave practice (Esc)" onClick={leave} />
        <div className="grow" style={{ paddingLeft: 8 }}><h3>{step?.title ?? 'Free play'}</h3><span className="small">{piece.kind === 'drill' ? 'Exercise' : piece.title}</span></div>
        <div className="speed" role="radiogroup" aria-label="Speed" title="Change with ↑ and ↓">
          {SPEEDS.map((x) => <button key={x.id} type="button" role="radio" aria-checked={p.tempo === x.percent} onClick={() => p.setTempo(x.percent)}>{x.label}<small>{Math.round((piece.bpm * x.percent) / 100)} BPM</small></button>)}
        </div>
        <RoundButton icon="metronome" label={`Metronome ${p.metronome ? 'on' : 'off'} (M)`} on={p.metronome} onClick={p.toggleMetronome} />
        {!p.listen && <RoundButton icon="mic" label={`Listening ${p.listening ? 'on' : 'off'}`} on={p.listening} onClick={p.toggleListening} />}
        <RoundButton icon="sound" label={`Guide guitar ${p.guide ? 'on' : 'off'} (G)`} on={p.guide} onClick={p.toggleGuide} />
        <RoundButton icon="camera" label={`Camera ${camera ? 'on' : 'off'} (V)`} on={camera} onClick={() => setCamera(!camera)} />
        {p.phase !== 'rate' && <RoundButton icon="help" label="Legend (H)" onClick={openLegend} />}
        <button type="button" className="loop-button" aria-label={`Loop settings. ${lapText}`} onClick={openLoop}><Icon name="loop" size={17} />{lapText}</button>
        {playing && <RoundButton icon="pause" label="Pause (Space)" solid onClick={p.pause} />}
      </div>

      <div className="stage">
        {/* The camera takes the place of the neck: hands need a wide picture. */}
        {camera ? <Camera /> : <div className="panel neck"><Fretboard cue={cue} states={states} /></div>}
        <div className={hearing && p.cueHit ? 'panel now hit' : 'panel now'}>
          <div className="row between" style={{ alignItems: 'flex-start' }}>
            <div>
              <span className="eyebrow">{countingIn ? 'READY' : hearing && p.cueHit ? 'GOT IT' : 'NOW'}</span>
              <div className={cue.label.length > 3 ? 'label long' : 'label'}>{cue.label}</div>
              {cue.detail && <span className="small">{cue.detail}</span>}
            </div>
            <div style={{ textAlign: 'right' }}><span className="eyebrow">NEXT</span><div className="next">{next.label}</div></div>
          </div>
          <div className="beats" aria-hidden="true">{Array.from({ length: perBar }, (_, i) => <i key={i} className={(countingIn ? i < p.live.countBeat : i <= p.live.beatInBar) ? 'on' : undefined} />)}</div>
          <div className="diagram">{cue.chord && <ChordDiagram name={cue.chord} width={180} />}</div>
          {piece.view === 'chords' && <div className="strings">{STRING_NAMES.map((n, i) => <span key={i} className={states?.[i]}>{n}{states?.[i] === 'ok' ? ' ✓' : states?.[i] === 'skip' ? ' –' : ''}</span>)}</div>}
        </div>

        {countingIn && !asking && <div className="count"><span>{p.live.countBeat}</span></div>}
        {asking && (
          <div className="overlay">
            <h1>{p.heard && p.heard.hits > 0 ? `Lap ${p.pendingLap! + 1}: I heard ${p.heard.hits} of ${p.heard.total}` : `How was lap ${p.pendingLap! + 1}?`}</h1>
            <div className="row"><Button big kind="mint" onClick={() => p.rate('clean')}><kbd>1</kbd>Clean</Button><Button big kind="outline" onClick={() => p.rate('retry')}><kbd>2</kbd>Try again</Button></div>
            {countingIn && <p>{p.suggestion ? `No need to answer: counts as ${p.suggestion === 'clean' ? 'clean' : 'try again'}.` : 'Keep playing to skip.'} Next lap in {perBar - p.live.countBeat + 1}</p>}
          </div>
        )}
        {(waiting || p.phase === 'loading') && (
          <div className="prompt">
            <p role="status" style={{ color: p.error ? 'var(--red-soft)' : undefined }}>
              {p.phase === 'loading' ? 'Getting ready…' : p.error ?? (p.phase === 'paused' ? 'Stopped. Drag the score to move.' : p.listen ? 'Just listen. Follow the score with your eyes.' : `${piece.capo ? `Capo on fret ${piece.capo}. ` : ''}One bar of count-in, then you play.`)}
            </p>
            {p.phase === 'paused' && <Button kind="outline" onClick={p.previousBar}><kbd>B</kbd>Previous bar</Button>}
            {waiting && p.phase === 'paused' && p.laps.length > 0 && !p.listen && <Button kind="outline" onClick={p.finish}>Finish</Button>}
            {waiting && <Button icon="play" onClick={() => void p.start()}>{p.phase === 'paused' ? 'Resume' : p.listen ? 'Listen' : 'Start'}</Button>}
          </div>
        )}
      </div>

      <Lane timeline={p.timeline} view={piece.view} beat={p.beat} activeBeat={p.live.activeBeat} loop={[loopStart, loopEnd]} onSeek={canMove ? p.seek : noop} onRelease={canMove ? p.release : noop} />
      <Scrubber timeline={p.timeline} beat={p.beat} loop={[loopStart, loopEnd]} onSeek={canMove ? p.seek : noop} onRelease={canMove ? p.release : noop} />
      <div className="hints"><span><kbd>Space</kbd>play or pause</span><span><kbd>←</kbd><kbd>→</kbd>move by a beat</span><span><kbd>B</kbd>previous bar</span><span><kbd>↑</kbd><kbd>↓</kbd>speed</span><span><kbd>L</kbd>loop</span><span><kbd>M</kbd>metronome</span><span><kbd>G</kbd>guide guitar</span><span><kbd>V</kbd>camera</span><span><kbd>H</kbd>legend</span><span><kbd>Esc</kbd>leave</span></div>
    </main>
  );
}
