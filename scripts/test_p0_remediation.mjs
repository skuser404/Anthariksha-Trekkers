import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadEnv } from 'vite';
import { validateViteEnvironment, PRODUCTION_SUPABASE_REF } from './envGuard.mjs';
import { authorizeEdgeAdminAction, decodeJwtPayload } from '../supabase/functions/admin-secure-ops/authz.ts';
import { evaluateAdminAccess, evaluateMfaStep } from '../src/admin/adminAccess.js';
import { detectImageFormat, safeImageUrl, imageUrlError, buildSafeObjectPath } from '../src/lib/imageValidation.js';
import {
  handleAdminSecureOpsRequest,
  validateTrustedSmtpConfig,
  ANTHARIKSHA_BACKUP_TABLES
} from '../supabase/functions/admin-secure-ops/handler.ts';
import { TAMIL_NADU_CATEGORIES, TAMIL_NADU_DESTINATIONS } from '../src/data/tamilNaduDestinations.js';
import { TAMIL_NADU_IMAGES } from '../src/data/tamilNaduImages.js';
import { TAMIL_NADU_ITINERARIES, buildOrderedGoogleMapsRouteUrl } from '../src/data/tamilNaduItineraries.js';
import { KERALA_DESTINATIONS } from '../src/data/keralaDestinations.js';
import { KERALA_IMAGES } from '../src/data/keralaImages.js';
import { KERALA_ITINERARIES } from '../src/data/keralaItineraries.js';
import { MAHARASHTRA_DESTINATIONS } from '../src/data/maharashtraDestinations.js';
import { MAHARASHTRA_IMAGES } from '../src/data/maharashtraImages.js';
import { MAHARASHTRA_ITINERARIES } from '../src/data/maharashtraItineraries.js';
import { ANDHRA_PRADESH_DESTINATIONS } from '../src/data/andhraPradeshDestinations.js';
import { ANDHRA_PRADESH_IMAGES } from '../src/data/andhraPradeshImages.js';
import { ANDHRA_PRADESH_ITINERARIES } from '../src/data/andhraPradeshItineraries.js';

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n`, err);
    process.exitCode = 1;
  }
}

const VALID_SESS_UUID = '11111111-1111-4111-8111-111111111111';
const OTHER_SESS_UUID = '22222222-2222-4222-8222-222222222222';
const AUTH_SESSION_UUID = '33333333-3333-4333-8333-333333333333';
const OTHER_AUTH_SESSION_UUID = '44444444-4444-4444-8444-444444444444';

// Unsigned test JWT: the mocked auth.getUser(token) stands in for verification.
function fakeJwt(claims) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(claims)}.sig`;
}
const VALID_JWT = fakeJwt({ sub: 'u-admin', aal: 'aal2', session_id: AUTH_SESSION_UUID });
const VALID_PRIV_SESSION = {
  id: VALID_SESS_UUID,
  user_id: 'u-admin',
  aal_level: 'aal2',
  expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
  revoked_at: null,
  auth_session_id: AUTH_SESSION_UUID
};

// Mock Supabase client harness driving the real Edge handler `handleAdminSecureOpsRequest`
function createMockClients({
  actorId = 'u-admin',
  userErr = null,
  profile = { role: 'admin', account_status: 'active' },
  profileErr = null,
  assignment = { role_key: 'super_admin', is_active: true, require_mfa: true },
  assignmentErr = null,
  privSession = VALID_PRIV_SESSION,
  privSessionErr = null,
  aal = 'aal2',
  factors = [{ id: 'f1', status: 'verified' }],
  smtpRow = {
    id: 1,
    provider_type: 'custom_smtp',
    smtp_host: 'smtp.resend.com',
    smtp_port: 587,
    encryption: 'starttls',
    sender_name: 'Anthariksha Trekkers',
    sender_email: 'noreply@anthariksha.test',
    smtp_username: 'resend'
  },
  suppressed = null,
  pref = null,
  failTable = null,
  oversizedTable = null,
  backupInsertErr = null,
  auditInsertErr = null,
  logInsertErr = null,
  sessionValid = true
} = {}) {
  const insertedLogs = [];
  const insertedBackups = [];
  const insertedAudits = [];

  const createClient = (_url, _key, opts) => {
    if (opts?.global?.headers?.Authorization) {
      return {
        rpc: async (name) => (name === 'admin_session_valid'
          ? { data: sessionValid, error: null }
          : { data: null, error: { code: 'PGRST202', message: 'not mocked' } }),
        auth: {
          getUser: async () => (userErr || !actorId ? { data: { user: null }, error: userErr || new Error('bad') } : { data: { user: { id: actorId, factors } }, error: null }),
          mfa: {
            getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: aal } }),
            listFactors: async () => ({ data: { totp: factors } })
          }
        }
      };
    }
    return {
      from: (table) => {
        const state = { eqs: {}, rangeStart: 0, rangeEnd: 999 };
        const q = {
          select: () => q,
          eq: (col, val) => { state.eqs[col] = val; return q; },
          range: (a, b) => {
            state.rangeStart = a;
            state.rangeEnd = b;
            if (table === failTable) return Promise.resolve({ data: null, error: new Error(`boom on ${table}`) });
            if (table === oversizedTable) {
              const size = b - a + 1;
              return Promise.resolve({ data: Array.from({ length: size }, (_, i) => ({ id: a + i })), error: null });
            }
            return Promise.resolve({ data: a === 0 ? [{ sample: table }] : [], error: null });
          },
          limit: () => Promise.resolve({ data: [{ sample: table }], error: null }),
          maybeSingle: async () => {
            if (table === 'profiles') {
              if (state.eqs.email) return { data: { id: 'u-target' }, error: null };
              return { data: profile, error: profileErr };
            }
            if (table === 'admin_role_assignments') return { data: assignment, error: assignmentErr };
            if (table === 'privileged_sessions') return { data: privSession, error: privSessionErr };
            if (table === 'email_settings') return { data: smtpRow, error: null };
            if (table === 'marketing_suppression_list') return { data: suppressed, error: null };
            if (table === 'user_marketing_preferences') return { data: pref, error: null };
            return { data: null, error: null };
          },
          update: () => ({ eq: async () => ({ error: null }) }),
          insert: async (row) => {
            if (table === 'email_delivery_logs') {
              insertedLogs.push(row);
              return { error: logInsertErr };
            }
            if (table === 'backup_records') {
              insertedBackups.push(row);
              return { error: backupInsertErr };
            }
            if (table === 'audit_log') {
              insertedAudits.push(row);
              return { error: auditInsertErr };
            }
            return { error: null };
          }
        };
        return q;
      }
    };
  };

  return { createClient, insertedLogs, insertedBackups, insertedAudits };
}

function makeDeps(mock, { smtpSecret = 'test-smtp-secret', backupKey = 'test-backup-secret-16chars', approvedHosts = '' } = {}) {
  const sentMails = [];
  return {
    sentMails,
    createClient: mock.createClient,
    getEnv: (k) =>
      ({
        SUPABASE_URL: 'https://stagingexample.supabase.co',
        SUPABASE_ANON_KEY: 'anon',
        SUPABASE_SERVICE_ROLE_KEY: 'srv-secret',
        SMTP_SECRET: smtpSecret,
        BACKUP_ENCRYPTION_KEY: backupKey,
        APPROVED_SMTP_HOSTS: approvedHosts
      })[k],
    checkRateLimit: () => true,
    sendViaResend: async (m) => { sentMails.push(m); return { providerMessageId: 'res-1' }; },
    sendViaSmtp: async (m) => { sentMails.push(m); return { providerMessageId: 'smtp-1' }; }
  };
}

function makeReq(method, bodyObj, token = `Bearer ${VALID_JWT}`) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = token;
  return new Request('https://staging.example/functions/v1/admin-secure-ops', {
    method,
    headers,
    body: bodyObj !== undefined ? JSON.stringify(bodyObj) : undefined
  });
}

// ── 1. Environment Guard Tests (P1-3) ────────────────────────────────────────
await test('Vite loadEnv precedence & fallback behavior', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'anth-vite-prec-'));
  try {
    fs.writeFileSync(path.join(dir, '.env'), 'VITE_K=base\n');
    fs.writeFileSync(path.join(dir, '.env.local'), 'VITE_K=local\n');
    fs.writeFileSync(path.join(dir, '.env.staging'), 'VITE_K=staging\n');
    fs.writeFileSync(path.join(dir, '.env.staging.local'), 'VITE_K=staging_local\n');
    assert.equal(loadEnv('staging', dir, 'VITE_').VITE_K, 'staging_local');
    fs.unlinkSync(path.join(dir, '.env.staging.local'));
    assert.equal(loadEnv('staging', dir, 'VITE_').VITE_K, 'staging');
    fs.unlinkSync(path.join(dir, '.env.staging'));
    assert.equal(loadEnv('staging', dir, 'VITE_').VITE_K, 'local');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

await test('EnvGuard rejects arbitrary HTTPS endpoints, HTTP non-local, and malformed URLs', () => {
  assert.throws(
    () => validateViteEnvironment({ mode: 'production', command: 'build', env: { VITE_SUPABASE_URL: 'https://evil.example', VITE_SUPABASE_ANON_KEY: 'k' } }),
    /unrecognized host/
  );
  assert.throws(
    () => validateViteEnvironment({ mode: 'staging', command: 'build', env: { VITE_SUPABASE_URL: 'http://staging.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' } }),
    /must use HTTPS/
  );
  assert.throws(
    () => validateViteEnvironment({ mode: 'staging', command: 'build', env: { VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_ANON_KEY: 'k' } }),
    /not a valid URL/
  );
});

await test('EnvGuard allows explicitly allowlisted custom Auth/API domain via VITE_APPROVED_CUSTOM_HOSTS', () => {
  const res = validateViteEnvironment({
    mode: 'production',
    command: 'build',
    env: {
      VITE_APP_ENV: 'production',
      VITE_SUPABASE_URL: 'https://auth.antharikshatrekkers.com',
      VITE_SUPABASE_ANON_KEY: 'pub-key',
      VITE_APPROVED_CUSTOM_HOSTS: 'auth.antharikshatrekkers.com'
    }
  });
  assert.equal(res.validated, true);
  assert.equal(res.hostname, 'auth.antharikshatrekkers.com');
});

await test('EnvGuard blocks staging->prod, prod->staging, unknown Supabase hosts, and accidental dev inheritance', () => {
  assert.throws(
    () => validateViteEnvironment({ mode: 'staging', command: 'build', env: { VITE_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'k' } }),
    /cannot target production/
  );
  assert.throws(
    () => validateViteEnvironment({ mode: 'production', command: 'build', env: { VITE_SUPABASE_URL: 'https://unknownproj123.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' } }),
    /unexpected Supabase project/
  );
  assert.throws(
    () => validateViteEnvironment({ mode: 'staging', command: 'build', env: { VITE_SUPABASE_URL: 'https://flvnsahhclwqkonvmplu.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' } }),
    /unrelated blocked project ref/
  );
  assert.throws(
    () => validateViteEnvironment({ mode: 'development', command: 'serve', env: { VITE_APP_ENV: 'production', VITE_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'k' } }),
    /VITE_APP_ENV=production cannot be used in development/
  );
  assert.throws(
    () => validateViteEnvironment({ mode: 'development', command: 'serve', env: { VITE_EXPECTED_SUPABASE_REF: 'devsandbox12', VITE_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`, VITE_SUPABASE_ANON_KEY: 'k' } }),
    /instead of expected devsandbox12/
  );
  assert.equal(validateViteEnvironment({ mode: 'development', command: 'serve', env: {} }).validated, true);
});

// ── 2. AuthZ & Handler Security Tests (P1-1, P1-2, P1-4, P2-2) ───────────────
await test('Handler rejects non-POST HTTP methods with 405 Method Not Allowed', async () => {
  const mock = createMockClients();
  const res = await handleAdminSecureOpsRequest(makeReq('GET'), makeDeps(mock));
  assert.equal(res.status, 405);
  const delRes = await handleAdminSecureOpsRequest(makeReq('DELETE'), makeDeps(mock));
  assert.equal(delRes.status, 405);
});

await test('Handler rejects unauthenticated (401), profile.role=user (403), profileError (403), and missing assignment (403)', async () => {
  let res = await handleAdminSecureOpsRequest(makeReq('POST', { action: 'health' }, null), makeDeps(createMockClients()));
  assert.equal(res.status, 401);

  res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'health' }),
    makeDeps(createMockClients({ profile: { role: 'user', account_status: 'active' } }))
  );
  assert.equal(res.status, 403);

  res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'health' }),
    makeDeps(createMockClients({ profileErr: new Error('db fail') }))
  );
  assert.equal(res.status, 403);

  res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'health' }),
    makeDeps(createMockClients({ assignment: null }))
  );
  assert.equal(res.status, 403);
});

await test('AuthZ rejects unknown role keys (403) and unsupported actions (400)', () => {
  assert.equal(
    authorizeEdgeAdminAction({
      actorId: 'u-admin',
      profile: { role: 'admin', account_status: 'active' },
      assignment: { role_key: 'invented_super_role', is_active: true, require_mfa: false },
      hasVerifiedMfa: false,
      currentAal: 'aal1',
      action: 'health'
    }).status,
    403
  );
  assert.equal(
    authorizeEdgeAdminAction({
      actorId: 'u-admin',
      profile: { role: 'admin', account_status: 'active' },
      assignment: { role_key: 'super_admin', is_active: true, require_mfa: false },
      hasVerifiedMfa: false,
      currentAal: 'aal2',
      action: 'drop_database'
    }).status,
    400
  );
});

await test('Step-up session opened in a different auth session is rejected (403)', async () => {
  const res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'test_smtp', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(createMockClients({ privSession: { ...VALID_PRIV_SESSION, auth_session_id: OTHER_AUTH_SESSION_UUID } }))
  );
  assert.equal(res.status, 403);
  assert.match((await res.json()).error, /sign-in session/);
});

await test('Step-up session that was not MFA-verified is rejected when MFA is required (403)', async () => {
  const res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'test_smtp', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(createMockClients({ privSession: { ...VALID_PRIV_SESSION, aal_level: 'aal1' } }))
  );
  assert.equal(res.status, 403);
  assert.match((await res.json()).error, /aal2/);
});

await test('decodeJwtPayload reads aal/session_id claims and rejects garbage', () => {
  const p = decodeJwtPayload(VALID_JWT);
  assert.equal(p.aal, 'aal2');
  assert.equal(p.session_id, AUTH_SESSION_UUID);
  assert.equal(decodeJwtPayload('not-a-jwt'), null);
  assert.equal(decodeJwtPayload('a.%%%.c'), null);
});

await test('Handler enforces require_mfa=true & rejects insufficient AAL (aal1 -> 403)', async () => {
  const res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'test_smtp', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(createMockClients({ assignment: { role_key: 'super_admin', is_active: true, require_mfa: true }, aal: 'aal1', factors: [] }))
  );
  assert.equal(res.status, 403);
});

await test('Handler rejects missing, malformed, mismatched-user, revoked, and expired privileged_sessions (403)', async () => {
  // Missing
  let res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'test_smtp' }),
    makeDeps(createMockClients())
  );
  assert.equal(res.status, 403);

  // Malformed UUID
  res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'test_smtp', privileged_session_id: 'not-a-uuid' }),
    makeDeps(createMockClients())
  );
  assert.equal(res.status, 403);

  // Mismatched owner
  res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'test_smtp', privileged_session_id: OTHER_SESS_UUID }),
    makeDeps(createMockClients({ privSession: { ...VALID_PRIV_SESSION, id: OTHER_SESS_UUID, user_id: 'another-admin' } }))
  );
  assert.equal(res.status, 403);

  // Revoked session
  res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'test_smtp', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(createMockClients({ privSession: { ...VALID_PRIV_SESSION, revoked_at: new Date().toISOString() } }))
  );
  assert.equal(res.status, 403);

  // Expired session
  res = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'generate_encrypted_backup_manifest', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(createMockClients({ privSession: { ...VALID_PRIV_SESSION, expires_at: new Date(Date.now() - 5000).toISOString() } }))
  );
  assert.equal(res.status, 403);
});

await test('Handler rejects content_admin, booking_admin, deactivated, and suspended admins on infra ops', async () => {
  for (const roleKey of ['content_admin', 'booking_admin', 'read_only_auditor']) {
    const res = await handleAdminSecureOpsRequest(
      makeReq('POST', { action: 'generate_encrypted_backup_manifest', privileged_session_id: VALID_SESS_UUID }),
      makeDeps(createMockClients({ assignment: { role_key: roleKey, is_active: true, require_mfa: true } }))
    );
    assert.equal(res.status, 403);
  }
  const resDeact = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'test_smtp', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(createMockClients({ assignment: { role_key: 'super_admin', is_active: false, require_mfa: true } }))
  );
  assert.equal(resDeact.status, 403);
});

await test('Handler blocks client-supplied SMTP host/port override attempts (SSRF / secret theft protection)', async () => {
  const deps = makeDeps(createMockClients());
  const res = await handleAdminSecureOpsRequest(
    makeReq('POST', {
      action: 'send_test_email',
      privileged_session_id: VALID_SESS_UUID,
      smtp_host: 'attacker.example',
      smtp_port: 2525,
      encryption: 'none',
      recipient_email: 'qa@anthariksha.test'
    }),
    deps
  );
  assert.equal(res.status, 400);
  assert.equal(deps.sentMails.length, 0);
});

await test('validateTrustedSmtpConfig blocks localhost, IP literals, metadata endpoints, private domains, and encryption=none', () => {
  const base = { provider_type: 'custom_smtp', smtp_port: 587, encryption: 'starttls', sender_email: 'a@b.com', sender_name: 'AT' };
  for (const badHost of ['localhost', '127.0.0.1', '169.254.169.254', 'metadata.google.internal', 'mail.internal', '[::1]', 'intranet']) {
    assert.equal(validateTrustedSmtpConfig({ smtpRow: { ...base, smtp_host: badHost }, smtpSecret: 'sec' }).ok, false, `must reject ${badHost}`);
  }
  assert.equal(validateTrustedSmtpConfig({ smtpRow: { ...base, smtp_host: 'smtp.resend.com', encryption: 'none' }, smtpSecret: 'sec' }).ok, false);
  assert.equal(validateTrustedSmtpConfig({ smtpRow: { ...base, smtp_host: 'smtp.resend.com' }, smtpSecret: 'sec', approvedHostsRaw: 'smtp.gmail.com' }).ok, false);
  assert.equal(validateTrustedSmtpConfig({ smtpRow: { ...base, smtp_host: 'smtp.resend.com' }, smtpSecret: 'sec', approvedHostsRaw: 'smtp.resend.com' }).ok, true);
});

await test('Handler blocks SMTP CR/LF header injection in subject and recipient_email', async () => {
  const deps = makeDeps(createMockClients());
  const resSub = await handleAdminSecureOpsRequest(
    makeReq('POST', {
      action: 'send_test_email',
      privileged_session_id: VALID_SESS_UUID,
      recipient_email: 'qa@anthariksha.test',
      subject: 'Hello\r\nBcc: evil@attacker.example'
    }),
    deps
  );
  assert.equal(resSub.status, 400);

  const resRec = await handleAdminSecureOpsRequest(
    makeReq('POST', {
      action: 'send_test_email',
      privileged_session_id: VALID_SESS_UUID,
      recipient_email: 'qa@anthariksha.test\nBcc: evil@attacker.example',
      subject: 'Normal Subject'
    }),
    deps
  );
  assert.equal(resRec.status, 400);
  assert.equal(deps.sentMails.length, 0);
});

await test('Backup aborts cleanly on table export error or pagination truncation, and verifies audit persistence', async () => {
  const mockFail = createMockClients({ failTable: 'bookings' });
  const resFail = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'generate_encrypted_backup_manifest', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(mockFail)
  );
  assert.equal(resFail.status, 502);
  const bodyFail = await resFail.json();
  assert.equal(bodyFail.ok, false);
  assert.equal(bodyFail.incomplete, true);
  assert.equal(mockFail.insertedBackups.length, 0);

  const mockTrunc = createMockClients({ oversizedTable: 'treks' });
  const resTrunc = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'generate_encrypted_backup_manifest', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(mockTrunc)
  );
  assert.equal(resTrunc.status, 500);
  assert.equal((await resTrunc.json()).incomplete, true);

  const mockAuditFail = createMockClients({ auditInsertErr: new Error('audit write denied') });
  const resAudit = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'generate_encrypted_backup_manifest', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(mockAuditFail)
  );
  assert.equal(resAudit.status, 500);

  const mockOk = createMockClients();
  const resOk = await handleAdminSecureOpsRequest(
    makeReq('POST', { action: 'generate_encrypted_backup_manifest', privileged_session_id: VALID_SESS_UUID }),
    makeDeps(mockOk)
  );
  assert.equal(resOk.status, 200);
  const okJson = await resOk.json();
  assert.equal(okJson.ok, true);
  assert.equal(okJson.restorable_verified, false);
  assert.equal(Object.keys(okJson.rowCounts).length, ANTHARIKSHA_BACKUP_TABLES.length);
  assert.equal(mockOk.insertedBackups.length, 1);
  assert.equal(mockOk.insertedAudits.length, 1);
});

await test('Stage 6 SQL removes super_admin fallback, keeps bootstrap seed, splits DELETE/SELECT policies, and restricts site_themes writes', () => {
  const s6 = fs.readFileSync('supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql', 'utf8');
  assert.equal(/coalesce\(ara\.role_key,\s*'super_admin'\)/i.test(s6), false, 'super_admin fallback must be removed');
  assert.equal(/Bootstrap initial administrator from profiles\.role = admin/i.test(s6), true, 'initial admin bootstrap required');
  assert.equal(/join public\.admin_role_assignments ara on ara\.user_id = p\.id/i.test(s6), true, 'must inner join assignment');
  assert.equal(/site_themes_super_write[\s\S]*using\s*\(public\.has_admin_role\(array\['super_admin'\]\)\)/i.test(s6), true, 'content_admin must not direct-write site_themes');
  assert.equal(/content_admin cannot approve dual-approval/i.test(s6), true);
  const forAllPolicies = s6
    .split(';')
    .filter((stmt) => /create\s+policy[\s\S]*\bfor\s+all\b/i.test(stmt));
  for (const pol of forAllPolicies) {
    assert.equal(/read_only_auditor/i.test(pol), false, `read_only_auditor must never appear inside FOR ALL policy:\n${pol}`);
  }
  for (const tbl of [
    'marketing_suppression_list',
    'guardian_consents',
    'privacy_requests',
    'destinations',
    'trek_images',
    'trek_itinerary_days',
    'faqs',
    'homepage_sections',
    'promotional_banners'
  ]) {
    assert.equal(new RegExp(`create\\s+policy\\s+\\w+_select\\s+on\\s+public\\.${tbl}`, 'i').test(s6), true, `Missing split select policy for ${tbl}`);
    assert.equal(new RegExp(`create\\s+policy\\s+\\w+_write\\s+on\\s+public\\.${tbl}`, 'i').test(s6), true, `Missing split write policy for ${tbl}`);
  }
});

await test('PrivacyComplianceView routes mutations through platformClient with canMutate guard and AdminRouter checks suspended/deactivated state', () => {
  const privacyView = fs.readFileSync('src/admin/editors/PrivacyComplianceView.jsx', 'utf8');
  assert.equal(/from '\.\.\/\.\.\/lib\/supabase\.js'/.test(privacyView), false, 'PrivacyComplianceView must not import raw supabase');
  assert.equal(/platformClient\.repository\.update/.test(privacyView), true);
  assert.equal(/canMutate\(\)/.test(privacyView), true);

  const router = fs.readFileSync('src/admin/AdminRouter.jsx', 'utf8');
  assert.equal(/admin_role_assignments/.test(router), true, 'AdminRouter must read admin_role_assignments');
  assert.equal(/MFA_REQUIRED\s*=\s*false/.test(router), false, 'MFA must not be globally disabled');

  // Behavioural checks (allowlist semantics are stricter than the old denylist regexes).
  const admin = { role: 'admin', account_status: 'active' };
  const active = { role_key: 'content_admin', is_active: true, require_mfa: true };
  assert.equal(evaluateAdminAccess({ profile: admin, assignment: active }).ok, true);
  assert.equal(evaluateAdminAccess({ profile: { ...admin, account_status: 'suspended' }, assignment: active }).ok, false);
  assert.equal(evaluateAdminAccess({ profile: admin, assignment: { ...active, is_active: false } }).ok, false);
  assert.equal(evaluateAdminAccess({ profile: admin, assignment: { ...active, is_active: null } }).ok, false);
  assert.equal(evaluateAdminAccess({ profile: admin, assignment: null }).ok, false, 'profiles.role alone must not grant access');
  assert.equal(evaluateAdminAccess({ profile: admin, assignment: { ...active, role_key: 'root' } }).ok, false);
  assert.equal(evaluateAdminAccess({ profile: { ...admin, role: 'user' }, assignment: active }).ok, false);
  assert.equal(evaluateAdminAccess({ profile: admin, assignmentError: { code: '42P01' } }).ok, false, 'missing RBAC table fails closed');
});

await test('Admin MFA step: require_mfa enforces enrollment then AAL2; an enrolled factor always requires AAL2', () => {
  const factor = { id: 'f1', status: 'verified' };
  assert.equal(evaluateMfaStep({ assignment: { require_mfa: true }, verifiedFactor: null, aal: { currentLevel: 'aal1' } }), 'enroll');
  assert.equal(evaluateMfaStep({ assignment: { require_mfa: true }, verifiedFactor: factor, aal: { currentLevel: 'aal1' } }), 'challenge');
  assert.equal(evaluateMfaStep({ assignment: { require_mfa: true }, verifiedFactor: factor, aal: { currentLevel: 'aal2' } }), 'none');
  assert.equal(evaluateMfaStep({ assignment: { require_mfa: false }, verifiedFactor: factor, aal: { currentLevel: 'aal1' } }), 'challenge');
  assert.equal(evaluateMfaStep({ assignment: { require_mfa: false }, verifiedFactor: null, aal: { currentLevel: 'aal1' } }), 'none');
  assert.equal(evaluateMfaStep({ assignment: {}, verifiedFactor: null, aal: null }), 'enroll', 'require_mfa defaults to true');
});

await test('Public static assets contain no obsolete diag.html or hardcoded Supabase endpoints/keys', () => {
  assert.equal(fs.existsSync('public/diag.html'), false, 'public/diag.html must be removed from public build assets');
  const htmlFiles = fs.readdirSync('public').filter((f) => /\.html?$/i.test(f));
  for (const f of htmlFiles) {
    const content = fs.readFileSync(path.join('public', f), 'utf8');
    assert.equal(/supabase\.co|sb_publishable_|service_role/i.test(content), false, `Static public/${f} must not hardcode Supabase credentials`);
  }
});

await test('E4 SQL remediation checks: Stage 3 & Stage 6 security, MFA, ownership, and split RBAC policies', () => {
  const s3 = fs.readFileSync('supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql', 'utf8');
  assert.equal(/coalesce\(account_status,\s*'active'\)\s*=\s*'active'/i.test(s3), true, 'Stage 3 is_admin() must reject suspended accounts');
  assert.equal(/v_existing\.user_id\s+is\s+distinct\s+from\s+v_user_id/i.test(s3), true, 'submit_booking_with_coupon must isolate client_request_id replays per caller');

  const s6 = fs.readFileSync('supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql', 'utf8');
  assert.equal(/ara\.role_key\s*<>\s*'read_only_auditor'/i.test(s6), true, 'Stage 6 is_admin() must exclude read_only_auditor');
  assert.equal(/v_req\.status\s+not\s+in\s*\('pending_approval',\s*'approved',\s*'scheduled'\)/i.test(s6), true, 'approve_publish_request must reject terminal states');
  assert.equal(/only super_admin may restore site_theme/i.test(s6), true, 'restore_content_revision must lock site_theme restores to super_admin');
  assert.equal(/coalesce\(v_require_mfa,\s*true\)\s+or\s+v_has_verified_mfa/i.test(s6), true, 'open_privileged_session must enforce require_mfa');
  assert.equal(/p_payload\s+\?\s+'offer_price'\s+then\s+v_offer/i.test(s6), true, 'fn_apply_revision_payload must support clearing offer_price to NULL');
  assert.equal(/bookings_admin_select[\s\S]*bookings_admin_write[\s\S]*Admin images write/i.test(s6), true, 'Stage 6 must harden Stage 1-3 tables and storage.objects policies');
});

await test('E8 Admin modules enforce fail-closed exports, TLS-only SMTP UI, destructive confirmations, and role status visibility', () => {
  const smtp = fs.readFileSync('src/admin/modules/EmailSmtpView.jsx', 'utf8');
  assert.equal(/value:\s*'none'/.test(smtp), false, 'Plaintext encryption=none must not be selectable in EmailSmtpView');
  assert.equal(/canMutate\(\)/.test(smtp), true);

  const cloud = fs.readFileSync('src/admin/modules/CloudAndBackupView.jsx', 'utf8');
  assert.equal(/if\s*\(res\.error\)\s*\{[\s\S]*throw\s+new\s+Error/.test(cloud), true, 'Backup export must abort on table read error');
  assert.equal(/restorable_verified\s*=\s*false/i.test(cloud), true, 'CloudAndBackupView must disclose unverified restore state');

  const cms = fs.readFileSync('src/admin/modules/EnterpriseCmsViews.jsx', 'utf8');
  assert.equal(/window\.confirm\(/.test(cms), true, 'MediaLibraryView delete must require confirmation');

  const sec = fs.readFileSync('src/admin/modules/SecurityOperationsView.jsx', 'utf8');
  assert.equal(/window\.confirm\(/.test(sec), true, 'Emergency session revocation must require confirmation');
  assert.equal(/is_active\s*\?\s*'Active'\s*:\s*'Deactivated'/.test(sec), true);
});

await test('SETUP_ALL.sql defines public.profiles before LANGUAGE sql function public.is_admin()', () => {
  const setupSql = fs.readFileSync('supabase/SETUP_ALL.sql', 'utf8');
  const profilesIdx = setupSql.search(/create\s+table\s+if\s+not\s+exists\s+public\.profiles\s*\(/i);
  const isAdminIdx = setupSql.search(/create\s+or\s+replace\s+function\s+public\.is_admin\s*\(/i);
  const adminPolicyIdx = setupSql.search(/create\s+policy\s+profiles_admin_read\s+on\s+public\.profiles/i);
  assert.equal(profilesIdx >= 0 && isAdminIdx >= 0 && adminPolicyIdx >= 0, true);
  assert.equal(profilesIdx < isAdminIdx, true, 'public.profiles must be created before LANGUAGE sql is_admin()');
  assert.equal(isAdminIdx < adminPolicyIdx, true, 'public.is_admin() must be created before profiles_admin_read policy');
  assert.equal(/to_regclass\('public\.admin_role_assignments'\)\s+is\s+null/i.test(setupSql), true, 'SETUP_ALL.sql must guard Stage 1 admin policies/is_admin against Stage 6 RBAC');
  assert.equal(/column_name\s*=\s*'auth_provider'/i.test(setupSql), true, 'SETUP_ALL.sql must guard handle_new_user() against Stage 3 regression');
  assert.equal(/submit_booking_with_coupon/i.test(setupSql), true, 'SETUP_ALL.sql must guard bookings_anon_insert against Stage 3+ regression');

  const upgradeSql = fs.readFileSync('supabase/UPGRADE_PLATFORM.sql', 'utf8');
  assert.equal(/to_regclass\('public\.admin_role_assignments'\)\s+is\s+null/i.test(upgradeSql), true, 'UPGRADE_PLATFORM.sql must guard legacy admin policies against Stage 6 RBAC');
});

await test('Image validation: magic-byte detection, markup rejection, safe URLs and generated object paths', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]);
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  const riffWav = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45]);
  assert.equal(detectImageFormat(jpeg), 'jpeg');
  assert.equal(detectImageFormat(png), 'png');
  assert.equal(detectImageFormat(webp), 'webp');
  assert.equal(detectImageFormat(svg), null, 'SVG must never be detected as an image format');
  assert.equal(detectImageFormat(riffWav), null, 'RIFF/WAVE must not pass as WebP');

  assert.equal(safeImageUrl('javascript:alert(1)'), null);
  assert.equal(safeImageUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(safeImageUrl('//evil.example/x.png'), null);
  assert.equal(safeImageUrl('http://insecure.example/x.png'), null);
  assert.equal(safeImageUrl('/images/ridge-peak.jpg'), '/images/ridge-peak.jpg');
  assert.equal(safeImageUrl('https://cdn.example/x.webp'), 'https://cdn.example/x.webp');
  assert.equal(safeImageUrl('blob:https://site.example/uuid'), null, 'blob: only when explicitly allowed');
  assert.equal(safeImageUrl('blob:https://site.example/uuid', { allowBlob: true }), 'blob:https://site.example/uuid');
  assert.equal(imageUrlError('1AbCdEfGhIjKlMnOpQrStUvWxYz_0123'), null, 'raw Drive ids stay valid');

  const flat = buildSafeObjectPath('', 'jpg');
  assert.match(flat, /^\d{4}-\d{2}-[0-9a-f-]{36}\.jpg$/);
  const nested = buildSafeObjectPath('Themes/../../etc', 'webp');
  assert.equal(nested.includes('..'), false, 'path traversal segments must be stripped');
  assert.match(nested, /^themes\/etc\/\d{4}\/[0-9a-f-]{36}\.webp$/);
  assert.throws(() => buildSafeObjectPath('x', 'svg'));
});

await test('Steps 11–13 SQL: staging-only, transactional, pinned search_path, consent gates, audit lockdown', () => {
  const dir = 'ANTHARIKSHA_STAGING_SQL';
  const s11 = fs.readFileSync(path.join(dir, '11_ADMIN_AUTH_AUDIT_HARDENING_MIGRATION.sql'), 'utf8');
  const s12 = fs.readFileSync(path.join(dir, '12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql'), 'utf8');
  const s13 = fs.readFileSync(path.join(dir, '13_GROUP_PICTURES_STORAGE_MIGRATION.sql'), 'utf8');
  const s14 = fs.readFileSync(path.join(dir, '14_STEPS_11_13_VERIFICATION.sql'), 'utf8');

  for (const [name, sql] of [['11', s11], ['12', s12], ['13', s13]]) {
    assert.match(sql, /^begin;$/m, `step ${name} must run in a transaction`);
    assert.match(sql, /^commit;$/m, `step ${name} must commit explicitly`);
    const fnCount = (sql.match(/create or replace function/gi) || []).length;
    const pinned = (sql.match(/set search_path = pg_catalog, pg_temp/gi) || []).length;
    assert.equal(pinned >= fnCount, true, `step ${name}: every function must pin search_path`);
    assert.equal(/ROLLBACK/.test(sql), true, `step ${name} must document rollback`);
  }
  for (const sql of [s11, s12, s13, s14]) {
    // Production ref may appear only in the "NEVER RUN ON" header line.
    const prodMentions = sql.split('\n').filter((l) => l.includes(PRODUCTION_SUPABASE_REF));
    assert.equal(prodMentions.every((l) => /NEVER RUN ON/.test(l)), true, 'production ref only allowed in the warning header');
    assert.equal(/sb_secret|service_role_key|eyJhbGci/i.test(sql), false, 'no secrets in SQL');
  }
  assert.match(s14, /CLASSIFICATION : READ_ONLY/);
  assert.equal(/\b(insert|update|delete|alter|create|drop|grant|revoke)\s/i.test(s14.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''")), false, 'step 14 must be read-only');

  assert.match(s11, /drop policy if exists audit_admin_insert on public\.audit_log/);
  assert.match(s11, /revoke insert, update, delete, truncate on table public\.audit_log from public, anon, authenticated/);
  assert.match(s11, /auth_session_id/);
  assert.match(s12, /using \(is_published = true and moderation_status = 'approved' and permission_granted = true\)/);
  assert.match(s12, /b\.status = 'confirmed'[\s\S]*b\.trek_date < current_date/);
  assert.match(s12, /testimonials_booking_uidx/);
  assert.match(s13, /'group-pictures', 'group-pictures', false/);
  assert.match(s13, /trek_group_pictures_publish_gate_chk/);
});

await test('Tamil Nadu tourism dataset: 36 destinations across 26 districts, all 10 categories, copyright-safe images & zero fabricated pricing', async () => {
  assert.equal(TAMIL_NADU_DESTINATIONS.length, 36);
  const districts = new Set(TAMIL_NADU_DESTINATIONS.map((d) => d.district));
  assert.equal(districts.size >= 25, true, `expected >= 25 districts, got ${districts.size}`);

  for (const cat of TAMIL_NADU_CATEGORIES) {
    const count = TAMIL_NADU_DESTINATIONS.filter((d) => d.categories.includes(cat.key)).length;
    assert.equal(count >= 1, true, `category ${cat.key} must have at least 1 Tamil Nadu destination`);
  }

  for (const d of TAMIL_NADU_DESTINATIONS) {
    assert.equal(d.state_code, 'TN');
    assert.equal(d.pricing_status, 'coming_soon');
    assert.equal(d.booking_enabled, false);
    assert.equal((d.sources || []).length >= 1, true, `${d.slug} must list verified official source`);
    const imgs = TAMIL_NADU_IMAGES[d.id] || [];
    for (const img of imgs) {
      assert.equal(img.image_url.startsWith('https://'), true);
      assert.equal(img.is_verified_copyright_safe, true);
      assert.match(img.licence_name, /^(CC0|Public domain|CC BY(-SA)?\s)/i);
      assert.equal(Boolean(img.photographer && img.licence_url && img.source_page_url && img.attribution_text), true);
    }
  }

  // Point Calimere intentionally has [] placeholder rather than unrelated post-office imagery
  assert.deepEqual(TAMIL_NADU_IMAGES['tn-dst-point-calimere'], []);

  // Verify the 25 base local trek entries in trekCatalog.js remain untouched (28 in live DB)
  const treksMod = await import('../src/data/trekCatalog.js');
  assert.equal(treksMod.TREKS.length, 25, 'Existing 25 base trekCatalog entries must remain untouched');
});

await test('Tamil Nadu itineraries: ordered stops, valid Google Maps progression, coming_soon pricing', () => {
  assert.equal(TAMIL_NADU_ITINERARIES.length, 10);
  for (const itn of TAMIL_NADU_ITINERARIES) {
    assert.equal(itn.pricing_status, 'coming_soon');
    assert.equal(itn.booking_enabled, false);
    assert.equal((itn.days || []).length, itn.duration_days);
    assert.match(itn.route_maps_url, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&/);
  }
  const sampleUrl = buildOrderedGoogleMapsRouteUrl([
    { map_query: 'Chennai Airport' },
    { map_query: 'Shore Temple Mahabalipuram' },
    { map_query: 'Kailasanathar Temple Kanchipuram' }
  ]);
  const parsed = new URL(sampleUrl);
  assert.equal(parsed.searchParams.get('origin'), 'Chennai Airport');
  assert.equal(parsed.searchParams.get('waypoints'), 'Shore Temple Mahabalipuram');
  assert.equal(parsed.searchParams.get('destination'), 'Kailasanathar Temple Kanchipuram');
});

await test('Steps 23-25 SQL: transactional, search_path pinned, read-only check, 28 treks guard & TN seed parity', () => {
  const dir = 'ANTHARIKSHA_STAGING_SQL';
  const s23 = fs.readFileSync(path.join(dir, '23_TAMIL_NADU_TOURISM_MIGRATION.sql'), 'utf8');
  const s24 = fs.readFileSync(path.join(dir, '24_TAMIL_NADU_VERIFICATION.sql'), 'utf8');
  const s25 = fs.readFileSync(path.join(dir, '25_TAMIL_NADU_SEED_DATA.sql'), 'utf8');

  for (const sql of [s23, s25]) {
    assert.match(sql, /^begin;$/m);
    assert.match(sql, /^commit;$/m);
  }
  const fnCount = (s23.match(/create or replace function/gi) || []).length;
  const pinned = (s23.match(/set search_path = pg_catalog, pg_temp/gi) || []).length;
  assert.equal(pinned >= fnCount, true, 'every Step 23 function must pin search_path');
  assert.match(s23, /admin_mfa_satisfied\(\)/);
  assert.match(s23, /treks/i);
  assert.match(s24, /CLASSIFICATION : READ_ONLY/);
  assert.equal(/\b(insert|update|delete|alter|create|drop|grant|revoke)\s/i.test(s24.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''")), false);
  for (const sql of [s23, s24, s25]) {
    const prodLines = sql.split('\n').filter((l) => l.includes(PRODUCTION_SUPABASE_REF));
    assert.equal(prodLines.every((l) => /NEVER RUN ON/.test(l)), true);
    assert.equal(/sb_secret|service_role_key|eyJhbGci/i.test(sql), false);
  }
});

await test('Kerala tourism dataset & itineraries: 28 destinations across 12 districts, 10 categories, verified Wikimedia licences & Steps 26-27 SQL safety', () => {
  assert.equal(KERALA_DESTINATIONS.length, 28);
  const klDistricts = new Set(KERALA_DESTINATIONS.map((d) => d.district));
  assert.equal(klDistricts.size >= 12, true, `expected >= 12 Kerala districts, got ${klDistricts.size}`);

  for (const cat of TAMIL_NADU_CATEGORIES) {
    const count = KERALA_DESTINATIONS.filter((d) => d.categories.includes(cat.key)).length;
    assert.equal(count >= 1, true, `category ${cat.key} must have at least 1 Kerala destination`);
  }

  for (const d of KERALA_DESTINATIONS) {
    assert.equal(d.state_code, 'KL');
    assert.equal(d.pricing_status, 'coming_soon');
    assert.equal(d.booking_enabled, false);
    assert.equal((d.sources || []).length >= 1, true, `${d.slug} must list official source`);
    const imgs = KERALA_IMAGES[d.id] || [];
    assert.equal(imgs.length >= 1, true, `${d.id} expected verified Wikimedia photos`);
    for (const img of imgs) {
      assert.equal(img.image_url.startsWith('https://'), true);
      assert.equal(img.is_verified_copyright_safe, true);
      assert.match(img.licence_name, /^(CC0|Public domain|CC BY(-SA)?\s)/i);
      assert.equal(Boolean(img.photographer && img.licence_url && img.source_page_url && img.attribution_text), true);
    }
  }

  assert.equal(KERALA_ITINERARIES.length, 6);
  for (const itn of KERALA_ITINERARIES) {
    assert.equal(itn.pricing_status, 'coming_soon');
    assert.equal(itn.booking_enabled, false);
    assert.equal((itn.days || []).length, itn.duration_days);
    assert.match(itn.route_maps_url, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&/);
  }

  const dir = 'ANTHARIKSHA_STAGING_SQL';
  const s26 = fs.readFileSync(path.join(dir, '26_KERALA_SEED_DATA.sql'), 'utf8');
  const s27 = fs.readFileSync(path.join(dir, '27_KERALA_VERIFICATION.sql'), 'utf8');
  assert.match(s26, /^begin;$/m);
  assert.match(s26, /^commit;$/m);
  assert.match(s26, /STEP26_KERALA_SEED_COMMITTED/);
  assert.match(s27, /CLASSIFICATION : READ_ONLY/);
  assert.equal(/\b(insert|update|delete|alter|create|drop|grant|revoke)\s/i.test(s27.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''")), false);
  for (const sql of [s26, s27]) {
    const prodLines = sql.split('\n').filter((l) => l.includes(PRODUCTION_SUPABASE_REF));
    assert.equal(prodLines.every((l) => /NEVER RUN ON/.test(l)), true);
    assert.equal(/sb_secret|service_role_key|eyJhbGci/i.test(sql), false);
  }
});

await test('Maharashtra tourism dataset & itineraries: 30 destinations across 15 districts, 10 categories, verified Wikimedia licences & Steps 28-29 SQL safety', () => {
  assert.equal(MAHARASHTRA_DESTINATIONS.length, 30);
  const mhDistricts = new Set(MAHARASHTRA_DESTINATIONS.map((d) => d.district));
  assert.equal(mhDistricts.size >= 15, true, `expected >= 15 Maharashtra districts, got ${mhDistricts.size}`);

  for (const cat of TAMIL_NADU_CATEGORIES) {
    const count = MAHARASHTRA_DESTINATIONS.filter((d) => d.categories.includes(cat.key)).length;
    assert.equal(count >= 1, true, `category ${cat.key} must have at least 1 Maharashtra destination`);
  }

  for (const d of MAHARASHTRA_DESTINATIONS) {
    assert.equal(d.state_code, 'MH');
    assert.equal(d.pricing_status, 'coming_soon');
    assert.equal(d.booking_enabled, false);
    assert.equal((d.sources || []).length >= 1, true, `${d.slug} must list official source`);
    const imgs = MAHARASHTRA_IMAGES[d.id] || [];
    assert.equal(imgs.length >= 1, true, `${d.id} expected verified Wikimedia photos`);
    for (const img of imgs) {
      assert.equal(img.image_url.startsWith('https://'), true);
      assert.equal(img.is_verified_copyright_safe, true);
      assert.match(img.licence_name, /^(CC0|Public domain|CC BY(-SA)?\s)/i);
      assert.equal(Boolean(img.photographer && img.licence_url && img.source_page_url && img.attribution_text), true);
    }
  }

  const destSlugs = new Set(MAHARASHTRA_DESTINATIONS.map((d) => d.slug));
  assert.equal(MAHARASHTRA_ITINERARIES.length, 7);
  for (const itn of MAHARASHTRA_ITINERARIES) {
    assert.equal(itn.pricing_status, 'coming_soon');
    assert.equal(itn.booking_enabled, false);
    assert.equal((itn.days || []).length, itn.duration_days);
    assert.match(itn.route_maps_url, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&/);
    for (const day of itn.days) {
      for (const stop of day.stops) {
        assert.equal(destSlugs.has(stop.destination_slug), true, `missing MH destination slug ${stop.destination_slug}`);
      }
    }
  }

  const dir = 'ANTHARIKSHA_STAGING_SQL';
  const s28 = fs.readFileSync(path.join(dir, '28_MAHARASHTRA_SEED_DATA.sql'), 'utf8');
  const s29 = fs.readFileSync(path.join(dir, '29_MAHARASHTRA_VERIFICATION.sql'), 'utf8');
  assert.match(s28, /^begin;$/m);
  assert.match(s28, /^commit;$/m);
  assert.match(s28, /STEP28_MAHARASHTRA_SEED_COMMITTED/);
  assert.match(s29, /CLASSIFICATION : READ_ONLY/);
  assert.equal(/\b(insert|update|delete|alter|create|drop|grant|revoke)\s/i.test(s29.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''")), false);
  for (const sql of [s28, s29]) {
    const prodLines = sql.split('\n').filter((l) => l.includes(PRODUCTION_SUPABASE_REF));
    assert.equal(prodLines.every((l) => /NEVER RUN ON/.test(l)), true);
    assert.equal(/sb_secret|service_role_key|eyJhbGci/i.test(sql), false);
  }
});

await test('Andhra Pradesh tourism dataset & itineraries: 30 destinations across 14 districts, 10 categories, verified Wikimedia licences & Steps 30-31 SQL safety', () => {
  assert.equal(ANDHRA_PRADESH_DESTINATIONS.length, 30);
  const apDistricts = new Set(ANDHRA_PRADESH_DESTINATIONS.map((d) => d.district));
  assert.equal(apDistricts.size >= 14, true, `expected >= 14 Andhra Pradesh districts, got ${apDistricts.size}`);

  for (const cat of TAMIL_NADU_CATEGORIES) {
    const count = ANDHRA_PRADESH_DESTINATIONS.filter((d) => d.categories.includes(cat.key)).length;
    assert.equal(count >= 1, true, `category ${cat.key} must have at least 1 Andhra Pradesh destination`);
  }

  for (const d of ANDHRA_PRADESH_DESTINATIONS) {
    assert.equal(d.state_code, 'AP');
    assert.equal(d.pricing_status, 'coming_soon');
    assert.equal(d.booking_enabled, false);
    assert.equal((d.sources || []).length >= 1, true, `${d.slug} must list official source`);
    const imgs = ANDHRA_PRADESH_IMAGES[d.id] || [];
    assert.equal(imgs.length >= 1, true, `${d.id} expected verified Wikimedia photos`);
    for (const img of imgs) {
      assert.equal(img.image_url.startsWith('https://'), true);
      assert.equal(img.is_verified_copyright_safe, true);
      assert.match(img.licence_name, /^(CC0|Public domain|CC BY(-SA)?\s)/i);
      assert.equal(Boolean(img.photographer && img.licence_url && img.source_page_url && img.attribution_text), true);
    }
  }

  const destSlugs = new Set(ANDHRA_PRADESH_DESTINATIONS.map((d) => d.slug));
  assert.equal(ANDHRA_PRADESH_ITINERARIES.length, 6);
  for (const itn of ANDHRA_PRADESH_ITINERARIES) {
    assert.equal(itn.pricing_status, 'coming_soon');
    assert.equal(itn.booking_enabled, false);
    assert.equal((itn.days || []).length, itn.duration_days);
    assert.match(itn.route_maps_url, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&/);
    for (const day of itn.days) {
      for (const stop of day.stops) {
        assert.equal(destSlugs.has(stop.destination_slug), true, `missing AP destination slug ${stop.destination_slug}`);
      }
    }
  }

  const dir = 'ANTHARIKSHA_STAGING_SQL';
  const s30 = fs.readFileSync(path.join(dir, '30_ANDHRA_PRADESH_SEED_DATA.sql'), 'utf8');
  const s31 = fs.readFileSync(path.join(dir, '31_ANDHRA_PRADESH_VERIFICATION.sql'), 'utf8');
  assert.match(s30, /^begin;$/m);
  assert.match(s30, /^commit;$/m);
  assert.match(s30, /STEP30_ANDHRA_PRADESH_SEED_COMMITTED/);
  assert.match(s31, /CLASSIFICATION : READ_ONLY/);
  assert.equal(/\b(insert|update|delete|alter|create|drop|grant|revoke)\s/i.test(s31.replace(/--.*$/gm, '').replace(/'[^']*'/g, "''")), false);
  for (const sql of [s30, s31]) {
    const prodLines = sql.split('\n').filter((l) => l.includes(PRODUCTION_SUPABASE_REF));
    assert.equal(prodLines.every((l) => /NEVER RUN ON/.test(l)), true);
    assert.equal(/sb_secret|service_role_key|eyJhbGci/i.test(sql), false);
  }
});

await test('Cross-state integrity & Step 23 SQL column parity across TN, KL, MH & AP (124 destinations, 29 itineraries)', () => {
  const validCats = new Set(TAMIL_NADU_CATEGORIES.map((c) => c.key));
  const schemaCols = {
    destination_images: new Set(['id', 'destination_id', 'image_url', 'source_page_url', 'source_provider', 'photographer', 'licence_name', 'licence_url', 'attribution_text', 'caption', 'alt_text', 'width', 'height', 'is_primary', 'is_verified_copyright_safe', 'display_order', 'created_at', 'updated_at']),
    destination_sources: new Set(['id', 'destination_id', 'title', 'organization', 'url', 'source_type', 'verified_at', 'notes', 'created_at']),
    itineraries: new Set(['id', 'slug', 'state_code', 'title', 'subtitle', 'theme', 'difficulty', 'duration_days', 'duration_nights', 'starting_point', 'ending_point', 'total_distance_km_estimate', 'total_duration_estimate', 'best_season', 'ideal_for', 'primary_destination_slug', 'overview', 'highlights', 'route_maps_url', 'pricing_status', 'booking_enabled', 'verification_status', 'last_verified_at', 'publication_status', 'featured', 'display_order', 'approved_by', 'approved_at', 'created_at', 'updated_at']),
    itinerary_days: new Set(['id', 'itinerary_id', 'day_number', 'title', 'overnight_location', 'day_summary', 'distance_km_estimate', 'drive_time_estimate', 'created_at', 'updated_at']),
    itinerary_stops: new Set(['id', 'itinerary_day_id', 'stop_order', 'destination_slug', 'stop_name', 'stop_category', 'arrival_note', 'duration_note', 'activity_summary', 'map_query', 'created_at']),
    route_segments: new Set(['id', 'itinerary_id', 'segment_order', 'from_label', 'to_label', 'distance_km_estimate', 'duration_estimate', 'road_highway', 'route_notes', 'created_at']),
    itinerary_sources: new Set(['id', 'itinerary_id', 'title', 'organization', 'url', 'source_type', 'verified_at', 'notes', 'created_at'])
  };

  const stateSets = [
    { code: 'TN', dests: TAMIL_NADU_DESTINATIONS, imgs: TAMIL_NADU_IMAGES, itns: TAMIL_NADU_ITINERARIES, sql: 'ANTHARIKSHA_STAGING_SQL/25_TAMIL_NADU_SEED_DATA.sql' },
    { code: 'KL', dests: KERALA_DESTINATIONS, imgs: KERALA_IMAGES, itns: KERALA_ITINERARIES, sql: 'ANTHARIKSHA_STAGING_SQL/26_KERALA_SEED_DATA.sql' },
    { code: 'MH', dests: MAHARASHTRA_DESTINATIONS, imgs: MAHARASHTRA_IMAGES, itns: MAHARASHTRA_ITINERARIES, sql: 'ANTHARIKSHA_STAGING_SQL/28_MAHARASHTRA_SEED_DATA.sql' },
    { code: 'AP', dests: ANDHRA_PRADESH_DESTINATIONS, imgs: ANDHRA_PRADESH_IMAGES, itns: ANDHRA_PRADESH_ITINERARIES, sql: 'ANTHARIKSHA_STAGING_SQL/30_ANDHRA_PRADESH_SEED_DATA.sql' }
  ];

  const allDestIds = new Set();
  const allDestSlugs = new Set();
  const allItnSlugs = new Set();

  for (const st of stateSets) {
    const localSlugs = new Set(st.dests.map((d) => d.slug));
    for (const d of st.dests) {
      assert.equal(allDestIds.has(d.id), false, `duplicate destination id ${d.id}`);
      assert.equal(allDestSlugs.has(d.slug), false, `duplicate destination slug ${d.slug}`);
      allDestIds.add(d.id);
      allDestSlugs.add(d.slug);
      assert.equal(validCats.has(d.primary_category), true, `invalid category ${d.primary_category} on ${d.id}`);
      for (const nb of d.nearby_slugs || []) {
        assert.equal(localSlugs.has(nb), true, `broken nearby_slug ${nb} in ${st.code}:${d.slug}`);
      }
    }
    for (const itn of st.itns) {
      assert.equal(allItnSlugs.has(itn.slug), false, `duplicate itinerary slug ${itn.slug}`);
      allItnSlugs.add(itn.slug);
      assert.equal(localSlugs.has(itn.primary_destination_slug), true, `missing primary_destination_slug ${itn.primary_destination_slug}`);
      for (const day of itn.days || []) {
        for (const stop of day.stops || []) {
          assert.equal(localSlugs.has(stop.destination_slug), true, `broken stop slug ${stop.destination_slug} in ${itn.slug}`);
          if (stop.stop_category) {
            assert.equal(validCats.has(stop.stop_category), true, `invalid stop_category ${stop.stop_category} in ${itn.slug}`);
          }
        }
      }
    }

    const sqlText = fs.readFileSync(st.sql, 'utf8');
    const re = /insert into public\.([a-z_]+)\s*\(([^)]+)\)\s*values/gi;
    let m;
    while ((m = re.exec(sqlText)) !== null) {
      const tbl = m[1];
      if (!schemaCols[tbl]) continue;
      for (const col of m[2].split(',').map((s) => s.trim())) {
        assert.equal(schemaCols[tbl].has(col), true, `unknown SQL column ${col} on public.${tbl} in ${st.sql}`);
      }
    }
  }
  assert.equal(allDestIds.size, 124);
  assert.equal(allItnSlugs.size, 29);
});

console.log(failed ? `\n${failed} FAILED, ${passed} passed.` : `\nALL ${passed} P1/P2 VERIFICATION TESTS PASSED.`);
