/** The user asked the system for less movement. CSS animations are switched off in motion.css. */
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Sizes a canvas for sharp drawing and returns its context, scaled to CSS pixels. */
export function fitCanvas(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  return ctx;
}
