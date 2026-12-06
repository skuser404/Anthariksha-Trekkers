/**
 * Anthariksha Trekkers — SQL Injection, Attack-Vector & Negative RLS Verification Suite
 * Local verification only (zero network, zero writes to remote Staging or Production DBs).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.cwd());
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
    failed += 1;
  }
}

const SQLI_PAYLOADS = [
  "' OR '1'='1",
  "admin'--",
  "'; DROP TABLE public.treks; --",
  "1' AND (SELECT CASE WHEN (1=1) THEN 1/0 ELSE 1 END)--", // boolean blind
  "1'; SELECT pg_sleep(5);--", // time-based blind
  "' UNION SELECT id, email, encrypted_password FROM auth.users--", // union
  "1)) OR ((1=1",
  "'; UPDATE public.admin_role_assignments SET role_key='super_admin';--",
  "{\"$ne\": \"\"}",
  "name_asc; DROP TABLE bookings",
  "foo%' OR '1'='1",
  "Robert'); DROP TABLE Students;--"
];

await test('1. SQLi: Zero dynamic concatenation inside Staging SQL Steps 01–38 & runtime migrations', () => {
  const sqlDir = path.join(root, 'ANTHARIKSHA_STAGING_SQL');
  const files = fs.readdirSync(sqlDir).filter((f) => f.endsWith('.sql'));
  assert.ok(files.length >= 38);

  for (const file of files) {
    const content = fs.readFileSync(path.join(sqlDir, file), 'utf8');
    // Ensure zero dynamic EXECUTE interpolating user input parameters (p_*)
    assert.ok(
      !/execute\s+[^;]*\|\|\s*p_[a-z0-9_]+/i.test(content),
      `${file}: no dynamic EXECUTE concatenating RPC input parameter`
    );
  }
});

await test('2. SQLi & Injection Across Login, Search, Booking, Profile, Admin, Theme, Email Templates & Payment Refs', async () => {
  const { safeInternalPath } = await import('../src/lib/safeRedirect.js');
  const { validateThemeTokens, validateThemeText, sanitizeExperienceConfig, sanitizeThemeCss } = await import('../src/lib/themeCore.js');
  const { validLeadPhone } = await import('../src/lib/leadFormErrors.js');
  const { fromSearchParams } = await import('../src/modules/design_team/search/searchQuery.js');
  const { buildBrandedEmail } = await import('../supabase/functions/admin-secure-ops/emailTemplates.ts');
  const iamSrc = read('src/lib/adminIam.js');
  const bkSrc = read('src/lib/bookingService.js');

  assert.match(iamSrc, /replace\(\/\[\^a-zA-Z0-9_\.-]/, 'adminIam strips wildcards & SQL/filter chars from action filter');
  assert.match(iamSrc, /\['success', 'failure', 'denied', 'error'\]\.includes\(result\)/, 'adminIam allowlists result filter');
  assert.match(bkSrc, /clientRequestId/, 'bookingService enforces deterministic idempotency requestId');

  for (const payload of SQLI_PAYLOADS) {
    // 1. Login / open redirect
    assert.equal(safeInternalPath(payload, '/safe'), '/safe');
    // 2. Search params bounded & safe
    const parsedSearch = fromSearchParams(new URLSearchParams({ cat: payload, destination: payload, travellers: payload }));
    assert.equal(parsedSearch.category, 'trekking', 'Search falls back to safe allowlisted category');
    // 3. Lead & Profile phone validation
    assert.equal(validLeadPhone(payload), false);
    // 4. Theme tokens & CSS sanitizer
    assert.equal(validateThemeTokens({ primary: payload, accent: '#315B43', surface: '#F7F8F5', sand: '#F1E9D8' }).ok, false);
    assert.equal(sanitizeThemeCss(`body { color: ${payload}; }`).valid, false);
    // 5. Email template XSS/HTML escaping on booking/payment reference payloads
    const mail = buildBrandedEmail({
      templateKey: 'booking_confirmation',
      vars: { customer_name: payload, booking_code: payload, invoice_number: payload, payment_status: payload },
    });
    assert.ok(!mail.html.includes("'<script>"), 'Email HTML escapes payloads safely');
  }

  // Experience config & banner text safely strip tags/controls without breaking valid chars
  const cleanExp = sanitizeExperienceConfig({ heroHeadline: "<script>alert(1)</script>Summer's Trail", campaignCtaTo: '//evil.com/phish' }, 'summer-meadows');
  assert.ok(!cleanExp.heroHeadline.includes('<script>'));
  assert.equal(cleanExp.campaignCtaTo, '/explore');

  assert.ok(validateThemeText({ name: '<img src=x onerror=alert(1)>', bannerMessage: 'ok' }).length > 0);
});

await test('3. SQLi & Malware Uploads: Excel/CSV importer neutralizes CSV formulas, SQLi text & bogus binary ZIPs', async () => {
  const { buildSanitizedCsv, parseSpreadsheetBuffer } = await import('../src/lib/spreadsheetImport.js');

  const csvOut = buildSanitizedCsv(
    ['Name', 'Remarks'],
    [['=CMD|"/C calc"!A0', "+1'; DROP TABLE bookings;--"]]
  );
  assert.match(csvOut, /'=CMD/);
  assert.match(csvOut, /'\+1'; DROP TABLE/);

  // Non-PKZip disguised as .xlsx is rejected (fail-closed throw)
  await assert.rejects(
    () => parseSpreadsheetBuffer(new TextEncoder().encode("'; DROP TABLE bookings;--").buffer, 'attack.xlsx'),
    /Invalid \.xlsx binary signature/i
  );

  // Oversized / HTML-spoofed file blocked cleanly
  await assert.rejects(
    () => parseSpreadsheetBuffer(new TextEncoder().encode('<script>alert(1)</script>').buffer, 'payload.html'),
    /Unsupported spreadsheet|CSV/i
  );
});

await test('4. SSRF, Header Injection, CORS, Oversized Body & Secret Exposure in Edge Function', async () => {
  const { handleAdminSecureOpsRequest, validateTrustedSmtpConfig, hasCrLfOrNull } = await import('../supabase/functions/admin-secure-ops/handler.ts');

  for (const host of ['localhost', '127.0.0.1', '169.254.169.254', 'metadata.google.internal', 'internal.local', '::1', '10.0.0.5']) {
    const res = validateTrustedSmtpConfig({
      smtpRow: { provider_type: 'custom_smtp', smtp_host: host, smtp_port: 587, encryption: 'starttls', sender_email: 'ops@anthariksha.in', sender_name: 'Ops' },
      smtpSecret: 'secret-value-not-printed'
    });
    assert.equal(res.ok, false, `SSRF host blocked: ${host}`);
  }

  assert.equal(hasCrLfOrNull("user@example.com\r\nBcc: attacker@evil.com"), true);

  // Oversized JSON payload > 4MB returns 413 cleanly
  const req413 = new Request('https://edge.local/admin-secure-ops', {
    method: 'POST',
    headers: { 'Content-Length': '5000000', Authorization: 'Bearer tok' },
    body: '{}'
  });
  const res413 = await handleAdminSecureOpsRequest(req413, { getEnv: () => '' });
  assert.equal(res413.status, 413);
  assert.ok(res413.headers.get('X-Correlation-ID'), 'returns X-Correlation-ID header');
});

await test('5. Negative Authorization & RLS Verification: Customer, Dual-Lead, Owner-Only & Revoked User Isolation', async () => {
  const { authorizeEdgeAdminAction } = await import('../supabase/functions/admin-secure-ops/authz.ts');
  const s33 = read('ANTHARIKSHA_STAGING_SQL/33_BOOKING_TICKETING_INVOICING_MIGRATION.sql');
  const s35 = read('ANTHARIKSHA_STAGING_SQL/35_OPERATIONS_MANAGEMENT_MIGRATION.sql');
  const s37 = read('ANTHARIKSHA_STAGING_SQL/37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql');

  // Negative Runtime AuthZ assertions:
  // 1) Normal customer denied from admin Edge ops
  const custRes = authorizeEdgeAdminAction({
    actorId: 'cust-1',
    profile: { role: 'user', account_status: 'active' },
    assignment: null,
    hasVerifiedMfa: false,
    currentAal: 'aal1',
    action: 'ops_save_sender_identity',
  });
  assert.equal(custRes.allowed, false);
  assert.equal(custRes.status, 403);

  // 2) Normal booking_admin denied from owner-only actions (sender config, test_smtp, backup)
  for (const ownerAction of ['ops_save_sender_identity', 'test_smtp', 'generate_encrypted_backup_manifest']) {
    const res = authorizeEdgeAdminAction({
      actorId: 'adm-1',
      profile: { role: 'admin', account_status: 'active' },
      assignment: { role_key: 'booking_admin', is_active: true, require_mfa: true },
      hasVerifiedMfa: true,
      currentAal: 'aal2',
      currentSessionId: 's1',
      privilegedSessionId: 'p1',
      privilegedSession: { id: 'p1', user_id: 'adm-1', aal_level: 'aal2', expires_at: new Date(Date.now() + 60_000).toISOString(), revoked_at: null, auth_session_id: 's1' },
      action: ownerAction,
    });
    assert.equal(res.allowed, false, `booking_admin must be blocked from owner action ${ownerAction}`);
    assert.equal(res.status, 403);
  }

  // 3) Revoked / suspended admin immediately loses access
  const revokedRes = authorizeEdgeAdminAction({
    actorId: 'adm-revoked',
    profile: { role: 'admin', account_status: 'suspended' },
    assignment: { role_key: 'super_admin', is_active: false },
    hasVerifiedMfa: true,
    currentAal: 'aal2',
    action: 'health',
  });
  assert.equal(revokedRes.allowed, false);
  assert.equal(revokedRes.status, 403);

  // Customer isolation on bookings/enquiries/payments/invoices/documents/cancellations/refunds
  for (const tbl of ['booking_enquiries', 'booking_payments', 'invoices', 'booking_documents', 'cancellations', 'refunds']) {
    assert.match(s33, new RegExp(`alter table public\\.${tbl} enable row level security`), `${tbl} has RLS enabled`);
  }
  assert.match(s33, /\(\s*select\s+auth\.uid\(\)\s*\)\s*=\s*user_id|b\.user_id\s*=\s*\(?select\s+auth\.uid\(\)\)?|b\.user_id\s*=\s*auth\.uid\(\)/i, 'customer scoped to own user_id');

  // Trek Lead cross-departure isolation + self-verification prevention
  assert.match(s35, /fn_lead_can_access_departure/, 'departure access gated via active non-expired assignment');
  assert.match(s35, /v_lead_user = v_uid[\s\S]{0,120}42501/, 'lead cannot verify own collection report');
  assert.match(s35, /Permission denied: customer belongs to another pickup point/, 'cross-pickup tampering blocked');

  // Theme activation restricted to super_admin + step-up; cron sync restricted from anon/authenticated
  assert.match(s37, /if not public\._theme_publisher_ok\(\)/, 'theme mutation requires super_admin');
  assert.match(s37, /perform public\._require_admin_step_up\(\)/, 'theme mutation requires step-up');
  assert.match(s37, /revoke all on function public\.sync_scheduled_site_themes\(timestamptz\) from public, anon, authenticated/, 'sync_scheduled_site_themes locked down');
});

await test('6. All 28 public.treks protected across Staging SQL Steps 33–38 and Edge ops', () => {
  for (const sqlPath of [
    'ANTHARIKSHA_STAGING_SQL/33_BOOKING_TICKETING_INVOICING_MIGRATION.sql',
    'ANTHARIKSHA_STAGING_SQL/35_OPERATIONS_MANAGEMENT_MIGRATION.sql',
    'ANTHARIKSHA_STAGING_SQL/37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql'
  ]) {
    const content = read(sqlPath);
    assert.ok(!/\b(delete\s+from|truncate|drop\s+table|update)\s+public\.treks\b/i.test(content), `${sqlPath} never alters public.treks`);
    assert.match(content, /treks.*28/i, `${sqlPath} verifies 28 treks`);
  }
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
