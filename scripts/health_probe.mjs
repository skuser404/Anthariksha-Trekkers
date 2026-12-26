#!/usr/bin/env node
/**
 * scripts/health_probe.mjs — PII-free multi-service health & security-header probe.
 *
 * Strictly distinguishes:
 *   - OPERATIONAL  : live probe succeeded against the real service endpoint
 *   - DEGRADED     : reachable but unexpected payload, slow, or partial availability
 *   - UNAVAILABLE  : network error, 5xx, missing critical route/RPC
 *   - NOT VERIFIED : optional/unconfigured endpoint not probed
 *
 * Static SPA HTTP 200 (`/health.json`) is explicitly reported as static-spa-liveness only
 * and NEVER implies database, authentication, API, or payment gateway health.
 *
 * Usage:
 *   node scripts/health_probe.mjs --base http://127.0.0.1:4173
 *   node scripts/health_probe.mjs --base https://antharikshatrekkers.com --check-headers
 *   node scripts/health_probe.mjs --base https://staging.antharikshatrekkers.com --supabase-url <url> --strict --json
 *
 * Env:
 *   HEALTH_BASE_URL, HEALTH_SUPABASE_URL, HEALTH_ANON_KEY
 *
 * Exit codes:
 *   0 = healthy (no UNAVAILABLE; no DEGRADED/NOT_VERIFIED if --strict)
 *   2 = DEGRADED or NOT_VERIFIED under --strict
 *   1 = UNAVAILABLE failure on one or more checks
 *
 * Never prints keys, tokens, or customer PII.
 */
const args = process.argv.slice(2);
const argVal = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};

const base = (argVal('--base') || process.env.HEALTH_BASE_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const trekPath = argVal('--trek-path') || '/experiences/kudremukh';
const checkHeaders = args.includes('--check-headers');
const strict = args.includes('--strict');
const jsonMode = args.includes('--json');
const supaUrl = (argVal('--supabase-url') || process.env.HEALTH_SUPABASE_URL || '').replace(/\/+$/, '');
const anonKey = process.env.HEALTH_ANON_KEY || '';
const SLOW_MS = 1800;

const checks = [];

function record(id, status, detail, latencyMs = null, critical = true) {
  const entry = { id, status, critical, latencyMs, detail };
  checks.push(entry);
  if (!jsonMode) {
    const tag = status.toUpperCase().padEnd(12);
    const timing = latencyMs != null ? ` (${latencyMs}ms)` : '';
    const line = `${tag} ${id}${timing} — ${detail}`;
    if (status === 'unavailable') console.error(line);
    else console.log(line);
  }
}

async function timedFetch(url, opts = {}) {
  const t0 = Date.now();
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10_000), ...opts });
  return { res, ms: Date.now() - t0 };
}

async function probePage(id, pathname, expectHeaders = {}) {
  try {
    const { res, ms } = await timedFetch(`${base}${pathname}`);
    if (res.status >= 200 && res.status < 400) {
      record(id, ms >= SLOW_MS ? 'degraded' : 'operational', `${pathname} HTTP ${res.status}`, ms);
    } else {
      record(id, 'unavailable', `${pathname} HTTP ${res.status}`, ms);
    }
    if (checkHeaders) {
      for (const [k, rx] of Object.entries(expectHeaders)) {
        const val = res.headers.get(k) || '';
        if (rx.test(val)) record(`${id}:hdr:${k}`, 'operational', `${pathname} header present`, null, false);
        else record(`${id}:hdr:${k}`, 'unavailable', `${pathname} missing/weak header ${k}`, null, true);
      }
    }
  } catch (err) {
    record(id, 'unavailable', `${pathname} error: ${err?.message || 'fetch failed'}`);
  }
}

// 1. Static SPA liveness (/health.json) — must explicitly declare static-spa-liveness
try {
  const { res, ms } = await timedFetch(`${base}/health.json`);
  if (!res.ok) {
    record('web_spa_health_json', 'unavailable', `/health.json HTTP ${res.status}`, ms);
  } else {
    const body = await res.json().catch(() => null);
    if (body?.status === 'ok' && body?.kind === 'static-spa-liveness') {
      record('web_spa_health_json', ms >= SLOW_MS ? 'degraded' : 'operational', 'Static SPA liveness only (DB/Auth checked separately)', ms);
    } else {
      record('web_spa_health_json', 'degraded', 'Unexpected /health.json payload (possible SPA HTML fallback)', ms);
    }
  }
} catch (err) {
  record('web_spa_health_json', 'unavailable', `/health.json error: ${err?.message || 'fetch failed'}`);
}

// 2. Core web routes
await probePage('homepage', '/', {
  'strict-transport-security': /max-age=\d+/i,
  'x-content-type-options': /nosniff/i,
  'x-frame-options': /deny/i,
  'content-security-policy': /default-src/i,
});
await probePage('trek_detail', trekPath);
await probePage('review_page', '/review', { 'referrer-policy': /no-referrer/i, 'x-robots-tag': /noindex/i });
await probePage('trek_lead_portal', '/trek-lead', { 'referrer-policy': /no-referrer/i, 'cache-control': /no-store/i });
await probePage('admin_control_room', '/control-room', { 'cache-control': /no-store/i, 'x-robots-tag': /noindex/i });

// 3. Independent backend probes (never faked green when credentials unset)
if (supaUrl && anonKey) {
  const authHeaders = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };

  // 3a. Auth endpoint
  try {
    const { res, ms } = await timedFetch(`${supaUrl}/auth/v1/settings`, { headers: { apikey: anonKey } });
    if (res.ok) {
      const body = await res.json().catch(() => ({}));
      record('auth_service', ms >= SLOW_MS ? 'degraded' : 'operational', `Auth ready (google=${Boolean(body?.external?.google)})`, ms);
    } else {
      record('auth_service', res.status >= 500 ? 'unavailable' : 'degraded', `Auth HTTP ${res.status}`, ms);
    }
  } catch (err) {
    record('auth_service', 'unavailable', `Auth error: ${err?.message || 'fetch failed'}`);
  }

  // 3b. Database & REST connectivity (public treks head count)
  try {
    const { res, ms } = await timedFetch(`${supaUrl}/rest/v1/treks?select=id&limit=1`, {
      method: 'HEAD',
      headers: { ...authHeaders, Prefer: 'count=exact' },
    });
    if (res.ok) {
      const range = res.headers.get('content-range') || '';
      record('supabase_db_rest', ms >= SLOW_MS ? 'degraded' : 'operational', `REST treks reachable (${range || 'ok'})`, ms);
    } else {
      record('supabase_db_rest', 'unavailable', `REST treks HTTP ${res.status}`, ms);
    }
  } catch (err) {
    record('supabase_db_rest', 'unavailable', `REST error: ${err?.message || 'fetch failed'}`);
  }

  // 3c. Review submission policy RPC
  try {
    const { res, ms } = await timedFetch(`${supaUrl}/rest/v1/rpc/get_review_submission_policy`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      if (body && typeof body === 'object' && body.submission_available === true) {
        record('review_policy_rpc', ms >= SLOW_MS ? 'degraded' : 'operational', 'submission_available=true', ms);
      } else {
        record('review_policy_rpc', 'degraded', 'submission_available is false or unexpected payload', ms);
      }
    } else {
      record('review_policy_rpc', res.status === 404 ? 'unavailable' : 'degraded', `RPC HTTP ${res.status}`, ms);
    }
  } catch (err) {
    record('review_policy_rpc', 'unavailable', `Review RPC error: ${err?.message || 'fetch failed'}`);
  }

  // 3d. Group pictures public RPC
  try {
    const { res, ms } = await timedFetch(`${supaUrl}/rest/v1/rpc/list_visible_group_pictures`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_trek_id: null, p_limit: 1, p_offset: 0 }),
    });
    if (res.ok) {
      const body = await res.json().catch(() => null);
      record('group_photos_rpc', Array.isArray(body) ? (ms >= SLOW_MS ? 'degraded' : 'operational') : 'degraded', Array.isArray(body) ? `returned ${body.length} sample row(s)` : 'unexpected payload', ms, false);
    } else {
      record('group_photos_rpc', 'degraded', `RPC HTTP ${res.status}`, ms, false);
    }
  } catch (err) {
    record('group_photos_rpc', 'degraded', `Group photos RPC error: ${err?.message || 'fetch failed'}`, null, false);
  }

  // 3e. Edge Function reachability (payment-gateway — non-critical if intentionally disabled)
  try {
    const { res, ms } = await timedFetch(`${supaUrl}/functions/v1/payment-gateway`, {
      method: 'OPTIONS',
    });
    if (res.status < 500 && res.status !== 404) {
      record('edge_payment_gateway', 'not_verified', `Edge endpoint reachable (HTTP ${res.status}); authenticated config & provider keys not probed`, ms, false);
    } else {
      record('edge_payment_gateway', 'degraded', `Edge endpoint HTTP ${res.status} (may not be deployed yet)`, ms, false);
    }
  } catch {
    record('edge_payment_gateway', 'not_verified', 'Edge endpoint probe failed or unreachable', null, false);
  }
} else {
  record('auth_service', 'not_verified', 'HEALTH_SUPABASE_URL / HEALTH_ANON_KEY unset');
  record('supabase_db_rest', 'not_verified', 'HEALTH_SUPABASE_URL / HEALTH_ANON_KEY unset');
  record('review_policy_rpc', 'not_verified', 'HEALTH_SUPABASE_URL / HEALTH_ANON_KEY unset');
  record('group_photos_rpc', 'not_verified', 'HEALTH_SUPABASE_URL / HEALTH_ANON_KEY unset', null, false);
  record('edge_payment_gateway', 'not_verified', 'HEALTH_SUPABASE_URL / HEALTH_ANON_KEY unset', null, false);
}

const counts = {
  operational: checks.filter((c) => c.status === 'operational').length,
  degraded: checks.filter((c) => c.status === 'degraded').length,
  unavailable: checks.filter((c) => c.status === 'unavailable').length,
  not_verified: checks.filter((c) => c.status === 'not_verified').length,
};
const overall = counts.unavailable > 0
  ? 'unavailable'
  : counts.degraded > 0
    ? 'degraded'
    : counts.not_verified > 0
      ? 'not_verified'
      : 'operational';

const exitCode = counts.unavailable > 0 ? 1 : (strict && (counts.degraded > 0 || counts.not_verified > 0) ? 2 : 0);

if (jsonMode) {
  console.log(JSON.stringify({ checkedAt: new Date().toISOString(), overall, counts, checks }, null, 2));
} else {
  console.log(`\nHEALTH PROBE SUMMARY: overall=${overall} operational=${counts.operational} degraded=${counts.degraded} unavailable=${counts.unavailable} not_verified=${counts.not_verified}`);
}
process.exit(exitCode);
