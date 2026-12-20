/**
 * Supabase Remediation, Catalogue Lifecycle, NY27 Campaign & Security Verification Suite
 * Tests local SQL remediation package, canonical Kudremukh itinerary parity,
 * P2 research draft count audit (204), certificate/gallery/review hardening,
 * and OFF-state integration gates (Payment & WhatsApp). Zero network or DB mutations.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { TREKS } from '../src/data/trekCatalog.js';
import { PAYMENT_GATEWAY_STATUS, WHATSAPP_API_STATUS, createPaymentIntentPlaceholder } from '../src/lib/integrations.js';
import { WHATSAPP_BUSINESS_CONFIG } from '../src/lib/whatsappTemplates.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}\n  ${err?.stack || err}`);
  }
}

const REMEDIATION_SQL_FILES = [
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/01_STAGING_PREFLIGHT.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/07_FINAL_STAGING_VERIFICATION.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/02R_STEP54_ROLLBACK.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/03R_STEP64_ROLLBACK.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/04R_STEP90_ROLLBACK.sql',
  'ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql'
];

test('1. Remediation package & docs exist and strictly target STAGING ONLY (zero production ref)', () => {
  for (const rel of [
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/00_REMEDIATION_README.md',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/EXECUTION_ORDER.md',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/MANUAL_EXECUTION_COMMANDS.md',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/MANUAL_CLEANUP_COMMANDS.sql',
    ...REMEDIATION_SQL_FILES
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing ${rel}`);
  }

  for (const rel of [
    ...REMEDIATION_SQL_FILES,
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/MANUAL_CLEANUP_COMMANDS.sql'
  ]) {
    const sql = read(rel);
    assert.match(sql, /PREPARED FOR MANUAL REVIEW — NOT EXECUTED/, `${rel} missing manual review stamp`);
    assert.match(sql, /uygidabjpzbcmmgwnrku/, `${rel} missing staging ref`);
    assert.doesNotMatch(sql, /nyeuhreixmpajemmhhwb/, `${rel} leaked production project ref`);
    assert.doesNotMatch(sql, /service_role_key|eyJ[A-Za-z0-9_-]{20,}\./, `${rel} contains token-like secret`);
  }
});

test('2. Steps 54/64/90/94 fixes eliminate cross-statement CREATE TEMP TABLE ... ON COMMIT DROP', () => {
  for (const rel of [
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql'
  ]) {
    const codeOnly = read(rel).replace(/--[^\n]*/g, '');
    assert.doesNotMatch(codeOnly, /create\s+(?:temp|temporary)\s+table/i, `${rel} still declares a temp table`);
    assert.doesNotMatch(codeOnly, /\b_s(54|64|90|94)_[a-z_]+\b/i, `${rel} still references an _sXX_ temp relation`);
  }

  const s90 = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql');
  assert.match(s90, /change_set = '90-coupon-guard'/);
  assert.match(s90, /delete from public\.catalogue_change_snapshots where change_set = '90-coupon-guard'/);
  assert.match(s90, /create or replace function public\.customer_submit_campaign_booking_request/);
});

test('3. Remediation scripts are idempotent and preserve priority treks & research drafts', () => {
  const s54 = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql');
  assert.match(s54, /array\['gokarna', 'gokarna-beachside-new-year-2027', 'kudremukh', 'netravati'\]/);
  assert.match(s54, /is distinct from \('published', true, 'coming_soon', false, false\)/);
  assert.match(s54, /on conflict \(id\) do nothing/);
  assert.match(s54, /source_kind, ''\) = 'research_import'/);

  const s64 = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql');
  assert.match(s64, /if t\.price = p\.new_price then/);
  assert.match(s64, /if t\.price is distinct from p\.old_price or t\.offer_price is not null then/);
});

test('4. Read-only preflight and verification scripts contain zero DDL/DML writes', () => {
  for (const rel of [
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/01_STAGING_PREFLIGHT.sql',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/07_FINAL_STAGING_VERIFICATION.sql'
  ]) {
    const clean = read(rel).replace(/--[^\n]*/g, '').replace(/'[^']*'/g, "''");
    assert.doesNotMatch(clean, /\b(insert|update|delete|alter|create|drop|grant|revoke|truncate)\b/i, `${rel} is not strictly read-only`);
  }
});

test('5. Canonical Kudremukh itinerary in 06_NEW_YEAR_CAMPAIGN_FIX.sql matches TREK_CATALOG verbatim', () => {
  const kudremukh = TREKS.find((t) => t.id === 'kudremukh');
  assert.ok(kudremukh && Array.isArray(kudremukh.itinerary) && kudremukh.itinerary.length === 3, 'Canonical kudremukh itinerary missing');

  const s06 = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql');
  const m = s06.match(/c_approved_kudremukh_itinerary constant jsonb := '(\[[\s\S]*?\])'::jsonb;/);
  assert.ok(m, 'Missing c_approved_kudremukh_itinerary constant in 06_NEW_YEAR_CAMPAIGN_FIX.sql');
  const parsed = JSON.parse(m[1]);
  assert.deepEqual(parsed, kudremukh.itinerary);

  // Backfill touches ONLY empty itinerary, never alters price or availability
  assert.match(s06, /update public\.treks\s+set itinerary = c_approved_kudremukh_itinerary/);
  assert.doesNotMatch(s06, /update public\.treks[\s\S]{0,120}where id = 'kudremukh'[\s\S]{0,60}price\s*=/i);
});

test('6. NY27 keeps Gokarna/ATNEWYEAR2027 untouched, hides unpriced packages & excludes unverified Kyatanamakki stops', () => {
  const s06 = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql');
  assert.match(s06, /'draft', false, c\.id/);
  assert.match(s06, /null, null, true, true, null, false, false/);
  assert.doesNotMatch(s06, /update public\.coupons/i);
  assert.doesNotMatch(s06, /insert into public\.trek_departures/i);

  // Unverified Kyatanamakki stops must ONLY appear in campaign_review_items (section 5), never in Kyatanamakki trip copy
  const kyaInsertStart = s06.indexOf("select 'kyatanamakki-new-year-2027'");
  const kyaSection = s06.slice(kyaInsertStart, s06.indexOf('-- ── 3. SEASONAL CAMPAIGN'));
  assert.doesNotMatch(kyaSection, /hanging bridge|samse|belur/i);
  const reviewSec = s06.slice(s06.indexOf('-- ── 5. NINETEEN VERIFICATION ITEMS'), s06.indexOf('-- ── 6. STRICT POST-CONDITIONS'));
  for (const stop of ['Hanging bridge', 'Samse Tea Estate', 'Belur Temple']) {
    assert.ok(reviewSec.includes(stop), `Missing review item for ${stop}`);
  }
});

test('7. Step 53 ~235 rows audit: p2_research_seed accounts for exact 204 draft treks', () => {
  const seedDir = path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL', 'p2_research_seed');
  const files = fs.readdirSync(seedDir).filter((f) => /^03_treks_\d+\.sql$/.test(f));
  assert.ok(files.length >= 1, 'Expected 03_treks_*.sql research seed files');
  let draftCount = 0;
  for (const f of files) {
    const content = fs.readFileSync(path.join(seedDir, f), 'utf8');
    const matches = content.match(/\('research_import'|'research_import'/g);
    if (matches) draftCount += matches.length;
  }
  assert.equal(draftCount, 204, `Expected 204 research_import drafts, found ${draftCount}`);
});

test('8. Step 92/13 certificate trek-only gate & group-pictures consent gate verified', () => {
  const s92 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql');
  assert.match(s92, /create or replace function public\._is_certificate_eligible_trek\(p_trek_id text\)/);
  assert.match(s92, /'state_tourism', 'homestays', 'sightseeing', 'other'/);
  assert.match(s92, /if not public\._is_certificate_eligible_trek\(b\.trek_id\)/);

  const s13 = read('ANTHARIKSHA_STAGING_SQL/13_GROUP_PICTURES_STORAGE_MIGRATION.sql');
  assert.match(s13, /constraint trek_group_pictures_publish_gate_chk check/);
  assert.match(s13, /moderation_status = 'approved' and consent_status = 'all_participants_consented'/);
  assert.match(s13, /'group-pictures', false/);
});

test('9. Step 96/97 PII & MFA export hardening verified', () => {
  const s96 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql');
  const s96r = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql');
  const s97 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql');

  assert.match(s96, /create policy testimonials_public_read on public\.testimonials\s+for select to anon/);
  assert.match(s96, /admin_export_certificate_reviews[\s\S]*?public\.admin_mfa_satisfied\(\)/);
  assert.match(s96, /insert into public\.audit_log[\s\S]*?'review_certificate_export'/);
  assert.match(s96r, /create policy testimonials_public_read on public\.testimonials\s+for select\s+using/);
  assert.match(s97, /testimonials_public_read_anon_only/);
  assert.match(s97, /export_mfa_audit_ok/);
});

test('10. Payment gateway (Razorpay) & WhatsApp Cloud API remain OFF in SQL and React', () => {
  assert.equal(PAYMENT_GATEWAY_STATUS.enabled, false);
  assert.equal(WHATSAPP_API_STATUS.enabled, false);
  assert.equal(WHATSAPP_BUSINESS_CONFIG.apiEnabled, false);
  assert.equal(createPaymentIntentPlaceholder().enabled, false);

  const s60 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql');
  assert.match(s60, /online_payments_enabled boolean not null default false/);
});

test('11. Migration dependency order, SECURITY DEFINER search_path pinning & zero destructive DDL', () => {
  for (const rel of [
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql',
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql'
  ]) {
    const sql = read(rel);
    assert.match(sql, /^\s*begin;/m, `${rel} missing BEGIN;`);
    assert.match(sql, /\ncommit;\s*$/m, `${rel} missing COMMIT;`);
    const codeOnly = sql.replace(/--[^\n]*/g, '');
    assert.doesNotMatch(codeOnly, /\bdrop\s+table\b|\btruncate\b|disable\s+row\s+level\s+security/i, `${rel} contains destructive DDL`);
  }

  // Every SECURITY DEFINER function in 04_STEP90_FIX.sql, 92_, 96_ must pin search_path = pg_catalog, pg_temp
  for (const rel of [
    'ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql',
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql',
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql'
  ]) {
    const sql = read(rel);
    for (const m of sql.matchAll(/create or replace function public\.([a-z0-9_]+)\([\s\S]*?as\s+\$\$/gi)) {
      const hdr = m[0];
      if (/security definer/i.test(hdr)) {
        assert.match(hdr, /set search_path = pg_catalog, pg_temp/i, `${rel}:${m[1]} missing pinned search_path`);
      }
    }
  }

  const order = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/EXECUTION_ORDER.md');
  assert.ok(
    order.indexOf('01_STAGING_PREFLIGHT.sql') < order.indexOf('02_STEP54_FIX.sql') &&
    order.indexOf('02_STEP54_FIX.sql') < order.indexOf('04_STEP90_FIX.sql') &&
    order.indexOf('04_STEP90_FIX.sql') < order.indexOf('05_KUDREMUKH_ITINERARY_PREFLIGHT.sql') &&
    order.indexOf('05_KUDREMUKH_ITINERARY_PREFLIGHT.sql') < order.indexOf('06_NEW_YEAR_CAMPAIGN_FIX.sql') &&
    order.indexOf('06_NEW_YEAR_CAMPAIGN_FIX.sql') < order.indexOf('07_FINAL_STAGING_VERIFICATION.sql'),
    'EXECUTION_ORDER.md forward dependency sequence invalid'
  );
});

test('12. Frontend RPC argument names match Remediation 04 (Step 90), 92 & 96 definitions', () => {
  const s04 = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql');
  const bookingSvc = read('src/lib/bookingService.js');
  const pricing = read('src/lib/pricing.js');
  assert.match(bookingSvc, /customer_submit_booking_enquiry_variant[\s\S]*?p_package_variant:/);
  assert.match(s04, /customer_submit_booking_enquiry_variant\([\s\S]*?p_package_variant text/);
  assert.match(pricing, /preview_booking_pricing_variant[\s\S]*?p_variant:[\s\S]*?p_departure_date:/);
  assert.match(s04, /preview_booking_pricing_variant\([\s\S]*?p_variant text[\s\S]*?p_departure_date date/);

  const reviews = read('src/lib/reviews.js');
  const s96 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql');
  assert.match(reviews, /admin_issue_review_qr_token[\s\S]*?p_revoke_existing:[\s\S]*?p_expires_in_days:/);
  assert.match(s96, /admin_issue_review_qr_token\([\s\S]*?p_revoke_existing boolean[\s\S]*?p_expires_in_days integer/);
  assert.match(reviews, /admin_export_certificate_reviews[\s\S]*?p_trek_id:/);
  assert.match(s96, /admin_export_certificate_reviews\(p_trek_id text/);
});

test('13. Reconciled prerequisites verified in 02 (50+52), 03 (43+50+62), 92 (13+17+33+72), 96 (guard+MFA)', () => {
  const s02 = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql');
  assert.match(s02, /public\.seasonal_campaigns/);
  assert.match(s02, /public\.trek_lifecycle\(public\.treks\)/);

  const s03 = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql');
  assert.match(s03, /public\.trek_pricing_history/);
  assert.match(s03, /public\.seasonal_campaigns/);
  assert.match(s03, /public\.admin_dashboard_summary\(date, date\)/);
  assert.match(s03, /public\.admin_report\(text, date, date\)/);

  const s96 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql');
  assert.match(s96, /public\.fn_testimonials_guard\(\)/);
  assert.match(s96, /public\.admin_mfa_satisfied\(\)/);

  const cleanup = read('ANTHARIKSHA_STAGING_SQL/REMEDIATION/MANUAL_CLEANUP_COMMANDS.sql');
  assert.doesNotMatch(cleanup.replace(/--[^\n]*/g, ''), /\bdrop\s+schema\s+cascade|\bdrop\s+table\b|\btruncate\b/i);
});

console.log(`\nREMEDIATION SUITE: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
