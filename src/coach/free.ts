import { FREE_UNTIL } from './launch';

/** The free launch period is still on: until the end of FREE_UNTIL, UTC. The server decides; this only drives the badge. */
export const freePeriod = (now: Date) => now.toISOString().slice(0, 10) <= FREE_UNTIL;
