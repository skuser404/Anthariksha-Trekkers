/**
 * Honest Real-Time Service Health Monitor (Phase 14).
 *
 * Strictly distinguishes four states so a static HTTP 200 SPA shell is NEVER
 * reported as full database, authentication, API, or payment availability:
 *   - 'operational'  : live probe succeeded against the real service endpoint
 *   - 'degraded'     : reachable but slow, partial, or returning unexpected/fallback response
 *   - 'unavailable'  : unreachable, network error, 5xx, or missing critical RPC
 *   - 'not_verified' : not probed (e.g. offline build, unauthenticated, or optional external integration unset)
 *
 * Privacy & security guarantees:
 *   - Strictly read-only, non-mutating probes (NEVER inserts bookings/reviews/uploads).
 *   - Never logs API keys, JWTs, cookies, emails, phone numbers, or raw SQL errors.
 *   - Environment-agnostic (callers inject Supabase client & env so Node tests run cleanly).
 */
import { redactText } from './logger.js';
import { makeCorrelationId } from './resilience.js';

export const HEALTH_STATUSES = Object.freeze({
  OPERATIONAL: 'operational',
  DEGRADED: 'degraded',
  UNAVAILABLE: 'unavailable',
  NOT_VERIFIED: 'not_verified',
});

export const SLOW_LATENCY_MS = 1800;
const PROBE_TIMEOUT_MS = 8000;

export function sanitizeProbeDetail(errOrMsg, maxLen = 140) {
  const raw = String(errOrMsg?.message || errOrMsg || '').trim();
  if (!raw) return '';
  if (/sqlstate|pg_catalog|relation\s+"|column\s+"|constraint\s+"/i.test(raw)) {
    return 'Database schema check returned an internal error.';
  }
  return redactText(raw, maxLen);
}

/**
 * Aggregates individual probe results into a single honest overall status.
 * Critical probes returning 'unavailable' dominate. Static SPA HTTP 200 alone
 * never produces 'operational' if DB/Auth/APIs are degraded or not_verified.
 */
export function aggregateHealthStatus(checks = []) {
  if (!Array.isArray(checks) || checks.length === 0) return HEALTH_STATUSES.NOT_VERIFIED;
  const criticalUnavailable = checks.some((c) => c.critical !== false && c.status === HEALTH_STATUSES.UNAVAILABLE);
  if (criticalUnavailable) return HEALTH_STATUSES.UNAVAILABLE;
  const anyUnavailable = checks.some((c) => c.status === HEALTH_STATUSES.UNAVAILABLE);
  const anyDegraded = checks.some((c) => c.status === HEALTH_STATUSES.DEGRADED);
  if (anyUnavailable || anyDegraded) return HEALTH_STATUSES.DEGRADED;
  const anyNotVerified = checks.some((c) => c.critical !== false && c.status === HEALTH_STATUSES.NOT_VERIFIED);
  if (anyNotVerified) return HEALTH_STATUSES.NOT_VERIFIED;
  const anyOperational = checks.some((c) => c.status === HEALTH_STATUSES.OPERATIONAL);
  return anyOperational ? HEALTH_STATUSES.OPERATIONAL : HEALTH_STATUSES.NOT_VERIFIED;
}

export function formatHealthBadge(status) {
  switch (status) {
    case HEALTH_STATUSES.OPERATIONAL:
      return { label: 'Operational', tone: 'text-emerald-300 border-emerald-400/35 bg-emerald-500/15', dot: 'bg-emerald-400' };
    case HEALTH_STATUSES.DEGRADED:
      return { label: 'Degraded', tone: 'text-amber-200 border-amber-400/35 bg-amber-500/15', dot: 'bg-amber-400' };
    case HEALTH_STATUSES.UNAVAILABLE:
      return { label: 'Unavailable', tone: 'text-red-200 border-red-400/35 bg-red-500/15', dot: 'bg-red-400' };
    default:
      return { label: 'Not verified', tone: 'text-cream/70 border-cream/20 bg-cream/[0.06]', dot: 'bg-cream/45' };
  }
}

function makeResult(id, label, status, { critical = true, latencyMs = null, detail = '', checkedAt = null, kind = 'live' } = {}) {
  return {
    id,
    label,
    status,
    critical,
    kind,
    latencyMs: typeof latencyMs === 'number' && Number.isFinite(latencyMs) ? Math.max(0, Math.round(latencyMs)) : null,
    detail: sanitizeProbeDetail(detail),
    checkedAt: checkedAt || new Date().toISOString(),
  };
}

function classifyLatency(ms, okDetail) {
  if (ms >= SLOW_LATENCY_MS) {
    return { status: HEALTH_STATUSES.DEGRADED, detail: `${okDetail} (slow: ${Math.round(ms)}ms)` };
  }
  return { status: HEALTH_STATUSES.OPERATIONAL, detail: okDetail };
}

async function timedFetch(fetchImpl, url, opts = {}, timeoutMs = PROBE_TIMEOUT_MS) {
  const t0 = performance.now();
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, { ...opts, signal: ctrl?.signal });
    return { res, latencyMs: Math.round(performance.now() - t0), error: null };
  } catch (error) {
    return { res: null, latencyMs: Math.round(performance.now() - t0), error };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function isMissingRpcErr(err) {
  const code = String(err?.code || '');
  const msg = String(err?.message || '');
  return code === '42883' || code === 'PGRST202' || /could not find the function|does not exist/i.test(msg);
}

/**
 * Runs honest, read-only client-side health probes against live configured endpoints.
 * Dependencies are injectable for deterministic Node unit tests.
 */
export async function runClientSystemHealthChecks({
  origin = typeof window !== 'undefined' ? window.location.origin : '',
  supabaseUrl = '',
  anonKey = '',
  client = null,
  isConfigured = Boolean(client),
  fetchImpl = typeof fetch === 'function' ? fetch : null,
  hasAdminSession = false,
  trekPath = '/experiences/kudremukh',
} = {}) {
  const correlationId = makeCorrelationId('hlth');
  const checkedAt = new Date().toISOString();
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const cleanSupaUrl = String(supabaseUrl || '').replace(/\/+$/, '');

  const probes = [];

  // 1. Static SPA shell liveness (explicitly NOT database/backend health)
  probes.push((async () => {
    if (!cleanOrigin || !fetchImpl) {
      return makeResult('web_spa', 'Web SPA Shell', HEALTH_STATUSES.NOT_VERIFIED, {
        kind: 'static-spa',
        detail: 'No browser origin available to probe /health.json.',
        checkedAt,
      });
    }
    const { res, latencyMs, error } = await timedFetch(fetchImpl, `${cleanOrigin}/health.json`, { cache: 'no-store' });
    if (error || !res) {
      return makeResult('web_spa', 'Web SPA Shell', HEALTH_STATUSES.UNAVAILABLE, {
        kind: 'static-spa', latencyMs, detail: error?.message || 'SPA liveness fetch failed.', checkedAt,
      });
    }
    if (!res.ok) {
      return makeResult('web_spa', 'Web SPA Shell', HEALTH_STATUSES.UNAVAILABLE, {
        kind: 'static-spa', latencyMs, detail: `HTTP ${res.status} on /health.json.`, checkedAt,
      });
    }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    if (!body || body.kind !== 'static-spa-liveness' || body.status !== 'ok') {
      return makeResult('web_spa', 'Web SPA Shell', HEALTH_STATUSES.DEGRADED, {
        kind: 'static-spa', latencyMs, detail: 'Unexpected /health.json payload (possible SPA fallback).', checkedAt,
      });
    }
    const c = classifyLatency(latencyMs, 'Static SPA served (DB/Auth checked separately)');
    return makeResult('web_spa', 'Web SPA Shell', c.status, { kind: 'static-spa', latencyMs, detail: c.detail, checkedAt });
  })());

  // 2. Trek detail page availability
  probes.push((async () => {
    if (!cleanOrigin || !fetchImpl) {
      return makeResult('trek_detail_route', 'Trek Detail Page', HEALTH_STATUSES.NOT_VERIFIED, {
        detail: 'No browser origin available to probe trek route.', checkedAt,
      });
    }
    const { res, latencyMs, error } = await timedFetch(fetchImpl, `${cleanOrigin}${trekPath}`, { cache: 'no-store' });
    if (error || !res) {
      return makeResult('trek_detail_route', 'Trek Detail Page', HEALTH_STATUSES.UNAVAILABLE, {
        latencyMs, detail: error?.message || 'Trek route request failed.', checkedAt,
      });
    }
    if (res.status >= 500 || res.status === 404) {
      return makeResult('trek_detail_route', 'Trek Detail Page', HEALTH_STATUSES.UNAVAILABLE, {
        latencyMs, detail: `HTTP ${res.status} on ${trekPath}.`, checkedAt,
      });
    }
    if (!res.ok) {
      return makeResult('trek_detail_route', 'Trek Detail Page', HEALTH_STATUSES.DEGRADED, {
        latencyMs, detail: `HTTP ${res.status} on ${trekPath}.`, checkedAt,
      });
    }
    const c = classifyLatency(latencyMs, `Responded HTTP ${res.status} on ${trekPath}`);
    return makeResult('trek_detail_route', 'Trek Detail Page', c.status, { latencyMs, detail: c.detail, checkedAt });
  })());

  // 3. Supabase REST / Database connectivity (read-only head count on public `treks`)
  probes.push((async () => {
    if (!isConfigured || !client) {
      return makeResult('supabase_db', 'Database & REST', HEALTH_STATUSES.NOT_VERIFIED, {
        detail: 'Supabase is not configured in this environment.', checkedAt,
      });
    }
    const t0 = performance.now();
    try {
      const { error, count } = await client.from('treks').select('id', { count: 'exact', head: true });
      const latencyMs = Math.round(performance.now() - t0);
      if (error) {
        return makeResult('supabase_db', 'Database & REST', HEALTH_STATUSES.UNAVAILABLE, {
          latencyMs, detail: error.message || 'Database head query failed.', checkedAt,
        });
      }
      const c = classifyLatency(latencyMs, `Connected (${count ?? '?'} trek row(s))`);
      return makeResult('supabase_db', 'Database & REST', c.status, { latencyMs, detail: c.detail, checkedAt });
    } catch (err) {
      return makeResult('supabase_db', 'Database & REST', HEALTH_STATUSES.UNAVAILABLE, {
        latencyMs: Math.round(performance.now() - t0), detail: err?.message || 'Database unreachable.', checkedAt,
      });
    }
  })());

  // 4. Authentication endpoint (/auth/v1/settings)
  probes.push((async () => {
    if (!isConfigured || !cleanSupaUrl || !anonKey || !fetchImpl) {
      return makeResult('auth_service', 'Authentication', HEALTH_STATUSES.NOT_VERIFIED, {
        detail: 'Auth endpoint URL or anon key unavailable.', checkedAt,
      });
    }
    const { res, latencyMs, error } = await timedFetch(fetchImpl, `${cleanSupaUrl}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      cache: 'no-store',
    });
    if (error || !res) {
      return makeResult('auth_service', 'Authentication', HEALTH_STATUSES.UNAVAILABLE, {
        latencyMs, detail: error?.message || 'Auth settings endpoint unreachable.', checkedAt,
      });
    }
    if (!res.ok) {
      return makeResult('auth_service', 'Authentication', res.status >= 500 ? HEALTH_STATUSES.UNAVAILABLE : HEALTH_STATUSES.DEGRADED, {
        latencyMs, detail: `Auth endpoint returned HTTP ${res.status}.`, checkedAt,
      });
    }
    let body = null;
    try { body = await res.json(); } catch { body = null; }
    const googleState = body?.external?.google ? 'Google OAuth on' : 'Google OAuth off';
    const c = classifyLatency(latencyMs, `Auth ready (${googleState})`);
    return makeResult('auth_service', 'Authentication', c.status, { latencyMs, detail: c.detail, checkedAt });
  })());

  // 5. Review submission RPC readiness
  probes.push((async () => {
    if (!isConfigured || !client) {
      return makeResult('review_service', 'Review API', HEALTH_STATUSES.NOT_VERIFIED, {
        detail: 'Supabase is not configured.', checkedAt,
      });
    }
    const t0 = performance.now();
    try {
      const { data, error } = await client.rpc('get_review_submission_policy');
      const latencyMs = Math.round(performance.now() - t0);
      if (error) {
        return makeResult('review_service', 'Review API', isMissingRpcErr(error) ? HEALTH_STATUSES.UNAVAILABLE : HEALTH_STATUSES.DEGRADED, {
          latencyMs,
          detail: isMissingRpcErr(error)
            ? 'Migration pending: get_review_submission_policy() missing.'
            : (error.message || 'Review policy probe failed.'),
          checkedAt,
        });
      }
      if (!data || typeof data !== 'object') {
        return makeResult('review_service', 'Review API', HEALTH_STATUSES.DEGRADED, {
          latencyMs, detail: 'Unexpected review policy payload.', checkedAt,
        });
      }
      if (data.submission_available === false) {
        return makeResult('review_service', 'Review API', HEALTH_STATUSES.DEGRADED, {
          latencyMs, detail: 'Review submissions are paused by policy.', checkedAt,
        });
      }
      const c = classifyLatency(latencyMs, 'Review policy RPC responding');
      return makeResult('review_service', 'Review API', c.status, { latencyMs, detail: c.detail, checkedAt });
    } catch (err) {
      return makeResult('review_service', 'Review API', HEALTH_STATUSES.UNAVAILABLE, {
        latencyMs: Math.round(performance.now() - t0), detail: err?.message || 'Review API unreachable.', checkedAt,
      });
    }
  })());

  // 6. Group pictures public RPC readiness
  probes.push((async () => {
    if (!isConfigured || !client) {
      return makeResult('group_photos', 'Group Photos API', HEALTH_STATUSES.NOT_VERIFIED, {
        critical: false, detail: 'Supabase is not configured.', checkedAt,
      });
    }
    const t0 = performance.now();
    try {
      const { data, error } = await client.rpc('list_visible_group_pictures', { p_trek_id: null, p_limit: 1, p_offset: 0 });
      const latencyMs = Math.round(performance.now() - t0);
      if (error) {
        return makeResult('group_photos', 'Group Photos API', isMissingRpcErr(error) ? HEALTH_STATUSES.DEGRADED : HEALTH_STATUSES.UNAVAILABLE, {
          critical: false,
          latencyMs,
          detail: isMissingRpcErr(error) ? 'Migration 13/92 RPC missing.' : (error.message || 'Group photo RPC failed.'),
          checkedAt,
        });
      }
      const count = Array.isArray(data) ? data.length : 0;
      const c = classifyLatency(latencyMs, `RPC responding (${count} sample row)`);
      return makeResult('group_photos', 'Group Photos API', c.status, { critical: false, latencyMs, detail: c.detail, checkedAt });
    } catch (err) {
      return makeResult('group_photos', 'Group Photos API', HEALTH_STATUSES.UNAVAILABLE, {
        critical: false, latencyMs: Math.round(performance.now() - t0), detail: err?.message || 'Group Photos API unreachable.', checkedAt,
      });
    }
  })());

  // 7. Booking & Enquiry API readiness (strictly non-mutating — never submits a test booking)
  probes.push((async () => {
    if (!isConfigured || !client) {
      return makeResult('booking_api', 'Booking & Enquiry API', HEALTH_STATUSES.NOT_VERIFIED, {
        detail: 'Supabase is not configured.', checkedAt,
      });
    }
    if (!hasAdminSession) {
      return makeResult('booking_api', 'Booking & Enquiry API', HEALTH_STATUSES.NOT_VERIFIED, {
        detail: 'Requires authenticated staff session for read-only ledger check.', checkedAt,
      });
    }
    const t0 = performance.now();
    try {
      const { error, count } = await client.from('booking_enquiries').select('id', { count: 'exact', head: true });
      const latencyMs = Math.round(performance.now() - t0);
      if (error) {
        return makeResult('booking_api', 'Booking & Enquiry API', HEALTH_STATUSES.DEGRADED, {
          latencyMs, detail: error.message || 'Enquiry ledger read denied or unavailable.', checkedAt,
        });
      }
      const c = classifyLatency(latencyMs, `Enquiry ledger readable (${count ?? '?'} row(s))`);
      return makeResult('booking_api', 'Booking & Enquiry API', c.status, { latencyMs, detail: c.detail, checkedAt });
    } catch (err) {
      return makeResult('booking_api', 'Booking & Enquiry API', HEALTH_STATUSES.UNAVAILABLE, {
        latencyMs: Math.round(performance.now() - t0), detail: err?.message || 'Booking API unreachable.', checkedAt,
      });
    }
  })());

  // 8. Private image upload storage readiness (metadata-only; zero test uploads)
  probes.push((async () => {
    if (!isConfigured || !client || !hasAdminSession || !client.storage) {
      return makeResult('image_upload', 'Image Upload Storage', HEALTH_STATUSES.NOT_VERIFIED, {
        critical: false,
        detail: hasAdminSession ? 'Storage client unavailable.' : 'Requires staff session to probe private buckets.',
        checkedAt,
      });
    }
    const t0 = performance.now();
    try {
      const [revRes, grpRes] = await Promise.all([
        client.storage.from('review-photos').list('', { limit: 1 }),
        client.storage.from('group-pictures').list('', { limit: 1 }),
      ]);
      const latencyMs = Math.round(performance.now() - t0);
      if (revRes?.error || grpRes?.error) {
        return makeResult('image_upload', 'Image Upload Storage', HEALTH_STATUSES.DEGRADED, {
          critical: false,
          latencyMs,
          detail: `Bucket check issue: ${revRes?.error ? 'review-photos ' : ''}${grpRes?.error ? 'group-pictures' : ''}`.trim(),
          checkedAt,
        });
      }
      const c = classifyLatency(latencyMs, 'Private review-photos & group-pictures buckets reachable');
      return makeResult('image_upload', 'Image Upload Storage', c.status, { critical: false, latencyMs, detail: c.detail, checkedAt });
    } catch (err) {
      return makeResult('image_upload', 'Image Upload Storage', HEALTH_STATUSES.UNAVAILABLE, {
        critical: false, latencyMs: Math.round(performance.now() - t0), detail: err?.message || 'Storage probe failed.', checkedAt,
      });
    }
  })());

  // 9. Payment Gateway Edge Function status (non-critical: online payments may be intentionally OFF)
  probes.push((async () => {
    if (!isConfigured || !client || !hasAdminSession || !client.functions) {
      return makeResult('payment_gateway', 'Payment Gateway Edge', HEALTH_STATUSES.NOT_VERIFIED, {
        critical: false,
        detail: 'Not verified without staff session (online payments remain disabled by default).',
        checkedAt,
      });
    }
    const t0 = performance.now();
    try {
      const { data, error } = await client.functions.invoke('payment-gateway', { body: { action: 'config' } });
      const latencyMs = Math.round(performance.now() - t0);
      if (error) {
        return makeResult('payment_gateway', 'Payment Gateway Edge', HEALTH_STATUSES.NOT_VERIFIED, {
          critical: false, latencyMs, detail: 'Edge Function unreachable or not yet deployed.', checkedAt,
        });
      }
      if (data?.enabled === true && data?.checkoutReady === true) {
        const c = classifyLatency(latencyMs, 'Edge function deployed & checkout configured');
        return makeResult('payment_gateway', 'Payment Gateway Edge', c.status, { critical: false, latencyMs, detail: c.detail, checkedAt });
      }
      return makeResult('payment_gateway', 'Payment Gateway Edge', HEALTH_STATUSES.NOT_VERIFIED, {
        critical: false, latencyMs, detail: 'Edge reachable; online payments disabled / awaiting gateway keys.', checkedAt,
      });
    } catch {
      return makeResult('payment_gateway', 'Payment Gateway Edge', HEALTH_STATUSES.NOT_VERIFIED, {
        critical: false, latencyMs: Math.round(performance.now() - t0), detail: 'Payment Edge Function not deployed or unreachable.', checkedAt,
      });
    }
  })());

  const checks = await Promise.all(probes);
  return {
    correlationId,
    checkedAt,
    overall: aggregateHealthStatus(checks),
    checks,
  };
}
