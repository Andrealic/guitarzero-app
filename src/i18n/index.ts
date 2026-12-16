import { useStore } from '@/state/store';
import { en, type Text } from './en';
import { it } from './it';
import { isLanguage, LANGUAGE_IDS, pickLanguage, type Language, type Localized } from './language';

export const TEXTS: Record<Language, Text> = { en, it };

interface Speech {
  language: Language;
  /** Interface text. */
  t: Text;
  /** Text of a song, a lesson or an exercise. */
  say: (text: Localized) => string;
}

// Built once, so `t` and `say` are safe in effect dependencies.
const SPEECH = Object.fromEntries(LANGUAGE_IDS.map((id) => [id, { language: id, t: TEXTS[id], say: (text) => text[id] } satisfies Speech])) as Record<Language, Speech>;

const browserLanguage = pickLanguage(globalThis.navigator?.languages ?? []);

/** Everything a component needs to speak. Follows the browser until the user picks a language. */
export function useText(): Speech {
  const { language } = useStore();
  return SPEECH[isLanguage(language) ? language : browserLanguage];
}

export type { Text } from './en';
export * from './language';
