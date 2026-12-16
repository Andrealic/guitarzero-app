import workletUrl from './capture.worklet.js?url&no-inline';

/** Raw mono samples as they arrive. Use `PcmBuffer` for steady frames. */
export type OnPacket = (samples: Float32Array, sampleRate: number) => void;
export class MicDeniedError extends Error {}

/**
 * Opens a microphone and returns a function that closes it. Speech filters are
 * off: they treat a ringing string as background noise and remove it.
 */
export async function startMic(deviceId: string | null, onPacket: OnPacket): Promise<() => void> {
  const stream = await openStream(deviceId);
  const context = new AudioContext();
  const close = () => {
    stream.getTracks().forEach((t) => t.stop());
    void context.close();
  };
  try {
    await context.audioWorklet.addModule(workletUrl);
    const capture = new AudioWorkletNode(context, 'capture', { numberOfOutputs: 0 });
    capture.port.onmessage = (e: MessageEvent<Float32Array>) => onPacket(e.data, context.sampleRate);
    context.createMediaStreamSource(stream).connect(capture);
    await context.resume();
  } catch (e) {
    close();
    throw e;
  }
  return close;
}

async function openStream(deviceId: string | null): Promise<MediaStream> {
  const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: deviceId ? { ...audio, deviceId: { exact: deviceId } } : audio });
  } catch (e) {
    const name = e instanceof DOMException ? e.name : '';
    if (name === 'NotAllowedError') throw new MicDeniedError('Microphone permission denied');
    // The chosen one is gone, for example an iPhone that left the desk.
    if (deviceId && (name === 'OverconstrainedError' || name === 'NotFoundError')) return openStream(null);
    throw e;
  }
}
