import { useEffect, useState } from 'react';

/** A phone: a touch screen whose short side is small. Tablets and computers are left alone. */
const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) <= 500;
const portrait = matchMedia('(orientation: portrait)');

// Once the player chooses to stay upright, the question does not come back until the app reloads.
let keptUpright = false;

/**
 * Turns a phone sideways while a song is open: full screen and the orientation locked, where the browser allows it
 * (Chrome on Android, after a tap). Elsewhere, as in Safari on the iPhone, it only reports that the phone is upright,
 * so the screen can ask the player to turn it.
 */
export function useLandscape() {
  const phone = useState(isPhone)[0];
  const [upright, setUpright] = useState(portrait.matches);
  const [kept, setKept] = useState(keptUpright);

  useEffect(() => {
    const change = () => setUpright(portrait.matches);
    portrait.addEventListener('change', change);
    return () => portrait.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    if (!phone || kept) return;
    let locked = false;
    let ours = false;
    const lock = async (e?: Event) => {
      // The button to stay upright must not turn the phone on its way.
      if (locked || (e?.target as Element | null)?.closest?.('[data-upright]')) return;
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
          ours = true;
        }
        await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
        locked = true;
      } catch {
        // Refused without a tap, or not offered by the browser: the player turns the phone by hand.
      }
    };
    // The tap that opened the song may still count. If not, the next tap on the screen does.
    void lock();
    window.addEventListener('pointerup', lock);
    return () => {
      window.removeEventListener('pointerup', lock);
      if (locked) screen.orientation.unlock?.();
      if (ours && document.fullscreenElement) void document.exitFullscreen();
    };
  }, [phone, kept]);

  return {
    /** Ask the player to turn the phone. */
    ask: phone && upright && !kept,
    keepUpright: () => {
      keptUpright = true;
      setKept(true);
    },
  };
}
