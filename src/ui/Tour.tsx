import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/design/components';
import { useText } from '@/i18n';
import { useShortcuts } from '@/practice/useShortcuts';
import { Icon } from './Icon';
import { throwSparks } from './sparks';

export interface TourStep {
  /** Points at the element with the same `data-tour`. Without such an element the step sits in the middle. */
  id: string;
  title: string;
  body: string;
  /** Something to do on the real controls. Doing it moves the tour on. */
  tryIt?: string;
  /** Keys that count as trying, with what they do. */
  keys?: Record<string, () => void>;
}

interface Props {
  steps: TourStep[];
  /** Text of the last button. */
  finish: string;
  onClose: () => void;
  onFinish: () => void;
}

interface Box { x: number; y: number; width: number; height: number }

const PAD = 8;
const GAP = 18;
const EDGE = 16;
const DONE_MS = 900;

const find = (id: string) => document.querySelector(`[data-tour="${id}"]`);
const same = (a: Box | null, b: Box | null) => a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

/** Where an element is, followed every frame: the page under the tour can still change. */
function useBox(id: string): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    let frame = 0;
    const read = () => {
      const r = find(id)?.getBoundingClientRect();
      const next = r ? { x: r.x - PAD, y: r.y - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 } : null;
      setBox((now) => (same(now, next) ? now : next));
      frame = requestAnimationFrame(read);
    };
    read();
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return box;
}

/** Puts the bubble next to the element, on the first side with room for it. */
function place(box: Box | null, width: number, height: number): { left: number; top: number; side: 'below' | 'above' | 'right' | 'left' | 'middle'; arrow: number } {
  const { innerWidth: w, innerHeight: h } = window;
  if (!box) return { left: (w - width) / 2, top: (h - height) / 2, side: 'middle', arrow: 0 };
  const within = (v: number, max: number) => Math.max(EDGE, Math.min(max - EDGE, v));
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
  const left = within(cx - width / 2, w - width);
  const top = within(cy - height / 2, h - height);
  const arrowX = Math.max(24, Math.min(width - 24, cx - left));
  const arrowY = Math.max(24, Math.min(height - 24, cy - top));
  if (box.y + box.height + GAP + height + EDGE <= h) return { left, top: box.y + box.height + GAP, side: 'below', arrow: arrowX };
  if (box.y - GAP - height - EDGE >= 0) return { left, top: box.y - GAP - height, side: 'above', arrow: arrowX };
  if (box.x + box.width + GAP + width + EDGE <= w) return { left: box.x + box.width + GAP, top, side: 'right', arrow: arrowY };
  if (box.x - GAP - width - EDGE >= 0) return { left: box.x - GAP - width, top, side: 'left', arrow: arrowY };
  // No side has room, as on a phone: the bubble goes against the screen edge with more room, so it covers as little of the element as it can.
  const room = { above: box.y, below: h - box.y - box.height };
  if (room.above >= room.below) return { left, top: EDGE, side: room.above >= height / 2 ? 'above' : 'middle', arrow: arrowX };
  return { left, top: h - height - EDGE, side: room.below >= height / 2 ? 'below' : 'middle', arrow: arrowX };
}

/** Darkens the page, lights one part at a time and explains it. */
export function Tour({ steps, finish, onClose, onFinish }: Props) {
  const { t } = useText();
  const title = useId();
  const bubble = useRef<HTMLDivElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);
  const [tried, setTried] = useState(false);
  const [size, setSize] = useState({ width: 360, height: 200 });
  const step = steps[index];
  const box = useBox(step.id);
  const last = index === steps.length - 1;
  const waiting = !!step.tryIt && !tried;

  const move = (to: number) => {
    setTried(false);
    setIndex(Math.max(0, to));
  };
  const forward = () => (last ? onFinish() : move(index + 1));
  const forwardRef = useRef(forward);
  useEffect(() => {
    forwardRef.current = forward;
  });

  useShortcuts({
    Escape: onClose, ' ': forward,
    ...Object.fromEntries(Object.entries(step.keys ?? {}).map(([key, act]) => [key, () => { act(); setTried(true); }])),
  });

  useLayoutEffect(() => {
    const { offsetWidth: width, offsetHeight: height } = bubble.current!;
    setSize((now) => (now.width === width && now.height === height ? now : { width, height }));
  }, [index, tried, t]);
  useEffect(() => next.current?.focus({ preventScroll: true }), [index]);

  // Trying it with the mouse: the release counts, so a drag can finish.
  useEffect(() => {
    if (!waiting) return;
    let inside = false;
    const down = (e: PointerEvent) => { inside = !!find(step.id)?.contains(e.target as Node); };
    const up = () => { if (inside) setTried(true); };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    return () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
    };
  }, [waiting, step.id]);

  useEffect(() => {
    if (!tried) return;
    throwSparks(bubble.current?.querySelector('.try') ?? null, 'success');
    const timer = window.setTimeout(() => forwardRef.current(), DONE_MS);
    return () => clearTimeout(timer);
  }, [tried]);

  const light = box ?? { x: window.innerWidth / 2, y: window.innerHeight / 2, width: 0, height: 0 };
  const at = place(box, size.width, size.height);
  const [x2, y2] = [light.x + light.width, light.y + light.height];
  // Clicks reach the page only through the light, and only when there is something to try.
  const hole = step.tryIt && box ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${light.x}px ${light.y}px, ${x2}px ${light.y}px, ${x2}px ${y2}px, ${light.x}px ${y2}px, ${light.x}px ${light.y}px)` : undefined;

  return (
    <div className="tour" data-step={step.id}>
      <div className="catch" style={{ clipPath: hole }} onClick={forward} aria-hidden="true" />
      <div className={box ? 'light' : 'light none'} style={{ left: light.x, top: light.y, width: light.width, height: light.height }} />
      <div ref={bubble} className={`tip ${at.side}`} role="dialog" aria-modal="true" aria-labelledby={title} style={{ left: at.left, top: at.top, '--arrow': `${at.arrow}px` } as CSSProperties}>
        <div className="words" key={step.id}>
          <div className="row between"><h3 id={title}>{step.title}</h3><Button variant="ghost" size="sm" onClick={onClose}>{last ? t.tour.close : t.tour.skip}</Button></div>
          <p>{step.body}</p>
          {step.tryIt && <div className={tried ? 'try done' : 'try'}><Icon name={tried ? 'check' : 'hand'} size={18} />{tried ? t.tour.tried : step.tryIt}</div>}
        </div>
        <div className="row between">
          <span className="steps" role="img" aria-label={t.welcome.step(index + 1, steps.length)}>{steps.map((s, i) => <i key={s.id} className={i === index ? 'on' : i < index ? 'past' : undefined} />)}</span>
          <div className="row" style={{ gap: 4 }}>
            {index > 0 && <Button variant="ghost" onClick={() => move(index - 1)}>{t.welcome.back}</Button>}
            <Button ref={next} variant={waiting ? 'secondary' : 'primary'} onClick={forward}>{last ? finish : t.tour.next}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
