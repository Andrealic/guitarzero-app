/** Languages of the app, each under its own name. Adding one here makes the type check list every text still to translate. */
export const LANGUAGES = { en: 'English', it: 'Italiano' } as const;

export type Language = keyof typeof LANGUAGES;
export const LANGUAGE_IDS = Object.keys(LANGUAGES) as Language[];
export const DEFAULT_LANGUAGE: Language = 'en';

/** Text that belongs to a piece of content, such as a song or a lesson, and is kept next to it. */
export type Localized = Record<Language, string>;

export const isLanguage = (v: unknown): v is Language => LANGUAGE_IDS.includes(v as Language);

/** For names that do not change, and for song files written in one language. */
export const sameText = (text: string): Localized => Object.fromEntries(LANGUAGE_IDS.map((id) => [id, text])) as Localized;

/** The first language of the browser that the app speaks. "it-CH" counts as Italian. */
export function pickLanguage(preferred: readonly string[]): Language {
  return preferred.map((tag) => tag.toLowerCase().split('-')[0]).find(isLanguage) ?? DEFAULT_LANGUAGE;
}
