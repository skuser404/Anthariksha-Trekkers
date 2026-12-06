import { createClient } from '@supabase/supabase-js';
import { describeEnvironment } from './environment.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Build environment vs connected project (src/lib/environment.js). The build guard
 * (scripts/envGuard.mjs) already refuses a staging build that points at the
 * production project; this is the runtime backstop: such a bundle gets no
 * Supabase client at all instead of quietly reading or writing live data.
 */
export const runtimeEnvironment = describeEnvironment({ url });
export const environmentBlocked = runtimeEnvironment.blocked;

export const supabaseEnabled = Boolean(url && anon) && !environmentBlocked;

export const supabase = supabaseEnabled
  ? createClient(url, anon, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'anth-auth',
        flowType: 'pkce'
      },
      global: {
        headers: { 'x-client-info': 'anthariksha-web' }
      }
    })
  : null;

if (environmentBlocked && typeof window !== 'undefined') {
  console.error('[supabase] blocked: this staging build is configured with the production project. Running without a database connection.');
} else if (!supabaseEnabled && typeof window !== 'undefined') {
  // Silent in production — only warn during local dev
  if (import.meta.env.DEV) {
    console.info('[supabase] env vars not set — site running in static mode');
  }
}
