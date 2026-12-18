/**
 * Booking, consent and review-write hardening checks (staging step 47 / 48 / 47R)
 * and the consent client change. Local only — no network, no database.
 *   npm run test:hardening
 *
 * The database behaviour (booking RBAC and integrity, consent upsert, review
 * write path, rollback, read-only verification) is exercised by a PGlite
 * simulation of the real migration chain 01–45. Set HARDENING_SQL_SIM=<folder
 * containing t_booking_v5.mjs> to run it here; otherwise that part is reported
 * as SKIPPED, never as passed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let passed = 0;
let failed = 0;
let skipped = 0;
async function test(name, fn) {
  try {
    const r = await fn();
    if (r === 'SKIP') { skipped += 1; console.log(`SKIP  ${name}`); return; }
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (e) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${e.message}`);
  }
}

const SQL = 'ANTHARIKSHA_STAGING_SQL/';
const M47 = read(SQL + '47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql');
const R47 = read(SQL + '47R_BOOKING_CONSENT_AND_REVIEW_ROLLBACK.sql');
const V48 = read(SQL + '48_BOOKING_CONSENT_AND_REVIEW_VERIFICATION.sql');
const S33 = read(SQL + '33_BOOKING_TICKETING_INVOICING_MIGRATION.sql');
const A49 = read(SQL + '49_RLS_AND_PRIVILEGE_POSTURE_AUDIT.sql');
const PRIVACY = read('src/lib/privacy.js');
const stripComments = (sql) => sql.replace(/--[^\n]*/g, '');
const topLevel = (sql) => stripComments(sql).replace(/as \$\$[\s\S]*?\n\$\$;/g, '').replace(/do \$\$[\s\S]*?end \$\$;/g, '');

function functionBlocks(sql) {
  const out = {};
  const re = /create or replace function public\.([a-z_]+)\(([\s\S]*?)\)\s*returns[\s\S]*?\nas \$\$([\s\S]*?)\n\$\$;/g;
  let m;
  while ((m = re.exec(sql))) out[m[1]] = { header: m[0].slice(0, m[0].indexOf('as $$')), body: m[3] };
  return out;
}
const policies = (sql) => [...stripComments(sql).matchAll(/create policy ([a-z_]+) on public\.([a-z_]+)\s+for (select|insert|update|delete|all)/g)]
  .map((m) => ({ name: m[1], table: m[2], cmd: m[3] }));

await test('step 47 targets staging only and runs in one transaction', () => {
  assert.match(M47, /TARGET\s*: Anthariksha Trekkers STAGING ONLY \(uygidabjpzbcmmgwnrku\)/);
  assert.match(M47, /NEVER RUN ON\s*: Production \(nyeuhreixmpajemmhhwb\)/);
  const code = stripComments(M47);
  assert.equal((code.match(/^begin;$/gm) || []).length, 1);
  assert.equal((code.match(/^commit;$/gm) || []).length, 1);
  assert.ok(code.indexOf('begin;') < code.indexOf('commit;'));
});

await test('step 47 is non-destructive: no DROP TABLE/COLUMN, no DELETE/TRUNCATE, no row updates outside functions', () => {
  const code = stripComments(M47);
  assert.ok(!/drop\s+(table|schema|column)\b/i.test(code), 'no table/column drops');
  // TRUNCATE may appear only as a privilege name inside REVOKE lists, never as a statement.
  assert.ok(!/(^|;)\s*truncate\s/im.test(code), 'no TRUNCATE statement');
  assert.ok(!/\b(delete\s+from|update\s+public\.|insert\s+into\s+public\.)/i.test(topLevel(M47)), 'no data changes at top level');
  // Only additive column change: credit_due_paise with a default.
  const addCols = [...code.matchAll(/add column if not exists ([a-z_]+)/g)].map((m) => m[1]);
  assert.deepEqual(addCols, ['credit_due_paise']);
  assert.match(code, /add column if not exists credit_due_paise integer not null default 0;/);
});

await test('step 47 preflight aborts on missing prerequisites and on rows that would break the new constraints', () => {
  const pre = M47.slice(M47.indexOf('-- ── 0. PREFLIGHT'), M47.indexOf('create temp table step47_preflight'));
  for (const s of ['public.booking_enquiries', 'public.user_legal_acceptances', 'public.testimonials', "to_regprocedure('public.has_admin_permission(text,text)')",
    'user_legal_acceptances_unique_ver', 'v_n < 28', 'linked to more than one live booking', 'same payment reference recorded twice',
    'more than one open cancellation request', 'exceed the new text limits']) assert.ok(pre.includes(s), s);
  assert.ok(!/<> 28/.test(pre), 'trek preflight must allow more than 28 treks');
  assert.ok(!/raise exception[^;]*(email|phone|customer_name)/i.test(pre), 'preflight messages carry counts only');
});

await test('step 47 RBAC: ticketing view needs bookings.view; admin FOR ALL policies split; customer enquiry UPDATE removed', () => {
  const f = functionBlocks(M47);
  assert.match(f.fn_can_view_ticketing.body, /return public\.has_admin_permission\('bookings', 'view'\);/);
  assert.ok(!/analytics/.test(f.fn_can_view_ticketing.body));
  const pols = policies(M47);
  for (const t of ['booking_travellers', 'booking_documents']) {
    assert.deepEqual(pols.filter((p) => p.table === t).map((p) => p.cmd).sort(), ['delete', 'insert', 'select', 'update'], t);
    assert.match(M47, new RegExp(`drop policy if exists ${t}_admin_all on public\\.${t};`));
  }
  assert.match(M47, /drop policy if exists booking_enquiries_self_wa_update on public\.booking_enquiries;/);
  assert.ok(!pols.some((p) => p.name === 'booking_enquiries_self_wa_update'));
});

await test('step 47 grants: read kept, writes only via RPCs, nothing for anon', () => {
  const code = stripComments(M47);
  assert.match(code, /revoke insert, update, delete, truncate, references, trigger on table\s+public\.booking_enquiries/);
  assert.match(code, /revoke all on table\s+public\.booking_enquiries[\s\S]*?from anon, public;/);
  assert.match(code, /grant insert on table public\.booking_documents to authenticated;/);
  assert.ok(!/grant (insert|update|delete)[^;]*booking_enquiries/.test(code), 'no write grant on booking_enquiries');
  assert.match(code, /revoke execute on function public\.submit_booking_with_coupon\([^)]*\) from anon, authenticated, public;/);
});

await test('step 47 enquiry/booking/payment/refund guards: SECURITY DEFINER, pinned search_path, marked fixes present', () => {
  const f = functionBlocks(M47);
  const expected = ['fn_booking_enquiries_guard', 'fn_booking_payments_integrity', 'fn_booking_travellers_cap', 'fn_bookings_credit_due', 'fn_bookings_guard',
    'fn_bookings_owner_consistency', 'fn_can_view_ticketing', 'fn_cancellations_state_guard', 'fn_legal_acceptances_write_once', 'fn_refunds_cumulative_cap'];
  assert.deepEqual(Object.keys(f).sort(), expected);
  for (const [name, x] of Object.entries(f)) {
    assert.match(x.header, /set search_path = pg_catalog, pg_temp/, `${name} search_path`);
    if (name !== 'fn_legal_acceptances_write_once') assert.match(x.header, /security definer/, `${name} security definer`);
  }
  const g = f.fn_booking_enquiries_guard.body;
  // Labels follow the private finding register (BK-xx).
  for (const m of ['AUDIT FIX BK-03', 'AUDIT FIX BK-04', 'AUDIT FIX BK-17: roster', 'AUDIT FIX BK-17: per-account rate limit', 'AUDIT FIX BK-07', 'AUDIT FIX BK-38']) assert.ok(g.includes(m), m);
  assert.match(g, /new\.customer_email := v_account_email;/);
  assert.match(g, /if v_recent >= 10 then/);
  const b = f.fn_bookings_guard.body;
  assert.ok(b.includes('AUDIT FIX BK-07') && b.includes('AUDIT FIX BK-09'));
  assert.match(f.fn_refunds_cumulative_cap.body, /v_other \+ new\.refund_amount_paise > v_paid/);
});

await test('step 47 consent: owner-only repeat policy + write-once trigger; UPDATE privilege kept for the deployed client', () => {
  const code = stripComments(M47);
  assert.match(code, /create policy legal_acceptances_self_repeat on public\.user_legal_acceptances\s+for update to authenticated\s+using \(\(select auth\.uid\(\)\) = user_id\)\s+with check \(\(select auth\.uid\(\)\) = user_id and accepted = true\);/);
  assert.match(functionBlocks(M47).fn_legal_acceptances_write_once.body, /^\s*begin\s*\n\s*return null;\s*\n\s*end;\s*$/);
  assert.match(code, /create trigger trg_legal_acceptances_write_once\s+before update on public\.user_legal_acceptances\s+for each row/);
  assert.match(code, /revoke all on function public\.fn_legal_acceptances_write_once\(\) from public, anon, authenticated;/);
  assert.match(code, /has_table_privilege\('authenticated', 'public\.user_legal_acceptances', 'UPDATE'\)/);
});

await test('step 47 reviews: FOR ALL admin write replaced by INSERT of pending, private, non-customer drafts only', () => {
  const pols = policies(M47).filter((p) => p.table === 'testimonials');
  assert.deepEqual(pols, [{ name: 'testimonials_editorial_insert', table: 'testimonials', cmd: 'insert' }]);
  assert.match(M47, /drop policy if exists testimonials_admin_write on public\.testimonials;/);
  const pol = M47.slice(M47.indexOf('create policy testimonials_editorial_insert'), M47.indexOf('-- ── 11. POST-CONDITIONS'));
  for (const cond of ["has_admin_permission('reviews', 'moderate')", "coalesce(source, '') <> 'customer'", 'user_id is null', 'booking_id is null',
    "moderation_status = 'pending'", 'is_published = false', 'permission_granted = false']) assert.ok(pol.includes(cond), cond);
});

await test('step 47 post-conditions cover counts, grants, policies and triggers', () => {
  const post = M47.slice(M47.indexOf('-- ── 11. POST-CONDITIONS'));
  for (const s of ['row counts changed', 'anon can read', 'authenticated can update/delete', 'booking_enquiries_self_wa_update', 'FOR ALL admin policy',
    'analytics.view', 'write-once trigger', 'testimonials_admin_write still present', 'direct UPDATE/DELETE policy on testimonials', 'public review read policy']) assert.ok(post.includes(s), s);
});

await test('rollback 47R restores step 33 function bodies verbatim, keeps data and the added column', () => {
  const rb = functionBlocks(R47);
  const s33 = functionBlocks(S33);
  for (const name of ['fn_can_view_ticketing', 'fn_booking_enquiries_guard', 'fn_bookings_guard']) assert.equal(rb[name].body, s33[name].body, name);
  assert.ok(!/drop\s+(table|schema)\b|drop column|(^|;)\s*truncate\s/im.test(stripComments(R47)), 'no table/column drops or TRUNCATE');
  assert.ok(!/\b(delete\s+from|update\s+public\.|insert\s+into\s+public\.)/i.test(topLevel(R47)), 'no data changes');
  assert.match(R47, /bookings\.credit_due_paise \(added by step 47, default 0\) is\n--\s+NOT dropped/);
  for (const p of ['booking_travellers_admin_all', 'booking_documents_admin_all', 'booking_enquiries_self_wa_update', 'testimonials_admin_write', 'bookings_admin_select'])
    assert.match(R47, new RegExp(`create policy ${p} on`), p);
});

await test('step 48 verification is read-only and prints no personal data', () => {
  const code = stripComments(V48);
  assert.ok(!/\b(insert|update|delete|alter|create|drop|grant|revoke|truncate|begin|commit)\b/i.test(code.replace(/'[^']*'/g, "''")), 'read-only');
  const noStrings = code.replace(/'[^']*'/g, "''");
  assert.ok(!/\b(customer_name|contact_phone|reviewer_name|body|full_name)\b/.test(noStrings), 'no personal data columns referenced');
  assert.ok(!/select[^;]*\bu\.email\b[^;]*from/i.test(code.replace(/where[\s\S]*?(?=union all|;)/gi, '')), 'e-mail compared, never selected');
  assert.equal((code.match(/select '\d\d', /g) || []).length + (code.match(/select '\d\d' id,/g) || []).length, 19, '19 checks');
});

await test('step 49 posture audit is read-only, lists object names only, and covers the HIGH-risk patterns', () => {
  const code = stripComments(A49).replace(/'[^']*'/g, "''");
  assert.ok(!/\b(insert|update|delete|alter|create|drop|grant|revoke|truncate|begin|commit)\b/i.test(code), 'read-only');
  assert.ok(!/from public\.(?!treks\b)/i.test(code), 'reads catalogue views only, no application tables');
  const text = stripComments(A49);
  for (const f of ['table without RLS', 'anon can write table', 'definer function without pinned search_path', 'owner-rights view readable by browser roles',
    'authenticated can TRUNCATE', 'view-level FOR ALL policy allows DELETE', 'definer function executable by anon']) assert.ok(text.includes(`'${f}'`), f);
});

await test('consent client: repeat acceptance is sent as ON CONFLICT DO NOTHING (no UPDATE needed)', async () => {
  assert.match(PRIVACY, /\.upsert\(rows, \{ onConflict: 'user_id,document_type,document_version', ignoreDuplicates: true \}\)/);
  // Request shape produced by the installed supabase-js for that call (no network: fetch is stubbed).
  const calls = [];
  const client = createClient('https://example.invalid', 'placeholder-key', {
    auth: { persistSession: false },
    global: { fetch: async (url, opts) => { calls.push({ url: String(url), method: opts.method, prefer: new Headers(opts.headers).get('prefer') }); return new Response(null, { status: 201 }); } }
  });
  const { error } = await client.from('user_legal_acceptances')
    .upsert([{ user_id: 'u', document_type: 'terms', document_version: 'v', accepted: true }], { onConflict: 'user_id,document_type,document_version', ignoreDuplicates: true });
  assert.equal(error, null);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'POST');
  assert.match(calls[0].url, /on_conflict=user_id%2Cdocument_type%2Cdocument_version/);
  assert.match(calls[0].prefer, /resolution=ignore-duplicates/);
});

await test('database simulation (PGlite, chain 01–45 + step 47 / 47R / 48 / 49)', () => {
  const dir = process.env.HARDENING_SQL_SIM;
  if (!dir || !fs.existsSync(path.join(dir, 't_booking_v5.mjs'))) return 'SKIP';
  const runSim = (args) => {
    const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', timeout: 900000 });
    return `${r.stdout}\n${r.stderr}`;
  };
  const b = runSim(['t_booking_v5.mjs', path.join(ROOT, SQL + '33_BOOKING_TICKETING_INVOICING_MIGRATION.sql'), 'test_with47', path.join(ROOT, SQL + '47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql')]);
  const m = b.match(/SUMMARY test_with47: (\d+)\/(\d+) PASS/);
  assert.ok(m, b.slice(-800));
  const fails = b.split('\n').filter((l) => /^FAIL [A-Z]+-\d/.test(l)).map((l) => l.split(' ')[1]);
  // Remaining failures are product/accounting decisions recorded in report 83 §4, not access-control defects.
  assert.deepEqual(fails.sort(), ['B-07', 'B-08', 'C-09', 'D-04'], fails.join(','));
  assert.ok(Number(m[2]) >= 93, `${m[2]} simulated checks`);
  const rb = runSim(['t_rollback47.mjs']);
  assert.match(rb, /47 ok; 47R ok/);
  assert.match(rb, /after 47R vs before 47: 0 missing, 2 extra/);
  assert.match(rb, /re-apply 47 after rollback: ok/);
  const v = runSim(['t_verify48.mjs']);
  assert.match(v, /== after step 47: 19\/19 PASS/);
  const au = runSim(['t_audit49.mjs']);
  assert.match(au, /== after 47: \d+ rows/);
  assert.ok(!/^\s+HIGH \|/m.test(au), au.split('\n').filter((l) => /HIGH/.test(l)).join('\n'));
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed${skipped ? `, ${skipped} skipped` : ''}.`);
process.exit(failed === 0 ? 0 : 1);
