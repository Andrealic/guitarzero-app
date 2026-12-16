import { useState } from 'react';
import { useText, type Text } from '@/i18n';
import { actions } from '@/state/store';
import { Tour } from '@/ui/Tour';
import type { Practice } from './usePractice';

export type TourStop = keyof Text['tour']['stops'];

/** The order of the tour. Each stop, apart from the greeting, is the part of the screen with the same `data-tour`. */
export const STOPS: TourStop[] = ['hello', 'now', 'neck', 'score', 'speed', 'sounds', 'mic', 'camera', 'loop', 'help', 'start'];

/** Shows a new player around the practice screen. They can try some controls on the way. */
export function PracticeTour({ practice: p, onClose }: { practice: Practice; onClose: () => void }) {
  const { t } = useText();
  // Listening steps have no microphone: those stops are left out.
  const [stops] = useState(() => STOPS.filter((id) => id === 'hello' || document.querySelector(`[data-tour="${id}"]`)));
  const [from] = useState(() => p.beat.get());
  const keys: Partial<Record<TourStop, Record<string, () => void>>> = {
    score: { ArrowLeft: () => p.move(-1), ArrowRight: () => p.move(1) },
    speed: { ArrowUp: p.faster, ArrowDown: p.slower },
  };
  const close = () => {
    // Back to where the player was before trying to move.
    if (p.beat.get() !== from) {
      p.seek(from);
      p.release();
    }
    actions.set({ tourDone: true });
    onClose();
  };
  return (
    <Tour steps={stops.map((id) => ({ id, ...t.tour.stops[id], keys: keys[id] }))} finish={p.listen ? t.practice.listen : t.practice.start} onClose={close}
      onFinish={() => {
        close();
        void p.start();
      }} />
  );
}
