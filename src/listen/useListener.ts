import { useCallback, useEffect, useRef, useState } from 'react';
import { MicDeniedError, startMic } from '@/audio/mic';
import { rms } from '@/audio/pitch';
import { getState } from '@/state/store';
import { DEFAULT_GATE, MicCheck, type MicResult, type MicStage } from './micCheck';
import { PcmBuffer } from './pcmBuffer';

const FRAME_SECONDS = 0.186;
export const HOP_SECONDS = 0.093;

export type MicState = 'off' | 'starting' | 'on' | 'denied' | 'failed';
export type FrameHandler = (frame: Float32Array, sampleRate: number, level: number, gate: number) => void;

/** The check is asked once per visit and microphone; the room rarely changes in between. */
let lastCheck: MicResult | null = null;
let checkedMic: string | null = null;

/** Owns the microphone during practice: capture, buffering and the mic check. */
export function useListener() {
  const [mic, setMic] = useState<MicState>('off');
  const [check, setCheck] = useState<{ stage: MicStage; progress: number; level: number; result: MicResult | null } | null>(null);
  const handler = useRef<FrameHandler | null>(null);
  const checking = useRef<MicCheck | null>(null);
  const release = useRef<(() => void) | null>(null);
  const session = useRef(0);

  const stop = useCallback(() => {
    session.current++;
    release.current?.();
    release.current = null;
    checking.current = null;
    setCheck(null);
    setMic((m) => (m === 'on' || m === 'starting' ? 'off' : m));
  }, []);

  const start = useCallback(async (): Promise<boolean> => {
    if (release.current) return true;
    const id = ++session.current;
    setMic('starting');
    const buffer = new PcmBuffer(FRAME_SECONDS, HOP_SECONDS, (frame, rate) => {
      const level = rms(frame);
      const current = checking.current;
      if (current) {
        let peak = 0;
        for (let i = 0; i < frame.length; i++) peak = Math.max(peak, Math.abs(frame[i]));
        current.push(level, peak, HOP_SECONDS);
        if (current.result) {
          lastCheck = current.result;
          checkedMic = getState().micId;
          checking.current = null;
        }
        setCheck({ stage: current.stage, progress: current.progress, level, result: current.result });
        return;
      }
      handler.current?.(frame, rate, level, lastCheck?.gate ?? DEFAULT_GATE);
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
  }, []);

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
    if (!lastCheck || checkedMic !== getState().micId) lastCheck = { verdict: 'good', gate: DEFAULT_GATE };
    checkedMic = getState().micId;
    setCheck(null);
  }, []);

  const onFrame = useCallback((next: FrameHandler | null) => {
    handler.current = next;
  }, []);

  const checked = useCallback(() => lastCheck !== null && checkedMic === getState().micId, []);

  useEffect(() => stop, [stop]);

  return { mic, check, start, stop, suspend, runCheck, closeCheck, onFrame, checked };
}

export type Listener = ReturnType<typeof useListener>;
