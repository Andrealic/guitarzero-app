export interface PitchResult {
  freq: number;
  /** 0 to 1: how periodic the signal is. */
  clarity: number;
}

export function rms(buffer: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
  return Math.sqrt(sum / buffer.length);
}

/** YIN pitch detection, limited to the range of a guitar's open strings. */
export function detectPitch(buffer: Float32Array, sampleRate: number, minFreq = 60, maxFreq = 500): PitchResult | null {
  const maxLag = Math.ceil(sampleRate / minFreq);
  const minLag = Math.max(2, Math.floor(sampleRate / maxFreq));
  const window = buffer.length - maxLag - 1;
  if (window < maxLag) return null;

  const d = new Float32Array(maxLag + 2);
  d[0] = 1;
  let running = 0;
  for (let lag = 1; lag <= maxLag + 1; lag++) {
    let sum = 0;
    for (let i = 0; i < window; i++) {
      const delta = buffer[i] - buffer[i + lag];
      sum += delta * delta;
    }
    running += sum;
    d[lag] = running > 0 ? (sum * lag) / running : 1;
  }

  let lag = -1;
  for (let i = minLag; i <= maxLag; i++) {
    if (d[i] < 0.15) {
      while (i + 1 <= maxLag && d[i + 1] < d[i]) i++;
      lag = i;
      break;
    }
  }
  if (lag < 0) return null;

  const a = d[lag - 1];
  const b = d[lag];
  const c = d[lag + 1];
  const bend = a - 2 * b + c;
  const shift = bend > 0 ? (a - c) / (2 * bend) : 0;
  return { freq: sampleRate / (lag + Math.max(-1, Math.min(1, shift))), clarity: 1 - b };
}
