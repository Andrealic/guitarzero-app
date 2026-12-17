import { useSyncExternalStore } from 'react';

/** The two themes. Without a choice the app follows the system. */
export type Scheme = 'light' | 'dark';
export const SCHEMES: readonly Scheme[] = ['light', 'dark'];
export const isScheme = (v: unknown): v is Scheme => SCHEMES.includes(v as Scheme);

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)');

/** Fixes the theme, or with null lets it follow the system again. Every token switches with it. */
export function applyTheme(choice: Scheme | null) {
  const root = document.documentElement;
  if (choice) root.dataset.theme = choice;
  else delete root.dataset.theme;
}

/** The theme on screen now. */
export function currentScheme(): Scheme {
  const fixed = document.documentElement.dataset.theme;
  return isScheme(fixed) ? fixed : systemDark().matches ? 'dark' : 'light';
}

/** Calls back when the theme on screen changes, by choice or by the system. Returns the way to stop. */
export function onSchemeChange(callback: () => void): () => void {
  const media = systemDark();
  media.addEventListener('change', callback);
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    media.removeEventListener('change', callback);
    observer.disconnect();
  };
}

/** The theme on screen, for components that draw by hand. */
export const useScheme = (): Scheme => useSyncExternalStore(onSchemeChange, currentScheme);

/**
 * A colour token as the browser draws it, for canvases and WebGL, which cannot read CSS.
 * `within` decides the theme when part of the page has its own. Read it again when the theme changes.
 */
export function readColor(token: `--${string}`, within: Element = document.body): string {
  const probe = document.createElement('i');
  probe.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;color:var(${token})`;
  within.append(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  return value;
}
