// Static checks for SQL steps 58–65 (research approval, online payments, reporting, staging price
// reconciliation, research data public-access fix). Implementation-level only; nothing is executed against any database.
// Optional: set CATALOGUE_SQL_SIM to the local PostgreSQL simulation folder to also run the
// simulations of these steps (kept outside the repository).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const resolveSqlPath = (f) => {
  for (const dir of ['ANTHARIKSHA_STAGING_SQL', 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION', 'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS']) {
    const p = path.join(ROOT, dir, f);
    if (fs.existsSync(p)) return p;
  }
  return path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL', f);
};
const SQL = (f) => fs.readFileSync(resolveSqlPath(f), 'utf8');
const strip = (s) => s.replace(/--[^\n]*/g, '');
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
const F = {
  m58: '58_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_MIGRATION.sql',
  r58: '58R_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_ROLLBACK.sql',
  v59: '59_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_VERIFICATION.sql',
  m60: '60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql',
  r60: '60R_ONLINE_PAYMENT_GATEWAY_ROLLBACK.sql',
  v61: '61_ONLINE_PAYMENT_GATEWAY_VERIFICATION.sql',
  m62: '62_OPERATIONS_REPORTING_MIGRATION.sql',
  r62: '62R_OPERATIONS_REPORTING_ROLLBACK.sql',
  v63: '63_OPERATIONS_REPORTING_VERIFICATION.sql',
  m64: '64_STAGING_PRICE_RECONCILIATION.sql',
  r64: '64R_STAGING_PRICE_RECONCILIATION_ROLLBACK.sql',
  m65: '65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql',
  r65: '65R_RESEARCH_DATA_PUBLIC_ACCESS_FIX_ROLLBACK.sql'
};

await test('every step 58–64 file exists, is one transaction (or read-only) and carries no project reference', () => {
  // Any concrete project host or bare 20-letter project ref (placeholders such as <staging-ref> are fine).
  const refs = /\b[a-z]{20}\.supabase\.co\b|(?<![<\w-])[a-z]{20}(?![\w>-])/;
  for (const f of Object.values(F)) {
    const s = SQL(f);
    assert.ok(!refs.test(s), `${f} names a project`);
    if (/VERIFICATION/.test(f)) {
      assert.ok(!/\b(insert\s+into|update\s+public|delete\s+from|drop\s|alter\s|create\s|truncate)\b/i.test(strip(s)), `${f} must be read-only`);
    } else {
      assert.match(s, /^begin;$/m, f);
      assert.match(s, /^commit;$/m, f);
    }
  }
});
await test('no step 58–64 migration deletes or truncates rows; drops appear only in rollbacks', () => {
  for (const f of [F.m58, F.m60, F.m62, F.m64, F.m65]) {
    const s = strip(SQL(f));
    assert.ok(!/\bdelete\s+from\b|\btruncate\b|\bdrop\s+table\b/i.test(s), f);
  }
  for (const f of [F.r58, F.r60, F.r62, F.r64, F.r65]) assert.ok(!/\bdelete\s+from\b|\btruncate\b/i.test(strip(SQL(f))), f);
});

// ── 58 / 59 ─────────────────────────────────────────────────────────────────
await test('58: research is stored apart from trips; tables locked to staff RPCs', () => {
  const s = SQL(F.m58);
  for (const t of ['research_sources', 'research_candidates', 'research_candidate_sources', 'research_price_observations', 'research_review_events']) {
    assert.match(s, new RegExp(`create table if not exists public\\.${t} \\(`));
  }
  assert.match(s, /revoke all on table public\.%I from public, anon, authenticated/);
  assert.ok(!/grant (select|insert|update|delete)[^;]*research_/i.test(s));
  assert.ok(!/insert into public\.treks[\s\S]*?admin_research_import/.test(s.split('create or replace function public.admin_research_promote')[0]),
    'only promotion may insert a trip');
});
await test('58: import refuses copied-content fields, long text and rows without an https source', () => {
  const s = SQL(F.m58);
  for (const k of ['description', 'itinerary', 'faq', 'faqs', 'cancellation_policy', 'refund_policy', 'inclusions', 'exclusions', 'photos', 'highlights']) {
    assert.match(s, new RegExp(`'${k}'`));
  }
  assert.match(s, /char_length\(e\.value #>> '\{\}'\) > 200/);
  assert.match(s, /every row needs an https source URL/);
  assert.match(s, /v_match\.confidence = 'exact'[\s\S]{0,120}continue;/);
});
await test('58: approval needs every review stage; promotion creates a hidden, unbookable, unpriced draft', () => {
  const s = SQL(F.m58);
  assert.match(s, /when p_status = 'approved' then c\.review_status = 'commercial_verification_pending'/);
  assert.match(s, /'promoted' only through admin_research_promote/);
  assert.match(s, /if c\.review_status <> 'approved' then/);
  assert.match(s, /p_original_content_confirmed is not true/);
  const promote = s.slice(s.indexOf('create or replace function public.admin_research_promote'));
  assert.match(promote, /true, false, false, 'coming_soon', 'draft', 'per_person', 'INR'/);
  assert.match(promote, /null, '\[\]'::jsonb, '\[\]'::jsonb, '\[\]'::jsonb, '\[\]'::jsonb,/);
  assert.match(s, /perform public\._require_admin_step_up\(\);[\s\S]*perform public\._require_admin_step_up\(\);[\s\S]*perform public\._require_admin_step_up\(\);/);
  assert.match(s, /Research review history cannot be changed/);
});
await test('58R drops research tables only when empty; 59 has 12 checks incl. R-07', () => {
  const r = SQL(F.r58);
  assert.match(r, /if v_rows = 0 then\s+drop table if exists public\.research_review_events;/);
  const v = SQL(F.v59);
  for (let i = 1; i <= 12; i++) assert.match(v, new RegExp(`'R-${String(i).padStart(2, '0')} `));
  assert.match(v, /source_kind, ''\) = 'research_import'/);
});

// ── 62 / 63 ─────────────────────────────────────────────────────────────────
await test('62: reporting is read-only, staff-gated and stable', () => {
  const s = strip(SQL(F.m62));
  assert.ok(!/\binsert\s+into\b|\bupdate\s+public\.|\bcreate\s+table\b|\balter\s+table\b/i.test(s));
  assert.equal((s.match(/if not public\.fn_can_view_ticketing\(\) then/g) || []).length, 2);
  assert.equal((s.match(/language plpgsql stable security definer set search_path = pg_catalog, pg_temp/g) || []).length, 2);
  for (const rep of ['revenue_by_trip', 'payments', 'outstanding', 'refunds', 'cancellations', 'coupons', 'departures', 'collections', 'enquiry_funnel']) {
    assert.match(s, new RegExp(`when '${rep}' then`));
  }
  assert.match(s, /right\(p\.payment_reference, 4\)/);
  assert.match(SQL(F.v63), /'RP-05 /);
});

// ── 64 ──────────────────────────────────────────────────────────────────────
await test('64: changes only Kudremukh 2000→4499 and Coorg 7997→6999, and only from those exact values', () => {
  const s = SQL(F.m64);
  assert.match(s, /insert into _s64_plan values \('kudremukh', 2000, 4499\), \('coorg', 7997, 6999\);/);
  assert.match(s, /if t\.price is distinct from p\.old_price or t\.offer_price is not null then/);
  assert.match(s, /NEVER RUN ON\s+: Production/);
  assert.match(s, /owner approval/i);
  assert.match(s, /change_set, table_name, row_id, before_row\)\s+select '64-price-reconciliation'/);
  assert.ok(!/gokarna/i.test(strip(s)), 'Gokarna prices are not touched');
  assert.ok(!/availability_status\s*=|bookable\s*=|is_open\s*=|publication_status\s*=/.test(strip(s)));
  const r = SQL(F.r64);
  assert.match(r, /distinct on \(table_name, row_id\)[\s\S]*order by table_name, row_id, id/);
  assert.match(r, /where change_set = '64-price-reconciliation'/);
});
await test('54R and 64R restore only their own change sets', () => {
  assert.match(SQL('54R_PRIORITY_CATALOGUE_STATUS_ROLLBACK.sql'), /where change_set = '54-priority-catalogue'/);
  assert.match(SQL(F.r64), /where change_set = '64-price-reconciliation'/);
});

await test('65: only the visitor policy on accommodations changes; unverified research is hidden; 65R restores step 55', () => {
  const s = strip(SQL(F.m65));
  assert.ok(!/\binsert\s+into\b|\bupdate\s+public\.|\balter\s+table\b|\bcreate\s+table\b/i.test(s));
  assert.match(s, /using \(is_active and verification_status in \('verified', 'approved_for_publication'\)\)/);
  assert.match(strip(SQL(F.r65)), /for select to anon, authenticated using \(is_active\);/);
});
// ── Optional simulations ────────────────────────────────────────────────────
const sim = process.env.CATALOGUE_SQL_SIM;
if (sim) {
  await test('5.2 PostgreSQL simulation of steps 58/59/58R, 60/61/60R (with and without 47), 62/63/62R, 64/64R', () => {
    for (const [script, env] of [['t_step58.mjs', {}], ['t_step60.mjs', {}], ['t_step60.mjs', { WITH47: '1' }], ['t_step62.mjs', {}], ['t_step64.mjs', {}], ['t_step65.mjs', {}]]) {
      const r = spawnSync(process.execPath, [script], { cwd: sim, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 900000 });
      const last = (r.stdout || '').trim().split('\n').pop();
      const m = /^(\d+)\/(\d+) PASS$/.exec(last || '');
      assert.ok(m && m[1] === m[2], `${script} ${JSON.stringify(env)}: ${last || r.stderr}`);
      console.log(`  ${script}${env.WITH47 ? ' (with step 47)' : ''}: ${last}`);
    }
  });
} else {
  console.log('SKIP: 5.2 PostgreSQL simulation (set CATALOGUE_SQL_SIM to the harness folder to run it)');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
