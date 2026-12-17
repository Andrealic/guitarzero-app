import { useSyncExternalStore } from 'react';
import type { Scheme } from '@/design/theme';
import type { Language } from '@/i18n/language';
import { mergeStep, stepKey, type SessionLog, type StepMap } from './progress';

const KEY = 'plectrum/v1';

export interface AppState {
  /** Null = the language of the browser. */
  language: Language | null;
  /** Null = the theme of the Mac. */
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
  lastPieceId: string | null;
  /** Chosen devices. Null = whatever the Mac uses by default. */
  micId: string | null;
  cameraId: string | null;
  mirror: boolean;
  /** With headphones the guide guitar cannot leak into the microphone. */
  headphones: boolean;
  /** Keep a detailed record of each session in this browser, for the player to download and study. */
  record: boolean;
}

const initial: AppState = {
  language: null, theme: null,
  onboarded: false, tourDone: false, level: 0, goalMinutes: 10, favorites: [], steps: {}, lessons: {}, sessions: [], lastPieceId: null,
  micId: null, cameraId: null, mirror: true, headphones: false, record: true,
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
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Could not save progress', e);
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useStore = (): AppState => useSyncExternalStore(subscribe, () => state);
export const getState = () => state;

export const actions = {
  set: (patch: Partial<Pick<AppState, 'language' | 'theme' | 'level' | 'goalMinutes' | 'onboarded' | 'tourDone' | 'micId' | 'cameraId' | 'mirror' | 'headphones' | 'record' | 'lastPieceId'>>) => set(patch),
  toggleFavorite: (id: string) => set({ favorites: state.favorites.includes(id) ? state.favorites.filter((f) => f !== id) : [...state.favorites, id] }),
  completeLesson: (key: string) => set({ lessons: { ...state.lessons, [key]: true } }),
  completeStep: (pieceId: string, stepId: string, stars: number, bestTempo: number) => {
    const key = stepKey(pieceId, stepId);
    set({ steps: { ...state.steps, [key]: mergeStep(state.steps[key], { stars, bestTempo }) } });
  },
  logSession: (s: SessionLog) => set({ sessions: [...state.sessions, s] }),
};
