import { useCallback, useEffect, useRef, useState } from 'react';
import { MicDeniedError, startMic } from '@/audio/mic';
import { rms } from '@/audio/pitch';
import { Signal } from '@/practice/signal';
import { getState } from '@/state/store';
import { GateTracker } from './gateTracker';
import { isClipped, peakOf } from './level';
import { DEFAULT_GATE, MicCheck, type MicResult, type MicStage } from './micCheck';
import { PcmBuffer } from './pcmBuffer';

const FRAME_SECONDS = 0.186;
export const HOP_SECONDS = 0.093;

export type MicState = 'off' | 'starting' | 'on' | 'denied' | 'failed';
/** `clipped`: the frame hit the ceiling of the converter. */
export type FrameHandler = (frame: Float32Array, sampleRate: number, level: number, gate: number, clipped: boolean) => void;

/** The check is asked once per visit and microphone; the room rarely changes in between. */
let lastCheck: MicResult | null = null;
let checkedMic: string | null = null;
/**
 * Starts from the gate of the check, then follows the room for the rest of the
 * visit: if the input is turned down after the check, playing must not become
 * silence.
 */
let gates: GateTracker | null = null;

function remember(result: MicResult) {
  lastCheck = result;
  checkedMic = getState().micId;
  gates = new GateTracker(result.gate);
}

/** Owns the microphone during practice: capture, buffering and the mic check. */
export function useListener() {
  const [mic, setMic] = useState<MicState>('off');
  const [check, setCheck] = useState<{ stage: MicStage; progress: number; level: number; result: MicResult | null } | null>(null);
  const handler = useRef<FrameHandler | null>(null);
  const checking = useRef<MicCheck | null>(null);
  const release = useRef<(() => void) | null>(null);
  const session = useRef(0);
  /** Loudness of the last frame, for a meter. Changes without a React render. */
  const [level] = useState(() => new Signal(0));

  const stop = useCallback(() => {
    session.current++;
    release.current?.();
    release.current = null;
    checking.current = null;
    level.set(0);
    setCheck(null);
    setMic((m) => (m === 'on' || m === 'starting' ? 'off' : m));
  }, [level]);

  const start = useCallback(async (): Promise<boolean> => {
    if (release.current) return true;
    const id = ++session.current;
    setMic('starting');
    const buffer = new PcmBuffer(FRAME_SECONDS, HOP_SECONDS, (frame, rate) => {
      const loudness = rms(frame);
      const clipped = isClipped(frame);
      level.set(loudness);
      const current = checking.current;
      if (current) {
        current.push(loudness, peakOf(frame), HOP_SECONDS, clipped);
        if (current.result) {
          remember(current.result);
          checking.current = null;
        }
        setCheck({ stage: current.stage, progress: current.progress, level: loudness, result: current.result });
        return;
      }
      gates ??= new GateTracker(lastCheck?.gate ?? DEFAULT_GATE);
      handler.current?.(frame, rate, loudness, gates.push(loudness, peakOf(frame)), clipped);
    });
    try {
      const stopMic = await startMic(getState().micId, (packet, rate) => buffer.push(packet, rate));
      if (id !== session.current) {
        stopMic();
        return false;
      }
      release.current = stopMic;
      setMic('on');
      return true;
    } catch (e) {
      if (id === session.current) setMic(e instanceof MicDeniedError ? 'denied' : 'failed');
      if (!(e instanceof MicDeniedError)) console.warn('Microphone failed', e);
      return false;
    }
  }, [level]);

  /**
   * For when the window is hidden. A microphone still waiting for permission is
   * left alone.
   */
  const suspend = useCallback(() => {
    if (release.current) stop();
  }, [stop]);

  const runCheck = useCallback(() => {
    checking.current = new MicCheck();
    setCheck({ stage: 'room', progress: 0, level: 0, result: null });
  }, []);

  const closeCheck = useCallback(() => {
    checking.current = null;
    // Skipping counts as done, so the question does not come back on every start.
    if (!lastCheck || checkedMic !== getState().micId) remember({ verdict: 'good', gate: DEFAULT_GATE });
    setCheck(null);
  }, []);

  const onFrame = useCallback((next: FrameHandler | null) => {
    handler.current = next;
  }, []);

  const checked = useCallback(() => lastCheck !== null && checkedMic === getState().micId, []);

  useEffect(() => stop, [stop]);

  return { mic, check, level, start, stop, suspend, runCheck, closeCheck, onFrame, checked };
}

export type Listener = ReturnType<typeof useListener>;
