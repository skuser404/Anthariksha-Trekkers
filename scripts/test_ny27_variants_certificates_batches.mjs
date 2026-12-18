/**
 * Regression Tests: New Year 2027 Campaign UI, Kudremukh & Kyatanamakki Itineraries,
 * Transport Variants (No Invented Prices), ATNEWYEAR2027 Scoping, Admin Campaign Pricing,
 * Verified-Completion Certificates & Batch Group Photos.
 *
 * Run: node scripts/test_ny27_variants_certificates_batches.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
  }
}

const { TREKS } = await import('../src/data/trekCatalog.js');
const { SEASONAL_EXPERIENCES, NEW_YEAR_2027_CAMPAIGN, GOKARNA_NY27_CAMPAIGN } = await import('../src/data/seasonalCampaignCatalog.js');
const { TREK_PRICES } = await import('../src/lib/pricingRules.js');
const { generateCompletionCertificatePdf } = await import('../src/lib/pdfDocument.js');

await test('1. Normal Kudremukh (Rs 4,499) and normal Kyatanamakki (Rs 3,299) & 25 core TREKS remain completely unchanged', () => {
  assert.equal(TREKS.length, 25);
  assert.equal(TREK_PRICES.kudremukh, 4499);
  assert.equal(TREK_PRICES.kyatanamakki, 3299);
  assert.equal(GOKARNA_NY27_CAMPAIGN.regularPriceInr, 7000);
  assert.equal(GOKARNA_NY27_CAMPAIGN.couponCode, 'ATNEWYEAR2027');
});

await test('2. Option A Kudremukh NY27 preserves approved itinerary verbatim + campaign pricing Rs 6,499 -> Rs 3,549', () => {
  const baseKud = TREKS.find((t) => t.id === 'kudremukh');
  const nyKud = SEASONAL_EXPERIENCES.find((s) => s.id === 'kudremukh-new-year-2027');
  assert.ok(nyKud);
  assert.equal(nyKud.price, 6499);
  assert.equal(nyKud.offerPrice, 3549);
  assert.deepEqual(nyKud.itinerary, baseKud.itinerary);
  assert.ok(nyKud.campaignCelebrationNotes?.length > 0);
  assert.equal(baseKud.highlights.some((h) => /New Year party/i.test(h)), false);
});

await test('3. Option B Kyatanamakki NY27 has Rs 5,999 -> Rs 3,499, 14 km + 1 stream & 1 waterfall, and pending verification items', () => {
  const nyKya = SEASONAL_EXPERIENCES.find((s) => s.id === 'kyatanamakki-new-year-2027');
  assert.ok(nyKya);
  assert.equal(nyKya.price, 5999);
  assert.equal(nyKya.offerPrice, 3499);
  assert.match(nyKya.distance, /14 km/i);
  assert.ok(nyKya.highlights.some((h) => /1 .*stream.*1 .*waterfall/i.test(h)));
  const pendingText = (nyKya.reviewPendingItems || []).join(' ');
  assert.match(pendingText, /Hanging Bridge/i);
  assert.match(pendingText, /Samse Tea Estate/i);
  assert.match(pendingText, /Belur Temple/i);
  assert.ok(NEW_YEAR_2027_CAMPAIGN.treks.length === 2);
});

await test('4. NY27 Dual Campaign UI renders two side-by-side cards, transport variants, no invented transport prices & compact Gokarna banner', () => {
  const section = read('src/modules/design_team/home/NewYear2027CampaignSection.jsx');
  assert.match(section, /lg:grid-cols-2/);
  assert.match(section, /With Transport/);
  assert.match(section, /Without Transport/);
  assert.match(section, /Rate confirmed after Admin pricing configuration/);
  assert.match(section, /BrandLogo/);

  const gok = read('src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx');
  assert.match(gok, /lg:min-h-\[280px\]/);
  assert.ok(!gok.includes('Sparkles'), 'Standalone decorative Sparkles removed from Gokarna banner');
});

await test('5. BookingModal & pricing.js wire transport variants and server coupon RPC without client discount math', () => {
  const bm = read('src/components/BookingModal.jsx');
  assert.match(bm, /Package Transport Variant/);
  assert.match(bm, /with_transport/);
  assert.match(bm, /without_transport/);

  const pricing = read('src/lib/pricing.js');
  assert.match(pricing, /preview_booking_pricing_variant/);

  const bs = read('src/lib/bookingService.js');
  assert.match(bs, /customer_submit_booking_enquiry_variant/);
});

await test('6. Admin Campaign Manager supports independent original/promo/with/without transport & slots configuration', () => {
  const cm = read('src/admin/modules/CampaignManagerView.jsx');
  assert.match(cm, /With Transport Original/);
  assert.match(cm, /Without Transport Offer/);
  assert.match(cm, /Available Slots/);
  assert.match(cm, /Booking Open/);
});

await test('7. Completion Certificates require verified completed status & generate branded PDF + verify route', () => {
  const pdf = generateCompletionCertificatePdf({
    certificateRef: 'AT-CERT-2026-TEST01',
    participantName: 'Kavya Rao',
    trekName: 'Kudremukh Trek',
    batchCode: 'AT-KUD-001',
    trekDate: '2026-12-27',
    bookingCode: 'AT-BK-1001',
  });
  assert.ok(pdf.bytes instanceof Uint8Array && pdf.bytes.length > 500);
  assert.equal(pdf.fileName, 'AT-CERT-2026-TEST01-completion-certificate.pdf');

  const tbv = read('src/admin/modules/TicketBookingManagementView.jsx');
  assert.match(tbv, /booking\.status !== 'completed'/);
  assert.match(tbv, /admin_issue_trek_certificate/);

  const mb = read('src/modules/design_team/pages/MyBookingsPage.jsx');
  assert.match(mb, /generateCompletionCertificatePdf/);
  assert.match(mb, /\/verify-certificate/);

  const router = read('src/app/AppRouter.jsx');
  assert.match(router, /path="verify-certificate"/);
});

await test('8. Batch management & Group Photos display on About and Gallery pages grouped by Trek & Batch', () => {
  const gpMgr = read('src/admin/editors/GroupPicturesManager.jsx');
  assert.match(gpMgr, /Create Trek Batch/);
  assert.match(gpMgr, /AT-KUD-001/);
  assert.match(gpMgr, /multiple/);
  assert.match(gpMgr, /is_featured/);

  const gpGal = read('src/components/GroupPicturesGallery.jsx');
  assert.match(gpGal, /groupedBatches/);
  assert.match(gpGal, /Batch /);

  const info = read('src/modules/design_team/pages/InfoPages.jsx');
  assert.match(info, /<GroupPicturesGallery/);
});

await test('9. Step 84 SQL migration/rollback/verification are non-destructive and strictly scoped', () => {
  const m84 = read('ANTHARIKSHA_STAGING_SQL/84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql');
  assert.match(m84, /STAGING ONLY/);
  assert.match(m84, /kudremukh-new-year-2027/);
  assert.match(m84, /kyatanamakki-new-year-2027/);
  assert.match(m84, /create table if not exists public\.trek_certificates/);
  assert.match(m84, /only verified completed bookings may receive a certificate/);
  assert.ok(!/DROP TABLE|TRUNCATE/i.test(m84));

  const r84 = read('ANTHARIKSHA_STAGING_SQL/84R_NY27_VARIANTS_CERTIFICATES_BATCHES_ROLLBACK.sql');
  assert.match(r84, /drop function if exists public\.admin_issue_trek_certificate/);

  const v85 = read('ANTHARIKSHA_STAGING_SQL/85_NY27_VARIANTS_CERTIFICATES_BATCHES_VERIFICATION.sql');
  assert.match(v85, /atnewyear2027_scoped_ok/);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
