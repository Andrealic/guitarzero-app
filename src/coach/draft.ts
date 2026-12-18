/**
 * A message typed before signing in. It waits in this tab across the Google
 * page, and is sent once the player is back and signed in.
 */
const KEY = 'guitarzero/coach-draft';

export function keepDraft(message: string): void {
  try {
    sessionStorage.setItem(KEY, message);
  } catch (e) {
    console.warn('Could not keep the message for the coach', e);
  }
}

/** The waiting message, taken out: it is read once. */
export function takeDraft(): string | null {
  try {
    const message = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return message;
  } catch {
    return null;
  }
}

export function dropDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing kept, nothing to drop.
  }
}
