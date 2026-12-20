/**
 * Controlled live access-isolation test runner for Staging `ops-evidence` bucket.
 *
 * SAFETY:
 *   - STRICTLY Staging ONLY (uygidabjpzbcmmgwnrku). Aborts on any other ref.
 *   - Uses ONLY the public anon key from `.env.staging.local` + caller-supplied
 *     test account credentials via environment variables. NEVER uses service_role.
 *   - NEVER logs passwords, access tokens, refresh tokens, or API keys.
 *   - Leaves created test objects listed unless `--cleanup` is explicitly passed
 *     (the Admin delete test itself removes the primary Plan A test object when allowed).
 *
 * Required environment variables:
 *   STAGING_PLAN_A_ID, STAGING_PLAN_B_ID
 *   STAGING_LEAD_A_EMAIL, STAGING_LEAD_A_PASSWORD
 *   STAGING_LEAD_B_EMAIL, STAGING_LEAD_B_PASSWORD
 *   STAGING_CUSTOMER_EMAIL, STAGING_CUSTOMER_PASSWORD
 *   STAGING_ADMIN_ACCESS_TOKEN  (recommended: active AAL2 + registered admin_sessions token)
 *     OR STAGING_ADMIN_EMAIL + STAGING_ADMIN_PASSWORD (only if account has require_mfa = false)
 *
 * Run:
 *   node scripts/probe_ops_evidence_live_staging.mjs
 *   node scripts/probe_ops_evidence_live_staging.mjs --cleanup
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STAGING_REF = 'uygidabjpzbcmmgwnrku';
const PROD_REF = 'nyeuhreixmpajemmhhwb';
const CLEANUP_ONLY = process.argv.includes('--cleanup');

function loadStagingPublicEnv() {
  const envPath = path.join(ROOT, '.env.staging.local');
  if (!fs.existsSync(envPath)) throw new Error('Missing .env.staging.local');
  const out = {};
  for (const raw of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    out[line.slice(0, idx).trim()] = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
  }
  const url = out.VITE_SUPABASE_URL || '';
  const anonKey = out.VITE_SUPABASE_ANON_KEY || '';
  if (!url.includes(STAGING_REF) || url.includes(PROD_REF)) {
    throw new Error(`SAFETY ABORT: VITE_SUPABASE_URL must target Staging (${STAGING_REF}).`);
  }
  if (!anonKey) throw new Error('Missing VITE_SUPABASE_ANON_KEY in .env.staging.local');
  return { url: url.replace(/\/+$/, ''), anonKey };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PNG_V1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const PNG_V2 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function signIn(url, anonKey, email, password, label) {
  if (!email || !password) return { ok: false, reason: `missing credentials for ${label}` };
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.access_token) {
    return { ok: false, status: res.status, reason: body?.error_description || body?.msg || 'AUTH_FAILED' };
  }
  return { ok: true, token: body.access_token };
}

function authHeaders(anonKey, token, extra = {}) {
  return { apikey: anonKey, Authorization: `Bearer ${token}`, ...extra };
}

async function req(url, target, init = {}) {
  const res = await fetch(`${url}${target}`, init);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : Buffer.from(await res.arrayBuffer());
  return { status: res.status, ok: res.ok, data };
}

function isDenied(r) {
  if (r.status === 401 || r.status === 403) return true;
  if (r.status === 400 && r.data && (String(r.data.statusCode) === '403' || String(r.data.statusCode) === '404' || r.data.code === 'AccessDenied' || r.data.code === 'NoSuchKey')) {
    return true;
  }
  return false;
}

function summarize(r) {
  if (Buffer.isBuffer(r.data)) return `bytes=${r.data.length}`;
  return JSON.stringify(r.data ?? null).slice(0, 180);
}

const { url, anonKey } = loadStagingPublicEnv();
const planA = String(process.env.STAGING_PLAN_A_ID || '').trim();
const planB = String(process.env.STAGING_PLAN_B_ID || '').trim();
if (!UUID_RE.test(planA) || !UUID_RE.test(planB) || planA.toLowerCase() === planB.toLowerCase()) {
  console.error('BLOCKED: Set distinct UUIDs for STAGING_PLAN_A_ID and STAGING_PLAN_B_ID.');
  process.exit(2);
}

const ts = Date.now();
const pathA = `plans/${planA}/${ts}-live-iso-a.png`;
const pathBSeed = `plans/${planB}/${ts}-live-iso-b.png`;
const pathBForbidden = `plans/${planB}/${ts}-live-iso-lead-a-denied.png`;

const leadA = await signIn(url, anonKey, process.env.STAGING_LEAD_A_EMAIL, process.env.STAGING_LEAD_A_PASSWORD, 'Lead A');
const leadB = await signIn(url, anonKey, process.env.STAGING_LEAD_B_EMAIL, process.env.STAGING_LEAD_B_PASSWORD, 'Lead B');
const customer = await signIn(url, anonKey, process.env.STAGING_CUSTOMER_EMAIL, process.env.STAGING_CUSTOMER_PASSWORD, 'Customer');
const admin = process.env.STAGING_ADMIN_ACCESS_TOKEN
  ? { ok: true, token: process.env.STAGING_ADMIN_ACCESS_TOKEN.trim() }
  : await signIn(url, anonKey, process.env.STAGING_ADMIN_EMAIL, process.env.STAGING_ADMIN_PASSWORD, 'Admin');

const authSummary = { leadA: leadA.ok, leadB: leadB.ok, customer: customer.ok, admin: admin.ok };
console.log('AUTH_READY:', JSON.stringify(authSummary));
if (!leadA.ok || !leadB.ok || !customer.ok || !admin.ok) {
  console.error('BLOCKED: One or more Staging test accounts could not authenticate (distinguished from authorization failures).');
  console.error(JSON.stringify({
    leadA: leadA.ok ? 'OK' : leadA.reason,
    leadB: leadB.ok ? 'OK' : leadB.reason,
    customer: customer.ok ? 'OK' : customer.reason,
    admin: admin.ok ? 'OK' : admin.reason
  }));
  process.exit(2);
}

if (CLEANUP_ONLY) {
  const prefixes = [process.env.CLEANUP_PATH_A, process.env.CLEANUP_PATH_B].filter(Boolean);
  for (const p of prefixes) {
    const d = await req(url, `/storage/v1/object/ops-evidence/${p}`, { method: 'DELETE', headers: authHeaders(anonKey, admin.token) });
    console.log(`CLEANUP ${p}: HTTP ${d.status} ${summarize(d)}`);
  }
  process.exit(0);
}

const results = [];
const record = (name, expected, passed, status, detail) => {
  results.push({ name, expected, result: passed ? 'PASS' : 'FAIL', status, detail });
  console.log(`${passed ? 'PASS' : 'FAIL'} | ${name} | expected=${expected} | HTTP ${status} | ${detail}`);
};

// Seed Plan B object as Lead B (or Admin) so Lead A read-from-Plan-B tests a real existing file
const seedB = await req(url, `/storage/v1/object/ops-evidence/${pathBSeed}`, {
  method: 'POST',
  headers: authHeaders(anonKey, admin.token, { 'Content-Type': 'image/png', 'x-upsert': 'false' }),
  body: PNG_V1
});
console.log(`SEED_PLAN_B (${pathBSeed}): HTTP ${seedB.status} ${summarize(seedB)}`);

// 1. Lead A uploads to assigned Plan A (ALLOW)
const t1 = await req(url, `/storage/v1/object/ops-evidence/${pathA}`, {
  method: 'POST',
  headers: authHeaders(anonKey, leadA.token, { 'Content-Type': 'image/png', 'x-upsert': 'false' }),
  body: PNG_V1
});
record('01_lead_a_upload_plan_a', 'ALLOW', t1.ok, t1.status, summarize(t1));

// 2. Lead A reads from Plan A (ALLOW)
const t2 = await req(url, `/storage/v1/object/authenticated/ops-evidence/${pathA}`, {
  headers: authHeaders(anonKey, leadA.token)
});
record('02_lead_a_read_plan_a', 'ALLOW', t2.ok && Buffer.isBuffer(t2.data) && t2.data.equals(PNG_V1), t2.status, summarize(t2));

// 3. Lead A reads from Plan B (DENY)
const t3 = await req(url, `/storage/v1/object/authenticated/ops-evidence/${pathBSeed}`, {
  headers: authHeaders(anonKey, leadA.token)
});
record('03_lead_a_read_plan_b', 'DENY', isDenied(t3), t3.status, summarize(t3));

// 4. Lead A uploads to Plan B (DENY)
const t4 = await req(url, `/storage/v1/object/ops-evidence/${pathBForbidden}`, {
  method: 'POST',
  headers: authHeaders(anonKey, leadA.token, { 'Content-Type': 'image/png', 'x-upsert': 'false' }),
  body: PNG_V1
});
record('04_lead_a_upload_plan_b', 'DENY', isDenied(t4), t4.status, summarize(t4));

// 5. Lead A updates / upserts evidence in Plan A (DENY)
const t5 = await req(url, `/storage/v1/object/ops-evidence/${pathA}`, {
  method: 'PUT',
  headers: authHeaders(anonKey, leadA.token, { 'Content-Type': 'image/png', 'x-upsert': 'true' }),
  body: PNG_V2
});
record('05_lead_a_update_upsert_plan_a', 'DENY', isDenied(t5), t5.status, summarize(t5));

// 6. Lead A deletes evidence in Plan A (DENY)
const t6 = await req(url, `/storage/v1/object/ops-evidence/${pathA}`, {
  method: 'DELETE',
  headers: authHeaders(anonKey, leadA.token)
});
record('06_lead_a_delete_plan_a', 'DENY', isDenied(t6), t6.status, summarize(t6));

// 7. Lead B accesses Plan A evidence (DENY)
const t7 = await req(url, `/storage/v1/object/authenticated/ops-evidence/${pathA}`, {
  headers: authHeaders(anonKey, leadB.token)
});
record('07_lead_b_read_plan_a', 'DENY', isDenied(t7), t7.status, summarize(t7));

// 8. Customer accesses ops-evidence (DENY)
const t8 = await req(url, `/storage/v1/object/authenticated/ops-evidence/${pathA}`, {
  headers: authHeaders(anonKey, customer.token)
});
record('08_customer_read_ops_evidence', 'DENY', isDenied(t8), t8.status, summarize(t8));

// 9. Customer uploads evidence (DENY)
const t9 = await req(url, `/storage/v1/object/ops-evidence/plans/${planA}/${ts}-cust-denied.png`, {
  method: 'POST',
  headers: authHeaders(anonKey, customer.token, { 'Content-Type': 'image/png', 'x-upsert': 'false' }),
  body: PNG_V1
});
record('09_customer_upload_ops_evidence', 'DENY', isDenied(t9), t9.status, summarize(t9));

// 10. Admin reads authorized evidence (ALLOW) & confirms denied Lead A upsert/delete left V1 intact
const t10 = await req(url, `/storage/v1/object/authenticated/ops-evidence/${pathA}`, {
  headers: authHeaders(anonKey, admin.token)
});
record('10_admin_read_evidence', 'ALLOW', t10.ok && Buffer.isBuffer(t10.data) && t10.data.equals(PNG_V1), t10.status, summarize(t10));

// 11. Admin updates evidence (ALLOW)
const t11 = await req(url, `/storage/v1/object/ops-evidence/${pathA}`, {
  method: 'PUT',
  headers: authHeaders(anonKey, admin.token, { 'Content-Type': 'image/png', 'x-upsert': 'true' }),
  body: PNG_V2
});
const verifyV2 = await req(url, `/storage/v1/object/authenticated/ops-evidence/${pathA}`, {
  headers: authHeaders(anonKey, admin.token)
});
record('11_admin_update_evidence', 'ALLOW', t11.ok && verifyV2.ok && Buffer.isBuffer(verifyV2.data) && verifyV2.data.equals(PNG_V2), t11.status, `${summarize(t11)} | verify=${summarize(verifyV2)}`);

// 12. Admin deletes evidence (ALLOW) & confirms object gone
const t12 = await req(url, `/storage/v1/object/ops-evidence/${pathA}`, {
  method: 'DELETE',
  headers: authHeaders(anonKey, admin.token)
});
const verifyGone = await req(url, `/storage/v1/object/authenticated/ops-evidence/${pathA}`, {
  headers: authHeaders(anonKey, admin.token)
});
record('12_admin_delete_evidence', 'ALLOW', t12.ok && isDenied(verifyGone), t12.status, `${summarize(t12)} | after_get_http=${verifyGone.status}`);

console.log('\nCREATED_TEST_OBJECTS_PENDING_CLEANUP_CONFIRMATION:');
console.log(`  PLAN_A: ${pathA}`);
console.log(`  PLAN_B: ${pathBSeed}`);
console.log(`  (If denied upload unexpectedly succeeded, check: ${pathBForbidden})`);

const failed = results.filter((r) => r.result === 'FAIL').length;
console.log(`\nFINAL_RESULT=${failed === 0 ? 'PASS' : 'FAIL'} (${results.length - failed}/${results.length} passed)`);
process.exit(failed === 0 ? 0 : 1);
