// The AI models the Edge Functions call, with their prices. Server only: the app must not
// import this file, so no model name ends up in the bundle (tests/ai.test.ts checks it).
// Plain TypeScript, so the tests can read the prices.
import type { Price } from './aiRules.ts';

export interface Model {
  id: string;
  effort: 'none' | 'low';
  price: Price;
  /** Room for the answer and the reasoning behind it. */
  maxOutput: number;
}

/** Answers the player in the chat. */
export const CHAT_MODEL: Model = { id: 'gpt-6.1-terra', effort: 'low', price: { input: 1, cached: 0.05, output: 5 }, maxOutput: 1500 };

/** Says whether a chat message is about guitar or the app, before the answer model sees it. */
export const GUARD_MODEL: Model = { id: 'gpt-6-luna', effort: 'low', price: { input: 0.1, cached: 0.01, output: 0.5 }, maxOutput: 600 };

/** Listens to the sound of a lap. */
export const LAP_MODEL: Model = { id: 'gpt-6.3-astra', effort: 'low', price: { input: 8, cached: 0.4, output: 40 }, maxOutput: 4000 };

/** Sound is billed as input, at this many tokens a second. */
export const AUDIO_TOKENS_PER_SECOND = 20;
