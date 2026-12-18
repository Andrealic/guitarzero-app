import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
/** The publishable (anon) key. It is public by design: never put the service_role key here. */
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

/**
 * The one Supabase client of the app. Null when the build has no Supabase
 * settings: the app then works as before, with progress kept on this computer only.
 */
/** For the few public endpoints that the client does not wrap. */
export const settings = url && key ? { url, key } : null;

export const supabase: SupabaseClient | null = url && key
  ? createClient(url, key, {
    auth: {
      // PKCE sends the login back as ?code= and leaves the hash to the router.
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
    },
  })
  : null;
