// Unit checks for the campaign package admin data layer (src/lib/campaignPackages.js) and the
// front-end contract of staging steps 90–95. No network, no database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// campaignPackages.js imports ./supabase.js; stub it before loading.
const { packagePayloadFromForm, formFromPackage, describePackagePrice, isPackagesBackendMissing } =
  await import('../src/lib/campaignPackageRules.js').catch(async () => {
    throw new Error('could not import campaignPackageRules.js');
  });

let passed = 0;
const t = (name, fn) => { fn(); passed += 1; console.log(`PASS ${name}`); };
const base = { campaignSlug: 'new-year-2027', trekId: 'kudremukh-new-year-2027', packageKey: 'with_transport' };
const form = (over = {}) => ({ ...formFromPackage(null, 'with_transport'), ...over });

t('supplied Kudremukh figures make a valid coupon-unlock package', () => {
  const r = packagePayloadFromForm(form({ list_price_inr: '6499', campaign_price_inr: '3549', is_enabled: true }), base);
  assert.equal(r.error, undefined);
  assert.equal(r.value.list_price_inr, 6499);
  assert.equal(r.value.campaign_price_inr, 3549);
  assert.equal(r.value.coupon_eligible, true);
  assert.equal(r.value.campaign_price_requires_coupon, true);
  assert.equal(r.value.campaign_slug, 'new-year-2027');
});
t('campaign price must be below the original', () => {
  assert.match(packagePayloadFromForm(form({ list_price_inr: '3000', campaign_price_inr: '3549' }), base).error, /lower than/);
});
t('campaign price without an original price is refused', () => {
  assert.match(packagePayloadFromForm(form({ campaign_price_inr: '3549' }), base).error, /original price before/);
});
t('coupon-only price needs the coupon allowed', () => {
  assert.match(packagePayloadFromForm(form({ list_price_inr: '6499', campaign_price_inr: '3549', coupon_eligible: false }), base).error, /needs the coupon/);
});
t('opening needs the package shown and priced', () => {
  assert.match(packagePayloadFromForm(form({ booking_open: true }), base).error, /only when it is shown/);
  assert.match(packagePayloadFromForm(form({ booking_open: true, is_enabled: true }), base).error, /only when it is shown/);
});
t('decimals, negative values and markup are refused', () => {
  assert.match(packagePayloadFromForm(form({ list_price_inr: '6499.50' }), base).error, /whole rupees/);
  assert.match(packagePayloadFromForm(form({ list_price_inr: '-1' }), base).error, /whole rupees/);
  assert.match(packagePayloadFromForm(form({ inclusions: '<script>' }), base).error, /no < or >/);
});
t('no prices is allowed (package stays closed)', () => {
  const r = packagePayloadFromForm(form({ label: '' }), { ...base, packageKey: 'without_transport' });
  assert.equal(r.error, undefined);
  assert.equal(r.value.list_price_inr, null);
  assert.equal(r.value.label, 'Without transport (own travel)');
});
t('an existing package is saved by id only (server keeps campaign and trip)', () => {
  const r = packagePayloadFromForm(form({ list_price_inr: '5999' }), { ...base, id: 'abc' });
  assert.equal(r.value.id, 'abc');
  assert.equal(r.value.campaign_slug, undefined);
  assert.equal(r.value.trek_id, undefined);
});
t('price description matches the server rule', () => {
  assert.match(describePackagePrice(form({ list_price_inr: '6499', campaign_price_inr: '3549' }), 'ATNEWYEAR2027'), /₹6,499 per person; ₹3,549 with ATNEWYEAR2027/);
  assert.match(describePackagePrice(form({ list_price_inr: '6499', campaign_price_inr: '3549', campaign_price_requires_coupon: false }), 'X'), /Everyone pays ₹3,549/);
  assert.match(describePackagePrice(form({}), 'X'), /cannot open/);
});
t('missing backend is detected (step 90 not installed)', () => {
  assert.equal(isPackagesBackendMissing({ code: 'PGRST202', message: '' }), true);
  assert.equal(isPackagesBackendMissing({ code: '42501', message: 'Permission denied' }), false);
});
t('front end never sends a price to the booking functions', () => {
  const svc = readFileSync(new URL('../src/lib/bookingService.js', import.meta.url), 'utf8');
  const call = svc.slice(svc.indexOf("rpc('customer_submit_booking_enquiry_variant'"), svc.indexOf("rpc('customer_submit_booking_enquiry_variant'") + 300);
  assert.doesNotMatch(call, /price|amount|paise/i);
});
t('step 90 SQL defines the RPC names and argument names the front end calls', () => {
  const sql = readFileSync(new URL('../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql', import.meta.url), 'utf8');
  for (const name of ['preview_booking_pricing_variant', 'customer_submit_booking_enquiry_variant', 'admin_get_campaign_packages',
    'admin_save_campaign_package', 'admin_add_campaign_review_item', 'admin_resolve_campaign_review_item']) {
    assert.match(sql, new RegExp(`create or replace function public\\.${name}\\(`));
  }
  for (const arg of ['p_package_variant', 'p_variant', 'p_departure_date', 'p_campaign_slug', 'p_item_id']) assert.match(sql, new RegExp(`\\b${arg}\\b`));
});
t('step 92 SQL defines the certificate and batch functions the front end calls', () => {
  const sql = readFileSync(new URL('../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql', import.meta.url), 'utf8');
  for (const name of ['admin_issue_trek_certificate', 'admin_revoke_trek_certificate', 'verify_trek_certificate', 'admin_create_trek_batch']) {
    assert.match(sql, new RegExp(`create or replace function public\\.${name}\\(`));
  }
  for (const arg of ['p_booking_id', 'p_batch_code', 'p_participant_name', 'p_certificate_id', 'p_reason', 'p_certificate_ref', 'p_trek_id', 'p_start_date', 'p_end_date']) {
    assert.match(sql, new RegExp(`\\b${arg}\\b`));
  }
});
t('staging SQL 90–95 is labelled and never names the production project', () => {
  for (const rel of [
    'PENDING_EXECUTION/90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION',
    'PENDING_EXECUTION/ROLLBACKS/90R_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_ROLLBACK',
    'PENDING_EXECUTION/91_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_VERIFICATION',
    'PENDING_EXECUTION/92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION',
    'PENDING_EXECUTION/ROLLBACKS/92R_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_ROLLBACK',
    'PENDING_EXECUTION/93_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_VERIFICATION',
    'PENDING_EXECUTION/94_NEW_YEAR_2027_CAMPAIGN_SEED',
    'PENDING_EXECUTION/ROLLBACKS/94R_NEW_YEAR_2027_CAMPAIGN_SEED_ROLLBACK',
    'PENDING_EXECUTION/95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION',
    'PENDING_EXECUTION/S02_NEW_YEAR_2027_STATUS_READ_ONLY'
  ]) {
    const sql = readFileSync(new URL(`../ANTHARIKSHA_STAGING_SQL/${rel}.sql`, import.meta.url), 'utf8');
    assert.match(sql, /PREPARED FOR MANUAL REVIEW — NOT EXECUTED/, rel);
    assert.match(sql, /uygidabjpzbcmmgwnrku/, rel);
    assert.doesNotMatch(sql, /nyeuhreixmpajemmhhwb/, rel);
  }
});
t('seed sets no transport price, departure date or seat number of its own', () => {
  const sql = readFileSync(new URL('../ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/94_NEW_YEAR_2027_CAMPAIGN_SEED.sql', import.meta.url), 'utf8');
  const pk = sql.slice(sql.indexOf('insert into public.campaign_trek_packages'), sql.indexOf('-- ── 4.'));
  assert.match(pk, /select c\.id, t\.trek_id, p\.package_key, p\.label, null, null, true, true, null, false, false/);
  assert.doesNotMatch(sql, /insert into public\.trek_departures/);
  assert.doesNotMatch(sql.replace(/review_items[\s\S]*$/, ''), /Hanging bridge|Samse|Belur/i);
});

t('certificate admin: per-participant issue, step-up before issue and revoke, no Step 84 instruction', () => {
  const panel = readFileSync(new URL('../src/admin/editors/CertificateParticipantsPanel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /admin_list_certificate_candidates/);
  assert.match(panel, /p_traveller_id: p\.traveller_id/);
  assert.match(panel, /requestStepUp\('issue_completion_certificate'\)[\s\S]*admin_issue_trek_certificate/);
  const view = readFileSync(new URL('../src/admin/modules/TicketBookingManagementView.jsx', import.meta.url), 'utf8');
  assert.match(view, /<CertificateParticipantsPanel /);
  assert.match(view, /requestStepUp\('issue_completion_certificate'\);\s*const \{ data, error \} = await supabase\.rpc\('admin_issue_trek_certificate'/);
  assert.match(view, /requestStepUp\('revoke_completion_certificate'\);\s*const \{ error \} = await supabase\.rpc\('admin_revoke_trek_certificate'/);
  for (const p of ['src/admin/modules/TicketBookingManagementView.jsx', 'src/modules/design_team/pages/CertificateVerifyPage.jsx', 'src/admin/modules/CampaignManagerView.jsx']) {
    assert.doesNotMatch(readFileSync(new URL('../' + p, import.meta.url), 'utf8'), /Step 84 SQL/, p);
  }
});

t('departure seats and public listing use the step 72 function with its real argument names', () => {
  const lib = readFileSync(new URL('../src/lib/campaignPackages.js', import.meta.url), 'utf8');
  assert.match(lib, /call\('admin_save_departure_settings', \{ p_departure_id: departureId, p: settings \}\)/);
  const sql = readFileSync(new URL('../ANTHARIKSHA_STAGING_SQL/72_OPERATIONS_DEPARTURES_ATTENDANCE_INCIDENTS_MIGRATION.sql', import.meta.url), 'utf8');
  assert.match(sql, /function public\.admin_save_departure_settings\(p_departure_id uuid, p jsonb\)/);
  assert.match(sql, /k not in \('capacity', 'booking_cutoff_at', 'listed_publicly'\)/);
  const panel = readFileSync(new URL('../src/admin/editors/CampaignPackagesPanel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /saveDepartureSettings\(dep\.departure_id, \{ capacity: [^}]*listed_publicly: listed \}\)/);
});

t('customer sees every issued participant certificate of a completed booking', () => {
  const page = readFileSync(new URL('../src/modules/design_team/pages/MyBookingsPage.jsx', import.meta.url), 'utf8');
  assert.match(page, /state\.certificates\.filter\(\(ct\) => ct\.booking_id === b\.id && ct\.status === 'issued'\)/);
  assert.match(page, /certRows\.map\(\(certRow\) =>/);
  assert.doesNotMatch(page, /state\.certificates\.find\(/);
});

t('New Year section: hidden until live on the server, prices and seats only from the server, no invented date or unverified places', () => {
  const sec = readFileSync(new URL('../src/modules/design_team/home/NewYear2027CampaignSection.jsx', import.meta.url), 'utf8');
  assert.match(sec, /if \(!live\.available \|\| !serverCampaign \|\| serverTreks\.length === 0\) return null;/);
  assert.doesNotMatch(sec, /cfg\.(originalPriceInr|campaignPriceInr|duration|difficulty|highlights|location)/);
  assert.doesNotMatch(sec, /2026-12-30|durationDays|Kalasa|Mullodi|Bangalore campaign transport/);
  assert.doesNotMatch(sec, /Hanging Bridge|Samse|Belur/i);
  assert.doesNotMatch(sec, /slot\(s\) configured/);
  assert.match(sec, /seatsLeft: p\.seats_left/);
  assert.match(sec, /offerInr: inr\(p\.offer_price_paise\)/);
  assert.match(sec, /if \(v\.status && v\.status !== 'open'\) return;/);
});

console.log(`\n${passed} passed`);
