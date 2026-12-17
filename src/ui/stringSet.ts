import type { Rgba } from '@/design/contrast';
import { mix, rgb, tokenRgb } from './paint';

export interface StringColors {
  /** A string at rest. */
  rest: Rgba;
  /** A string that swings, and its glow. */
  plucked: Rgba;
}

/** The colours of the strings in the theme on screen. */
export const stringColors = (): StringColors => ({ rest: tokenRgb('--color-border-strong'), plucked: tokenRgb('--color-brand') });

/** Six strings drawn on a canvas. Plucked, they swing and settle. Used by the intro and by the playable strings. */
export class StringSet {
  private plucks = Array.from({ length: 6 }, () => ({ at: -10, size: 0, x: 0.5 }));

  /** Change `colors` when the theme changes. */
  constructor(private readonly top: number, private readonly gap: number, public colors: StringColors) {}

  y = (string: number) => this.top + string * this.gap;

  /** `x` is where along the string, from 0 to 1. `size` is the swing in pixels. */
  pluck(string: number, time: number, x: number, size: number) {
    this.plucks[string] = { at: time, size, x: Math.max(0.1, Math.min(0.9, x)) };
  }

  moving = (time: number) => this.plucks.some((p) => time - p.at < 2.2);

  /** `reach` grows from 0 to 1 while the strings appear, from the middle outwards. */
  draw(ctx: CanvasRenderingContext2D, width: number, time: number, reach = 1) {
    const half = (width / 2) * reach;
    const { rest, plucked } = this.colors;
    this.plucks.forEach((p, s) => {
      const age = time - p.at;
      const swing = p.size * Math.exp(-age * 2.1);
      const offset = swing * Math.cos(age * (58 + s * 9));
      const y = this.y(s);
      const at = p.x * width;
      const trace = () => {
        ctx.beginPath();
        for (let x = width / 2 - half; x <= width / 2 + half + 0.1; x += Math.max(4, half / 60)) {
          // A bow with its top where the string was plucked.
          const bow = Math.sin((Math.PI / 2) * (x < at ? x / at : (width - x) / (width - at)));
          ctx.lineTo(x, y + offset * bow);
        }
      };
      const glow = Math.min(1, swing / 6);
      if (glow > 0.03) {
        ctx.strokeStyle = rgb(plucked, 0.3 * glow);
        ctx.lineWidth = 9;
        trace();
        ctx.stroke();
      }
      ctx.strokeStyle = rgb(mix(rest, plucked, glow));
      // The low E is the thickest.
      ctx.lineWidth = 2.4 - s * 0.26;
      trace();
      ctx.stroke();
    });
  }
}
