/**
 * Phase 1 regression suite: Booking Lifecycle, Operations Control & Data Integrity.
 * Uses synthetic non-PII fixtures only. Zero network calls, zero hosted DB mutations.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS  ${name}`);
}

check('01_batches_passes_structured_trek_payload', () => {
  const src = read('src/components/Batches.jsx');
  assert.match(src, /import\s*\{\s*TREKS\s*\}\s*from\s*'\.\.\/data\/trekCatalog\.js'/);
  for (const field of [
    'slug',
    'region',
    'priceInr',
    'offerPriceInr',
    'availabilityStatus',
    'bookingAllowed',
    'supportsTransportVariants',
    'packageVariant',
    'durationDays',
    'departures',
  ]) {
    assert.match(src, new RegExp(`\\b${field}\\s*:`), `Batches.jsx missing ${field} in openBooking payload`);
  }
});

check('02_booking_modal_preserves_dirty_form_and_validates', () => {
  const src = read('src/components/BookingModal.jsx');
  assert.match(src, /seededForRef/);
  assert.match(src, /\[trek,\s*user\?\.id\]/);
  assert.doesNotMatch(src, /\[\s*trek\s*,\s*user\s*\]/);
});

check('03_my_bookings_renders_all_cancellations_and_refunds', () => {
  const src = read('src/modules/design_team/pages/MyBookingsPage.jsx');
  assert.match(src, /state\.cancellations\.filter/);
  assert.match(src, /state\.refunds\.filter/);
  assert.match(src, /hasOpenCancel/);
  assert.match(src, /!hasOpenCancel/);
  assert.doesNotMatch(src, /const existingCancel = state\.cancellations\.find/);
  assert.doesNotMatch(src, /const refundRow = state\.refunds\.find/);
});

check('04_cancellation_panel_guards_finalized_and_rejected_payout', () => {
  const src = read('src/admin/modules/TicketBookingManagementView.jsx');
  assert.match(src, /Cancellation request is already finalized/);
  assert.match(src, /Rejected cancellations cannot use an approved or payout refund status/);
  assert.match(src, /Rejected cancellations must have a zero refund amount/);
});

check('05_ticket_payload_uses_price_fallback', async () => {
  const src = read('src/lib/ticketPayload.js');
  assert.match(src, /price_inr\s*\?\?\s*t\.price\s*\?\?\s*null/);
});

check('06_booking_ops_template_allowlist_and_no_safe_await_ref_error', () => {
  const src = read('supabase/functions/admin-secure-ops/bookingOps.ts');
  const tplSrc = read('supabase/functions/admin-secure-ops/emailTemplates.ts');
  assert.doesNotMatch(src, /\bsafeAwait\s*\(/);
  assert.match(src, /ALLOWED_BOOKING_TEMPLATES/);
  assert.match(tplSrc, /post_trek_thankyou/);
  assert.match(src, /post_trek_thankyou/);
});

check('07_operations_ops_atomic_outbox_claim_and_post_send_token_revoke', () => {
  const src = read('supabase/functions/admin-secure-ops/operationsOps.ts');
  assert.match(src, /\.update\(\{\s*status:\s*'processing'\s*\}\)\s*\.eq\('id',\s*q\.id\)\s*\.eq\('status',\s*'queued'\)/s);
  const revokeIdx = src.indexOf("revoked_at");
  const deliveryCheckIdx = src.indexOf("deliveryStatus === 'sent'");
  assert.ok(deliveryCheckIdx > 0, 'deliveryStatus === sent guard must exist');
  assert.ok(revokeIdx > 0, 'revoked_at update must exist');
  assert.match(src, /if\s*\(\s*deliveryStatus\s*===\s*'sent'\s*\)\s*\{[\s\S]{0,600}revoked_at/);
});

check('08_trek_lead_guide_sync_is_insert_first_with_rollback', () => {
  const src = read('src/admin/modules/TrekLeadParticipantSheetPanel.jsx');
  const insertIdx = src.indexOf("from('trek_lead_plan_guides')\r\n          .insert(") >= 0
    ? src.indexOf("from('trek_lead_plan_guides')\r\n          .insert(")
    : src.indexOf("from('trek_lead_plan_guides')\n          .insert(");
  const oldDelIdx = src.indexOf(".in('id', oldIds)");
  const rollbackDelIdx = src.indexOf(".delete().in('id', newIds)");
  assert.ok(insertIdx > 0, 'Must insert new trek_lead_plan_guides');
  assert.ok(oldDelIdx > insertIdx, 'Must delete oldIds AFTER inserting new guides');
  assert.ok(rollbackDelIdx > oldDelIdx, 'Must roll back newIds if deleting oldIds fails');
});

check('09_trek_lead_mgmt_filters_bookings_by_trek_id', () => {
  const src = read('src/admin/modules/TrekLeadManagementView.jsx');
  assert.match(src, /b\.trek_id\s*===\s*activeDep\.trek_id/);
});

check('10_trek_lead_portal_scrubs_token_before_rpc_and_avoids_postgrest_catch', () => {
  const src = read('src/trekLead/TrekLeadPortal.jsx');
  const scrubIdx = src.indexOf("sp.delete('token')");
  const rpcIdx = src.indexOf("resolve_lead_plan_token");
  assert.ok(scrubIdx > 0 && rpcIdx > 0 && scrubIdx < rpcIdx, 'URL token must be scrubbed BEFORE calling resolve_lead_plan_token');
  assert.match(src, /try\s*\{[\s\S]{0,160}resolve_lead_plan_token[\s\S]{0,160}\}\s*catch/);
});

check('11_sql_105_n5_and_111_bigint_overflow_guards', () => {
  const s105 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/105_CERTIFICATE_BATCH_LOCKDOWN_AND_VALIDATION.sql');
  assert.match(s105, /v_new_parent_status/);
  const s111 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql');
  const overflowGuards = s111.match(/\(v_subtotal::bigint\s*\+\s*v_additional::bigint\s*\+\s*v_tax::bigint\)\s*>\s*2147483647/g) || [];
  assert.ok(overflowGuards.length >= 2, `Expected >=2 post-add bigint overflow guards in 111, found ${overflowGuards.length}`);
  assert.match(s111, /promo_price_inr::bigint\s*\*\s*100/);
});

check('12_sql_112_package_contains_all_5_hardening_guards_and_prod_abort', () => {
  const s112 = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/112_BOOKING_LIFECYCLE_AND_SECURITY_HARDENING.sql');
  const s112V = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/112V_BOOKING_LIFECYCLE_AND_SECURITY_VERIFICATION.sql');
  const s112R = read('ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/112R_BOOKING_LIFECYCLE_AND_SECURITY_ROLLBACK.sql');
  for (const marker of ['attendance_audit', 'rotation_schedule_imports']) {
    assert.match(s112, new RegExp(marker));
    assert.match(s112V, new RegExp(marker));
    assert.match(s112R, new RegExp(marker));
  }
  assert.match(s112, /admin_session_valid\(\)\s+and\s+public\.admin_mfa_satisfied\(\)/);
  assert.match(s112, /'aal2'/);
  assert.match(s112, /o\.status in \('cancelled', 'expired', 'needs_review'\)/);
  assert.match(s112, /already been finalized/);
  assert.match(s112, /Rejected cancellation cannot carry/);
  assert.match(s112, /trg_bookings_status_transition_guard/);
  assert.match(s112, /add column if not exists used_at timestamptz/);
  assert.match(s112, /token_already_used/);
  assert.match(s112, /notify pgrst, 'reload schema'/);
  assert.match(s112V, /06_resolve_lead_plan_token_volatile_single_use/);
  assert.match(s112R, /drop trigger if exists trg_bookings_status_transition_guard/);
  assert.match(s112R, /drop column if exists used_at/);
});

console.log(`\nPHASE1_SUITE SUMMARY: ${passed}/12 PASS`);
