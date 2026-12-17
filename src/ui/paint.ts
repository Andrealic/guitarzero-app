import { parseColor, type Rgba } from '@/design/contrast';
import { readColor } from '@/design/theme';

/** A colour token as numbers, for canvases. Read it again when the theme changes. */
export const tokenRgb = (token: `--${string}`): Rgba => parseColor(readColor(token)) ?? [128, 128, 128, 1];

/** Numbers back to a colour a canvas takes, with its own transparency. */
export const rgb = ([r, g, b]: Rgba, alpha = 1) => `rgb(${r} ${g} ${b} / ${alpha})`;

/** Between two colours: 0 is the first, 1 the second. */
export const mix = (a: Rgba, b: Rgba, share: number): Rgba => a.map((v, i) => Math.round(v + (b[i] - v) * share)) as Rgba;
