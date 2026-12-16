import { useEffect, useRef } from 'react';

/**
 * Keyboard shortcuts for a screen. Typing in a field is left alone, and so is a
 * button reached with Tab: there, Space and Enter press that button.
 */
export function useShortcuts(keys: Record<string, (() => void) | undefined>) {
  const current = useRef(keys);
  useEffect(() => {
    current.current = keys;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.matches('input:not([type=checkbox]), textarea, select')) return;
      if ((e.key === ' ' || e.key === 'Enter') && target.matches('button:focus-visible, a:focus-visible, input:focus-visible')) return;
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
