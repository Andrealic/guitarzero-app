/**
 * WAV files of 16-bit mono PCM: the format of the sound kept with a session.
 * Lossless, so the spectrum stays what the microphone gave. Plain logic.
 */
export const WAV_HEADER = 44;

/** A WAV file with these samples. */
export function encodeWav(samples: Int16Array, sampleRate: number): Uint8Array {
  const out = new Uint8Array(WAV_HEADER + samples.length * 2);
  const view = new DataView(out.buffer);
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(WAV_HEADER + i * 2, samples[i], true);
  return out;
}

/** Sample rate and samples of a file made by `encodeWav`. Null for anything else. */
export function decodeWav(file: Uint8Array): { sampleRate: number; samples: Int16Array } | null {
  if (file.length < WAV_HEADER) return null;
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const text = (at: number, n: number) => String.fromCharCode(...file.subarray(at, at + n));
  if (text(0, 4) !== 'RIFF' || text(8, 4) !== 'WAVE' || text(12, 4) !== 'fmt ' || text(36, 4) !== 'data') return null;
  if (view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 1 || view.getUint16(34, true) !== 16) return null;
  const bytes = Math.min(view.getUint32(40, true), file.length - WAV_HEADER);
  const samples = new Int16Array(bytes >> 1);
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(WAV_HEADER + i * 2, true);
  return { sampleRate: view.getUint32(24, true), samples };
}

/**
 * The chunks of a session as one file, for example to give the whole session
 * to a model that listens. The chunks are plain PCM, so this only joins them.
 */
export function joinWav(files: Uint8Array[]): Uint8Array | null {
  const parts = files.map(decodeWav);
  if (!parts.length || parts.some((p) => !p || p.sampleRate !== parts[0]!.sampleRate)) return null;
  const all = new Int16Array(parts.reduce((n, p) => n + p!.samples.length, 0));
  let at = 0;
  for (const p of parts) {
    all.set(p!.samples, at);
    at += p!.samples.length;
  }
  return encodeWav(all, parts[0]!.sampleRate);
}
