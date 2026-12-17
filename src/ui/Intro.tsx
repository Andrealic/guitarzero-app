import { useEffect, useRef } from 'react';
import { EYE, GLINT, HAPPY_EYES, HEIGHT, LINE, PICK_PATH, TIP } from './mascotShape';
import { fitCanvas } from './motion';
import { rgb, tokenRgb } from './paint';
import { burst, drawSparks, type Spark } from './sparks';
import { stringColors, StringSet } from './stringSet';

/** Seconds. The strings appear, the mascot strums them with its eyes shut, settles in the middle, looks up and blinks, and the page comes in. */
const STRUM = [0.55, 1] as const;
const SETTLED = 1.6;
const BLINK = [2.05, 2.2] as const;
const LEAVE = 2.55;
const FADE_MS = 450;

/** The mascot is drawn with its tip at 0 49, 131 tall. */
const TALL = 131;

type Colors = Record<'brand' | 'ink' | 'light', ReturnType<typeof tokenRgb>>;

function drawMascot(ctx: CanvasRenderingContext2D, body: Path2D, eyes: 'shut' | 'open' | number, c: Colors) {
  const k = TALL / HEIGHT;
  ctx.translate(0, 49);
  ctx.scale(k, k);
  ctx.translate(-TIP.x, -TIP.y);
  ctx.fillStyle = rgb(c.brand);
  ctx.fill(body);
  ctx.fillStyle = rgb(c.ink);
  ctx.strokeStyle = rgb(c.ink);
  if (eyes === 'shut') {
    // ^ ^, enjoying the strum
    ctx.lineWidth = LINE;
    ctx.lineCap = 'round';
    for (const d of HAPPY_EYES) ctx.stroke(new Path2D(d));
    return;
  }
  // Open, or closing by this much in a blink
  const open = eyes === 'open' ? 1 : Math.max(0.1, eyes);
  for (const x of [EYE.left, EYE.right]) {
    const h = EYE.height * open;
    ctx.beginPath();
    ctx.roundRect(x - EYE.width / 2, EYE.y - h / 2, EYE.width, h, Math.min(EYE.width, h) / 2);
    ctx.fill();
  }
  if (open < 1) return;
  ctx.fillStyle = rgb(c.light);
  for (const x of [EYE.left, EYE.right]) {
    ctx.beginPath();
    ctx.arc(x + GLINT.dx, EYE.y + GLINT.dy, GLINT.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Shut while strumming, open once settled, then one blink: how open, from 1 down to closed and back. */
function eyesAt(time: number): 'shut' | 'open' | number {
  if (time < SETTLED) return 'shut';
  if (time < BLINK[0] || time > BLINK[1]) return 'open';
  const half = (BLINK[1] - BLINK[0]) / 2;
  return Math.abs(time - BLINK[0] - half) / half;
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const part = (time: number, from: number, to: number) => clamp((time - from) / (to - from));
const ease = (v: number) => 1 - (1 - v) ** 3;
/** Goes a little past the end and comes back. */
const spring = (v: number) => 1 + 2.2 * (v - 1) ** 3 + 1.2 * (v - 1) ** 2;

interface Props {
  leaving: boolean;
  /** Time to fade away, or skipped. The page can come in. */
  onLeave: () => void;
  onDone: () => void;
}

export function Intro({ leaving, onLeave, onDone }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const call = useRef({ onLeave, onDone });
  useEffect(() => {
    call.current = { onLeave, onDone };
  });

  useEffect(() => {
    const leave = () => call.current.onLeave();
    // Any key or click skips it, and goes no further than this.
    const skip = (e: Event) => {
      e.stopPropagation();
      e.preventDefault();
      leave();
    };
    window.addEventListener('keydown', skip, true);
    window.addEventListener('pointerdown', skip, true);

    const { innerWidth: width, innerHeight: height } = window;
    const ctx = fitCanvas(canvas.current!, width, height);
    const gap = Math.min(34, height / 22);
    const middle = height * 0.42;
    const strings = new StringSet(middle - gap * 2.5, gap, stringColors());
    const [brand, ink, light, comet] = (['--color-brand', '--color-on-fill', '--color-on-art', '--color-reward'] as const).map(tokenRgb);
    const body = new Path2D(PICK_PATH);
    let sparks: Spark[] = [];
    let struck = 0;
    let started = 0;
    let last = 0;
    let id = requestAnimationFrame(function frame(now) {
      started ||= now;
      const time = (now - started) / 1000;
      const dt = Math.min(0.05, time - last);
      last = time;
      ctx.clearRect(0, 0, width, height);

      const settled = part(time, STRUM[1], SETTLED);
      const halo = ctx.createRadialGradient(width / 2, middle, 0, width / 2, middle, 320);
      halo.addColorStop(0, rgb(brand, 0.42 * ease(settled)));
      halo.addColorStop(1, rgb(brand, 0));
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      strings.draw(ctx, width, time, ease(part(time, 0, STRUM[0])));

      const down = part(time, ...STRUM);
      const tip = strings.y(0) - 90 + down * (gap * 5 + 180);
      while (struck < 6 && tip > strings.y(struck)) {
        const x = width / 2 + (struck - 2.5) * 5;
        strings.pluck(struck, time, x / width, 15);
        sparks.push(...burst(x, strings.y(struck), 'ember', 16));
        struck++;
      }

      if (time > STRUM[0] - 0.1) {
        // From the end of the strum back to the middle, upright and full size.
        const back = settled > 0 ? spring(settled) : 0;
        const scale = 0.5 + 0.5 * back;
        const strumY = tip - 49 * 0.5;
        ctx.save();
        ctx.translate(width / 2 + (struck - 2.5) * 5 * (1 - back), strumY + (middle + 14 - strumY) * back);
        ctx.rotate(-0.35 * (1 - back));
        ctx.scale(scale, scale);
        ctx.globalAlpha = part(time, STRUM[0] - 0.1, STRUM[0] + 0.05);
        drawMascot(ctx, body, eyesAt(time), { brand, ink, light });
        ctx.restore();
      }

      const orbit = ease(part(time, STRUM[1] + 0.25, SETTLED + 0.35));
      if (orbit > 0) {
        const turn = -2.4 + orbit * Math.PI * 2;
        ctx.save();
        ctx.translate(width / 2, middle);
        ctx.rotate(-0.38);
        ctx.strokeStyle = rgb(brand);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, 150, 56, 0, -2.4, turn);
        ctx.stroke();
        if (orbit < 1) {
          ctx.fillStyle = rgb(comet);
          ctx.beginPath();
          ctx.arc(Math.cos(turn) * 150, Math.sin(turn) * 56, 4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      sparks = drawSparks(ctx, sparks, dt);
      if (time > LEAVE) leave();
      id = requestAnimationFrame(frame);
    });
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener('keydown', skip, true);
      window.removeEventListener('pointerdown', skip, true);
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => call.current.onDone(), FADE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  return (
    <div className={leaving ? 'intro leaving' : 'intro'} aria-hidden="true">
      <canvas ref={canvas} />
      <div className="word">{[...'GuitarZero'].map((letter, i) => <span key={i} style={{ animationDelay: `${1.35 + i * 0.05}s` }}>{letter}</span>)}</div>
    </div>
  );
}
