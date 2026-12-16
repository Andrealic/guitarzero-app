import { demoCoach } from './demoCoach';
import type { CoachProvider } from './types';

/** Swap this for the real provider when the models are connected. */
export const coach: CoachProvider = demoCoach;
export type * from './types';
