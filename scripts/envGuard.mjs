/**
 * Build & Dev Environment Guard for Anthariksha Trekkers.
 *
 * Prevents accidental cross-environment targeting between Development, Staging,
 * and Production, and rejects arbitrary/unrecognized HTTPS endpoints or
 * unrecognized Supabase hosts unless explicitly allowlisted.
 * Never prints secret or key values.
 */

export const PRODUCTION_SUPABASE_REF = 'nyeuhreixmpajemmhhwb';
// The one staging project. A staging build may only target this ref, or the ref an
// owner sets explicitly in VITE_EXPECTED_SUPABASE_REF (never production).
export const STAGING_SUPABASE_REF = 'uygidabjpzbcmmgwnrku';
export const BLOCKED_UNRELATED_REFS = new Set(['flvnsahhclwqkonvmplu']);

/** 'production' | 'staging' | 'other' | null — which Anthariksha project a ref is. */
export function classifySupabaseRef(ref) {
  const r = String(ref || '').trim().toLowerCase();
  if (!r) return null;
  if (r === PRODUCTION_SUPABASE_REF) return 'production';
  if (r === STAGING_SUPABASE_REF) return 'staging';
  return 'other';
}

/**
 * Vite mode for `npm run build`. Vercel sets VERCEL_ENV on every build:
 * Production deployments build in production mode; Preview (and Vercel
 * "development") deployments build in staging mode, so the staging checks below
 * refuse a Preview that is still configured with the production project.
 * Outside Vercel the default stays Vite's own (production).
 */
export function resolveBuildMode({ vercelEnv } = {}) {
  const v = String(vercelEnv || '').trim().toLowerCase();
  if (v === 'preview' || v === 'development') return 'staging';
  return 'production';
}

function parseAllowlist(raw) {
  return new Set(
    String(raw || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function parseSupabaseUrl(rawUrl, { allowHttpLocalhost = false } = {}) {
  const value = String(rawUrl || '').trim();
  if (!value) return null;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Environment error: VITE_SUPABASE_URL is not a valid URL.');
  }

  const hostname = parsed.hostname.toLowerCase();
  const isLocalhost = hostname === 'localhost' || hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(allowHttpLocalhost && parsed.protocol === 'http:' && isLocalhost)) {
    throw new Error('Environment error: VITE_SUPABASE_URL must use HTTPS.');
  }

  const supabaseMatch = hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
  return {
    hostname,
    supabaseRef: supabaseMatch ? supabaseMatch[1].toLowerCase() : null,
    isSupabaseCoHost: Boolean(supabaseMatch)
  };
}

export function extractSupabaseRef(rawUrl) {
  const parsed = parseSupabaseUrl(rawUrl, { allowHttpLocalhost: true });
  return parsed ? parsed.supabaseRef : null;
}

export function validateViteEnvironment({ mode, command = 'build', env = {} }) {
  const url = String(env.VITE_SUPABASE_URL || '').trim();
  const anonKey = String(env.VITE_SUPABASE_ANON_KEY || '').trim();
  const appEnv = String(env.VITE_APP_ENV || '').trim().toLowerCase();
  const expectedRef = String(env.VITE_EXPECTED_SUPABASE_REF || '').trim().toLowerCase();
  const stagingRef = String(env.VITE_STAGING_SUPABASE_REF || '').trim().toLowerCase();
  const approvedCustomHosts = parseAllowlist(env.VITE_APPROVED_CUSTOM_HOSTS);

  const allowHttpLocal = mode === 'development';
  const parsed = url ? parseSupabaseUrl(url, { allowHttpLocalhost: allowHttpLocal }) : null;

  if (parsed?.supabaseRef && BLOCKED_UNRELATED_REFS.has(parsed.supabaseRef)) {
    throw new Error(
      `Environment isolation error: VITE_SUPABASE_URL points to unrelated blocked project ref (${parsed.supabaseRef}).`
    );
  }

  if (parsed && !parsed.isSupabaseCoHost && !approvedCustomHosts.has(parsed.hostname)) {
    throw new Error(
      `Environment isolation error: unrecognized host (${parsed.hostname}). Only *.supabase.co or explicitly allowlisted VITE_APPROVED_CUSTOM_HOSTS are permitted.`
    );
  }

  if (mode === 'staging') {
    const missing = [];
    if (!url) missing.push('VITE_SUPABASE_URL');
    if (!anonKey) missing.push('VITE_SUPABASE_ANON_KEY');
    if (missing.length) {
      throw new Error(
        `Staging environment error: missing required variables (${missing.join(', ')}). Configure .env.staging.local or .env.staging.`
      );
    }
    if (appEnv === 'production') {
      throw new Error('Staging isolation error: VITE_APP_ENV=production cannot be used in staging mode.');
    }
    if (parsed?.supabaseRef === PRODUCTION_SUPABASE_REF) {
      throw new Error(
        `Staging isolation error: staging mode cannot target production Supabase project (${PRODUCTION_SUPABASE_REF}). Check .env.staging / .env.local fallback.`
      );
    }
    // Staging targets exactly one project: the owner's explicit choice, else the known staging ref.
    const allowedStagingRef = expectedRef || STAGING_SUPABASE_REF;
    if (parsed?.isSupabaseCoHost && parsed.supabaseRef !== allowedStagingRef) {
      throw new Error(
        `Staging isolation error: staging resolved unexpected Supabase project (${parsed.supabaseRef}); expected ${allowedStagingRef}.`
      );
    }
    return { mode, targetRef: parsed?.supabaseRef || null, hostname: parsed?.hostname || null, refKind: classifySupabaseRef(parsed?.supabaseRef), validated: true };
  }

  if (mode === 'production' && (command === 'build' || env.VITE_STRICT_ENV === 'true')) {
    const missing = [];
    if (!url) missing.push('VITE_SUPABASE_URL');
    if (!anonKey) missing.push('VITE_SUPABASE_ANON_KEY');
    if (missing.length) {
      throw new Error(
        `Production build error: missing required variables (${missing.join(', ')}). Ensure production environment variables are configured.`
      );
    }
    if (appEnv === 'staging') {
      throw new Error('Production isolation error: VITE_APP_ENV=staging cannot be used in production build.');
    }
    if (parsed?.supabaseRef && (parsed.supabaseRef === STAGING_SUPABASE_REF || (stagingRef && parsed.supabaseRef === stagingRef))) {
      throw new Error(
        'Production isolation error: production build cannot target the configured staging Supabase project.'
      );
    }
    if (parsed?.isSupabaseCoHost) {
      const allowedProdRef = expectedRef || PRODUCTION_SUPABASE_REF;
      if (parsed.supabaseRef !== allowedProdRef) {
        throw new Error(
          `Production isolation error: production build resolved unexpected Supabase project (${parsed.supabaseRef}); expected ${allowedProdRef}.`
        );
      }
    }
    return { mode, targetRef: parsed?.supabaseRef || null, hostname: parsed?.hostname || null, refKind: classifySupabaseRef(parsed?.supabaseRef), validated: true };
  }

  // Local development keeps working when offline/static or using .env.local,
  // but fails loudly if explicitly configured for another environment/ref.
  if (appEnv === 'production') {
    throw new Error('Development isolation error: VITE_APP_ENV=production cannot be used in development mode.');
  }
  if (expectedRef && parsed?.isSupabaseCoHost && parsed.supabaseRef !== expectedRef) {
    throw new Error(
      `Development isolation error: resolved Supabase project (${parsed.supabaseRef}) instead of expected ${expectedRef}.`
    );
  }
  if (stagingRef && parsed?.supabaseRef === stagingRef && appEnv !== 'staging') {
    throw new Error('Development isolation error: development mode cannot silently inherit the staging project.');
  }

  return { mode, targetRef: parsed?.supabaseRef || null, hostname: parsed?.hostname || null, refKind: classifySupabaseRef(parsed?.supabaseRef), validated: true };
}

/**
 * The non-secret facts a build bakes into the bundle (vite.config.js `define`):
 * which mode it was built in and which KIND of project it talks to. Neither the
 * other environment's ref nor any key is included.
 */
export function buildEnvironmentInfo({ mode, env = {}, check = {} }) {
  const appEnv = String(env.VITE_APP_ENV || '').trim().toLowerCase() || null;
  return { mode: String(mode || 'production'), appEnv, refKind: check.refKind || null };
}
