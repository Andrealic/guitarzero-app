import { currentScheme, readColor } from '@/design/theme';
import { calm, fitCanvas } from './motion';

/** The colour tokens of each kind. */
const TONES = {
  ember: ['--color-reward', '--color-brand', '--color-brand-lip', '--color-reward-lip'],
  reward: ['--color-reward', '--color-reward-lip', '--color-reward-border'],
  success: ['--color-success', '--color-success-lip', '--color-success-border'],
  confetti: ['--color-brand', '--color-success', '--color-info', '--color-reward', '--color-coach', '--color-danger'],
} as const satisfies Record<string, readonly `--${string}`[]>;
export type SparkKind = keyof typeof TONES;

/** Colours read once for each theme. */
const palettes = new Map<string, string[]>();
function palette(kind: SparkKind): string[] {
  const key = `${currentScheme()}/${kind}`;
  if (!palettes.has(key)) palettes.set(key, TONES[kind].map((token) => readColor(token)));
  return palettes.get(key)!;
}

/** `glow` adds light to what is behind, which only shows on a dark page. */
export interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; color: string; paper: boolean; glow: boolean }

/** A burst of particles around a point. */
export function burst(x: number, y: number, kind: SparkKind, count: number): Spark[] {
  const paper = kind === 'confetti';
  const colors = palette(kind);
  const glow = !paper && currentScheme() === 'dark';
  return Array.from({ length: count }, () => {
    const angle = paper ? -Math.PI / 2 + (Math.random() - 0.5) * 2.2 : Math.random() * Math.PI * 2;
    const speed = (paper ? 260 : 60) + Math.random() * (paper ? 520 : 240);
    return {
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - (paper ? 0 : 50), age: 0, life: (paper ? 1.6 : 0.45) + Math.random() * (paper ? 1.1 : 0.5),
      size: (paper ? 4 : glow ? 1.1 : 1.5) + Math.random() * (paper ? 5 : 2), color: colors[Math.floor(Math.random() * colors.length)], paper, glow,
    };
  });
}

/** Moves and draws the particles. Returns the ones still alive. */
export function drawSparks(ctx: CanvasRenderingContext2D, sparks: Spark[], dt: number): Spark[] {
  ctx.save();
  for (const s of sparks) {
    s.age += dt;
    s.vy += (s.paper ? 620 : 260) * dt;
    const drag = Math.exp(-(s.paper ? 1.4 : 2.4) * dt);
    s.vx *= drag;
    s.vy *= drag;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    const left = 1 - s.age / s.life;
    if (left <= 0) continue;
    ctx.globalAlpha = Math.min(1, left * 1.6);
    ctx.fillStyle = s.color;
    ctx.globalCompositeOperation = s.glow ? 'lighter' : 'source-over';
    ctx.beginPath();
    // Paper turns in the air: its height follows its own age.
    if (s.paper) ctx.ellipse(s.x, s.y, s.size, Math.max(0.6, Math.abs(Math.sin(s.age * 9 + s.size)) * s.size * 0.6), s.age * 3 + s.size, 0, Math.PI * 2);
    else ctx.arc(s.x, s.y, s.size * left, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return sparks.filter((s) => s.age < s.life);
}

let canvas: HTMLCanvasElement | null = null;
let alive: Spark[] = [];

/** Throws sparks over the page from the middle of an element. One canvas for the app, there only while something flies. */
export function throwSparks(from: Element | null, kind: SparkKind, count = 22) {
  if (!from || calm()) return;
  const box = from.getBoundingClientRect();
  alive.push(...burst(box.left + box.width / 2, box.top + box.height / 2, kind, count));
  if (canvas) return;
  const own = document.createElement('canvas');
  own.className = 'sparks';
  own.setAttribute('aria-hidden', 'true');
  document.body.append(own);
  canvas = own;
  const { innerWidth: width, innerHeight: height } = window;
  const ctx = fitCanvas(own, width, height);
  let last = performance.now();
  const frame = (now: number) => {
    ctx.clearRect(0, 0, width, height);
    alive = drawSparks(ctx, alive, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (alive.length) return void requestAnimationFrame(frame);
    own.remove();
    canvas = null;
  };
  requestAnimationFrame(frame);
}
