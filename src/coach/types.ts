import type { Language } from '@/i18n/language';
import type { Piece } from '@/music/types';

/** 'ok' = heard, 'wait' = expected but not heard yet, 'muted' = pointed out in a review. */
export type StringState = 'skip' | 'wait' | 'ok' | 'muted';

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

