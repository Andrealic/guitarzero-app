import { useEffect, useRef } from 'react';
import { previewNotes } from '@/audio/engine';
import { onSchemeChange } from '@/design/theme';
import { OPEN_STRINGS } from '@/music/theory';
import { calm, fitCanvas } from './motion';
import { stringColors, StringSet } from './stringSet';

/** Strings to play with: they swing under the pointer, and sound while the button is down. */
export function Strings({ height }: { height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current!;
    const gap = (height * 0.7) / 5;
    const set = new StringSet(height * 0.15, gap, stringColors());
    let width = element.clientWidth;
    let ctx = fitCanvas(element, width, height);
    let id = 0;
    const frame = () => {
      const time = performance.now() / 1000;
      ctx.clearRect(0, 0, width, height);
      set.draw(ctx, width, time);
      // Still strings cost nothing.
      id = set.moving(time) ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => { id ||= requestAnimationFrame(frame); };
    const observer = new ResizeObserver(() => {
      width = element.clientWidth;
      ctx = fitCanvas(element, width, height);
      wake();
    });
    observer.observe(element);
    const stopTheme = onSchemeChange(() => {
      set.colors = stringColors();
      wake();
    });

    let previous: number | null = null;
    const hit = (string: number, x: number, sound: boolean) => {
      if (!calm()) set.pluck(string, performance.now() / 1000, x, 5 + Math.random() * 4);
      if (sound) void previewNotes([OPEN_STRINGS[string]]);
      wake();
    };
    const onMove = (e: PointerEvent) => {
      const y = e.offsetY;
      for (let s = 0; s < 6; s++) if (previous !== null && (previous - set.y(s)) * (y - set.y(s)) < 0) hit(s, e.offsetX / width, e.buttons === 1);
      previous = y;
    };
    const onDown = (e: PointerEvent) => {
      element.setPointerCapture(e.pointerId);
      const nearest = Math.max(0, Math.min(5, Math.round((e.offsetY - set.y(0)) / gap)));
      if (Math.abs(e.offsetY - set.y(nearest)) < gap * 0.4) hit(nearest, e.offsetX / width, true);
      previous = e.offsetY;
    };
    const onLeave = () => { previous = null; };
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerdown', onDown);
    element.addEventListener('pointerleave', onLeave);
    return () => {
      cancelAnimationFrame(id);
      observer.disconnect();
      stopTheme();
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerdown', onDown);
      element.removeEventListener('pointerleave', onLeave);
    };
  }, [height]);
  return <canvas ref={canvas} className="strings-canvas" style={{ height }} aria-hidden="true" />;
}
