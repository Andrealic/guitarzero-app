/**
 * Date of the privacy policy in public/privacy.html. A new text with new uses
 * raises it, and the player is asked to accept it again before talking to the
 * coach. Also stored with the sharing consent and the coach consent. The AI
 * Edge Functions have the same date in supabase/functions/_shared/ai.ts.
 */
export const POLICY_VERSION = '2026-12-19';

/** The player accepted the policy in force. */
export const policyAccepted = (accepted: string | null) => accepted === POLICY_VERSION;
