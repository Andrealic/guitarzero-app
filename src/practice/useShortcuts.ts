import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Keyboard shortcuts for a screen. Typing in a field is left alone. A shortcut
 * wins over the focused button: after clicking the metronome, Space must still
 * stop the song. Enter always presses the focused button.
 */
export function useShortcuts(keys: Record<string, (() => void) | undefined>) {
  const current = useRef(keys);
  // Before the screen is drawn: a key pressed as soon as a question appears must work.
  useLayoutEffect(() => {
    current.current = keys;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Holding an arrow keeps moving; other keys act once.
      if ((e.repeat && !e.key.startsWith('Arrow')) || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.matches('input:not([type=checkbox], [type=range]), textarea, select')) return;
      const action = current.current[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!action) return;
      e.preventDefault();
      target.blur();
      action();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
