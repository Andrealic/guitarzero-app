/**
 * Google's own sign-in button (Google Identity Services). Google answers with an
 * ID token for this page, so its window names our site, not the Supabase project.
 * The script comes from Google's servers: it is loaded only where the button is shown.
 */

/** The OAuth client of the site, from Google Cloud. Public by design. Without it sign-in goes through the Supabase page. */
export const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || null;

const SCRIPT = 'https://accounts.google.com/gsi/client';

interface ButtonOptions {
  type: 'standard';
  theme: 'outline';
  size: 'large' | 'medium';
  text: 'continue_with';
  shape: 'pill';
  logo_alignment: 'center';
  width: number;
  locale: string;
}

interface GoogleId {
  initialize(options: { client_id: string; nonce: string; callback: (answer: { credential?: string }) => void; use_fedcm_for_button?: boolean }): void;
  renderButton(parent: HTMLElement, options: ButtonOptions): void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

let loading: Promise<GoogleId> | null = null;

/** Loads Google's script once. A failed load can be tried again. */
function load(): Promise<GoogleId> {
  loading ??= new Promise<GoogleId>((resolve, reject) => {
    const ready = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error('Google sign-in script has no accounts.id')));
    if (window.google?.accounts?.id) return ready();
    const script = document.createElement('script');
    script.src = SCRIPT;
    script.async = true;
    script.onload = ready;
    script.onerror = () => {
      script.remove();
      reject(new Error('Could not load the Google sign-in script'));
    };
    document.head.append(script);
  }).catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}

/** A random nonce, and its SHA-256 in hex for Google. Supabase checks the token against the raw one. */
async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return { raw, hashed };
}

export interface GoogleButton {
  parent: HTMLElement;
  large: boolean;
  /** A language code such as `it`. */
  locale: string;
  /** Called with the ID token and the raw nonce that goes with it. */
  onToken: (token: string, nonce: string) => void;
}

/** Draws Google's button in `parent`. Rejects when the script cannot be loaded. */
export async function renderGoogleButton({ parent, large, locale, onToken }: GoogleButton): Promise<void> {
  if (!googleClientId) throw new Error('No Google client id');
  const [id, nonce] = await Promise.all([load(), makeNonce()]);
  id.initialize({
    client_id: googleClientId,
    nonce: nonce.hashed,
    use_fedcm_for_button: true,
    callback: ({ credential }) => {
      if (credential) onToken(credential, nonce.raw);
    },
  });
  parent.replaceChildren();
  id.renderButton(parent, {
    type: 'standard',
    // The white button stands out on both themes; Google's dark one is lost on a dark card.
    theme: 'outline',
    size: large ? 'large' : 'medium',
    text: 'continue_with',
    shape: 'pill',
    logo_alignment: 'center',
    // Google accepts 200 to 400 pixels.
    width: Math.max(200, Math.min(400, Math.round(parent.clientWidth))),
    locale,
  });
}
