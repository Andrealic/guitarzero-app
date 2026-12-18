// Reads the header of a WAV file. Plain TypeScript, with no Deno and no browser API:
// the Edge Functions, the app and the tests import it by relative path.

/** The first 44 bytes are a RIFF/WAVE header for 16-bit mono PCM. */
export const isPcmMono16 = (h: DataView) =>
  h.byteLength >= 44 && h.getUint32(0, false) === 0x52494646 && h.getUint32(8, false) === 0x57415645 && h.getUint16(20, true) === 1 && h.getUint16(22, true) === 1 && h.getUint16(34, true) === 16;

export interface WavInfo {
  sampleRate: number;
  /** Bytes of sound, as present in the file. */
  dataBytes: number;
  seconds: number;
}

const FMT = 0x666d7420; // "fmt "
const DATA = 0x64617461; // "data"

/**
 * The rate and length of a 16-bit mono PCM WAV file, or null when it is
 * anything else. Walks the chunks, so a file with extra chunks before the
 * sound still reads.
 */
export function wavInfo(bytes: Uint8Array): WavInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 44 || view.getUint32(0, false) !== 0x52494646 || view.getUint32(8, false) !== 0x57415645) return null;
  let sampleRate = 0;
  let pcm = false;
  for (let at = 12; at + 8 <= bytes.byteLength; ) {
    const id = view.getUint32(at, false);
    const size = view.getUint32(at + 4, true);
    if (id === FMT) {
      if (size < 16 || at + 24 > bytes.byteLength) return null;
      pcm = view.getUint16(at + 8, true) === 1 && view.getUint16(at + 10, true) === 1 && view.getUint16(at + 22, true) === 16;
      sampleRate = view.getUint32(at + 12, true);
    } else if (id === DATA) {
      if (!pcm || sampleRate < 8000 || sampleRate > 96000) return null;
      const dataBytes = Math.min(size, bytes.byteLength - at - 8);
      return { sampleRate, dataBytes, seconds: dataBytes / (sampleRate * 2) };
    }
    at += 8 + size + (size % 2);
  }
  return null;
}
