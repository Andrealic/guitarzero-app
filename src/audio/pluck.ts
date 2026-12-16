/** Small seeded generator, so a given note always sounds the same. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Karplus-Strong plucked string, softened to sound closer to nylon. */
export function renderPluck(freq: number, sampleRate: number, seconds: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(sampleRate * seconds));
  // The averaging filter delays by half a sample; the all-pass covers the fraction.
  const period = sampleRate / freq - 0.5;
  let size = Math.floor(period);
  let fraction = period - size;
  if (fraction < 0.1) {
    size -= 1;
    fraction += 1;
  }
  const c = (1 - fraction) / (1 + fraction);

  const rand = random(Math.round(freq * 100));
  const line = new Float32Array(size);
  let low = 0;
  let mean = 0;
  for (let i = 0; i < size; i++) {
    low += 0.35 * (rand() * 2 - 1 - low);
    line[i] = low;
    mean += low / size;
  }
  let peak = 0;
  for (let i = 0; i < size; i++) {
    line[i] -= mean;
    peak = Math.max(peak, Math.abs(line[i]));
  }
  for (let i = 0; i < size; i++) line[i] *= 0.8 / (peak || 1);

  // Lower strings ring longer.
  const decay = Math.pow(0.001, 1 / (freq * (freq < 150 ? 4.5 : freq < 300 ? 3.6 : 2.8)));
  let previous = 0;
  let apIn = 0;
  let apOut = 0;
  let pos = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[pos];
    out[i] = x;
    const averaged = decay * 0.5 * (x + previous);
    previous = x;
    const y = c * averaged + apIn - c * apOut;
    apIn = averaged;
    apOut = y;
    line[pos] = y;
    pos = pos + 1 === size ? 0 : pos + 1;
  }
  const attack = Math.floor(sampleRate * 0.002);
  const release = Math.floor(sampleRate * 0.05);
  for (let i = 0; i < attack; i++) out[i] *= i / attack;
  for (let i = 0; i < release; i++) out[out.length - 1 - i] *= i / release;
  return out;
}

export function renderClick(sampleRate: number, accent: boolean): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(sampleRate * 0.05));
  const freq = accent ? 1600 : 1100;
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    out[i] = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t * 90) * (accent ? 0.7 : 0.45);
  }
  return out;
}

/**
 * The count before playing: two sticks tapped together. Dry and noisy, so it
 * cannot be taken for the metronome, which beeps. Its pitch is above the notes
 * the app listens for, so it is never mistaken for a chord either.
 */
export function renderCount(sampleRate: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(Math.floor(sampleRate * 0.1));
  const rand = random(7);
  let smooth = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / sampleRate;
    const noise = rand() * 2 - 1;
    smooth += 0.35 * (noise - smooth);
    const crack = (noise - smooth) * Math.exp(-t * 260);
    const wood = Math.sin(2 * Math.PI * 830 * t) * Math.exp(-t * 110) + 0.5 * Math.sin(2 * Math.PI * 2210 * t) * Math.exp(-t * 150);
    out[i] = 0.6 * crack + 0.45 * wood;
  }
  const fade = Math.floor(sampleRate * 0.01);
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}
