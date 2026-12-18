/**
 * Security regression tests (local only — no network, no database).
 *   npm run test:security
 * Covers the fixes in docs/security/SECURITY_REMEDIATION_LOG.md. Database behaviour of step 32
 * was additionally exercised in a local PostgreSQL simulation (see PERFORMANCE / SUPABASE reports).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { safeInternalPath } from '../src/lib/safeRedirect.js';
import { friendlyLeadFormError, isMissingColumnError, validLeadPhone } from '../src/lib/leadFormErrors.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try { await fn(); passed += 1; console.log(`PASS: ${name}`); } catch (err) { failed += 1; console.log(`FAIL: ${name}\n  ${err.message}`); }
}

await test('SEC-01 Login return path: only same-site paths survive (open-redirect payloads rejected)', () => {
  for (const ok of ['/', '/my-bookings', '/control-room', '/tamil-nadu/itineraries/x?y=1#z', '/%2F%2Fexample.com']) {
    assert.ok(safeInternalPath(ok, 'FALLBACK').startsWith('/') && safeInternalPath(ok, 'FALLBACK') !== 'FALLBACK', `allowed: ${ok}`);
  }
  for (const bad of ['//evil.example', '/\\evil.example', '/\\/evil.example', '/\t/evil.example', '/\n/evil.example', '\\\\evil.example',
    'https://evil.example', 'javascript:alert(1)', ' /x', '', null, undefined, 42, {}, '/' + 'a'.repeat(3000), '/\u0000x', '/x\\y']) {
    assert.equal(safeInternalPath(bad, 'FALLBACK'), 'FALLBACK', `rejected: ${JSON.stringify(bad)}`);
  }
});

await test('SEC-01 Login page, Google sign-in and password reset all use the shared same-site check', () => {
  // Return paths go through resolveReturnPath (src/lib/authFlow.js), which is the shared
  // safeInternalPath check plus "never back to /login or /register".
  const page = read('src/modules/design_team/pages/AccountPages.jsx');
  assert.match(page, /const from = resolveReturnPath\(nextQuery \|\| location\.state\?\.from, '\/'\);/);
  assert.ok(!/rawFrom\.startsWith\('\/'\)/.test(page), 'old prefix-only check removed');
  const flow = read('src/lib/authFlow.js');
  assert.match(flow, /const path = safeInternalPath\(raw, fallback\);/);
  assert.match(flow, /const safe = next \? resolveReturnPath\(next, null\) : null;/, 'callback URLs only carry a checked next=');
  const auth = read('src/lib/auth.js');
  assert.match(auth, /redirectTo: authCallbackUrl\(window\.location\.origin, \{ next: redirectPath \}\)/, 'Google');
  assert.match(auth, /emailRedirectTo: authCallbackUrl\(window\.location\.origin, \{ next: returnPath \}\)/, 'sign-up confirmation');
  assert.match(auth, /safeInternalPath\(returnPath, null\)/, 'password reset');
});

await test('SEC-06 Lead-form errors never expose database text; rate limits get a clear message', () => {
  const leaks = [
    { code: 'PGRST204', message: "Could not find the 'destination_slug' column of 'planning_requests' in the schema cache" },
    { code: '23514', message: 'new row for relation "planning_requests" violates check constraint "planning_requests_phone_check"' },
    { code: '42501', message: 'permission denied for table planning_requests' },
    { code: 'XX000', message: 'internal error at /var/lib/postgresql' }
  ];
  for (const e of leaks) {
    const out = friendlyLeadFormError(e);
    assert.ok(!/planning_requests|constraint|column|permission denied|schema|postgres/i.test(out), `no leak for ${e.code}: ${out}`);
  }
  assert.match(friendlyLeadFormError({ code: 'ANTH429', message: 'Too many requests.' }), /^Too many requests/);
  assert.match(friendlyLeadFormError({ code: 'PGRST', message: '' }), /^Too many requests/);
  assert.equal(friendlyLeadFormError(null), null);
  assert.ok(isMissingColumnError({ code: 'PGRST204' }) && isMissingColumnError({ code: '42703' }) && !isMissingColumnError({ code: '23514' }));
});

await test('FUNC-01 Tourism enquiries: phone validated to the database limits; falls back when step 23 columns are missing', () => {
  for (const ok of ['+91 98450 12345', '9845012345', '080-2345 6789', '(080) 23456789']) assert.ok(validLeadPhone(ok), ok);
  for (const bad of ['', 'abc', '12345', 'someone@example.com', '+91 98450 12345 67890 1', '----------']) assert.ok(!validLeadPhone(bad), bad);
  const src = read('src/lib/stateTourism.js');
  assert.match(src, /if \(error && isMissingColumnError\(error\)\)/);
  assert.match(src, /if \(error\) return \{ error: friendlyLeadFormError\(error\) \};/);
  assert.ok(!/error\.message \|\| 'Unable to submit enquiry/.test(src), 'raw error.message no longer returned');
  assert.ok(!/error\.message \|\| 'Unable to submit enquiry/.test(read('src/lib/tamilNadu.js')), 'legacy TN helper fixed too');
  const form = read('src/modules/state_tourism/components/StateEnquiryForm.jsx');
  assert.match(form, /Phone \/ WhatsApp number \*/);
  assert.match(form, /maxLength=\{20\}/);
});

await test('PERF-01 State catalog is cached per state and child queries are filtered to that state', () => {
  const src = read('src/lib/stateTourism.js');
  assert.match(src, /const CATALOG_TTL_MS = 5 \* 60 \* 1000;/);
  assert.match(src, /catalogCache\.get\(code\)/);
  assert.match(src, /from\('destination_images'\)\.select\('\*'\)\.in\('destination_id', destIds\)/);
  assert.match(src, /from\('destination_sources'\)\.select\('\*'\)\.in\('destination_id', destIds\)/);
});

await test('SEC-07 CSP: no unsafe-inline scripts, framing denied, objects blocked; HSTS and nosniff present', () => {
  const cfg = JSON.parse(read('vercel.json'));
  const all = cfg.headers.find((h) => h.source === '/(.*)').headers;
  const csp = all.find((h) => h.key === 'Content-Security-Policy').value;
  const directive = (name) => (csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(name + ' ')) || '');
  assert.equal(directive('script-src'), "script-src 'self'");
  assert.ok(!/unsafe-eval/.test(csp));
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  for (const k of ['Strict-Transport-Security', 'X-Content-Type-Options', 'Referrer-Policy', 'Permissions-Policy', 'X-Frame-Options']) {
    assert.ok(all.some((h) => h.key === k), k);
  }
  const html = read('index.html');
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map((m) => m[1]);
  assert.ok(inline.every((attrs) => /application\/ld\+json/.test(attrs)), 'only non-executable JSON-LD data blocks are inline');
});

await test('SEC-04/SEC-05 Step 32 SQL: staging-only, transactional, throttles lead forms, guards live tourism content', () => {
  const sql = read('ANTHARIKSHA_STAGING_SQL/32_SECURITY_HARDENING_LEAD_FORMS_AND_TOURISM_PUBLISH.sql');
  assert.match(sql, /TARGET\s+: Anthariksha Trekkers STAGING ONLY/);
  assert.equal((sql.match(/^begin;$/gm) || []).length, 1);
  assert.equal((sql.match(/^commit;$/gm) || []).length, 1);
  for (const t of ['planning_requests', 'contact_messages', 'cookie_consent_logs']) assert.match(sql, new RegExp(`before insert on public\\.${t}`));
  assert.match(sql, /revoke all on function public\.fn_throttle_public_lead_form\(\) from public, anon, authenticated;/);
  assert.match(sql, /sha256\(convert_to\(/, 'client addresses stored only as hashes');
  assert.match(sql, /'status', 429/);
  assert.match(sql, /not valid'/, 'length limits do not rewrite or validate existing rows');
  assert.match(sql, /fn_can_publish_tourism_cms\(\)/);
  assert.match(sql, /public\.treks count changed/);
  assert.ok(!/\b(delete from public\.(treks|bookings|profiles)|drop table|truncate)\b/i.test(sql.split('-- ROLLBACK')[0]), 'no destructive statements');
  assert.ok(!/nyeuhreixmpajemmhhwb\.supabase|service_role_key|eyJhbGci|sb_secret_/i.test(sql), 'no production URL or secrets');
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
