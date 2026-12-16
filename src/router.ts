import { useSyncExternalStore } from 'react';

/** Addresses look like #/song/wonderwall. No server setup needed, works from any folder. */
const read = () => window.location.hash.replace(/^#\/?/, '');
const subscribe = (l: () => void) => {
  window.addEventListener('hashchange', l);
  return () => window.removeEventListener('hashchange', l);
};

export const useRoute = (): string[] => useSyncExternalStore(subscribe, read).split('/').map(decodeURIComponent);
export const go = (path: string) => {
  window.location.hash = `/${path}`;
};
