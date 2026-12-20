// Permanent regression tests for the Final Security Remediation Sprint:
//   - F-SEC-02: Fail-closed CORS allowlist in admin-secure-ops & payment-gateway
//   - F-SEC-04: Plan-scoped private `ops-evidence` storage policies (Steps 99, 102, 102V, 102R)
//   - F-SEC-01 / F-SEC-03: Confirm zero unapproved privilege broadening in authz.ts
//
// Runs completely offline using mocks and static SQL/source verification.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  handleAdminSecureOpsRequest,
  corsHeadersFor as adminCorsHeadersFor,
  parseAllowedOrigins as adminParseAllowedOrigins
} from '../supabase/functions/admin-secure-ops/handler.ts';
import {
  handlePaymentGatewayRequest,
  corsHeadersFor as payCorsHeadersFor,
  parseAllowedOrigins as payParseAllowedOrigins
} from '../supabase/functions/payment-gateway/handler.ts';
import {
  VALID_ADMIN_ROLE_KEYS,
  ACTION_ALLOWED_ROLES,
  STEP_UP_REQUIRED_ACTIONS
} from '../supabase/functions/admin-secure-ops/authz.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n`, err);
    process.exitCode = 1;
  }
}

const ALLOWED = 'https://antharikshatrekkers.com, https://staging.antharikshatrekkers.com/';

function makeAdminDeps(envOverrides = {}) {
  const env = {
    SUPABASE_URL: 'https://example.supabase.test',
    SUPABASE_ANON_KEY: 'anon',
    SUPABASE_SERVICE_ROLE_KEY: 'service',
    ALLOWED_ORIGINS: ALLOWED,
    ...envOverrides
  };
  return {
    getEnv: (k) => env[k],
    createClient: () => {
      throw new Error('should not be reached before auth/CORS checks');
    },
    checkRateLimit: () => true,
    sendViaResend: async () => ({}),
    sendViaSmtp: async () => ({})
  };
}

function makePayDeps(envOverrides = {}) {
  const env = {
    SUPABASE_URL: 'https://example.supabase.test',
    SUPABASE_ANON_KEY: 'anon',
    SUPABASE_SERVICE_ROLE_KEY: 'service',
    PAYMENTS_ENABLED: 'false',
    ALLOWED_ORIGINS: ALLOWED,
    ...envOverrides
  };
  return {
    getEnv: (k) => env[k],
    createClient: () => {
      throw new Error('should not be reached before auth/CORS checks');
    },
    checkRateLimit: () => true,
    fetch: async () => {
      throw new Error('unexpected fetch');
    }
  };
}

// Mirror of public.fn_ops_evidence_plan_id(text) for negative/positive path matrix checks
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function parseEvidencePlanId(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  if (
    name.startsWith('/')
    || name.includes('\\')
    || name.includes('//')
    || name.includes('\0')
    || name.includes('\n')
    || name.includes('\r')
  ) return null;
  const parts = name.split('/');
  if (parts.length !== 3) return null;
  if (parts[0] !== 'plans') return null;
  if (!parts[2].trim() || parts[2].trim() !== parts[2] || parts[2] === '.' || parts[2] === '..') return null;
  return UUID_RE.test(parts[1]) ? parts[1] : null;
}

// ── 1. Edge Function CORS Allowlist (F-SEC-02) ───────────────────────────────
const HANDLERS = [
  {
    name: 'admin-secure-ops',
    url: 'https://example.supabase.test/functions/v1/admin-secure-ops',
    handle: handleAdminSecureOpsRequest,
    corsFor: adminCorsHeadersFor,
    parseAllowed: adminParseAllowedOrigins,
    makeDeps: makeAdminDeps
  },
  {
    name: 'payment-gateway',
    url: 'https://example.supabase.test/functions/v1/payment-gateway',
    handle: handlePaymentGatewayRequest,
    corsFor: payCorsHeadersFor,
    parseAllowed: payParseAllowedOrigins,
    makeDeps: makePayDeps
  }
];

for (const h of HANDLERS) {
  await test(`${h.name}: approved origin echoed; auth still enforced; no credentials header`, async () => {
    const req = new Request(h.url, {
      method: 'POST',
      headers: {
        Origin: 'https://staging.antharikshatrekkers.com',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ action: 'config' })
    });
    const res = await h.handle(req, h.makeDeps());
    assert.equal(res.status, 401, 'CORS must not bypass bearer-token auth');
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://staging.antharikshatrekkers.com');
    assert.equal(res.headers.get('Vary'), 'Origin');
    assert.equal(res.headers.get('Access-Control-Allow-Credentials'), null);
    assert.match(res.headers.get('Access-Control-Allow-Headers') || '', /authorization/i);
    assert.match(res.headers.get('Access-Control-Allow-Methods') || '', /POST/i);
    assert.match(res.headers.get('Access-Control-Allow-Methods') || '', /OPTIONS/i);

    // Trailing slash / uppercase scheme+host normalize cleanly to canonical origin
    const canon = h.corsFor('HTTPS://ANTHARIKSHATREKKERS.COM/', ALLOWED);
    assert.equal(canon['Access-Control-Allow-Origin'], 'https://antharikshatrekkers.com');
  });

  await test(`${h.name}: unapproved, lookalike, and null origins rejected with 403 and no ACAO`, async () => {
    for (const badOrigin of [
      'https://evil.example',
      'https://antharikshatrekkers.com.evil.example',
      'https://sub.antharikshatrekkers.com',
      'http://antharikshatrekkers.com',
      'null'
    ]) {
      const req = new Request(h.url, {
        method: 'POST',
        headers: {
          Origin: badOrigin,
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ action: 'config' })
      });
      const res = await h.handle(req, h.makeDeps());
      assert.equal(res.status, 403, `Expected 403 for origin ${badOrigin}`);
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), null, `No ACAO for ${badOrigin}`);
      assert.equal(res.headers.get('Vary'), 'Origin');
      assert.equal(res.headers.get('Access-Control-Allow-Credentials'), null);
    }
  });

  await test(`${h.name}: missing Origin proceeds to auth without emitting ACAO wildcard`, async () => {
    const req = new Request(h.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'config' })
    });
    const res = await h.handle(req, h.makeDeps());
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(res.headers.get('Vary'), 'Origin');
  });

  await test(`${h.name}: OPTIONS preflight handles approved (204), unapproved (403), and missing Origin (204)`, async () => {
    const okRes = await h.handle(
      new Request(h.url, {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://antharikshatrekkers.com',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'authorization, content-type'
        }
      }),
      h.makeDeps()
    );
    assert.equal(okRes.status, 204);
    assert.equal(okRes.headers.get('Access-Control-Allow-Origin'), 'https://antharikshatrekkers.com');
    assert.equal(okRes.headers.get('Access-Control-Allow-Credentials'), null);
    assert.match(okRes.headers.get('Access-Control-Allow-Headers') || '', /authorization/i);
    assert.match(okRes.headers.get('Access-Control-Allow-Methods') || '', /OPTIONS/i);

    const badRes = await h.handle(
      new Request(h.url, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }),
      h.makeDeps()
    );
    assert.equal(badRes.status, 403);
    assert.equal(badRes.headers.get('Access-Control-Allow-Origin'), null);

    const noOriginRes = await h.handle(new Request(h.url, { method: 'OPTIONS' }), h.makeDeps());
    assert.equal(noOriginRes.status, 204);
    assert.equal(noOriginRes.headers.get('Access-Control-Allow-Origin'), null);
    assert.equal(noOriginRes.headers.get('Vary'), 'Origin');
  });

  await test(`${h.name}: unset, wildcard '*', and malformed ALLOWED_ORIGINS fail closed`, async () => {
    const parsed = h.parseAllowed('*, javascript:alert(1), https://ok.example/path, https://u:p@ok.example, https://good.example/');
    assert.deepEqual([...parsed], ['https://good.example']);

    for (const raw of ['', '   ', '*', '*, https://evil.example/path']) {
      const res = await h.handle(
        new Request(h.url, {
          method: 'POST',
          headers: { Origin: 'https://antharikshatrekkers.com', 'Content-Type': 'application/json' },
          body: '{}'
        }),
        h.makeDeps({ ALLOWED_ORIGINS: raw })
      );
      assert.equal(res.status, 403, `Expected 403 when ALLOWED_ORIGINS=${JSON.stringify(raw)}`);
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
    }
  });
}

await test('Edge Functions contain zero wildcard Access-Control-Allow-Origin or credentials-true headers', () => {
  for (const rel of [
    'supabase/functions/admin-secure-ops/handler.ts',
    'supabase/functions/payment-gateway/handler.ts',
    'supabase/functions/whatsapp-messaging/handler.ts'
  ]) {
    const codeOnly = read(rel)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.ok(!/['"]Access-Control-Allow-Origin['"]\s*:\s*['"]\*['"]/.test(codeOnly), `${rel} must not set wildcard ACAO`);
    assert.ok(!/Access-Control-Allow-Credentials/i.test(codeOnly), `${rel} must not set Access-Control-Allow-Credentials`);
  }
});

// ── 2. Trek Lead Evidence Storage Hardening (F-SEC-04) ───────────────────────
await test('Step 102P, 102, 102A, 102V, 102R and updated Step 99 enforce private plan-scoped ops-evidence policies', () => {
  const s99 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99_TREK_LEAD_OPERATIONS_SUITE.sql');
  const s102p = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102P_OPS_EVIDENCE_STORAGE_PREFLIGHT.sql');
  const s102 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102_OPS_EVIDENCE_STORAGE_HARDENING.sql');
  const s102a = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102A_FIX_CHR0_RUNTIME_BUG.sql');
  const s102v = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql');
  const s102r = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/102R_OPS_EVIDENCE_STORAGE_HARDENING_ROLLBACK.sql');

  // Guard against Step 102 defects (invalid position(), broken LIKE backslash, fatal chr(0)) across all related SQL files
  for (const [label, sql] of [['99', s99], ['102P', s102p], ['102', s102], ['102A', s102a], ['102V', s102v], ['102R', s102r]]) {
    const noComments = sql.replace(/--.*$/gm, '');
    assert.ok(!/pg_catalog\.position\s*\(/i.test(noComments), `${label} must not use invalid pg_catalog.position(... in ...) syntax`);
    assert.ok(!/like\s+'%\\%'/i.test(noComments), `${label} must not use broken LIKE '%\\%' backslash escape pattern`);
    assert.ok(!/\bchr\s*\(\s*0\s*\)/i.test(noComments), `${label} must not call chr(0) (raises ERROR 54000: null character not permitted)`);
  }

  // 102P preflight must be read-only and must not call fn_ops_evidence_plan_id directly
  const pNoComments = s102p.replace(/--.*$/gm, '');
  const pNoStrings = pNoComments.replace(/'[^']*'/g, "''");
  assert.ok(!/\b(insert|update|delete|drop|alter|create|truncate)\b/i.test(pNoComments), '102P must be pure read-only');
  assert.ok(!/public\.fn_ops_evidence_plan_id\s*\(/i.test(pNoStrings), '102P must not call fn_ops_evidence_plan_id directly when absent');
  for (const section of ['01_prerequisites', '02_migration_state', '03_bucket', '04_helper_fn', '05_storage_policies', '06_photo_policies', '07_existing_objects']) {
    assert.ok(s102p.includes(`'${section}'`), `102P must report section ${section}`);
  }

  // 102A minimal function-only patch must not modify policies, buckets, or tables
  assert.match(s102a, /uygidabjpzbcmmgwnrku/);
  assert.ok(!/nyeuhreixmpajemmhhwb/.test(s102a), '102A must not reference production ref');
  assert.ok(!/\b(create policy|drop policy|insert into|update |delete from|alter table)\b/i.test(s102a.replace(/--.*$/gm, '')), '102A must only patch fn_ops_evidence_plan_id');
  assert.match(s102a, /revoke all on function public\.fn_ops_evidence_plan_id\(text\) from public,\s*anon/i);

  for (const [label, sql] of [['99', s99], ['102', s102], ['102A', s102a]]) {
    assert.match(sql, /create or replace function public\.fn_ops_evidence_plan_id/i, `${label} defines safe path parser`);
    assert.match(sql, /immutable[\s\S]*set search_path = pg_catalog, pg_temp/i, `${label} pins immutable search_path`);
    assert.match(sql, /pg_catalog\.strpos\(p_name,\s*pg_catalog\.chr\(92\)\)/i, `${label} rejects backslash with chr(92)`);
    assert.match(sql, /pg_catalog\.strpos\(p_name,\s*pg_catalog\.chr\(10\)\)/i, `${label} rejects LF with strpos`);
    assert.match(sql, /pg_catalog\.strpos\(p_name,\s*pg_catalog\.chr\(13\)\)/i, `${label} rejects CR with strpos`);
    assert.match(sql, /pg_catalog\.left\(p_name,\s*1\)\s*=\s*'\/'/i, `${label} rejects leading slash`);
    assert.match(sql, /revoke all on function public\.fn_ops_evidence_plan_id\(text\) from public,\s*anon/i, `${label} revokes public and anon execute`);
  }

  for (const [label, sql] of [['99', s99], ['102', s102]]) {
    assert.match(sql, /set\s+public\s*=\s*false/i, `${label} keeps ops-evidence private`);
    assert.match(sql, /file_size_limit\s*=\s*5242880/i, `${label} keeps 5MB size limit`);

    // SELECT & INSERT must scope Trek Leads via fn_ops_evidence_plan_id + fn_lead_can_access_plan inside CASE
    assert.match(sql, /create policy ops_evidence_auth_upload on storage\.objects[\s\S]*for insert to authenticated[\s\S]*case[\s\S]*fn_ops_evidence_plan_id\(name\) is not null[\s\S]*fn_lead_can_access_plan/i, `${label} scopes INSERT`);
    assert.match(sql, /create policy ops_evidence_auth_read on storage\.objects[\s\S]*for select to authenticated[\s\S]*case[\s\S]*fn_ops_evidence_plan_id\(name\) is not null[\s\S]*fn_lead_can_access_plan/i, `${label} scopes SELECT`);

    // UPDATE & DELETE must be admin/ops-manager only
    const updMatch = sql.match(/create policy ops_evidence_admin_update[\s\S]*?;/i);
    const delMatch = sql.match(/create policy ops_evidence_admin_delete[\s\S]*?;/i);
    assert.ok(updMatch && !/fn_lead_can_access_plan/.test(updMatch[0]) && /fn_can_manage_trek_operations\(\)/.test(updMatch[0]), `${label} UPDATE admin-only`);
    assert.ok(delMatch && !/fn_lead_can_access_plan/.test(delMatch[0]) && /fn_can_manage_trek_operations\(\)/.test(delMatch[0]), `${label} DELETE admin-only`);

    // Unscoped trek_lead_profiles check must not exist anywhere in storage.objects policies
    assert.ok(!/exists\s*\(\s*select\s+1\s+from\s+public\.trek_lead_profiles\s+lp\s+where\s+lp\.user_id\s*=\s*auth\.uid\(\)\s+and\s+lp\.is_active\s*=\s*true\s*\)/i.test(sql), `${label} removed unscoped lead policy`);

    // Metadata insert binds storage_path plan UUID to plan_id
    assert.match(sql, /create policy trek_lead_photos_insert[\s\S]*storage_bucket\s*=\s*'ops-evidence'[\s\S]*fn_ops_evidence_plan_id\(storage_path\)\s*=\s*plan_id/i, `${label} binds photo metadata path to plan_id`);
  }

  // Preflight & staging targeting
  assert.match(s102, /uygidabjpzbcmmgwnrku/);
  assert.ok(!/nyeuhreixmpajemmhhwb/.test(s102), '102 must not reference production ref');
  assert.match(s102, /ABORTED \(step 102, zero changes\)/);

  // 102V structured verification output + explicit casts + format() + no ambiguous catalog concatenations
  for (const check of [
    '01_fn_exists_signature',
    '02_fn_security_attributes',
    '03_bucket_private_5mb',
    '04_storage_policies_present',
    '05_select_insert_plan_scoped',
    '06_update_delete_ops_manager_only',
    '07_no_conflicting_permissive_policies',
    '08_no_anon_or_public_ops_evidence_policy',
    '09_photos_insert_path_bound',
    '10_path_parser_test_vectors',
    '11_legacy_nonconforming_objects'
  ]) {
    assert.ok(s102v.includes(`'${check}'`), `102V must include ${check}`);
  }
  assert.match(s102v, /as expected[\s\S]*as actual[\s\S]*as ok/i);
  assert.match(s102v, /p\.provolatile::text\s+as\s+provolatile_text/i, '102V casts pg_proc.provolatile to text');
  assert.match(s102v, /p\.prosecdef::text\s+as\s+prosecdef_text/i, '102V casts pg_proc.prosecdef to text');
  assert.match(s102v, /pg_catalog\.format\(\s*'vol=%s,\s*secdef=%s,\s*cfg=%s,\s*anon=%s,\s*auth=%s'/i, '102V uses format() for fn_meta diagnostic');
  assert.match(s102v, /pg_catalog\.format\(\s*'public=%s,\s*limit=%s,\s*mimes=%s'/i, '102V uses format() for bucket_meta diagnostic');
  assert.match(s102v, /roles_arr\s*&&\s*array\['anon',\s*'public'\]::name\[\]/i, '102V checks exact role array overlap');
  assert.match(s102v, /17\/17 test vectors/i, '102V checks 17/17 path parser vectors');
  assert.ok(!/\|\|\s*(provolatile|prosecdef|anon_exec|auth_exec|public|is_public|file_size_limit)\b/i.test(s102v), '102V must never concatenate raw non-text catalog columns with ||');

  // 102R fail-closed rollback safety
  assert.match(s102r, /ABORTED \(step 102R, zero changes\)/);
  assert.match(s102r, /FAILS CLOSED/i);
  assert.ok(!/drop table|delete from|drop function if exists public\.fn_can_manage_trek_operations|drop function if exists public\.fn_lead_can_access_plan/i.test(s102r), '102R must not delete data or drop shared helpers');
});

await test('fn_ops_evidence_plan_id path rules match TrekLeadPortal upload format and block traversal', () => {
  const planId = '11111111-1111-4111-8111-111111111111';
  const portal = read('src/trekLead/TrekLeadPortal.jsx');
  assert.match(portal, /const storagePath = `plans\/\$\{activePlan\.id\}\/\$\{Date\.now\(\)\}-\$\{safeName\}`;/);
  assert.match(portal, /upsert:\s*false/);

  assert.equal(parseEvidencePlanId(`plans/${planId}/1700000000000-summit.jpg`), planId);
  assert.equal(parseEvidencePlanId(`plans/${planId}/photo..v2.png`), planId);

  for (const bad of [
    '',
    `/${planId}/photo.jpg`,
    `/plans/${planId}/photo.jpg`,
    `plans/${planId}/sub/photo.jpg`,
    `plans/${planId}/`,
    `plans/${planId}/..`,
    `plans/${planId}/.`,
    `plans/${planId}//photo.jpg`,
    `plans/${planId}\\photo.jpg`,
    `plans/not-a-uuid/photo.jpg`,
    `other/${planId}/photo.jpg`,
    `plans/${planId}/evil\0.jpg`,
    `plans/${planId}/evil\n.jpg`,
    `plans/${planId}/evil\r.jpg`,
    `plans/${planId}/ padded.jpg`
  ]) {
    assert.equal(parseEvidencePlanId(bad), null, `Expected null for malformed path: ${JSON.stringify(bad)}`);
  }
});

// ── 3. MFA & Role Boundary Guardrails (F-SEC-01 / F-SEC-03) ──────────────────
await test('No unapproved privilege broadening occurred for editor/viewer or Google integration action', () => {
  assert.ok(!VALID_ADMIN_ROLE_KEYS.has('editor'));
  assert.ok(!VALID_ADMIN_ROLE_KEYS.has('viewer'));
  assert.ok(!VALID_ADMIN_ROLE_KEYS.has('admin'), 'Option B selected: generic admin remains database-only');
  assert.deepEqual(ACTION_ALLOWED_ROLES.ops_save_google_integration, ['super_admin', 'root_infra_admin']);
  assert.ok(STEP_UP_REQUIRED_ACTIONS.has('ops_save_sender_identity'));
});

console.log(`\nSecurity remediation sprint tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
