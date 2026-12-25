/**
 * Phase 14 Verification Suite — Production Launch Monitoring, Alerts,
 * Business Continuity, Health Probe CLI & Step 116 SQL Invariants.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

const {
  HEALTH_STATUSES,
  aggregateHealthStatus,
  formatHealthBadge,
  sanitizeProbeDetail,
  runClientSystemHealthChecks,
} = await import('../src/lib/systemHealth.js');

const {
  dedupeOperationalAlerts,
  deriveOperationalAlerts,
  getAlertRouteSection,
} = await import('../src/lib/adminAlerts.js');

const { sanitizeUserErrorMessage, makeCorrelationId } = await import('../src/lib/resilience.js');
const { redactText } = await import('../src/lib/logger.js');

await test('1. aggregateHealthStatus never marks overall operational from static SPA alone', () => {
  assert.equal(aggregateHealthStatus([]), HEALTH_STATUSES.NOT_VERIFIED);
  assert.equal(
    aggregateHealthStatus([
      { id: 'web_spa', status: 'operational', critical: true },
      { id: 'supabase_db', status: 'not_verified', critical: true },
    ]),
    HEALTH_STATUSES.NOT_VERIFIED
  );
  assert.equal(
    aggregateHealthStatus([
      { id: 'web_spa', status: 'operational', critical: true },
      { id: 'supabase_db', status: 'unavailable', critical: true },
    ]),
    HEALTH_STATUSES.UNAVAILABLE
  );
  assert.equal(
    aggregateHealthStatus([
      { id: 'web_spa', status: 'operational', critical: true },
      { id: 'review_service', status: 'degraded', critical: true },
    ]),
    HEALTH_STATUSES.DEGRADED
  );
  assert.equal(
    aggregateHealthStatus([
      { id: 'web_spa', status: 'operational', critical: true },
      { id: 'supabase_db', status: 'operational', critical: true },
      { id: 'payment_gateway', status: 'not_verified', critical: false },
    ]),
    HEALTH_STATUSES.OPERATIONAL
  );
  assert.equal(formatHealthBadge('not_verified').label, 'Not verified');
});

await test('2. sanitizeProbeDetail redacts PII, JWTs, and internal SQL errors', () => {
  assert.equal(
    sanitizeProbeDetail('SQLSTATE 42P01 relation "public.bookings" does not exist'),
    'Database schema check returned an internal error.'
  );
  const redacted = sanitizeProbeDetail('Failed for lead@example.com phone 9876543210 Bearer abcdef123456');
  assert.ok(!redacted.includes('lead@example.com'));
  assert.ok(!redacted.includes('9876543210'));
  assert.ok(!redacted.includes('abcdef123456'));
});

await test('3. runClientSystemHealthChecks distinguishes static SPA fallback, offline, and live states', async () => {
  const mockFetch = async (url) => {
    if (url.endsWith('/health.json')) {
      return { ok: true, status: 200, json: async () => ({ status: 'ok', kind: 'static-spa-liveness' }) };
    }
    if (url.includes('/experiences/kudremukh')) {
      return { ok: true, status: 200, json: async () => ({}) };
    }
    if (url.includes('/auth/v1/settings')) {
      return { ok: true, status: 200, json: async () => ({ external: { google: false } }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  // Offline / unconfigured Supabase must NOT report overall operational
  const offlineReport = await runClientSystemHealthChecks({
    origin: 'https://staging.example.com',
    isConfigured: false,
    client: null,
    fetchImpl: mockFetch,
  });
  assert.equal(offlineReport.overall, HEALTH_STATUSES.NOT_VERIFIED);
  assert.equal(offlineReport.checks.find((c) => c.id === 'web_spa')?.status, HEALTH_STATUSES.OPERATIONAL);
  assert.equal(offlineReport.checks.find((c) => c.id === 'supabase_db')?.status, HEALTH_STATUSES.NOT_VERIFIED);

  // Live configured mock returning missing review RPC must report unavailable
  const mockClient = {
    from: () => ({ select: async () => ({ count: 25, error: null }) }),
    rpc: async (fn) => {
      if (fn === 'get_review_submission_policy') {
        return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
      }
      return { data: [], error: null };
    },
    storage: { from: () => ({ list: async () => ({ data: [], error: null }) }) },
    functions: { invoke: async () => ({ data: { enabled: false, checkoutReady: false }, error: null }) },
  };
  const missingRpcReport = await runClientSystemHealthChecks({
    origin: 'https://staging.example.com',
    supabaseUrl: 'https://staging.supabase.co',
    anonKey: 'anon-placeholder-not-real',
    client: mockClient,
    isConfigured: true,
    fetchImpl: mockFetch,
    hasAdminSession: true,
  });
  assert.equal(missingRpcReport.overall, HEALTH_STATUSES.UNAVAILABLE);
  assert.equal(missingRpcReport.checks.find((c) => c.id === 'review_service')?.status, HEALTH_STATUSES.UNAVAILABLE);
  assert.equal(missingRpcReport.checks.find((c) => c.id === 'payment_gateway')?.status, HEALTH_STATUSES.NOT_VERIFIED);

  // HTML/wrong payload on /health.json -> degraded, never operational
  const badHealthReport = await runClientSystemHealthChecks({
    origin: 'https://staging.example.com',
    isConfigured: false,
    client: null,
    fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error('HTML'); } }),
  });
  assert.equal(badHealthReport.checks.find((c) => c.id === 'web_spa')?.status, HEALTH_STATUSES.DEGRADED);
});

await test('4. adminAlerts deduplicates alerts, redacts PII, and maps admin sections accurately', () => {
  const deduped = dedupeOperationalAlerts([
    { dedupKey: 'k1', kind: 'review_pending', severity: 'info', title: 'Review from test@example.com', createdAt: '2026-12-25T01:00:00Z' },
    { dedupKey: 'k1', kind: 'review_pending', severity: 'warning', title: 'Escalated review 9876543210', createdAt: '2026-12-25T02:00:00Z' },
  ]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].severity, 'warning');
  assert.ok(!deduped[0].title.includes('9876543210'));

  const emptyAlerts = deriveOperationalAlerts({});
  assert.equal(emptyAlerts.length, 0);

  const liveAlerts = deriveOperationalAlerts({
    summary: { enquiries: { pending: 3 }, cancellations: { requested: 1 }, refunds: { open_count: 1 } },
    pendingReviewsCount: 2,
    recentGroupPhotos: [{ id: 'g1', publication_status: 'private', moderation_status: 'pending' }],
    openIncidentsCount: 1,
    healthChecks: [{ id: 'supabase_db', label: 'Database', status: 'unavailable', critical: true, detail: 'Timeout' }],
  });
  assert.ok(liveAlerts.length >= 6);
  assert.equal(getAlertRouteSection('review_pending'), 'reviews');
  assert.equal(getAlertRouteSection('group_photo_new'), 'group_pictures');
  assert.equal(getAlertRouteSection('payment_failure'), 'collections');
  assert.equal(getAlertRouteSection('system_failure'), 'cloud');
  assert.equal(getAlertRouteSection('security_incident'), 'security');
});

await test('5. health_probe.mjs CLI returns honest exit codes (0/1/2) and JSON output', async () => {
  const runProbe = (cliArgs) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['scripts/health_probe.mjs', ...cliArgs], { cwd: root });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
  });
  const srv = http.createServer((req, res) => {
    if (req.url === '/health.json') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', kind: 'static-spa-liveness' }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><html><body>ok</body></html>');
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  try {
    const base = `http://127.0.0.1:${port}`;
    const normal = await runProbe(['--base', base, '--json']);
    assert.equal(normal.status, 0, normal.stderr || normal.stdout);
    const parsed = JSON.parse(normal.stdout);
    assert.equal(parsed.overall, 'not_verified'); // backend unset -> never fake operational!
    assert.ok(parsed.counts.not_verified >= 4);

    const strict = await runProbe(['--base', base, '--strict', '--json']);
    assert.equal(strict.status, 2, strict.stderr || strict.stdout); // strict flags unverified backend probes
  } finally {
    srv.close();
  }
});

await test('6. Business continuity logging & bookingService/ReviewPage invariants', () => {
  const corr = makeCorrelationId('rev');
  const sanitized = sanitizeUserErrorMessage('postgresql syntax error at line 1', 'Upload failed.', corr);
  assert.ok(!/postgresql|syntax error/i.test(sanitized));
  assert.ok(sanitized.includes(corr));
  assert.ok(!redactText('Bearer eyJhbGciOiJIUzI1NiJ9.abcdefghijkl.mnopqrst').includes('eyJhbGci'));

  const bs = fs.readFileSync(path.join(root, 'src/lib/bookingService.js'), 'utf8');
  assert.ok(!bs.includes('console.warn('), 'bookingService must use structured redacted logWarn');
  assert.ok(bs.includes('if (!data?.ok)'), 'bookingService must fail closed unless backend confirms ok');

  const dash = fs.readFileSync(path.join(root, 'src/admin/Dashboard.jsx'), 'utf8');
  assert.ok(dash.includes('runClientSystemHealthChecks'));
  assert.ok(dash.includes('deriveOperationalAlerts'));
  assert.ok(dash.includes('admin_system_health_snapshot'));
  assert.ok(dash.includes('admin_list_staff_notifications'));
  assert.ok(dash.includes('Recent Group Photos'));
  assert.ok(dash.includes('data-testid="admin-sidebar-nav"'));
  assert.ok(dash.includes('data-testid="admin-main"'));
});

await test('7. Step 116 SQL migration, verification & rollback invariants', () => {
  const mig = fs.readFileSync(path.join(root, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/116_OPERATIONAL_ALERTS_AND_HEALTH.sql'), 'utf8');
  const ver = fs.readFileSync(path.join(root, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/116V_OPERATIONAL_ALERTS_AND_HEALTH_VERIFICATION.sql'), 'utf8');
  const rb = fs.readFileSync(path.join(root, 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/116R_OPERATIONAL_ALERTS_AND_HEALTH_ROLLBACK.sql'), 'utf8');

  assert.ok(mig.includes('attendance_audit') && mig.includes('rotation_schedule_imports'), '116 needs 7-marker Prod abort gate');
  assert.ok(!/create table if not exists public\.(admin_alerts|operational_alerts|notifications)\b/i.test(mig), '116 must reuse staff_notifications');
  assert.ok(mig.includes('staff_notifications_dedup_uidx'));
  assert.ok(mig.includes('set search_path = pg_catalog, pg_temp'));
  assert.ok(mig.includes('revoke all on function public.admin_system_health_snapshot() from public, anon'));
  assert.ok(mig.includes("publication_status = 'published'"), '116 must use real column publication_status');
  assert.ok(!mig.includes('is_published'), '116 must not reference nonexistent is_published column');
  assert.ok(ver.includes('01_dedup_key_column') && ver.includes('04_health_snapshot_rpc_acl'));
  assert.ok(rb.includes('drop function if exists public.admin_system_health_snapshot()'));
  assert.ok(rb.includes('attendance_audit'));
});

console.log(`\nPHASE 14 TESTS: ${passed} passed, 0 failed`);
