import type { Language } from '@/i18n/language';
import type { LapHeard } from '@/listen/lapScore';
import type { Piece, StringIndex } from '@/music/types';
import type { Rating } from '@/state/progress';

/** 'ok' = heard, 'wait' = expected but not heard yet, 'muted' = pointed out in a review. */
export type StringState = 'skip' | 'wait' | 'ok' | 'muted';

export interface LapInput {
  /** The coach answers in this language. */
  language: Language;
  piece: Piece;
  startBar: number;
  endBar: number;
  lap: number;
  tempo: number;
  rating: Rating;
  /** What the microphone recognised. Null when it was off. */
  heard: LapHeard | null;
  /** Recordings of the lap. Empty until the real coach is connected. */
  clip?: { audioUri?: string; videoUri?: string };
}

export interface LapReview {
  headline: string;
  tryThis: string;
  goingWell: string;
  focus: { bar: number; string: StringIndex; note: string };
  metrics: { label: string; value: string; warn?: boolean }[];
}

export interface CoachContext {
  /** The coach answers in this language. */
  language: Language;
  resume: Piece | null;
  /** Where to start when there is nothing to resume. */
  suggested: Piece | undefined;
  minutesToday: number;
  goalMinutes: number;
}

export interface CoachReply {
  text: string;
  /** Optional shortcut shown under the message. */
  action?: { label: string; href: string };
}

/**
 * The only place where the AI coach plugs in. Screens depend on this interface,
 * so connecting the real model means writing one more implementation of it.
 */
export interface CoachProvider {
  /** True while answers are scripted. Screens then show a "Demo" label. */
  readonly demo: boolean;
  greeting(context: CoachContext): CoachReply;
  suggestions(language: Language): string[];
  reply(message: string, context: CoachContext): Promise<CoachReply>;
  /** Deeper look at a finished lap. */
  reviewLap(input: LapInput): Promise<LapReview>;
}
