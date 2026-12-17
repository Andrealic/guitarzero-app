import { useEffect, useRef } from 'react';
import { fitCanvas } from './motion';
import { rgb, tokenRgb } from './paint';
import { burst, drawSparks, type Spark } from './sparks';
import { stringColors, StringSet } from './stringSet';

/** Seconds. The strings appear, the pick strums them, settles in the middle, and the page comes in. */
const STRUM = [0.55, 1] as const;
const SETTLED = 1.6;
const LEAVE = 2.55;
const FADE_MS = 450;

const PICK = 'M0 49C-36 13-59-20-59-49-59-72-33-82 0-82s59 10 59 33c0 29-23 62-59 98z';
const BARS = 'M-23-48h46M-23-29h46M-23-10h46';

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
    const [brand, ink, comet] = (['--color-brand', '--color-on-fill', '--color-reward'] as const).map(tokenRgb);
    const [pick, bars] = [new Path2D(PICK), new Path2D(BARS)];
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
        ctx.fillStyle = rgb(brand);
        ctx.fill(pick);
        ctx.strokeStyle = rgb(ink);
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.stroke(bars);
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
      <div className="word">{[...'Plectrum'].map((letter, i) => <span key={i} style={{ animationDelay: `${1.35 + i * 0.05}s` }}>{letter}</span>)}</div>
    </div>
  );
}
