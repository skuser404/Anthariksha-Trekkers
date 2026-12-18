/**
 * Review approval & publication checks (staging step 45 / 46 / 45R) and the
 * admin moderation screen that uses them. Local only — no network, no database.
 *   npm run test:reviews
 *
 * The database behaviour itself (approve, consent, idempotency, trek
 * correction, ratings, access denial, rollback) is exercised by a PGlite
 * simulation of the real migration chain. Set REVIEW_SQL_SIM=<path to
 * t_review45.mjs> to run it here; otherwise that part is reported as SKIPPED,
 * never as passed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NOT_PUBLIC_REASONS, describeModerationResult } from '../src/lib/reviewModeration.js';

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

const M45 = read('ANTHARIKSHA_STAGING_SQL/45_REVIEW_APPROVAL_AND_PUBLICATION_FIX.sql');
const R45 = read('ANTHARIKSHA_STAGING_SQL/45R_REVIEW_APPROVAL_AND_PUBLICATION_ROLLBACK.sql');
const V46 = read('ANTHARIKSHA_STAGING_SQL/46_REVIEW_APPROVAL_AND_PUBLICATION_VERIFICATION.sql');
const VIEW = read('src/admin/editors/ReviewModerationView.jsx');
const LIB = read('src/lib/reviews.js');
const stripComments = (sql) => sql.replace(/--[^\n]*/g, '');

function functionBlocks(sql) {
  const out = {};
  const re = /create or replace function public\.([a-z_]+)\(([\s\S]*?)\)\s*returns[\s\S]*?\nas \$\$([\s\S]*?)\n\$\$;/g;
  let m;
  while ((m = re.exec(sql))) out[m[1]] = { header: m[0].slice(0, m[0].indexOf('as $$')), body: m[3] };
  return out;
}

await test('step 45 targets staging only and runs in one transaction', () => {
  assert.match(M45, /TARGET\s*: Anthariksha Trekkers STAGING ONLY \(uygidabjpzbcmmgwnrku\)/);
  assert.match(M45, /NEVER RUN ON\s*: Production \(nyeuhreixmpajemmhhwb\)/);
  const code = stripComments(M45);
  assert.equal((code.match(/^begin;$/gm) || []).length, 1);
  assert.equal((code.match(/^commit;$/gm) || []).length, 1);
  assert.ok(code.indexOf('begin;') < code.indexOf('commit;'));
});

await test('step 45 is non-destructive: no DROP TABLE/COLUMN, no DELETE/TRUNCATE, no row updates outside functions', () => {
  const code = stripComments(M45);
  assert.ok(!/drop\s+(table|column|schema|policy|trigger)/i.test(code), 'no drops of data objects or policies');
  assert.ok(!/alter\s+table[\s\S]{0,80}drop/i.test(code), 'no column drops');
  assert.ok(!/\btruncate\b/i.test(code));
  // DELETE/UPDATE may only appear inside function bodies ($$ … $$).
  const outside = code.replace(/as \$\$[\s\S]*?\n\$\$;/g, '').replace(/do \$\$[\s\S]*?end \$\$;/g, '');
  assert.ok(!/\b(delete\s+from|update\s+public\.)/i.test(outside), 'no data changes at top level');
});

await test('step 45 keeps the moderation signature the admin screen calls, and adds only the trek RPC', () => {
  const fns = functionBlocks(M45);
  assert.deepEqual(Object.keys(fns).sort(), ['_review_visibility', 'admin_set_review_trek', 'fn_testimonials_audit', 'get_public_trek_reviews', 'get_trek_rating_summary', 'moderate_trek_review']);
  assert.match(fns.moderate_trek_review.header, /\(p_review_id uuid, p_decision text, p_reason text default null\)/);
  assert.match(fns.admin_set_review_trek.header, /\(p_review_id uuid, p_trek_id text, p_reason text\)/);
  assert.match(fns.get_public_trek_reviews.header, /p_trek_id text default null, p_limit integer default 24, p_offset integer default 0/);
});

await test('every step 45 function is SECURITY DEFINER with a pinned search_path', () => {
  for (const [name, f] of Object.entries(functionBlocks(M45))) {
    assert.match(f.header, /security definer/, `${name} security definer`);
    assert.match(f.header, /set search_path = pg_catalog, pg_temp/, `${name} search_path`);
  }
});

await test('moderation and trek changes still require reviews.* permission AND MFA; reasons enforced', () => {
  const f = functionBlocks(M45);
  for (const name of ['moderate_trek_review', 'admin_set_review_trek']) {
    assert.match(f[name].body, /has_admin_permission\('reviews'/, `${name} permission`);
    assert.match(f[name].body, /admin_mfa_satisfied\(\)/, `${name} MFA`);
    assert.match(f[name].body, /for update/, `${name} row lock`);
  }
  assert.match(f.moderate_trek_review.body, /'approve_with_offline_permission'\)\s*\n\s*and \(v_reason is null or char_length\(v_reason\) < 5\)/);
  assert.match(f.admin_set_review_trek.body, /char_length\(v_reason\) < 5 or char_length\(v_reason\) > 500/);
});

await test('approve publishes only with reviewer/recorded permission and reviews.publish (consent rule unchanged)', () => {
  const b = functionBlocks(M45).moderate_trek_review.body;
  assert.match(b, /is_published = permission_granted and v_can_publish/);
  assert.match(b, /v_can_publish := public\.has_admin_permission\('reviews', 'publish'\)/);
  assert.match(b, /Customer reviews receive publication permission only from the reviewer/);
  assert.ok(!/create policy/i.test(stripComments(M45)), 'no policy is created or replaced');
});

await test('repeated decisions are no-ops (no duplicate writes or audit entries)', () => {
  const b = functionBlocks(M45).moderate_trek_review.body;
  for (const [decision, guard] of [
    ['approve', /if v_row\.moderation_status = 'approved' then\s*\n\s*v_unchanged := true;/],
    ['reject', /if v_row\.moderation_status = 'rejected' then\s*\n\s*v_unchanged := true;/],
    ['publish', /if v_row\.is_published then\s*\n\s*v_unchanged := true;/],
    ['unpublish', /if not v_row\.is_published then\s*\n\s*v_unchanged := true;/],
    ['record_offline_permission', /if v_row\.permission_granted then\s*\n\s*v_unchanged := true;/]
  ]) assert.match(b, guard, decision);
  assert.match(b, /'unchanged', v_unchanged/);
});

await test('result explains visibility; internal helper is not exposed to visitors or customers', () => {
  const vis = functionBlocks(M45)._review_visibility.body;
  for (const code of ['not_approved', 'reviewer_permission_missing', 'written_permission_not_recorded', 'publish_permission_missing', 'unpublished']) {
    assert.ok(vis.includes(`'${code}'`), code);
    assert.ok(NOT_PUBLIC_REASONS[code], `UI message for ${code}`);
  }
  assert.match(vis, /'is_public', \(t\.is_published and t\.moderation_status = 'approved' and t\.permission_granted\)/);
  assert.match(M45, /revoke all on function public\._review_visibility\(uuid\) from public, anon, authenticated;/);
  assert.match(M45, /revoke all on function public\.admin_set_review_trek\(uuid, text, text\) from public, anon;/);
  assert.match(M45, /revoke all on function public\.moderate_trek_review\(uuid, text, text\) from public, anon;/);
});

await test('booking-verified reviews cannot be moved; unknown treks rejected; trek changes audited', () => {
  const f = functionBlocks(M45);
  assert.match(f.admin_set_review_trek.body, /if v_row\.source = 'customer' then\s*\n\s*raise exception 'A booking-verified review stays linked/);
  assert.match(f.admin_set_review_trek.body, /not exists \(select 1 from public\.treks where id = v_trek\)/);
  assert.match(f.fn_testimonials_audit.body, /or new\.trek_id is distinct from old\.trek_id then/);
  assert.match(f.fn_testimonials_audit.body, /'old_trek_id'/);
});

await test('ratings use booking-verified customer reviews only; public list keeps safe columns', () => {
  const f = functionBlocks(M45);
  assert.match(f.get_trek_rating_summary.body, /and t\.source = 'customer'/);
  const list = f.get_public_trek_reviews.body;
  assert.match(list, /\(t\.source = 'customer' and coalesce\(t\.is_verified, false\)\) as is_verified/);
  for (const col of ['user_id', 'booking_id', 'moderation_reason', 'moderated_by', 'permission_source']) assert.ok(!new RegExp(`t\\.${col}`).test(list), `public list must not expose ${col}`);
  for (const cond of ['t.is_published = true', "t.moderation_status = 'approved'", 't.permission_granted = true']) assert.ok(list.includes(cond), cond);
});

await test('rollback 45R restores step 12/17 bodies verbatim and keeps data', () => {
  const s12 = read('ANTHARIKSHA_STAGING_SQL/12_REVIEWS_CONSENT_RATINGS_MIGRATION.sql');
  const s17 = read('ANTHARIKSHA_STAGING_SQL/17_PERMISSION_POLICIES_AND_CONSENT_MIGRATION.sql');
  const rb = functionBlocks(R45);
  assert.equal(rb.moderate_trek_review.body, functionBlocks(s17).moderate_trek_review.body);
  for (const name of ['fn_testimonials_audit', 'get_trek_rating_summary', 'get_public_trek_reviews']) assert.equal(rb[name].body, functionBlocks(s12)[name].body, name);
  assert.match(R45, /drop function if exists public\.admin_set_review_trek\(uuid, text, text\);/);
  const outside = stripComments(R45).replace(/as \$\$[\s\S]*?\n\$\$;/g, '').replace(/do \$\$[\s\S]*?end \$\$;/g, '');
  assert.ok(!/\b(delete\s+from|update\s+public\.|drop\s+table|truncate)\b/i.test(outside), 'no data changes at top level');
});

await test('step 46 verification is read-only and prints no personal data', () => {
  const code = stripComments(V46);
  assert.ok(!/\b(insert|update|delete|alter|create|drop|grant|revoke|truncate)\b/i.test(code), 'read-only');
  assert.ok(!/reviewer_name|\bbody\b|user_id|email|phone/.test(code), 'no personal data columns');
  assert.equal((code.match(/select '\d\d_/g) || []).length, 12, '12 checks');
});

await test('describeModerationResult: public, not public (each reason), unchanged, and older result shape', () => {
  let d = describeModerationResult({ ok: true, is_public: true, moderation_status: 'approved', trek_name: 'Kudremukh' }, 'Approve');
  assert.deepEqual(d, { kind: 'success', message: 'Approve: done · public on Kudremukh' });
  d = describeModerationResult({ ok: true, is_public: false, moderation_status: 'approved', not_public_reasons: ['reviewer_permission_missing'] }, 'Approve');
  assert.equal(d.kind, 'warning');
  assert.match(d.message, /approved but NOT public: the reviewer has not allowed publication yet/);
  d = describeModerationResult({ ok: true, is_public: false, moderation_status: 'approved', not_public_reasons: ['publish_permission_missing'] }, 'Approve');
  assert.match(d.message, /cannot|not publish/);
  d = describeModerationResult({ ok: true, unchanged: true, is_public: true, moderation_status: 'approved' }, 'Publish');
  assert.match(d.message, /^Publish: already in effect · public/);
  d = describeModerationResult({ ok: true, is_public: false, moderation_status: 'rejected', decision: 'reject' }, 'Reject');
  assert.deepEqual(d, { kind: 'success', message: 'Reject: done · not public' });
  // Server without step 45: is_published only — approved but hidden must still warn.
  d = describeModerationResult({ ok: true, moderation_status: 'approved', is_published: false }, 'Approve');
  assert.equal(d.kind, 'warning');
  d = describeModerationResult({ ok: true, moderation_status: 'approved', is_published: true }, 'Approve');
  assert.equal(d.kind, 'success');
});

await test('admin screen shows the real outcome and the trek, and offers the new actions', () => {
  assert.match(VIEW, /const \{ kind, message \} = describeModerationResult\(res, MODERATION_DECISIONS\[decision\]\.label\);\s*\n\s*toast\(message, kind\);/);
  assert.ok(!/: done\$\{res\.is_published \? ' · now public' : ''\}/.test(VIEW), 'old "done" toast removed');
  assert.match(VIEW, /list\.push\('approve_with_offline_permission'\)/);
  assert.match(VIEW, /Trek: <span/);
  assert.match(VIEW, /\(from booking\)/);
  assert.match(VIEW, /r\.source !== 'customer' && \(\s*\n\s*<button[^>]*onClick=\{\(\) => setTrekDialog\(r\)\}/);
  assert.match(VIEW, /MODERATOR_ROLES\.includes\(roleKey\) \|\| Boolean\(can\?\.\('reviews\.moderate'\)\)/);
  assert.match(LIB, /rpc\('admin_set_review_trek'/);
  assert.match(LIB, /approve_with_offline_permission: \{ label: 'Approve & record written permission', needsReason: true \}/);
});

await test('database simulation (PGlite, real migration chain + step 45/46/45R)', () => {
  const sim = process.env.REVIEW_SQL_SIM;
  if (!sim || !fs.existsSync(sim)) return 'SKIP';
  const r = spawnSync(process.execPath, [path.basename(sim)], { cwd: path.dirname(sim), encoding: 'utf8', timeout: 600000 });
  const out = `${r.stdout}\n${r.stderr}`;
  const m = out.match(/(\d+)\/(\d+) passed/);
  assert.ok(m, out.slice(-800));
  assert.equal(m[1], m[2], out.split('\n').filter((l) => l.startsWith('FAIL')).join('\n'));
  assert.ok(Number(m[2]) >= 44, `${m[2]} simulated checks`);
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed${skipped ? `, ${skipped} skipped` : ''}.`);
process.exit(failed === 0 ? 0 : 1);
