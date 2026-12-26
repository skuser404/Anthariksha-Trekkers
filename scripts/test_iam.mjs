/**
 * Admin IAM tests (local only — no network, no database).
 *   node scripts/test_iam.mjs
 *
 * 1. iamPolicy.js mirrors the SQL seeds in migration 15 (contract test).
 * 2. Role / permission / session / invitation / password rules.
 * 3. Cookie-consent core rules and invite-link redirect.
 * 4. admin-secure-ops IAM actions against mocked Supabase clients.
 * 5. Static safety checks on staging SQL steps 15–19.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_ROLES, PERMISSIONS, PERMISSION_KEYS, ROLE_TEMPLATES, SUPER_ONLY_PERMISSIONS,
  capabilityAllowed, effectivePermissions, invitableRoles, invitationStatus, passwordProblems,
  roleChangeDenial, sessionStatus
} from '../src/admin/iamPolicy.js';
import {
  buildConsentRecord, categoryAllowed, consentLogRow, effectivePolicyVersion, normalizeConsent
} from '../src/lib/consentCore.js';
import { adminSetupRedirect } from '../src/lib/authLinkRedirect.js';
import { evaluateAdminAccess } from '../src/admin/adminAccess.js';
import { handleAdminSecureOpsRequest, corsHeadersFor } from '../supabase/functions/admin-secure-ops/handler.ts';
import { rpcFailure, setupRedirectUrl } from '../supabase/functions/admin-secure-ops/iam.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SQL_DIR = path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL');
const sqlFile = (prefix) => {
  const name = fs.readdirSync(SQL_DIR).find((f) => f.startsWith(prefix) && f.endsWith('.sql'));
  assert.ok(name, `missing SQL step ${prefix}`);
  return fs.readFileSync(path.join(SQL_DIR, name), 'utf8');
};
const stripComments = (sql) => sql.split(/\r?\n/).filter((l) => !/^\s*--/.test(l)).join('\n');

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

// ── 1. Contract: iamPolicy.js ⇔ migration 15 seeds ───────────────────────────
const SQL15 = sqlFile('15_');

await test('Permission catalogue matches migration 15 (keys + super-only flags)', () => {
  const block = SQL15.split('insert into public.admin_permissions')[1].split(/;\s*\r?\n/)[0];
  const rows = [...block.matchAll(/\('([a-z_]+\.[a-z_]+)',\s*'[a-z_]+',\s*'[a-z_]+',\s*'[^']*',\s*(true|false)\)/g)];
  const sqlKeys = rows.map((r) => r[1]).sort();
  assert.deepEqual(sqlKeys, [...PERMISSION_KEYS].sort());
  const sqlSuper = rows.filter((r) => r[2] === 'true').map((r) => r[1]).sort();
  assert.deepEqual(sqlSuper, [...SUPER_ONLY_PERMISSIONS].sort());
  assert.equal(PERMISSIONS.length, 31);
});

await test('Role templates match the admin_role_permissions seed exactly', () => {
  const block = SQL15.split('insert into public.admin_role_permissions')[1].split('as r(role_key, permission_key)')[0];
  const pairs = [...block.matchAll(/\('([a-z_]+)',\s*'([a-z_]+\.[a-z_]+)'\)/g)];
  const sql = {};
  for (const [, role, perm] of pairs) (sql[role] ||= []).push(perm);
  for (const role of ALL_ROLES) {
    if (role === 'super_admin' || role === 'viewer') {
      assert.equal(sql[role], undefined, `${role} must have no seeded rows`);
      continue;
    }
    assert.deepEqual([...(sql[role] || [])].sort(), [...ROLE_TEMPLATES[role]].sort(), `template drift for ${role}`);
  }
  assert.equal(Object.keys(sql).length, 9);
});

await test('Role check constraint in SQL lists exactly the 11 known roles', () => {
  for (const r of ALL_ROLES) assert.ok(SQL15.includes(`'${r}'`), `role ${r} missing from migration 15`);
  assert.equal(ALL_ROLES.length, 11);
});

// ── 2. Rules ─────────────────────────────────────────────────────────────────
const SUPER = { callerId: 'p', callerRole: 'super_admin', callerIsPrimary: true, callerPermissions: PERMISSION_KEYS };
const SECOND_SUPER = { ...SUPER, callerId: 's2', callerIsPrimary: false };
const ADMIN = { callerId: 'a', callerRole: 'admin', callerIsPrimary: false, callerPermissions: ROLE_TEMPLATES.admin };
const t = (user_id, role_key, extra = {}) => ({ user_id, role_key, is_primary: false, ...extra });

await test('Deny by default: unknown role / viewer / missing role have no permissions', () => {
  assert.deepEqual(effectivePermissions('nonexistent'), []);
  assert.deepEqual(effectivePermissions('viewer'), []);
  assert.deepEqual(effectivePermissions(undefined), []);
  assert.equal(capabilityAllowed('iam', []), false, 'IAM management tabs need a permission (the MFA tab is self-service, see canAccess)');
  assert.equal(capabilityAllowed('settings', PERMISSION_KEYS), false, 'settings has no permission mapping');
  assert.equal(capabilityAllowed('not_a_cap', PERMISSION_KEYS), false);
  assert.equal(capabilityAllowed('overview', []), true);
});

await test('Overrides: grants add, denies win, expired overrides are ignored', () => {
  const now = Date.parse('2026-11-28T00:00:00Z');
  const p = effectivePermissions('editor', [
    { permission: 'treks.publish', effect: 'grant' },
    { permission: 'treks.edit', effect: 'deny' },
    { permission: 'treks.delete', effect: 'grant', expires_at: '2026-11-01T00:00:00Z' },
    { permission: 'treks.publish', effect: 'deny', expires_at: '2026-01-01T00:00:00Z' }
  ], now);
  assert.ok(p.includes('treks.publish'));
  assert.ok(!p.includes('treks.edit'));
  assert.ok(!p.includes('treks.delete'));
  assert.equal(effectivePermissions('super_admin', [{ permission: 'treks.view', effect: 'deny' }]).length, 31, 'super admin is not deniable');
});

await test('Role changes: self, primary and super-admin protections', () => {
  assert.match(roleChangeDenial({ ...SUPER, target: t('p', 'super_admin', { is_primary: true }), newRole: 'admin' }), /own role/);
  assert.match(roleChangeDenial({ ...SECOND_SUPER, target: t('p', 'super_admin', { is_primary: true }), newRole: 'admin' }), /primary/);
  assert.match(roleChangeDenial({ ...SECOND_SUPER, target: t('x', 'super_admin'), newRole: 'admin' }), /Only the primary/);
  assert.match(roleChangeDenial({ ...SECOND_SUPER, target: t('x', 'editor'), newRole: 'super_admin' }), /Only the primary/);
  assert.equal(roleChangeDenial({ ...SUPER, target: t('x', 'editor'), newRole: 'super_admin' }), null, 'primary may promote (owner-authorised)');
  assert.equal(roleChangeDenial({ ...SECOND_SUPER, target: t('x', 'editor'), newRole: 'admin' }), null);
  assert.match(roleChangeDenial({ ...SUPER, target: t('x', 'editor'), newRole: 'god_mode' }), /Unknown role/);
  assert.match(roleChangeDenial({ ...SUPER, target: null, newRole: 'editor' }), /not an administrator/);
});

await test('Role changes: admins without members.manage_roles are refused; non-super managers limited to editor/viewer', () => {
  assert.match(roleChangeDenial({ ...ADMIN, target: t('x', 'editor'), newRole: 'viewer' }), /manage_roles/);
  const delegated = { ...ADMIN, callerPermissions: [...ROLE_TEMPLATES.admin, 'members.manage_roles'] };
  assert.equal(roleChangeDenial({ ...delegated, target: t('x', 'editor'), newRole: 'viewer' }), null);
  assert.match(roleChangeDenial({ ...delegated, target: t('x', 'editor'), newRole: 'admin' }), /super administrator/);
  assert.match(roleChangeDenial({ ...delegated, target: t('x', 'admin'), newRole: 'viewer' }), /super administrator/);
});

await test('Invite form never offers super_admin; non-super can invite editor/viewer only', () => {
  assert.ok(!invitableRoles('super_admin').includes('super_admin'));
  assert.equal(invitableRoles('super_admin').length, 10);
  assert.deepEqual(invitableRoles('admin'), ['editor', 'viewer']);
  assert.deepEqual(invitableRoles('editor'), ['editor', 'viewer']);
});

await test('Session status: idle 30 min, max lifetime 8 h, revocation', () => {
  const now = Date.parse('2026-11-28T12:00:00Z');
  const base = { idleMinutes: 30, maxHours: 8, now };
  assert.equal(sessionStatus({ ...base, createdAt: '2026-11-28T11:00:00Z', lastSeenAt: '2026-11-28T11:45:00Z' }), 'active');
  assert.equal(sessionStatus({ ...base, createdAt: '2026-11-28T11:00:00Z', lastSeenAt: '2026-11-28T11:30:00Z' }), 'expired_idle');
  assert.equal(sessionStatus({ ...base, createdAt: '2026-11-28T04:00:00Z', lastSeenAt: '2026-11-28T11:59:00Z' }), 'expired_max_lifetime');
  assert.equal(sessionStatus({ ...base, createdAt: '2026-11-28T11:00:00Z', lastSeenAt: '2026-11-28T11:59:00Z', revokedAt: '2026-11-28T11:59:30Z' }), 'revoked');
});

await test('Invitation status: single use and expiry', () => {
  const now = Date.parse('2026-11-28T12:00:00Z');
  assert.equal(invitationStatus({ status: 'pending', expiresAt: '2026-11-29T00:00:00Z', now }), 'valid');
  assert.equal(invitationStatus({ status: 'pending', expiresAt: '2026-11-28T12:00:00Z', now }), 'expired');
  assert.equal(invitationStatus({ status: 'accepted', expiresAt: '2026-11-29T00:00:00Z', now }), 'already_used');
  assert.equal(invitationStatus({ status: 'revoked', expiresAt: '2026-11-29T00:00:00Z', now }), 'revoked');
});

await test('Password policy: 12+ chars, mixed classes, not containing the email name', () => {
  assert.deepEqual(passwordProblems('Correct-Horse-42', { email: 'trekker@example.com' }), []);
  assert.ok(passwordProblems('short1!A').includes('at least 12 characters'));
  assert.ok(passwordProblems('alllowercase-123').includes('an uppercase letter'));
  assert.ok(passwordProblems('NoDigitsHere!!').includes('a digit'));
  assert.ok(passwordProblems('NoSymbols12345').includes('a symbol'));
  assert.ok(passwordProblems('Trekker-2026-xx', { email: 'trekker@example.com' }).includes('not containing your email name'));
});

// ── 3. Consent + invite redirect ─────────────────────────────────────────────
await test('Consent: version mismatch, tampering and unknown actions re-prompt', () => {
  const v = '2026-11-26.v1';
  const rec = buildConsentRecord({ analytics: true }, 'custom', v, new Date('2026-11-28T00:00:00Z'));
  assert.deepEqual(normalizeConsent(rec, v), { ...rec });
  assert.equal(normalizeConsent(rec, '2026-12-01.v2'), null, 'new server version must re-prompt');
  assert.equal(normalizeConsent({ ...rec, action: 'evil' }, v), null);
  assert.equal(normalizeConsent([], v), null);
  assert.equal(normalizeConsent(null, v), null);
  assert.equal(normalizeConsent({ ...rec, marketing: 'true' }, v).marketing, false, 'only strict true enables a category');
  assert.equal(normalizeConsent({ ...rec, action: 'withdraw', analytics: true }, v).analytics, false);
});

await test('Consent: accept/reject/withdraw records, necessary always on, no client created_at', () => {
  const v = 'x.v1';
  const all = buildConsentRecord({}, 'accept_all', v);
  assert.equal(all.functional && all.analytics && all.marketing, true);
  const rej = buildConsentRecord({ analytics: true }, 'reject_optional', v);
  assert.equal(rej.analytics || rej.functional || rej.marketing, false);
  assert.equal(buildConsentRecord({ marketing: true }, 'withdraw', v).marketing, false);
  assert.throws(() => buildConsentRecord({}, 'sneaky', v));
  const row = consentLogRow(all, 'sid', null);
  assert.equal(row.necessary, true);
  assert.ok(!('created_at' in row), 'created_at must come from the database');
  assert.ok(!('id' in row));
  assert.equal(categoryAllowed(null, 'necessary'), true);
  assert.equal(categoryAllowed(null, 'analytics'), false);
  assert.equal(categoryAllowed(all, 'unknown'), false);
  assert.equal(effectivePolicyVersion('2026-12-01.v2', 'build'), '2026-12-01.v2');
  assert.equal(effectivePolicyVersion('<script>', 'build'), 'build');
  assert.equal(effectivePolicyVersion(null, 'build'), 'build');
});

await test('Invite links on the wrong path move to /control-room/setup; recovery links do not', () => {
  assert.equal(adminSetupRedirect({ pathname: '/', hash: '#access_token=a&refresh_token=b&type=invite' }), '/control-room/setup#access_token=a&refresh_token=b&type=invite');
  assert.equal(adminSetupRedirect({ pathname: '/', search: '?token_hash=h&type=invite' }), '/control-room/setup?token_hash=h&type=invite');
  assert.equal(adminSetupRedirect({ pathname: '/', hash: '#access_token=a&type=recovery' }), null, 'customer recovery stays on its page');
  assert.equal(adminSetupRedirect({ pathname: '/control-room/setup', hash: '#access_token=a&type=invite' }), null);
  assert.equal(adminSetupRedirect({ pathname: '/treks', search: '?type=invite' }), null);
});

// ── 4. Edge IAM actions with mocked clients ──────────────────────────────────
const TARGET = '55555555-5555-4555-8555-555555555555';
const INVITE_ID = '66666666-6666-4666-8666-666666666666';

function fakeJwt(claims) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc(claims)}.sig`;
}

function iamMock({
  userRpc = {},
  adminRpc = {},
  rateOk = true,
  assignment = { user_id: 'u-actor', is_active: true, onboarding_status: 'active' },
  factors = [{ id: 'f1' }, { id: 'f2' }],
  inviteErr = null,
  targetUser = { id: TARGET, email: 'member@example.test', email_confirmed_at: '2026-11-01T00:00:00Z' }
} = {}) {
  const calls = { userRpc: [], adminRpc: [], invites: [], resets: [], bans: [], deletedFactors: [], updates: [], inserts: [] };
  const createClient = (_url, _key, opts) => {
    if (opts?.global?.headers?.Authorization) {
      return {
        rpc: async (name, params) => {
          calls.userRpc.push({ name, params });
          const r = userRpc[name];
          if (typeof r === 'function') return r(params);
          return r || { data: null, error: { code: 'PGRST202', message: `${name} not mocked` } };
        },
        auth: { getUser: async () => ({ data: { user: { id: 'u-actor', email: 'actor@example.test' } }, error: null }) }
      };
    }
    const from = (table) => {
      const q = {
        select: () => q, eq: () => q, is: () => q,
        maybeSingle: async () => (
          table === 'admin_role_assignments'
            ? { data: assignment, error: null }
            : table === 'profiles'
              ? { data: { role: 'admin', account_status: 'active' }, error: null }
              : { data: null, error: null }
        ),
        update: (row) => { calls.updates.push({ table, row }); return q; },
        insert: async (row) => { calls.inserts.push({ table, row }); return { error: null }; },
        then: (res) => res({ error: null })
      };
      return q;
    };
    return {
      from,
      rpc: async (name, params) => {
        calls.adminRpc.push({ name, params });
        if (name === 'consume_rate_limit') return { data: rateOk, error: null };
        const r = adminRpc[name];
        if (typeof r === 'function') return r(params);
        return r || { data: null, error: null };
      },
      auth: {
        resetPasswordForEmail: async (email, opts) => { calls.resets.push({ email, opts }); return { error: null }; },
        admin: {
          inviteUserByEmail: async (email, opts) => {
            calls.invites.push({ email, opts });
            return inviteErr ? { data: null, error: inviteErr } : { data: { user: { id: TARGET } }, error: null };
          },
          getUserById: async () => ({ data: { user: targetUser } }),
          updateUserById: async (id, attrs) => { calls.bans.push({ id, attrs }); return { error: null }; },
          mfa: {
            listFactors: async () => ({ data: { factors }, error: null }),
            deleteFactor: async ({ id }) => { calls.deletedFactors.push(id); return { error: null }; }
          }
        }
      }
    };
  };
  return { createClient, calls };
}

function deps(mock, env = {}) {
  return {
    createClient: mock.createClient,
    getEnv: (k) => ({
      SUPABASE_URL: 'https://stagingexample.supabase.co',
      SUPABASE_ANON_KEY: 'anon',
      SUPABASE_SERVICE_ROLE_KEY: 'srv-secret',
      ADMIN_SITE_URL: 'https://staging.example',
      ...env
    })[k],
    checkRateLimit: () => true,
    sendViaResend: async () => ({}),
    sendViaSmtp: async () => ({})
  };
}

function req(body, { origin = null, token = fakeJwt({ sub: 'u-actor', aal: 'aal2' }) } = {}) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  if (origin) headers.Origin = origin;
  return new Request('https://staging.example/functions/v1/admin-secure-ops', { method: 'POST', headers, body: JSON.stringify(body) });
}
const run = async (mock, body, opts, env) => {
  const res = await handleAdminSecureOpsRequest(req(body, opts), deps(mock, env));
  return { status: res.status, body: await res.json() };
};

const PREP_OK = { data: { invitation_id: INVITE_ID, email: 'new@example.test', existing_user_id: null, existing_email_confirmed: false, expires_at: '2026-12-01T00:00:00Z' }, error: null };

await test('invite_member: DB authorises first, then invites, then binds the invitation to the new user', async () => {
  const mock = iamMock({ userRpc: { admin_prepare_invitation: PREP_OK } });
  const r = await run(mock, { action: 'invite_member', email: 'New@Example.test', role: 'editor' });
  assert.equal(r.status, 200);
  assert.equal(r.body.delivery, 'invite');
  assert.equal(mock.calls.userRpc[0].name, 'admin_prepare_invitation');
  assert.equal(mock.calls.userRpc[0].params.p_email, 'new@example.test');
  assert.equal(mock.calls.invites[0].opts.redirectTo, 'https://staging.example/control-room/setup');
  const bind = mock.calls.adminRpc.find((c) => c.name === 'admin_bind_invitation');
  assert.deepEqual(bind.params, { p_invitation_id: INVITE_ID, p_user_id: TARGET, p_is_resend: false, p_requested_by: 'u-actor' });
  assert.ok(!JSON.stringify(r.body).includes('srv-secret'));
});

await test('invite_member: DB permission denial (e.g. no step-up / AAL1 / no members.invite) returns 403 and sends nothing', async () => {
  const mock = iamMock({ userRpc: { admin_prepare_invitation: { data: null, error: { code: '42501', message: 'Permission denied: members.invite is required.' } } } });
  const r = await run(mock, { action: 'invite_member', email: 'x@example.test', role: 'admin' });
  assert.equal(r.status, 403);
  assert.match(r.body.error, /members\.invite/);
  assert.equal(mock.calls.invites.length, 0);
});

await test('invite_member: existing confirmed account gets a password-setup email, not a second account', async () => {
  const mock = iamMock({ userRpc: { admin_prepare_invitation: { data: { ...PREP_OK.data, existing_user_id: TARGET, existing_email_confirmed: true }, error: null } } });
  const r = await run(mock, { action: 'invite_member', email: 'new@example.test', role: 'viewer' });
  assert.equal(r.status, 200);
  assert.equal(r.body.delivery, 'password_setup');
  assert.equal(mock.calls.invites.length, 0);
  assert.equal(mock.calls.resets.length, 1);
});

await test('invite_member: delivery failure withdraws the invitation automatically', async () => {
  const mock = iamMock({ userRpc: { admin_prepare_invitation: PREP_OK, admin_revoke_invitation: { data: { ok: true }, error: null } }, inviteErr: new Error('smtp down') });
  const r = await run(mock, { action: 'invite_member', email: 'new@example.test', role: 'editor' });
  assert.equal(r.status, 502);
  assert.ok(mock.calls.userRpc.some((c) => c.name === 'admin_revoke_invitation'));
  assert.ok(!mock.calls.adminRpc.some((c) => c.name === 'admin_bind_invitation'));
});

await test('invite_member: missing / insecure ADMIN_SITE_URL, bad email, rate limit', async () => {
  let r = await run(iamMock(), { action: 'invite_member', email: 'a@b.co', role: 'editor' }, undefined, { ADMIN_SITE_URL: 'http://evil.example' });
  assert.equal(r.status, 500);
  r = await run(iamMock(), { action: 'invite_member', email: 'not-an-email', role: 'editor' });
  assert.equal(r.status, 400);
  r = await run(iamMock(), { action: 'invite_member', email: 'a@b.co\r\nBcc: x@y.z', role: 'editor' });
  assert.equal(r.status, 400);
  r = await run(iamMock({ rateOk: false }), { action: 'invite_member', email: 'a@b.co', role: 'editor' });
  assert.equal(r.status, 429);
});

const REFRESH_OK = { data: { ok: true, invitation_id: INVITE_ID, email: 'member@example.test', target_user_id: TARGET,
  send_count: 1, current_expires_at: '2026-11-30T00:00:00Z' }, error: null };

await test('resend_invitation: authorise → deliver → bind(p_is_resend) records the actual send', async () => {
  const mock = iamMock({
    userRpc: { admin_refresh_invitation: REFRESH_OK },
    adminRpc: { admin_bind_invitation: { data: { ok: true, send_count: 2, expires_at: '2026-12-03T00:00:00Z' }, error: null } },
    targetUser: { id: TARGET, email: 'member@example.test', email_confirmed_at: null }
  });
  const r = await run(mock, { action: 'resend_invitation', invitation_id: INVITE_ID });
  assert.equal(r.status, 200);
  assert.equal(r.body.send_count, 2);
  assert.equal(r.body.expires_at, '2026-12-03T00:00:00Z');
  const bind = mock.calls.adminRpc.find((c) => c.name === 'admin_bind_invitation');
  assert.deepEqual(bind.params, { p_invitation_id: INVITE_ID, p_user_id: TARGET, p_is_resend: true, p_requested_by: 'u-actor' });
  assert.equal(mock.calls.invites.length, 1, 'unconfirmed account gets a fresh invite email');
});

await test('resend_invitation: delivery failure leaves the invitation untouched (no revoke, no bind)', async () => {
  const mock = iamMock({ userRpc: { admin_refresh_invitation: REFRESH_OK }, inviteErr: new Error('smtp down'),
    targetUser: { id: TARGET, email: 'member@example.test', email_confirmed_at: null } });
  const r = await run(mock, { action: 'resend_invitation', invitation_id: INVITE_ID });
  assert.equal(r.status, 502);
  assert.match(r.body.error, /not changed/);
  assert.ok(!mock.calls.userRpc.some((c) => c.name === 'admin_revoke_invitation'), 'a failed resend must not revoke');
  assert.ok(!mock.calls.adminRpc.some((c) => c.name === 'admin_bind_invitation'));
});

await test('resend_invitation: bind failure after delivery does not revoke; DB throttle surfaces as 400; rate limit 429', async () => {
  let mock = iamMock({ userRpc: { admin_refresh_invitation: REFRESH_OK },
    adminRpc: { admin_bind_invitation: { data: null, error: { code: '23505', message: 'Another pending invitation exists' } } },
    targetUser: { id: TARGET, email: 'member@example.test', email_confirmed_at: '2026-11-01T00:00:00Z' } });
  let r = await run(mock, { action: 'resend_invitation', invitation_id: INVITE_ID });
  assert.equal(r.status, 500);
  assert.match(r.body.error, /previous expiry still applies/);
  assert.ok(!mock.calls.userRpc.some((c) => c.name === 'admin_revoke_invitation'));
  mock = iamMock({ userRpc: { admin_refresh_invitation: { data: null, error: { code: '22023', message: 'This invitation was just sent. Wait a minute before resending.' } } } });
  r = await run(mock, { action: 'resend_invitation', invitation_id: INVITE_ID });
  assert.equal(r.status, 400);
  assert.equal(mock.calls.invites.length + mock.calls.resets.length, 0);
  r = await run(iamMock({ rateOk: false }), { action: 'resend_invitation', invitation_id: INVITE_ID });
  assert.equal(r.status, 429);
});

await test('suspend_member: requires reason; RPC first, then Auth ban; reactivate lifts the ban', async () => {
  let mock = iamMock({ userRpc: { admin_suspend_member: { data: { ok: true }, error: null } } });
  let r = await run(mock, { action: 'suspend_member', user_id: TARGET, reason: 'no' });
  assert.equal(r.status, 400);
  assert.equal(mock.calls.bans.length, 0);
  r = await run(mock, { action: 'suspend_member', user_id: TARGET, reason: 'Left the company' });
  assert.equal(r.status, 200);
  assert.equal(mock.calls.bans[0].attrs.ban_duration, '876000h');
  mock = iamMock({ userRpc: { admin_reactivate_member: { data: { ok: true }, error: null } } });
  r = await run(mock, { action: 'reactivate_member', user_id: TARGET, reason: 'Returned to the team' });
  assert.equal(mock.calls.bans[0].attrs.ban_duration, 'none');
});

await test('suspend_member: protected target (primary / self) refused by DB → no Auth change', async () => {
  const mock = iamMock({ userRpc: { admin_suspend_member: { data: null, error: { code: '42501', message: 'The primary super administrator is protected.' } } } });
  const r = await run(mock, { action: 'suspend_member', user_id: TARGET, reason: 'Trying to lock out the owner' });
  assert.equal(r.status, 403);
  assert.equal(mock.calls.bans.length, 0);
});

await test('reset_member_mfa: requires 10+ char reason, DB authorisation, removes every factor', async () => {
  let mock = iamMock({ userRpc: { admin_authorize_mfa_reset: { data: { ok: true }, error: null } } });
  let r = await run(mock, { action: 'reset_member_mfa', user_id: TARGET, reason: 'short' });
  assert.equal(r.status, 400);
  r = await run(mock, { action: 'reset_member_mfa', user_id: TARGET, reason: 'Lost phone, verified by video call' });
  assert.equal(r.status, 200);
  assert.deepEqual(mock.calls.deletedFactors, ['f1', 'f2']);
  mock = iamMock({ userRpc: { admin_authorize_mfa_reset: { data: null, error: { code: '42501', message: 'Permission denied: security.manage is required.' } } } });
  r = await run(mock, { action: 'reset_member_mfa', user_id: TARGET, reason: 'Lost phone, verified by video call' });
  assert.equal(r.status, 403);
  assert.equal(mock.calls.deletedFactors.length, 0);
});

await test('use_recovery_code: wrong code rejected; valid code removes factors, revokes sessions, audits', async () => {
  let mock = iamMock({ adminRpc: { consume_admin_recovery_code: { data: false, error: null } } });
  let r = await run(mock, { action: 'use_recovery_code', code: 'AAAAA-BBBBB' });
  assert.equal(r.status, 400);
  assert.equal(mock.calls.deletedFactors.length, 0);
  mock = iamMock({ adminRpc: { consume_admin_recovery_code: { data: true, error: null } } });
  r = await run(mock, { action: 'use_recovery_code', code: 'AAAAA-BBBBB' });
  assert.equal(r.status, 200);
  assert.equal(r.body.must_reenroll, true);
  assert.equal(mock.calls.deletedFactors.length, 2);
  assert.ok(mock.calls.updates.some((u) => u.table === 'admin_sessions' && u.row.revoked_reason === 'recovery_code_used'));
  const audit = mock.calls.inserts.find((i) => i.table === 'audit_log');
  assert.equal(audit.row.action, 'mfa_reset_via_recovery_code');
  assert.ok(!JSON.stringify(audit.row).includes('AAAAA'), 'the code itself is never logged');
});

await test('use_recovery_code: inactive / invited admins and rate-limited callers are refused', async () => {
  let r = await run(iamMock({ assignment: { is_active: true, onboarding_status: 'invited' } }), { action: 'use_recovery_code', code: 'AAAAA-BBBBB' });
  assert.equal(r.status, 403);
  r = await run(iamMock({ assignment: null }), { action: 'use_recovery_code', code: 'AAAAA-BBBBB' });
  assert.equal(r.status, 403);
  r = await run(iamMock({ rateOk: false }), { action: 'use_recovery_code', code: 'AAAAA-BBBBB' });
  assert.equal(r.status, 429);
});

await test('CORS allowlist: disallowed origin and unset ALLOWED_ORIGINS fail closed (403, no wildcard); allowed origin echoed', async () => {
  const env = { ALLOWED_ORIGINS: 'https://staging.example, https://admin.staging.example/' };
  let r = await run(iamMock(), { action: 'use_recovery_code', code: 'X' }, { origin: 'https://evil.example' }, env);
  assert.equal(r.status, 403);
  const h = corsHeadersFor('https://admin.staging.example', env.ALLOWED_ORIGINS);
  assert.equal(h['Access-Control-Allow-Origin'], 'https://admin.staging.example');
  assert.equal(h.Vary, 'Origin');
  assert.equal(corsHeadersFor('https://evil.example', env.ALLOWED_ORIGINS)['Access-Control-Allow-Origin'], undefined);
  assert.equal(corsHeadersFor('https://any.example', '')['Access-Control-Allow-Origin'], undefined);
  assert.equal(corsHeadersFor('https://any.example', '*')['Access-Control-Allow-Origin'], undefined);
  let unsetRes = await run(iamMock(), { action: 'use_recovery_code', code: 'X' }, { origin: 'https://any.example' }, { ALLOWED_ORIGINS: '' });
  assert.equal(unsetRes.status, 403);
});

await test('rpcFailure hides internal errors; setupRedirectUrl rejects unsafe URLs', () => {
  assert.equal(rpcFailure({ code: '42501', message: 'denied' }).status, 403);
  const internal = rpcFailure({ code: 'XX000', message: 'relation secret_table does not exist' }, 'Request failed.');
  assert.equal(internal.status, 500);
  assert.equal(internal.message, 'Request failed.');
  assert.equal(setupRedirectUrl('https://staging.example/'), 'https://staging.example/control-room/setup');
  assert.equal(setupRedirectUrl('http://localhost:5173'), 'http://localhost:5173/control-room/setup');
  assert.equal(setupRedirectUrl('http://staging.example'), null);
  assert.equal(setupRedirectUrl('https://user:pw@staging.example'), null);
  assert.equal(setupRedirectUrl('https://staging.example/?next=//evil'), null);
  assert.equal(setupRedirectUrl('javascript:alert(1)'), null);
});

// ── 5. Static SQL safety checks ──────────────────────────────────────────────
const MIGRATIONS = ['15_', '16_', '17_'].map((p) => [p, sqlFile(p)]);

await test('Steps 15–19 are staging-only and never reference the production project in executable SQL', () => {
  for (const p of ['15_', '16_', '17_', '18_', '19_']) {
    const sql = sqlFile(p);
    assert.match(sql, /STAGING ONLY \(uygidabjpzbcmmgwnrku\)/, `${p} header`);
    assert.ok(!stripComments(sql).includes('nyeuhreixmpajemmhhwb'), `${p} executable SQL mentions production`);
  }
});

await test('Migrations 15–17 are single transactions with rollback kept as comments only', () => {
  for (const [p, sql] of MIGRATIONS) {
    const exec = stripComments(sql);
    assert.equal((exec.match(/^\s*begin;\s*$/gim) || []).length, 1, `${p} begin`);
    assert.equal((exec.match(/^\s*commit;\s*$/gim) || []).length, 1, `${p} commit`);
    assert.ok(!/^\s*drop\s+table\b/im.test(exec), `${p} contains an executable DROP TABLE`);
    assert.ok(!/^\s*truncate\b/im.test(exec), `${p} contains a TRUNCATE statement`);
    assert.ok(!/delete\s+from\s+public\.treks\b/i.test(exec), `${p} deletes treks`);
  }
});

await test('Every SECURITY DEFINER function pins search_path = pg_catalog, pg_temp', () => {
  for (const [p, sql] of MIGRATIONS) {
    const exec = stripComments(sql);
    const fns = exec.split(/create\s+or\s+replace\s+function/i).slice(1);
    for (const fn of fns) {
      const header = fn.split('$$')[0];
      if (/security\s+definer/i.test(header)) {
        assert.match(header, /set\s+search_path\s*=\s*pg_catalog,\s*pg_temp/i, `${p}: ${fn.slice(0, 60).trim()}`);
      }
    }
  }
});

await test('Bootstrap is owner-only and step 18 carries no real email address', () => {
  const sql16 = stripComments(sqlFile('16_'));
  assert.match(sql16, /revoke all on function public\.bootstrap_primary_super_admin\(text,\s*text\) from public, anon, authenticated, service_role/i);
  assert.ok(!/grant execute on function public\.bootstrap_primary_super_admin/i.test(sql16));
  const sql18 = sqlFile('18_');
  assert.ok(sql18.includes('__ADMIN_EMAIL__'));
  const emails = (sql18.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).filter((e) => !/example\.(com|test|org)$/i.test(e));
  assert.deepEqual(emails, [], 'step 18 must not contain a real email address');
});

await test('Client writes to admin_role_assignments are revoked and the permissive policy is dropped', () => {
  const exec = stripComments(SQL15);
  assert.match(exec, /drop policy if exists ara_admin_manage on public\.admin_role_assignments/i);
  assert.match(exec, /revoke\s+insert,\s*update,\s*delete[^;]*on\s+(table\s+)?public\.admin_role_assignments\s+from[^;]*authenticated/i);
  assert.ok(!/create policy ara_admin_manage/i.test(exec));
});

await test('Each migration aborts unless exactly 28 treks remain (data preservation)', () => {
  for (const [p, sql] of MIGRATIONS) {
    assert.match(stripComments(sql), /if \(select count\(\*\) from public\.treks\) <> 28 then\s+raise exception/i, p);
  }
});

// ── 6. Lexical + structural checks added in the staging remediation ─────────
/**
 * Minimal PostgreSQL lexer: tracks comments, '…' strings, "…" identifiers and
 * $tag$…$tag$ bodies. Reports a stray "$" (not $tag$ and not $1) or anything
 * left unterminated. Catches the original step 17 defect ("as $" … "$;").
 */
function scanSql(text) {
  const errors = [];
  let i = 0;
  let line = 1;
  const n = text.length;
  const advance = (to) => { for (; i < to; i++) if (text[i] === '\n') line++; };
  while (i < n) {
    const c = text[i];
    const next = text[i + 1];
    if (c === '-' && next === '-') { const e = text.indexOf('\n', i); advance(e < 0 ? n : e); continue; }
    if (c === '/' && next === '*') {
      const e = text.indexOf('*/', i + 2);
      if (e < 0) { errors.push(`line ${line}: unterminated /* comment`); break; }
      advance(e + 2); continue;
    }
    if (c === "'") {
      let j = i + 1;
      for (;;) {
        const e = text.indexOf("'", j);
        if (e < 0) { errors.push(`line ${line}: unterminated '…' string`); j = n; break; }
        if (text[e + 1] === "'") { j = e + 2; continue; }
        j = e + 1; break;
      }
      advance(j); continue;
    }
    if (c === '"') {
      const e = text.indexOf('"', i + 1);
      if (e < 0) { errors.push(`line ${line}: unterminated "…" identifier`); break; }
      advance(e + 1); continue;
    }
    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(text.slice(i, i + 70));
      if (m) {
        const e = text.indexOf(m[0], i + m[0].length);
        if (e < 0) { errors.push(`line ${line}: unterminated ${m[0]} body`); break; }
        advance(e + m[0].length); continue;
      }
      if (/[0-9]/.test(next || '')) { i++; continue; } // positional parameter $1
      errors.push(`line ${line}: stray "$" (invalid dollar-quote delimiter)`);
      i++; continue;
    }
    if (c === '\n') line++;
    i++;
  }
  return errors;
}

/** Text of `create or replace function public.<name>(` … up to its closing `$$;`. */
function fnText(sql, name) {
  const t = sql.replace(/\r\n/g, '\n');
  const start = t.indexOf(`create or replace function public.${name}(`);
  assert.ok(start >= 0, `function ${name} not found`);
  const end = t.indexOf('\n$$;', start);
  assert.ok(end > start, `function ${name} has no $$ terminator`);
  return t.slice(start, end + 4);
}

const SQL16 = sqlFile('16_');
const SQL17 = sqlFile('17_');
const SQL19 = sqlFile('19_');

await test('Lexer: steps 15–19 have no stray "$" or unterminated strings / dollar bodies', () => {
  for (const p of ['15_', '16_', '17_', '18_', '19_']) assert.deepEqual(scanSql(sqlFile(p)), [], p);
});

await test('Lexer catches the original step 17 defect (single-$ delimiters)', () => {
  const broken = "create function public.f() returns void language plpgsql as $\nbegin\n  perform 1;\nend;\n$;\n";
  const errs = scanSql(broken);
  assert.equal(errs.length, 2);
  assert.match(errs[0], /line 1: stray "\$"/);
  assert.deepEqual(scanSql("select $1, $tag$ it's $ ok $tag$, 'a''b';"), []);
});

await test('Step 17: the 4 corrected functions are $$-quoted and keep permission checks', () => {
  for (const name of ['moderate_trek_review', 'admin_delete_trek_review', 'can_view_group_picture', 'list_visible_group_pictures']) {
    const f = fnText(SQL17, name);
    assert.match(f, /\nas \$\$\n/, `${name} opener`);
    assert.ok(f.endsWith('\n$$;'), `${name} closer`);
    assert.match(f, /has_admin_permission\(/, `${name} permission check`);
  }
  assert.ok(!/^as \$\s*$/m.test(SQL17) && !/^\$;\s*$/m.test(SQL17));
});

await test('Review approval publishes only with reviews.publish', () => {
  const f = fnText(SQL17, 'moderate_trek_review');
  assert.match(f, /is_published = permission_granted and public\.has_admin_permission\('reviews', 'publish'\)/);
  assert.ok(!/is_published = permission_granted,/.test(f));
});

await test('Publish guard: fires on every UPDATE, drafts new rows, blocks live edits without <module>.publish', () => {
  const exec = stripComments(SQL17);
  assert.match(exec, /create trigger %I before insert or update on public\.%I/);
  assert.ok(!/before insert or update of publication_status/.test(exec));
  const f = fnText(SQL17, 'fn_require_publish_permission');
  assert.match(f, /new\.publication_status := 'draft'/);
  assert.match(f, /if old\.publication_status = 'published' then\s+raise exception/);
});

await test('Group pictures: replacing the file resets consent; storage read/delete for authorised users only; no tier UPDATE', () => {
  const f = fnText(SQL17, 'fn_tgp_replace_resets_consent');
  assert.match(f, /new\.consent_status := 'not_recorded'/);
  assert.match(f, /new\.publication_status := 'private'/);
  assert.match(SQL17, /create trigger trg_tgz_replace_resets_consent\s+before update of storage_path on public\.trek_group_pictures/);
  const storage = SQL17.split('-- ── 4. STORAGE')[1].split('-- ── 5. CONSENT')[0];
  for (const p of ['Group pictures perm insert', 'Group pictures perm read', 'Group pictures perm delete', 'Images perm insert', 'Images perm delete']) {
    assert.ok(storage.includes(`create policy "${p}"`), p);
  }
  assert.ok(!/create policy "[^"]*perm[^"]*" on storage\.objects\s+for update/i.test(storage), 'no permission-tier UPDATE policy');
  const del = storage.split('create policy "Group pictures perm delete"')[1].split('$p$')[0];
  assert.match(del, /has_admin_permission\('gallery', 'delete'\)/);
  assert.match(del, /has_admin_permission\('gallery', 'upload'\) and %s\s+and not public\.group_picture_path_in_use\(name\)/);
  const read = storage.split('create policy "Group pictures perm read"')[1].split('$p$')[0];
  assert.ok(!/to anon/.test(read) && /to authenticated/.test(read), 'read-for-delete is never public');
  assert.match(SQL19, /'Group pictures perm read'/);
});

await test('Recovery codes: generation needs active admin, AAL2, valid session and bound step-up', () => {
  const f = fnText(SQL16, 'generate_admin_recovery_codes');
  for (const needle of ["_admin_member_role() is null", "'aal2'", 'admin_mfa_satisfied()', 'admin_session_valid()', '_require_admin_step_up()']) {
    assert.ok(f.includes(needle), needle);
  }
  assert.ok(f.indexOf('_require_admin_step_up()') < f.indexOf('update public.admin_mfa_recovery_codes'), 'checks precede any write');
  const consume = fnText(SQL16, 'consume_admin_recovery_code');
  assert.ok(!/raise (notice|warning|exception)[^;]*(p_code|v_norm)/.test(consume), 'the code is never raised / logged');
  for (const call of consume.match(/_audit\([^;]*;/g) || []) {
    assert.ok(!/p_code|v_norm/.test(call), 'the code is never written to the audit log');
  }
  const open = fnText(SQL16, 'open_privileged_session');
  assert.match(open, /in \('viewer', 'read_only_auditor'\) and v_scope <> 'mfa_recovery_codes'/);
});

await test('Invitations: refresh changes nothing; bind records expiry + send_count + last_sent_at after delivery', () => {
  const refresh = fnText(SQL16, 'admin_refresh_invitation');
  assert.ok(!/update public\.admin_invitations/.test(refresh), 'refresh must not mutate the invitation');
  assert.match(refresh, /interval '60 seconds'/);
  assert.match(refresh, /send_count >= 10/);
  const bind = fnText(SQL16, 'admin_bind_invitation');
  assert.match(bind, /p_is_resend boolean default false, p_requested_by uuid default null/);
  assert.match(bind, /send_count = send_count \+ 1, last_sent_at = now\(\)/);
  assert.match(bind, /expires_at = v_exp/);
  assert.match(SQL16, /drop function if exists public\.admin_bind_invitation\(uuid, uuid\);/);
  assert.match(SQL16, /'public\.admin_bind_invitation\(uuid,uuid,boolean,uuid\)'/);
  assert.match(SQL19, /admin_bind_invitation\(uuid,uuid,boolean,uuid\)/);
});

await test('Onboarding: trigger detection checks table + function + timing + event, and fails closed', () => {
  const helper = fnText(SQL16, '_iam_trigger_installed');
  for (const needle of ['t.tgrelid = v_rel', 't.tgfoid = v_fn', 'not t.tgisinternal', "t.tgenabled in ('O', 'A')", '(t.tgtype & 2) = 0']) {
    assert.ok(helper.includes(needle), needle);
  }
  const onb = fnText(SQL16, 'complete_admin_onboarding');
  assert.match(onb, /_iam_trigger_installed\('trg_admin_password_changed', 'auth\.users',\s+'public\.fn_auth_password_changed\(\)', 16, 'encrypted_password'\)/);
  assert.ok(!/from pg_trigger where tgname =/.test(onb), 'no name-only detection');
  assert.match(onb, /'password_verification_unavailable'/);
  assert.match(onb, /allow_onboarding_without_password_event/);
});

await test('Auth triggers: required vs optional reported honestly; bodies never block Supabase Auth', () => {
  assert.match(SQL16, /STEP16_REQUIRED_CONTROL_MISSING/);
  assert.match(SQL16, /STEP16_OPTIONAL_AUDIT_TRIGGER_MISSING/);
  const post = SQL16.split('-- ── 13. POST-CONDITIONS')[1];
  const gap = post.indexOf('STEP16_MIGRATION_COMMITTED_WITH_REQUIRED_GAP');
  const full = post.indexOf("'STEP16_MIGRATION_COMMITTED (all required");
  assert.ok(gap > 0 && full > gap, 'success notice only after the required-control check');
  assert.ok(post.slice(0, gap).includes("_iam_trigger_installed('trg_admin_password_changed'"));
  for (const fn of ['fn_auth_password_changed', 'fn_auth_mfa_factor_changed', 'fn_auth_identity_linked']) {
    assert.match(fnText(SQL16, fn), /exception when others then\s+(--[^\n]*\n\s+)*raise warning/, fn);
  }
});

await test('Rollbacks are dependency-ordered (18 → 17 → 16 → 15)', () => {
  const rb15 = SQL15.split('-- ROLLBACK (manual')[1];
  assert.match(rb15, /18 → 17 → 16 → 15/);
  const iPolicy = rb15.indexOf('drop policy if exists ara_members_view');
  const iTables = rb15.indexOf('drop table if exists public.admin_sessions');
  const iFns = rb15.indexOf('public.has_admin_permission(text, text)');
  assert.ok(iPolicy > 0 && iPolicy < iTables && iTables < iFns, 'policies → tables → functions');
  assert.ok(!/create policy ara_admin_manage/i.test(rb15));
  const rb16 = SQL16.split('-- ROLLBACK (manual')[1];
  assert.match(rb16, /admin_bind_invitation\(uuid, uuid, boolean, uuid\)/);
  assert.match(rb16, /Roll back step 17 FIRST/);
  const rb17 = SQL17.split('-- ROLLBACK (manual')[1];
  assert.match(rb17, /"Group pictures perm read"/);
  assert.match(rb17, /group_picture_path_in_use\(text\)/);
  assert.match(sqlFile('18_'), /with p as \(\s*\n--\s+update public\.admin_role_assignments set is_primary = false, is_active = false/);
});

await test('Execution guide treats steps 01–14 as completed and never asks to re-run them', () => {
  const guide = fs.readFileSync(path.join(SQL_DIR, '00_README_EXECUTION_GUIDE.md'), 'utf8');
  assert.match(guide, /Steps 01–14 are COMPLETED/);
  assert.match(guide, /Do NOT re-run steps 01–14/);
  assert.ok(!/Stages 4–6 \(`28` tables, `11` functions\) are not yet applied/.test(guide), 'stale starting state removed');
  for (const gate of ['STEP16_REQUIRED_CONTROL_MISSING', 'Group pictures perm read', 'STOP']) assert.ok(guide.includes(gate), gate);
});

await test('Onboarding: recovery-code status is self-only, granted to authenticated only, and gates the dashboard', () => {
  const fn = fnText(SQL16, 'get_my_recovery_code_status');
  assert.match(fn, /security definer/);
  assert.match(fn, /c\.user_id = auth\.uid\(\)/);
  assert.match(fn, /_admin_member_role\(\) is null then null/);
  assert.ok(!/code_hash/.test(fn), 'never returns hashes');
  assert.match(SQL16, /'public\.get_my_recovery_code_status\(\)',\s*\n\s*'public\.admin_auth_trigger_status\(\)'/);
  assert.match(SQL16.split('-- ROLLBACK (manual')[1], /get_my_recovery_code_status\(\)/);
  assert.match(SQL19, /'public\.get_my_recovery_code_status\(\)', true, false, true/);
  const dash = fs.readFileSync(path.join(ROOT, 'src/admin/Dashboard.jsx'), 'utf8');
  assert.match(dash, /<RecoveryCodesGate>\s*<DashboardShell/);
  const gate = fs.readFileSync(path.join(ROOT, 'src/admin/iam/RecoveryCodesGate.jsx'), 'utf8');
  assert.match(gate, /Number\(s\.remaining\) === 0 \? 'required'/);
  assert.match(gate, /mandatory onSaved/);
});

await test('Onboarding lands on /control-room; admin login reset never reveals whether an account exists', () => {
  const router = fs.readFileSync(path.join(ROOT, 'src/admin/AdminRouter.jsx'), 'utf8');
  assert.match(router, /replaceState\(null, '', '\/control-room'\)/);
  const login = fs.readFileSync(path.join(ROOT, 'src/admin/Login.jsx'), 'utf8');
  assert.match(login, /If that address belongs to an account/);
  assert.match(login, /catch \{\s*\/\* deliberately ignored/);
  assert.equal(evaluateAdminAccess({ assignmentError: { code: 'PGRST205' } }).schemaMissing, true);
  assert.equal(evaluateAdminAccess({ assignmentError: { code: '42703' } }).schemaMissing, true);
  assert.equal(evaluateAdminAccess({ assignmentError: { code: '42501', message: 'x' } }).ok, false);
});

await test('Temporary password: bootstrap locks the account until Supabase Auth records a new password', () => {
  const boot = fnText(SQL16, 'bootstrap_primary_super_admin');
  assert.match(boot, /v_status := 'password_change_required'/);
  assert.match(boot, /exists \(select 1 from public\.admin_password_events where user_id = v_user\.id\)/);
  assert.match(boot, /values \(v_user\.id, 'super_admin', true, true, true, v_status/);
  assert.match(boot, /password-change trigger on auth\.users is not installed/, 'fails closed without the trigger');
  assert.match(SQL16, /check \(onboarding_status in \('invited', 'active', 'password_change_required'\)\)/);
  const trig = fnText(SQL16, 'fn_auth_password_changed');
  assert.match(trig, /set onboarding_status = 'active', activated_at = now\(\)\s*\n\s*where user_id = new\.id and onboarding_status = 'password_change_required'/);
  assert.match(trig, /mandatory_password_change_completed/);
  // Every permission path requires 'active', so the locked account gets nothing.
  assert.match(fnText(SQL15, '_admin_member_role'), /ara\.onboarding_status = 'active'/);
  assert.match(fnText(SQL15, '_admin_effective_permissions'), /ara\.onboarding_status = 'active'/);
  assert.match(SQL16.split('-- ROLLBACK (manual')[1], /check \(onboarding_status in \('invited', 'active'\)\)/);
  assert.match(SQL19, /temporary_password_change_enforced/);
  assert.ok(!/@gmail\.com|Sunil@/i.test(SQL16 + sqlFile('18_') + SQL19), 'no real email or password in SQL');

  const d = evaluateAdminAccess({
    profile: { role: 'admin', account_status: 'active' },
    assignment: { role_key: 'super_admin', is_active: true, onboarding_status: 'password_change_required' }
  });
  assert.equal(d.ok, false);
  assert.equal(d.passwordChange, true);
  const router = fs.readFileSync(path.join(ROOT, 'src/admin/AdminRouter.jsx'), 'utf8');
  assert.match(router, /access\.onboarding \|\| access\.passwordChange/);
  assert.match(router, /mode=\{access\.passwordChange \? 'change' : 'setup'\}/);
  const setup = fs.readFileSync(path.join(ROOT, 'src/admin/AdminSetup.jsx'), 'utf8');
  assert.match(setup, /signInWithPassword\(\{ email: user\?\.email, password: current \}\)/, 'current password re-checked by Supabase Auth');
  assert.match(setup, /current === password/, 'temporary password cannot be reused');
  assert.match(setup, /autoComplete="current-password"/);
});

await test('Admin password reset returns to /control-room and applies the admin password policy', async () => {
  const auth = fs.readFileSync(path.join(ROOT, 'src/lib/auth.js'), 'utf8');
  assert.match(auth, /export async function resetPassword\(email, returnPath = null\)/);
  // Security audit SEC-01: the prefix-only regex was replaced by the stricter shared check
  // (also rejects "/\host" and tab/newline tricks); behaviour is unit-tested in test_security.mjs.
  assert.ok(auth.includes('safeInternalPath(returnPath, null)'), 'only same-site paths');
  assert.match(fs.readFileSync(path.join(ROOT, 'src/admin/Login.jsx'), 'utf8'), /resetPassword\(addr, '\/control-room'\)/);
  const acc = fs.readFileSync(path.join(ROOT, 'src/modules/design_team/pages/AccountPages.jsx'), 'utf8');
  assert.match(acc, /adminReturn = from === '\/control-room'/);
  assert.match(acc, /passwordProblems\(form\.password/);
  assert.match(fs.readFileSync(path.join(ROOT, 'src/lib/authFlow.js'), 'utf8'), /otp_expired/);
  assert.match(acc, /opened in a different browser/);
  assert.ok(acc.includes("resolveReturnPath(nextQuery || location.state?.from, '/')"), 'no protocol-relative / backslash open redirect');
  assert.match(fs.readFileSync(path.join(ROOT, 'src/lib/authFlow.js'), 'utf8'), /const path = safeInternalPath\(raw, fallback\);/);
  const { safeInternalPath } = await import('../src/lib/safeRedirect.js');
  const { resolveReturnPath } = await import('../src/lib/authFlow.js');
  for (const bad of ['//evil.example', '/\\evil.example', '/\t/evil.example']) {
    assert.equal(safeInternalPath(bad, '/'), '/', bad);
    assert.equal(resolveReturnPath(bad, '/'), '/', bad);
  }
  assert.equal(resolveReturnPath('/control-room', '/'), '/control-room');
});

await test('Control Room sign-in errors are accurate, non-enumerating and never log secrets', async () => {
  const m = await import('../src/admin/signInErrors.js');
  const inv = m.describeAdminSignInError({ name: 'AuthApiError', status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' });
  assert.equal(inv.kind, 'invalid_credentials');
  assert.equal(inv.countsAsAttempt, true, 'wrong credentials still count toward the lockout');
  assert.ok(!/no account|not found|does not exist|wrong password/i.test(inv.message + inv.hint), 'never reveals whether the account exists');
  assert.match(inv.hint, /separate accounts/);
  assert.equal(m.describeAdminSignInError({ message: 'Invalid login credentials', status: 400 }).kind, 'invalid_credentials', 'older servers without error codes');
  for (const [e, kind] of [
    [{ name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' }, 'network'],
    [{ status: 429, code: 'over_request_rate_limit', message: 'Request rate limit reached' }, 'rate_limited'],
    [{ status: 400, code: 'email_not_confirmed', message: 'Email not confirmed' }, 'email_unconfirmed'],
    [{ status: 500, code: 'unexpected_failure', message: 'Database error querying schema' }, 'service']
  ]) {
    const d = m.describeAdminSignInError(e);
    assert.equal(d.kind, kind);
    assert.equal(d.countsAsAttempt, false, `${kind} is not a password attempt`);
  }
  assert.equal(m.describeAdminSignInError({ status: 400, code: 'something_new', message: 'x' }).countsAsAttempt, true, 'unknown errors fail closed');
  const diag = m.signInDiagnostics({ status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' }, 'invalid_credentials', 'https://nyeuhreixmpajemmhhwb.supabase.co', 'production');
  assert.deepEqual(Object.keys(diag).sort(), ['code', 'env', 'kind', 'project', 'status']);
  assert.equal(diag.project, 'nyeuhreixmpajemmhhwb');
  const login = fs.readFileSync(path.join(ROOT, 'src/admin/Login.jsx'), 'utf8');
  assert.match(login, /describeAdminSignInError\(error\)/);
  const logs = [...login.matchAll(/console\.\w+\(([^;]*)\);/g)].map((x) => x[1]);
  assert.ok(logs.length >= 1 && logs.every((l) => !/password|email|token|session|code\b/i.test(l.replace(/signInDiagnostics\(error, info\.kind, import\.meta\.env\.VITE_SUPABASE_URL, import\.meta\.env\.VITE_APP_ENV\)/, ''))), 'logs carry no secrets');
  assert.ok(!/localStorage\.setItem\([^)]*password/i.test(login), 'password never stored');
});

await test('Admin session start can never hang on "Starting secure admin session"', async () => {
  const router = fs.readFileSync(path.join(ROOT, 'src/admin/AdminRouter.jsx'), 'utf8');
  const start = router.indexOf('register the server-side admin session');
  const effect = router.slice(start, router.indexOf('async function hardSignOut', start));
  // The root cause: a cleanup flag in an effect that depends on the state it sets.
  assert.ok(!/return \(\) => \{ cancelled = true; \};/.test(effect), 'no self-cancelling cleanup');
  assert.match(effect, /const attempt = \+\+sessionAttempt\.current;/);
  assert.match(effect, /withTimeout\(getMyAdminAccess\(\), SESSION_START_TIMEOUT_MS/);
  assert.match(effect, /withTimeout\(touchAdminSession\(navigator\.userAgent\), SESSION_START_TIMEOUT_MS/);
  assert.match(effect, /if \(!stale\(\)\) setAdminSession\(\{ state: 'error'/);
  assert.match(router, /sessionAttempt\.current \+= 1; \/\/ drop any in-flight start for the previous user/);
  assert.match(router, /title="Secure session unavailable"[\s\S]*Retry[\s\S]*Sign out/);
  const { sessionStartError } = await import('../src/admin/adminAccess.js');
  assert.match(sessionStartError(new Error('MFA verification (aal2) is required before starting an admin session.')), /Two-factor verification is not complete/);
  assert.match(sessionStartError(new Error('Not an active administrator.')), /no active administrator role/);
  assert.match(sessionStartError(new Error('Starting the admin session timed out — check your connection to Supabase.')), /Press Retry/);
  assert.match(sessionStartError(new Error('Failed to fetch')), /could not be reached/);
  assert.equal(sessionStartError(new Error('Custom server reason')), 'Custom server reason');
  const gate = fs.readFileSync(path.join(ROOT, 'src/admin/iam/RecoveryCodesGate.jsx'), 'utf8');
  assert.match(gate, /Promise\.race\(\[\s*getMyRecoveryCodeStatus\(\)/, 'recovery-code check has a timeout');
});

await test('Customer auth links: each code is exchanged once and removed from the address bar', () => {
  const acc = fs.readFileSync(path.join(ROOT, 'src/modules/design_team/pages/AccountPages.jsx'), 'utf8');
  assert.match(acc, /const consumedAuthCodes = new Set\(\);/);
  const h = acc.indexOf('stripAuthParams(location.search)');
  const i = acc.indexOf('if (consumedAuthCodes.has(parsed.code)) return;');
  const j = acc.indexOf('supabase.auth.exchangeCodeForSession(parsed.code)');
  assert.ok(i > 0 && j > i, 'guard runs before the exchange');
  assert.ok(h > 0 && h < i, 'code removed from the address bar before exchange');
  assert.match(fs.readFileSync(path.join(ROOT, 'src/lib/authFlow.js'), 'utf8'), /const AUTH_PARAM_KEYS = \['code',/);
});

await test('Production admin-recovery SQL package is generated from the reviewed sources and is fail-closed', async () => {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/build_production_sql.mjs'), '--check'], { encoding: 'utf8' });
  assert.match(out, /production SQL package up to date \(18 files\)/);
  const dir = path.join(ROOT, 'ANTHARIKSHA_PRODUCTION_SQL');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql'));
  for (const f of files) {
    const t = fs.readFileSync(path.join(dir, f), 'utf8');
    assert.ok(!/[A-Za-z0-9._%+-]+@(?!example\.)[A-Za-z0-9.-]+\.[a-z]{2,}/.test(t.replace(/__ADMIN_EMAIL__/g, '')), `${f}: no real email address`);
    assert.ok(!/sb_secret_|service_role_key\s*=|eyJhbGciOi/.test(t), `${f}: no keys`);
    assert.match(t, /TARGET\s+: Anthariksha Trekkers PRODUCTION/, `${f}: production header`);
    if (/CLASSIFICATION : PRODUCTION MIGRATION/.test(t)) {
      assert.match(t, /PRODUCTION GATE \(zero changes\): this is not the production database/, `${f}: identity gate`);
      assert.match(t, /objects outside Anthariksha changed/, `${f}: other-application fingerprint`);
      assert.match(t, /trek records changed/, `${f}: trek preservation`);
      assert.equal((t.match(/^begin;$/gm) || []).length, 1, `${f}: one transaction`);
      assert.equal((t.match(/^commit;$/gm) || []).length, 1, `${f}: one commit`);
    }
  }
  const p05 = fs.readFileSync(path.join(dir, files.find((f) => f.includes('_05_'))), 'utf8');
  assert.ok(!/^alter default privileges/m.test(p05), 'P05 changes no default privileges permanently');
  assert.ok(!/^revoke create on schema public/m.test(p05), 'P05 leaves the shared schema ACL alone');
  const boot = fs.readFileSync(path.join(dir, files.find((f) => f.includes('_13_'))), 'utf8');
  assert.match(boot, /v_email\s+text := '__ADMIN_EMAIL__';/, 'bootstrap holds a placeholder only');
  assert.match(boot, /public\.bootstrap_primary_super_admin\(v_email, v_username\)/);
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
