import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PracticeEngine } from '@/audio/engine';
import { LapTake } from '@/listen/lapTake';
import { useText, type Text } from '@/i18n';
import { SessionRecorder } from '@/data/recorder';
import { savingSessions, shareNow } from '@/account/share';
import { trackSession } from '@/analytics';
import { keepSession } from '@/data/journal';
import { CLEAN_SHARE, GRACE, LapScore, suggestRating, type LapHeard } from '@/listen/lapScore';
import { ClipWatch } from '@/listen/level';
import { CueMatcher, MATCH_TUNING, type Heard } from '@/listen/matcher';
import { ShiftDetector, shiftAdvice, type ShiftAdvice } from '@/listen/transpose';
import { PlayClock } from '@/listen/playClock';
import { HOP_SECONDS, useListener } from '@/listen/useListener';
import { barRange, buildTimeline } from '@/music/build';
import { buildCues, cueIndexAt } from '@/music/cues';
import { loopFromBars, transportBeat } from '@/music/transport';
import type { Piece, Step } from '@/music/types';
import { SPEEDS, speedIndex } from '@/music/speeds';
import { dayKey, goalMoment, nextTempo, starsFor, type GoalMoment, type Rating, type SessionLog } from '@/state/progress';
import { actions, getState, useStore } from '@/state/store';
import { lapRequest, lapSeconds, loopCues, type LapRequest } from './lapRequest';
import { lapReview, type LapReview } from './lapReview';
import { Signal } from './signal';

/** The last lap, ready for an advanced analysis. */
export interface AiReviewLap {
  request: LapRequest;
  samples: Int16Array;
  sampleRate: number;
  seconds: number;
}

export type CoachMode = 'lap' | 'mistake' | 'end';
export type Phase = 'idle' | 'loading' | 'playing' | 'paused' | 'rate' | 'review' | 'finished';

export interface LoopSettings {
  startBar: number;
  endBar: number;
  /** Infinity = until clean at the target tempo. */
  laps: number;
  ramp: boolean;
  coachMode: CoachMode;
}

/** Something about the setup that keeps the app from hearing the player, found while they play. */
export type Advice = { kind: 'loud' } | ShiftAdvice;

const adviceKey = (a: Advice | null) => (a ? Object.values(a).join('/') : '');

export interface LapLog {
  lap: number;
  tempo: number;
  rating: Rating | null;
  heard: LapHeard | null;
}

/** What the player sees for a moment after a lap is rated. Every number comes from the lap itself. */
export interface LapSummary {
  lap: number;
  rating: Rating;
  /** The tempo of the lap, in percent of the song's tempo. */
  tempo: number;
  heard: LapHeard | null;
  /** The new tempo when this lap made it go up, otherwise null. */
  tempoUp: number | null;
}

const ENDLESS = 999;
/** Clicks before the music picks up again after a pause. */
const RESUME_LEAD = 2;
/** Delay between a string moving and its frame reaching the app, roughly. */
const MIC_LATENCY = 0.15;
/** How long to wait after the last move before the music starts again. */
const SEEK_SETTLE_MS = 350;

const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** Runs one practice session: transport, lap ratings, tempo ramp and coach. */
export function usePractice(piece: Piece, step: Step | null, arrangement: string) {
  const timeline = useMemo(() => buildTimeline(piece, arrangement), [piece, arrangement]);
  const cues = useMemo(() => buildCues(timeline), [timeline]);
  const listen = step?.kind === 'listen';
  const { language } = useText();
  const target = step?.targetTempo ?? 100;

  const [settings, setSettings] = useState<LoopSettings>(() => {
    const [startBar, endBar] = barRange(timeline, step?.sections ?? []);
    return { startBar, endBar, laps: !step || listen || step.kind === 'full' ? 1 : 5, ramp: !!step && !listen, coachMode: 'mistake' };
  });
  const [tempo, setTempoState] = useState(step?.startTempo ?? 100);
  const [metronome, setMetronome] = useState(!listen);
  // The guide guitar comes out of the speaker, so the microphone would score it
  // instead of the player. Without headphones only one of the two is on at a time.
  const { headphones } = useStore();
  const [listening, setListening] = useState(!listen);
  const [guide, setGuide] = useState(listen);
  /** For the microphone frames, which do not wait for a render. */
  const guideRef = useRef(guide);
  useEffect(() => {
    guideRef.current = guide;
  }, [guide]);
  const [strings, setStrings] = useState<boolean[] | null>(null);
  const [cueHit, setCueHit] = useState(false);
  const { mic, check, level: micLevel, start: openMic, stop: closeMic, suspend: suspendMic, runCheck, closeCheck, onFrame, checked: micChecked } = useListener();
  const matcher = useMemo(() => new CueMatcher(cues, piece.capo), [cues, piece.capo]);
  const score = useRef<LapScore | null>(null);
  const clipWatch = useMemo(() => new ClipWatch(), []);
  const shiftDetector = useMemo(() => new ShiftDetector(matcher), [matcher]);
  /** The sound of the last laps, in memory only, for an analysis the player asks for. */
  const [lapTake] = useState(() => new LapTake());
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  /** What the screen shows for a song beat: the cue, the beat dots and the sounding note. */
  const describe = useCallback((songBeat: number, phase: 'idle' | 'countIn' | 'play', countBeat = 0) => {
    let activeBeat = -1;
    if (phase !== 'countIn') for (const e of timeline.events) { if (e.beat <= songBeat + 1e-3) activeBeat = e.beat; else break; }
    return { phase, countBeat, beatInBar: Math.floor(songBeat % timeline.beatsPerBar), cue: cueIndexAt(cues, songBeat), activeBeat };
  }, [cues, timeline]);
  const [live, setLive] = useState(() => describe(settings.startBar * timeline.beatsPerBar, 'idle'));
  const [laps, setLaps] = useState<LapLog[]>([]);
  const [pendingLap, setPendingLap] = useState<number | null>(null);
  const [lapSummary, setLapSummary] = useState<LapSummary | null>(null);
  const [review, setReview] = useState<LapReview | null>(null);
  const [error, setError] = useState<keyof Text['practice']['errors'] | null>(null);

  const [beat] = useState(() => new Signal(settings.startBar * timeline.beatsPerBar));
  const [engine] = useState(() => new PracticeEngine());
  const tempoRef = useRef(tempo);
  const lapsRef = useRef<LapLog[]>([]);
  /** Time the microphone heard the guitar. A song running on its own, a listen step or a closed microphone count nothing. */
  const [clock] = useState(() => new PlayClock());
  const saved = useRef(false);
  /** Song beat to pick up from. Null = start of the lap, with its count-in. */
  const pausedAt = useRef<number | null>(null);
  /** Song beat where play last stopped, to tell a move back from a move forward. */
  const stoppedAt = useRef<number | null>(null);
  /** Goes up on every pause, so a start still waiting for the microphone gives up. */
  const pauses = useRef(0);
  /** The detailed record of this session, when the player keeps one. */
  const recorder = useRef<SessionRecorder | null>(null);
  /** Today's goal was crossed by a session saved here. Its moment waits for the end of the practice, so it never stops a lap. */
  const crossed = useRef<GoalMoment | null>(null);
  const [moment, setMoment] = useState<GoalMoment | null>(null);

  const updateLaps = useCallback((next: LapLog[]) => {
    lapsRef.current = next;
    setLaps(next);
  }, []);

  const setTempo = useCallback((next: number) => {
    tempoRef.current = next;
    setTempoState(next);
    recorder.current?.event(Date.now(), { type: 'tempo', tempo: next });
    engine.setBpm((piece.bpm * next) / 100);
  }, [engine, piece.bpm]);

  /** Saves practice time and stars. Safe to call more than once. */
  const save = useCallback(() => {
    const record = recorder.current;
    recorder.current = null;
    if (saved.current || (clock.seconds < 3 && lapsRef.current.length === 0)) return;
    saved.current = true;
    const clean = lapsRef.current.filter((l) => l.rating === 'clean');
    const bestTempo = Math.max(0, ...clean.map((l) => l.tempo));
    const now = new Date();
    const session: SessionLog = { day: dayKey(now), at: now.getTime(), pieceId: piece.id, stepId: step?.id ?? 'free', seconds: Math.round(clock.seconds), laps: lapsRef.current.length, clean: clean.length, bestTempo };
    const before = getState();
    actions.logSession(session);
    trackSession({ pieceId: piece.id, stepId: session.stepId, listen, seconds: session.seconds, laps: session.laps, clean: session.clean, bestTempo });
    crossed.current = goalMoment(before.sessions, session, before.goalMinutes, now, before.celebrated) ?? crossed.current;
    const stars = !step ? 0 : listen ? (lapsRef.current.length ? 3 : 0) : starsFor(bestTempo, step.targetTempo);
    if (step && stars > 0) actions.completeStep(piece.id, step.id, stars, listen ? 0 : bestTempo);
    if (record && getState().record) {
      const done = record.finish(Date.now(), clock.seconds, stars);
      // Shared only when the player turned sharing on: see src/account/share.ts.
      keepSession(done, record.soundFiles).then(shareNow, (e: unknown) => console.warn('Could not keep the session record', e));
    }
  }, [clock, listen, piece.id, step]);

  const finish = useCallback(() => {
    engine.stop();
    save();
    // Today's goal gets its moment before the results, once: the day is remembered in this browser.
    const due = crossed.current;
    crossed.current = null;
    if (due) actions.celebrate(due.day);
    setMoment(due);
    setPhase('finished');
  }, [engine, save]);

  const play = useCallback(async (withMic: boolean) => {
    const spec = loopFromBars(timeline, settings.startBar, settings.endBar, timeline.beatsPerBar, Number.isFinite(settings.laps) ? settings.laps : ENDLESS);
    setError(null);
    setReview(null);
    setPendingLap(null);
    setPhase('loading');
    // Stopping or moving forward within a lap keeps the changes already recognised. A move back forgets them in `release`.
    score.current = withMic ? score.current ?? new LapScore(cues, spec.startBeat, spec.endBeat) : null;
    if (!recorder.current && getState().record) {
      recorder.current = new SessionRecorder({
        id: newId(), app: __APP_VERSION__, day: dayKey(new Date()), language,
        piece: { id: piece.id, stepId: step?.id ?? 'free', stepKind: step?.kind ?? null, arrangement, capo: piece.capo, bpm: piece.bpm, beatsPerBar: timeline.beatsPerBar, targetTempo: target },
        loop: { startBar: settings.startBar, endBar: settings.endBar, startBeat: spec.startBeat, endBeat: spec.endBeat, laps: Number.isFinite(settings.laps) ? settings.laps : null, ramp: settings.ramp, coachMode: settings.coachMode },
        cues,
        tuning: { ...MATCH_TUNING, cleanShare: CLEAN_SHARE, grace: GRACE, latency: MIC_LATENCY },
      }, Date.now(), { sound: getState().recordSound || savingSessions() });
    }
    recorder.current?.event(Date.now(), { type: 'play', tempo: tempoRef.current, fromBeat: pausedAt.current ?? spec.startBeat, microphone: withMic, guide, metronome });
    try {
      const started = await engine.start({
        timeline, spec, capo: piece.capo, bpm: (piece.bpm * tempoRef.current) / 100, metronome, guide,
        fromBeat: transportBeat(spec, lapsRef.current.length, pausedAt.current), lead: pausedAt.current === null || listen ? 0 : RESUME_LEAD,
        onLap: (lap) => {
          pausedAt.current = null;
          const recognised = score.current?.recognised() ?? [];
          const heard = score.current?.finish() ?? null;
          recorder.current?.lap(Date.now(), lap, tempoRef.current, heard && { ...heard, recognised });
          updateLaps([...lapsRef.current, { lap, tempo: tempoRef.current, rating: null, heard }]);
          if (listen) return;
          setPendingLap(lap);
          if (settings.coachMode === 'lap' || lap + 1 >= spec.laps) {
            engine.stop();
            setPhase('rate');
          }
        },
        onDone: finish,
      });
      if (started) setPhase('playing');
    } catch (e) {
      console.warn('Playback failed', e);
      setError('sound');
      setPhase('idle');
    }
  }, [arrangement, cues, engine, finish, guide, language, listen, metronome, piece, settings, step, target, timeline, updateLaps]);

  /** Opens the microphone first, with a short check the first time. */
  const start = useCallback(async () => {
    if (!listening) return play(false);
    setPhase('loading');
    const asked = pauses.current;
    const ready = await openMic();
    if (asked !== pauses.current) return;
    if (!ready) {
      setPhase('idle');
      setListening(false);
      setGuide(true);
      setError('microphone');
      return;
    }
    if (micChecked()) return play(true);
    setPhase('idle');
    runCheck();
  }, [listening, micChecked, openMic, play, runCheck]);

  const stopListening = useCallback(() => {
    closeMic();
    score.current = null;
    setListening(false);
    setStrings(null);
  }, [closeMic]);

  const pause = useCallback(() => {
    pauses.current++;
    const at = engine.position();
    // Stopping during the clicks keeps the point they were leading to.
    if (at?.phase === 'play') {
      pausedAt.current = at.beat;
      stoppedAt.current = at.beat;
    }
    if (at) recorder.current?.event(Date.now(), { type: 'pause', beat: at.phase === 'play' ? at.beat : null });
    engine.stop();
    setPhase((p) => (p === 'playing' || p === 'loading' ? 'paused' : p));
  }, [engine]);

  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  }, [start]);
  const resumeTimer = useRef(0);
  /** The song was playing when the player started to move along it. */
  const wasPlaying = useRef(false);

  /** Moves to a song beat inside the loop. The music waits until `release`. */
  const seek = useCallback((songBeat: number) => {
    window.clearTimeout(resumeTimer.current);
    if (phase === 'playing' || phase === 'loading') {
      wasPlaying.current = true;
      pause();
    }
    const first = settings.startBar * timeline.beatsPerBar;
    const last = (settings.endBar + 1) * timeline.beatsPerBar - 1;
    const target = Math.max(first, Math.min(last, songBeat));
    const snapped = Math.round(target);
    pausedAt.current = snapped === first ? null : snapped;
    beat.set(target);
    setLive(describe(snapped, 'idle'));
  }, [beat, describe, pause, phase, settings.endBar, settings.startBar, timeline.beatsPerBar]);

  /** Ends a move: settles on the beat and plays on if the song was playing. */
  const release = useCallback(() => {
    window.clearTimeout(resumeTimer.current);
    const to = pausedAt.current ?? settings.startBar * timeline.beatsPerBar;
    beat.set(to);
    recorder.current?.event(Date.now(), { type: 'seek', beat: to });
    // Changes after a move back will be played again: only the new attempt counts.
    if (stoppedAt.current !== null) score.current?.moved(stoppedAt.current, to);
    if (!wasPlaying.current) return;
    resumeTimer.current = window.setTimeout(() => {
      wasPlaying.current = false;
      void startRef.current();
    }, SEEK_SETTLE_MS);
  }, [beat, settings.startBar, timeline.beatsPerBar]);

  /** Moves by some beats from the current position, for the keyboard. */
  const moveBy = useCallback((beats: number) => {
    seek(Math.floor(beat.get() + 1e-3) + beats);
    release();
  }, [beat, release, seek]);

  /** A pause asked by the player also cancels a restart that is about to happen. */
  const stopPlaying = useCallback(() => {
    window.clearTimeout(resumeTimer.current);
    wasPlaying.current = false;
    pause();
  }, [pause]);

  /** Space: stops a song that is playing or about to play on after a move, otherwise starts it. */
  const toggle = useCallback(() => {
    if (phase === 'playing' || phase === 'loading' || wasPlaying.current) stopPlaying();
    else void start();
  }, [phase, start, stopPlaying]);

  /** Moves to the first beat of the bar before the current one. */
  const previousBar = useCallback(() => {
    const bar = Math.floor((beat.get() + 1e-3) / timeline.beatsPerBar);
    seek((bar - 1) * timeline.beatsPerBar);
    release();
  }, [beat, release, seek, timeline.beatsPerBar]);

  /** What an advanced analysis would get for the last lap: its request and its sound. Null when the sound is not in memory. */
  const aiReviewLap = useCallback((): AiReviewLap | null => {
    const lap = lapsRef.current.at(-1);
    const sound = lap ? lapTake.take(lap.lap) : null;
    if (!lap || !sound) return null;
    const request = lapRequest({
      language, title: piece.title[language], artist: piece.artist, capo: piece.capo, bpm: piece.bpm, tempo: lap.tempo, beatsPerBar: timeline.beatsPerBar,
      startBar: settings.startBar, endBar: settings.endBar, cues: loopCues(cues, settings.startBar, settings.endBar, timeline.beatsPerBar), heard: lap.heard, sound,
    });
    return { request, samples: sound.samples, sampleRate: sound.sampleRate, seconds: lapSeconds(sound) };
  }, [cues, lapTake, language, piece, settings.endBar, settings.startBar, timeline.beatsPerBar]);

  /** Stops the song and shows what the microphone heard in the lap. Nothing leaves the computer. */
  const openReview = useCallback((lap: LapLog, rating: Rating) => {
    engine.stop();
    setReview(lapReview(piece.troubles, cues, timeline.beatsPerBar, settings.startBar, settings.endBar, lap.heard, rating));
    setPhase('review');
  }, [cues, engine, piece.troubles, settings.endBar, settings.startBar, timeline.beatsPerBar]);

  const rate = useCallback((rating: Rating) => {
    if (pendingLap === null) return;
    const next = lapsRef.current.map((l) => (l.lap === pendingLap ? { ...l, rating } : l));
    updateLaps(next);
    setPendingLap(null);
    recorder.current?.rate(pendingLap, rating, 'player');
    const lap = next[pendingLap];
    const reachedTarget = rating === 'clean' && lap.tempo >= target;
    const last = next.length >= settings.laps || (!Number.isFinite(settings.laps) && reachedTarget);
    const after = settings.ramp && !last ? nextTempo(lapsRef.current, tempoRef.current, target) : tempoRef.current;
    if (after !== tempoRef.current) setTempo(after);
    setLapSummary({ lap: lap.lap, rating, tempo: lap.tempo, heard: lap.heard, tempoUp: after > lap.tempo ? after : null });
    const wantsReview = settings.coachMode === 'lap' || (settings.coachMode === 'mistake' && rating === 'retry') || (settings.coachMode === 'end' && last);
    if (wantsReview) openReview(lap, rating);
    else if (last) finish();
  }, [finish, openReview, pendingLap, setTempo, settings, target, updateLaps]);

  const lastLapDone = laps.length >= settings.laps || (!Number.isFinite(settings.laps) && laps.some((l) => l.rating === 'clean' && l.tempo >= target));

  /**
   * No tap during the count-in: use what the microphone heard, if anything.
   * A weak lap never interrupts the player here; it only keeps the tempo.
   */
  const settleRating = useCallback(() => {
    setPendingLap(null);
    const lap = lapsRef.current[lapsRef.current.length - 1];
    if (!lap || lap.rating) return;
    const rating = suggestRating(lap.heard);
    if (!rating) return;
    recorder.current?.rate(lap.lap, rating, 'heard');
    updateLaps(lapsRef.current.map((l) => (l === lap ? { ...l, rating } : l)));
    const after = settings.ramp ? nextTempo(lapsRef.current, tempoRef.current, target) : tempoRef.current;
    if (after !== tempoRef.current) setTempo(after);
    setLapSummary({ lap: lap.lap, rating, tempo: lap.tempo, heard: lap.heard, tempoUp: after > lap.tempo ? after : null });
  }, [setTempo, settings.ramp, target, updateLaps]);

  /** New loop bars or lap count start a fresh set of laps. */
  const applySettings = useCallback((next: LoopSettings) => {
    engine.stop();
    const moved = next.startBar !== settings.startBar || next.endBar !== settings.endBar || next.laps !== settings.laps || lastLapDone;
    if (moved && lapsRef.current.length) {
      save();
      saved.current = false;
      clock.reset();
      updateLaps([]);
      lapTake.clear();
    } else recorder.current?.event(Date.now(), { type: 'loop', ramp: next.ramp, coachMode: next.coachMode });
    pausedAt.current = null;
    stoppedAt.current = null;
    score.current = null;
    setSettings(next);
    setReview(null);
    setPendingLap(null);
    const first = next.startBar * timeline.beatsPerBar;
    setLive(describe(first, 'idle'));
    beat.set(first);
    setPhase('idle');
  }, [beat, clock, describe, engine, lapTake, lastLapDone, save, settings, timeline.beatsPerBar, updateLaps]);

  useEffect(() => engine.setMix({ metronome, guide }), [engine, metronome, guide]);

  // Follow the transport: smooth position for the lane, coarse state for React.
  useEffect(() => {
    if (phase !== 'playing') return;
    let frame = 0;
    let key = '';
    const update = () => {
      frame = requestAnimationFrame(update);
      const at = engine.position();
      if (!at || at.phase === 'done') return;
      beat.set(at.beat);
      const inPlay = at.phase === 'play';
      // During clicks, show what comes first when the music starts.
      const next = describe(inPlay ? at.beat : pausedAt.current ?? settings.startBar * timeline.beatsPerBar, at.phase, at.countBeat);
      const nextKey = Object.values(next).join('|');
      if (nextKey === key) return;
      key = nextKey;
      setLive(next);
      if (inPlay) settleRating();
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [phase, beat, describe, engine, settings.startBar, settleRating, timeline]);

  // Compare each microphone frame with the cues that may be sounding.
  useEffect(() => {
    if (phase !== 'playing' || !listening) return;
    let shown = '';
    let shownAdvice = '';
    onFrame((frame, rate, level, gate, clipped) => {
      const at = engine.position();
      const lap = score.current;
      if (!at || !lap || at.phase !== 'play') {
        clock.pause();
        recorder.current?.quiet();
        return;
      }
      const perSecond = (piece.bpm * tempoRef.current) / 6000;
      const heardBeat = at.beat - MIC_LATENCY * perSecond;
      const options = lap.candidates(heardBeat, GRACE * perSecond);
      const record = recorder.current;
      // One analysis per frame, judged against each cue that may be sounding.
      // Quiet frames are only analysed to be recorded.
      const notes = level >= gate || record ? matcher.analyse(frame, rate) : null;
      const sounding = matcher.sounds(notes, level, gate);
      clock.frame(Date.now() / 1000, sounding);
      // The guide guitar on the speakers is not the player: its sound is not kept.
      record?.sound(Date.now(), frame, rate, HOP_SECONDS, sounding, !guideRef.current || getState().headphones);
      lapTake.frame(at.lap, heardBeat, frame, rate, HOP_SECONDS, !guideRef.current || getState().headphones);
      let first: Heard | null = null;
      for (const [i, index] of options.entries()) {
        // A cue already recognised only needs work while it is on screen.
        if (i > 0 && lap.has(index)) continue;
        const result = matcher.judge(notes, cues[index], level, gate);
        if (result.match) lap.vote(index, 1 / (perSecond * HOP_SECONDS));
        if (i > 0) continue;
        first = result;
        const key = `${index}|${lap.has(index)}|${result.strings.join()}`;
        if (key === shown) continue;
        shown = key;
        setCueHit(lap.has(index));
        setStrings(result.strings);
      }
      record?.frame(Date.now(), {
        lap: lapsRef.current.length, tempo: tempoRef.current, beat: heardBeat, level, gate,
        cue: options[0] ?? -1, similarity: first?.similarity ?? 0, match: first?.match ?? false, notes, clipped,
      }, { sampleRate: rate, frameSize: frame.length, hopSeconds: HOP_SECONDS });
      // Distortion first: while it lasts, nothing else can be judged.
      const loud = clipWatch.push(clipped);
      const expected = options[0];
      const shift = expected === undefined ? shiftDetector.verdict() : shiftDetector.push(notes, expected, cues[expected], level, gate, !!first?.match);
      const next: Advice | null = loud ? { kind: 'loud' } : shift !== null ? shiftAdvice(shift, piece.capo) : null;
      const key = adviceKey(next);
      if (key !== shownAdvice) {
        shownAdvice = key;
        setAdvice(next);
      }
    });
    return () => {
      onFrame(null);
      clock.pause();
      recorder.current?.quiet();
      setStrings(null);
      setCueHit(false);
    };
  }, [clipWatch, clock, cues, engine, lapTake, listening, matcher, onFrame, phase, piece.bpm, piece.capo, shiftDetector]);

  // What was heard before the loop or the microphone changed says nothing about now.
  useEffect(() => {
    clipWatch.reset();
    shiftDetector.reset();
    setAdvice(null);
  }, [clipWatch, shiftDetector, listening, settings.startBar, settings.endBar]);

  useEffect(() => {
    // A hidden tab stops drawing and slows its timers, so playing on would drift.
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return;
      pause();
      suspendMic();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, [pause, suspendMic]);

  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);
  useEffect(() => () => {
    engine.stop();
    saveRef.current();
  }, [engine]);

  return {
    timeline, cues, settings, tempo, metronome, guide, phase, live, laps, pendingLap, lapSummary, review, error, beat, target, listen, lastLapDone, listening, strings, cueHit, advice, aiReviewLap,
    mic, check, micLevel,
    suggestion: suggestRating(laps[laps.length - 1]?.heard ?? null), heard: laps[laps.length - 1]?.heard ?? null,
    start, pause: stopPlaying, toggle, seek, release, move: moveBy, previousBar, rate, finish, applySettings,
    /** The moment for today's goal, shown before the results. */
    moment, closeMoment: () => setMoment(null),
    toggleMetronome: () => setMetronome((m) => !m),
    toggleGuide: () => {
      if (!guide && listening && !headphones) stopListening();
      setGuide(!guide);
    },
    toggleListening: () => {
      if (listening) return stopListening();
      // The microphone opens on the next start, after the check.
      pause();
      if (!headphones) setGuide(false);
      setListening(true);
    },
    retryCheck: runCheck,
    closeCheck: () => {
      closeCheck();
      void play(true);
    },
    playWithoutMic: () => {
      stopListening();
      void play(false);
    },
    setTempo,
    slower: () => setTempo(SPEEDS[Math.max(0, speedIndex(tempoRef.current) - 1)].percent),
    faster: () => setTempo(SPEEDS[Math.min(SPEEDS.length - 1, speedIndex(tempoRef.current) + 1)].percent),
  };
}

export type Practice = ReturnType<typeof usePractice>;
