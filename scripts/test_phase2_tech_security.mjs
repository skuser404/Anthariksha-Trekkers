/**
 * Phase 2 regression suite: Technology Architecture, Security (SEC-O2 / SEC-O8 / RBAC),
 * Observability (logger redaction + correlation IDs), Health Check, Perf Lazy Splits & SQL 111.
 * Synthetic non-PII fixtures only. Zero network calls.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
async function check(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

await check('01_sec_o2_step_up_and_suppression_enforced', async () => {
  const { STEP_UP_REQUIRED_ACTIONS, authorizeEdgeAdminAction } = await import('../supabase/functions/admin-secure-ops/authz.ts');
  assert.equal(STEP_UP_REQUIRED_ACTIONS.has('ops_send_test_campaign_email'), true);

  const denied = authorizeEdgeAdminAction({
    actorId: '11111111-1111-1111-1111-111111111111',
    profile: { role: 'admin', account_status: 'active' },
    assignment: { role_key: 'booking_admin', is_active: true, require_mfa: true },
    hasVerifiedMfa: true,
    currentAal: 'aal2',
    currentSessionId: '22222222-2222-2222-2222-222222222222',
    action: 'ops_send_test_campaign_email',
    privilegedSessionId: '',
  });
  assert.equal(denied.allowed, false);
  assert.equal(denied.status, 403);

  const opsSrc = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.match(opsSrc, /marketing_suppression_list/);
  assert.match(opsSrc, /ops\.send_test_campaign_email_suppressed/);

  const uiSrc = read('src/admin/modules/GroupUpdatesView.jsx');
  assert.match(uiSrc, /requestStepUp\('ops_send_test_campaign_email'\)/);
  assert.match(uiSrc, /privileged_session_id:\s*priv\?\.sessionId/);
});

await check('02_sec_o8_smtp_allowlist_and_private_host_guard', async () => {
  const { validateTrustedSmtpConfig } = await import('../supabase/functions/admin-secure-ops/handler.ts');
  const base = { provider_type: 'custom_smtp', smtp_host: 'smtp.example.org', smtp_port: 587, encryption: 'starttls', sender_email: 'ops@example.org', sender_name: 'Ops' };
  const refused = validateTrustedSmtpConfig({ smtpRow: base, smtpSecret: 'synthetic-secret', approvedHostsRaw: '', enforceAllowlistRaw: 'true' });
  assert.equal(refused.ok, false);
  for (const badHost of ['localhost', '127.0.0.1', '169.254.169.254', 'metadata.google.internal', '10.0.0.8']) {
    assert.equal(validateTrustedSmtpConfig({ smtpRow: { ...base, smtp_host: badHost }, smtpSecret: 'synthetic-secret' }).ok, false, badHost);
  }
});

await check('03_admin_rbac_zero_raw_zero_arg_canMutate_calls', () => {
  function walk(dir, acc = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, acc);
      else if (/\.(jsx|js)$/.test(entry.name)) acc.push(full);
    }
    return acc;
  }
  const offenders = [];
  for (const file of walk(path.join(root, 'src', 'admin'))) {
    const src = fs.readFileSync(file, 'utf8');
    if (/canMutate\s*\(\s*\)/.test(src)) {
      const hasScopedWrapper = /const\s+canMutate\s*=\s*\(\s*\)\s*=>\s*canMutateFn\s*\(\s*'/.test(src);
      if (!hasScopedWrapper) offenders.push(path.relative(root, file));
    }
  }
  assert.deepEqual(offenders, [], `Raw zero-arg canMutate() found in: ${offenders.join(', ')}`);
});

await check('04_structured_logger_redacts_pii_and_secrets', async () => {
  const { buildLogEvent, redactText } = await import('../src/lib/logger.js');
  const text = redactText('Contact user@example.com or 9876543210 with Bearer eyJhbGciOiJIUzI1NiJ9.abcdefghij.klmnop');
  assert.doesNotMatch(text, /user@example\.com/);
  assert.doesNotMatch(text, /9876543210/);
  assert.doesNotMatch(text, /eyJhbGci/);
  assert.match(text, /\[EMAIL_REDACTED\]/);
  assert.match(text, /\[PHONE_REDACTED\]/);

  const ev = buildLogEvent('error', 'booking', 'submit_failed', {
    bookingRef: 'AT-DEMO-01',
    password: 'secret-value',
    customer_email: 'demo@example.com',
    token: 'tok-xyz',
  });
  assert.ok(ev.correlationId && ev.ts && ev.level === 'error');
  assert.equal(ev.meta.bookingRef, 'AT-DEMO-01');
  assert.equal(ev.meta.password, '[REDACTED]');
  assert.equal(ev.meta.customer_email, '[REDACTED]');
  assert.equal(ev.meta.token, '[REDACTED]');
});

await check('05_payment_gateway_emits_correlation_id_and_blocks_bad_origin', async () => {
  const { handlePaymentGatewayRequest } = await import('../supabase/functions/payment-gateway/handler.ts');
  const env = { ALLOWED_ORIGINS: 'https://antharikshatrekkers.com' };
  const deps = { getEnv: (k) => env[k] || '', createClient: () => null };

  const badOriginRes = await handlePaymentGatewayRequest(
    new Request('https://edge.local/payment-gateway', { method: 'POST', headers: { Origin: 'https://evil.example' }, body: '{}' }),
    deps
  );
  assert.equal(badOriginRes.status, 403);
  assert.equal(badOriginRes.headers.get('Access-Control-Allow-Origin'), null);
  assert.ok(badOriginRes.headers.get('X-Correlation-ID'));

  const okOpt = await handlePaymentGatewayRequest(
    new Request('https://edge.local/payment-gateway', {
      method: 'OPTIONS',
      headers: { Origin: 'https://antharikshatrekkers.com', 'X-Correlation-ID': 'corr-demo-1234' },
    }),
    deps
  );
  assert.equal(okOpt.status, 204);
  assert.equal(okOpt.headers.get('Access-Control-Allow-Origin'), 'https://antharikshatrekkers.com');
  assert.equal(okOpt.headers.get('X-Correlation-ID'), 'corr-demo-1234');
});

await check('06_health_json_and_vercel_no_store_header', () => {
  const health = JSON.parse(read('public/health.json'));
  assert.equal(health.status, 'ok');
  const vercel = JSON.parse(read('vercel.json'));
  const hdr = vercel.headers.find((h) => h.source === '/health.json');
  assert.ok(hdr, 'vercel.json must configure /health.json headers');
  assert.ok(hdr.headers.some((x) => x.key === 'Cache-Control' && x.value.includes('no-store')));
  assert.ok(hdr.headers.some((x) => x.key === 'X-Robots-Tag' && x.value.includes('noindex')));
});

await check('07_perf_lazy_splits_and_error_boundary_logging', () => {
  const router = read('src/app/AppRouter.jsx');
  assert.match(router, /const\s+BookingModal\s*=\s*lazy\(/);
  assert.match(router, /const\s+CampaignPopup\s*=\s*lazy\(/);
  assert.match(router, /const\s+CustomerAuthModal\s*=\s*lazy\(/);
  assert.match(router, /logError\('public-boundary'/);
  assert.match(read('src/admin/AdminRouter.jsx'), /logError\('admin-boundary'/);
  assert.match(read('src/App.jsx'), /logError\('portal-loader'/);

  const bs = read('src/lib/bookingService.js');
  assert.doesNotMatch(bs, /^import\s+\{[^}]*generateBookingPdfDocument/m);
  assert.match(bs, /await import\('\.\/pdfDocument\.js'\)/);
});

await check('08_sql_111_prevalidates_client_json_casts', () => {
  const s111 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql');
  assert.match(s111, /Invalid client_request_id format/);
  assert.match(s111, /Invalid traveller_count/);
});

await check('09_ci_runs_unified_quality_gate_and_release_branches', () => {
  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /release\/\*\*/);
  assert.match(ci, /npm run quality:gate/);
  assert.ok(read('package.json').includes('"quality:gate"'));
});

console.log(`\nPHASE2_SUITE SUMMARY: ${passed}/9 PASS`);
