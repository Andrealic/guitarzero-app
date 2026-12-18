/** What the account shows of the player: their name, when the provider gave it. No picture: loading it would reach Google's servers. */
export type Profile = {
  /** The full name, or '' when the provider gave none. */
  name: string;
  /** The first name, for the greeting on the home, or ''. */
  firstName: string;
};

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * Reads the profile from the user metadata of a Supabase session. Google gives
 * `full_name`, `name` and `given_name`; other providers give some of them,
 * an email login none.
 */
export function profileOf(metadata: Record<string, unknown> | undefined): Profile {
  const m = metadata ?? {};
  const name = text(m.full_name) || text(m.name);
  const firstName = text(m.given_name) || name.split(/\s+/)[0] || '';
  return { name, firstName };
}

/** Up to two letters for the badge: from the name, or from the email. */
export function initialsOf(name: string, email: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  const letters = words.length > 0 ? words.slice(0, 2).map((w) => [...w][0]) : [...(email.split('@')[0] ?? '')].slice(0, 1);
  return letters.join('').toLocaleUpperCase();
}
