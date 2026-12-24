#!/usr/bin/env node
/**
 * scripts/health_probe.mjs — PII-free synthetic health & security-header probe.
 * Usage:
 *   node scripts/health_probe.mjs --base http://127.0.0.1:4173
 *   node scripts/health_probe.mjs --base https://antharikshatrekkers.com --check-headers
 *   (Optional: --supabase-url <url> --anon-key <key> via env HEALTH_SUPABASE_URL / HEALTH_ANON_KEY)
 * Exits 0 on PASS, 1 on any check failure. Never prints keys or customer PII.
 */
const args = process.argv.slice(2);
const argVal = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : null;
};

const base = (argVal('--base') || process.env.HEALTH_BASE_URL || 'http://127.0.0.1:4173').replace(/\/+$/, '');
const checkHeaders = args.includes('--check-headers');
const supaUrl = (process.env.HEALTH_SUPABASE_URL || '').replace(/\/+$/, '');
const anonKey = process.env.HEALTH_ANON_KEY || '';

let failures = 0;
const ok = (msg) => console.log(`PASS  ${msg}`);
const fail = (msg) => { failures += 1; console.error(`FAIL  ${msg}`); };

async function probe(pathname, expectHeaders = {}) {
  const url = `${base}${pathname}`;
  const t0 = Date.now();
  const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(10_000) });
  const ms = Date.now() - t0;
  if (res.status >= 200 && res.status < 400) ok(`${pathname} HTTP ${res.status} (${ms}ms)`);
  else fail(`${pathname} HTTP ${res.status} (${ms}ms)`);
  if (checkHeaders) {
    for (const [k, rx] of Object.entries(expectHeaders)) {
      const val = res.headers.get(k) || '';
      if (rx.test(val)) ok(`${pathname} header ${k}`);
      else fail(`${pathname} missing/weak header ${k}: ${val || '(absent)'}`);
    }
  }
}

try {
  await probe('/', {
    'strict-transport-security': /max-age=\d+/i,
    'x-content-type-options': /nosniff/i,
    'x-frame-options': /deny/i,
    'content-security-policy': /default-src/i,
  });
  await probe('/review', { 'referrer-policy': /no-referrer/i, 'x-robots-tag': /noindex/i });
  await probe('/trek-lead', { 'referrer-policy': /no-referrer/i, 'cache-control': /no-store/i });
  await probe('/control-room', { 'cache-control': /no-store/i, 'x-robots-tag': /noindex/i });

  if (supaUrl && anonKey) {
    const res = await fetch(`${supaUrl}/rest/v1/rpc/get_review_submission_policy`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) {
      const body = await res.json();
      if (body && typeof body === 'object' && body.submission_available === true) {
        ok('Supabase RPC get_review_submission_policy() -> submission_available=true');
      } else {
        fail('Supabase RPC get_review_submission_policy() -> submission unavailable');
      }
    } else {
      fail(`Supabase RPC get_review_submission_policy() HTTP ${res.status}`);
    }
  } else {
    console.log('SKIP  Supabase RPC probe (HEALTH_SUPABASE_URL / HEALTH_ANON_KEY unset)');
  }
} catch (err) {
  fail(`Probe error: ${err.message}`);
}

console.log(`\nHEALTH PROBE SUMMARY: ${failures === 0 ? 'OK' : `${failures} failure(s)`}`);
process.exit(failures > 0 ? 1 : 0);
