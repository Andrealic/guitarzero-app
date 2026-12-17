/**
 * The player's own OpenAI key. It stays in this browser: never in the app
 * state, the account, the downloads or the logs. By default it lasts as long
 * as the tab; the player may ask to remember it on this device.
 */

const NAME = 'plectrum/openai-key';

const read = (store: Storage) => {
  try {
    return store.getItem(NAME);
  } catch {
    return null;
  }
};

export const astraKey = (): string | null => read(sessionStorage) ?? read(localStorage);

export const keyRemembered = (): boolean => read(localStorage) !== null;

export function saveAstraKey(key: string, remember: boolean) {
  forgetAstraKey();
  (remember ? localStorage : sessionStorage).setItem(NAME, key.trim());
}

export function forgetAstraKey() {
  for (const store of [sessionStorage, localStorage]) {
    try {
      store.removeItem(NAME);
    } catch {
      // Storage blocked: nothing was kept.
    }
  }
}

/** OpenAI keys start with "sk-". A quick check before sending anything. */
export const looksLikeKey = (key: string) => /^sk-[\w-]{20,}$/.test(key.trim());
