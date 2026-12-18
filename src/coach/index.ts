import { demoCoach } from './demoCoach';
import type { CoachProvider } from './types';

/** The lap review of the practice screen, still the demo until the advanced AI analysis replaces it. */
export const coach: CoachProvider = demoCoach;
export { chatCoach } from './chat';
export { FREE_UNTIL } from './launch';
export { freePeriod } from './free';
export type * from './types';
