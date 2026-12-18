import { useSyncExternalStore } from 'react';
import type { Scheme } from '@/design/theme';
import type { Language } from '@/i18n/language';
import { CHOICES, mergeStep, stepKey, type ChoiceTimes, type Saved, type SessionLog, type StepMap } from './progress';

// Named after the app's first name, Plectrum. Kept as it is: a new key would lose everyone's saved progress.
const KEY = 'plectrum/v1';

export interface AppState {
  /** Null = the language of the browser. */
  language: Language | null;
  /** Null = the theme of the system. */
  theme: Scheme | null;
  onboarded: boolean;
  /** The tour of the practice screen was seen or skipped. */
  tourDone: boolean;
  level: number;
  goalMinutes: number;
  favorites: string[];
  steps: StepMap;
  lessons: Record<string, boolean>;
  sessions: SessionLog[];
  /** The last day whose goal had its moment, YYYY-MM-DD. It comes once a day. */
  celebrated: string | null;
  lastPieceId: string | null;
  /** Chosen devices. Null = whatever the system uses by default. */
  micId: string | null;
  cameraId: string | null;
  mirror: boolean;
  /** With headphones the guide guitar cannot leak into the microphone. */
  headphones: boolean;
  /** Keep a detailed record of each session in this browser, for the player to download and study. */
  record: boolean;
  /** Keep the raw sound of each session with its record, while the player plays. Off unless they turn it on. */
  recordSound: boolean;
  /** Version of the privacy policy the player accepted, to talk to the coach. See src/state/policy.ts. */
  policyAccepted: string | null;
  /** When the player accepted it, in ms. Both follow the account: see `Saved`. */
  policyAcceptedAt: number | null;
  /** Version of the notice on song rights the player has seen. See src/state/rights.ts. */
  rightsSeen: string | null;
  /** The screen that offers to sign in with Google was answered: signed in, or went on without an account. It is not offered again. */
  signInOffered: boolean;
  /** When each choice that follows the account last changed: see `Saved`. */
  choicesAt: ChoiceTimes;
}

const initial: AppState = {
  language: null, theme: null,
  onboarded: false, tourDone: false, level: 0, goalMinutes: 10, favorites: [], steps: {}, lessons: {}, sessions: [], celebrated: null, lastPieceId: null,
  micId: null, cameraId: null, mirror: true, headphones: false, record: true, recordSound: false, policyAccepted: null, policyAcceptedAt: null, rightsSeen: null, signInOffered: false, choicesAt: {},
};

function load(): AppState {
  try {
    return { ...initial, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch (e) {
    console.warn('Could not read saved progress', e);
    return initial;
  }
}

let state = load();
const listeners = new Set<() => void>();

function set(patch: Partial<AppState>) {
  // Changing a choice dates it, so the newest wins when two browsers meet. Progress from the account brings its own dates.
  const chosen = 'choicesAt' in patch ? [] : CHOICES.filter((key) => key in patch && JSON.stringify(patch[key]) !== JSON.stringify(state[key]));
  const choicesAt = chosen.length ? { ...state.choicesAt, ...Object.fromEntries(chosen.map((key) => [key, Date.now()])) } : state.choicesAt;
  state = { ...state, ...patch, ...(chosen.length ? { choicesAt } : {}) };
  listeners.forEach((l) => l());
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Could not save progress', e);
  }
}

export const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useStore = (): AppState => useSyncExternalStore(subscribe, () => state);
export const getState = () => state;

/** What follows the user to another browser when they sign in. */
export const pickSaved = ({ steps, lessons, sessions, favorites, level, goalMinutes, lastPieceId, choicesAt, policyAccepted, policyAcceptedAt }: AppState): Saved => ({ steps, lessons, sessions, favorites, level, goalMinutes, lastPieceId, choicesAt, policyAccepted, policyAcceptedAt });

export const actions = {
  set: (patch: Partial<Pick<AppState, 'language' | 'theme' | 'level' | 'goalMinutes' | 'onboarded' | 'tourDone' | 'micId' | 'cameraId' | 'mirror' | 'headphones' | 'record' | 'recordSound' | 'rightsSeen' | 'signInOffered' | 'lastPieceId'>>) => set(patch),
  toggleFavorite: (id: string) => set({ favorites: state.favorites.includes(id) ? state.favorites.filter((f) => f !== id) : [...state.favorites, id] }),
  completeLesson: (key: string) => set({ lessons: { ...state.lessons, [key]: true } }),
  completeStep: (pieceId: string, stepId: string, stars: number, bestTempo: number) => {
    const key = stepKey(pieceId, stepId);
    set({ steps: { ...state.steps, [key]: mergeStep(state.steps[key], { stars, bestTempo }) } });
  },
  logSession: (s: SessionLog) => set({ sessions: [...state.sessions, s] }),
  /** The player accepted this version of the privacy policy, now. */
  acceptPolicy: (version: string) => set({ policyAccepted: version, policyAcceptedAt: Date.now() }),
  /** Progress merged with the copy in the account. */
  receive: (saved: Saved) => set(saved),
  /** Today's goal had its moment in this browser. */
  celebrate: (day: string) => set({ celebrated: day }),
};
