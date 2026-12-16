import { useEffect, useRef, useState } from 'react';

export type CameraState = 'starting' | 'on' | 'denied' | 'failed' | 'no-picture';

/** Shows a camera in a <video> element while mounted. Nothing is recorded or sent. */
export function useCamera(deviceId: string | null, onReady?: () => void) {
  const video = useRef<HTMLVideoElement>(null);
  const ready = useRef(onReady);
  const [state, setState] = useState<CameraState>('starting');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    ready.current = onReady;
  }, [onReady]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    let watchdog = 0;
    const element = video.current;

    const open = async (id: string | null): Promise<MediaStream> => {
      const size = { width: { ideal: 1280 }, height: { ideal: 720 } };
      try {
        return await navigator.mediaDevices.getUserMedia({ video: id ? { ...size, deviceId: { exact: id } } : size });
      } catch (e) {
        const gone = e instanceof DOMException && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError');
        if (id && gone) return open(null);
        throw e;
      }
    };

    void (async () => {
      setState('starting');
      try {
        stream = await open(deviceId);
        if (cancelled || !element) return stream.getTracks().forEach((t) => t.stop());
        element.srcObject = stream;
        // Some setups open the iPhone but never deliver a frame, without any error.
        watchdog = window.setTimeout(() => setState((s) => (s === 'starting' ? 'no-picture' : s)), 6000);
        element.onloadeddata = () => setState('on');
        await element.play();
        ready.current?.();
      } catch (e) {
        if (cancelled) return;
        setState(e instanceof DOMException && e.name === 'NotAllowedError' ? 'denied' : 'failed');
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(watchdog);
      stream?.getTracks().forEach((t) => t.stop());
      if (element) element.srcObject = null;
    };
  }, [deviceId, attempt]);

  return { video, state, retry: () => setAttempt((n) => n + 1) };
}
