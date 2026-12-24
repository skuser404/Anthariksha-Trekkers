/**
 * Focused regression tests for:
 *   1. Reviews approval visibility, local cache invalidation, guest source filter, structured delete reasons & audit tab
 *   2. Individual direct trek routes (FeaturedTreks -> /experiences/:slug, ExperiencesPage clean, unknown-trek noindex)
 *   3. Universal With Transport / Without Transport package options across all 25 static treks (no invented fares!)
 *   4. SQL 110 & 111 safety gates
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// Stub browser/Vite-only modules when importing src/lib/reviews.js in plain Node
const supabaseStub = `data:text/javascript,export const supabase = null; export const supabaseEnabled = false;`;
const platformStub = `data:text/javascript,export const platformClient = { isConfigured: () => false, repository: {}, storage: {}, realtime: { subscribeTable: () => () => {} } };`;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('/supabase.js') || specifier === './supabase.js') return { url: supabaseStub, shortCircuit: true };
    if (specifier.includes('platformClient.js')) return { url: platformStub, shortCircuit: true };
    return nextResolve(specifier, context);
  }
});

const { DELETE_REVIEW_REASONS, invalidatePublicReviews, subscribePublicReviewInvalidation, adminDeleteReview } = await import('../src/lib/reviews.js');
const { resolveTrekTransportOptions, calculateTransportVariantQuote, isCampaignVariantTrek, isTransportOptionBookable, TRANSPORT_VARIANT_KEYS } = await import('../src/lib/transportOptions.js');
const { TREKS } = await import('../src/data/trekCatalog.js');
const { TREK_PRICES } = await import('../src/lib/pricingRules.js');

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try { await fn(); passed += 1; console.log(`PASS  ${name}`); }
  catch (err) { failed += 1; console.error(`FAIL  ${name}\n  ${err.message}`); }
}

await test('DELETE_REVIEW_REASONS includes all required structured categories', () => {
  for (const label of ['Test review', 'Duplicate review', 'Spam or misleading content', 'Inappropriate content', 'Customer-requested removal', 'Other']) {
    assert.ok(DELETE_REVIEW_REASONS.includes(label), `Missing deletion reason: ${label}`);
  }
});

await test('invalidatePublicReviews triggers subscribed listeners immediately and unsubscribes cleanly', () => {
  let count = 0;
  const unsub = subscribePublicReviewInvalidation(() => { count += 1; });
  invalidatePublicReviews();
  assert.equal(count, 1);
  unsub();
  invalidatePublicReviews();
  assert.equal(count, 1);
});

await test('adminDeleteReview rejects missing id or too-short reason before network call', async () => {
  await assert.rejects(() => adminDeleteReview('', 'Test review'), /Missing review identifier/i);
  await assert.rejects(() => adminDeleteReview('00000000-0000-0000-0000-000000000001', 'no'), /5–500 characters/i);
});

await test('ReviewModerationView fixes guest filter, adds Deleted Audit tab, structured reason dialog & LIVE PUBLIC badge', () => {
  const src = read('src/admin/editors/ReviewModerationView.jsx');
  assert.ok(src.includes("if (source === 'guest' && r.source !== 'guest') return false;"), 'guest filter branch missing');
  assert.ok(src.includes("source === 'editorial' && (r.source === 'customer' || r.source === 'guest')"), 'editorial filter must exclude guest');
  assert.ok(src.includes("id: 'deleted_audit'"), 'Deleted Audit tab missing');
  assert.ok(src.includes('DELETE_REVIEW_REASONS'), 'Structured deletion reason dropdown missing');
  assert.ok(src.includes('Live Public') && src.includes('Approved · Hidden (No Consent)'), 'Explicit public visibility badges missing');
});

await test('cms.js and TrekReviews.jsx subscribe to local public review invalidation', () => {
  assert.ok(read('src/lib/cms.js').includes('subscribePublicReviewInvalidation'));
  assert.ok(read('src/components/reviews/TrekReviews.jsx').includes('subscribePublicReviewInvalidation'));
});

await test('FeaturedTreks navigates directly to /experiences/:slug and ExperiencesPage drops dead TrekModal', () => {
  const ft = read('src/components/FeaturedTreks.jsx');
  assert.ok(ft.includes('navigate(`/experiences/${encodeURIComponent(targetSlug)}`)'), 'FeaturedTreks must navigate directly');
  assert.ok(!ft.includes('<TrekModal '), 'FeaturedTreks must not render <TrekModal />');
  const ep = read('src/modules/design_team/pages/ExperiencesPage.jsx');
  assert.ok(!ep.includes('TrekModal'), 'ExperiencesPage should not import/render TrekModal');
});

await test('TrekItineraryPage includes unified unknown-trek noindex hook and universal package selector', () => {
  const tip = read('src/modules/design_team/pages/TrekItineraryPage.jsx');
  const seo = read('src/lib/seo.js');
  assert.ok(tip.includes('useTrekPageSeo(slug, Boolean(detail), isLive)'));
  assert.ok(seo.includes('UNCONFIRMED_TREK_SEO') && seo.includes("'noindex, follow'"));
  assert.ok(tip.includes('itinerary-package-selector'));
  assert.ok(tip.includes('resolveTrekTransportOptions'));
  assert.ok(tip.includes('supportsTransportVariants: true'));
});

await test('All 25 static treks resolve both transport options without inventing unconfigured Without-Transport fares', () => {
  assert.equal(TREKS.length, 25);
  for (const t of TREKS) {
    const listedPrice = TREK_PRICES[t.id] ?? null;
    const opts = resolveTrekTransportOptions({ ...t, priceInr: listedPrice });
    assert.equal(opts.with_transport.key, TRANSPORT_VARIANT_KEYS.WITH_TRANSPORT);
    assert.equal(opts.without_transport.key, TRANSPORT_VARIANT_KEYS.WITHOUT_TRANSPORT);
    assert.equal(opts.with_transport.transportIncluded, true);
    assert.equal(opts.without_transport.transportIncluded, false);
    assert.equal(opts.with_transport.transportPref, 'group_coach');
    assert.equal(opts.without_transport.transportPref, 'self_arrival');
    if (listedPrice != null) {
      assert.equal(opts.with_transport.pricePaise, listedPrice * 100);
      assert.equal(opts.with_transport.priceConfigured, true);
    }
    // Unconfigured Without-Transport must STAY null (never fabricated!)
    assert.equal(opts.without_transport.pricePaise, null, `${t.id} invented without_transport fare!`);
    assert.equal(opts.without_transport.priceConfigured, false);
  }
});

await test('resolveTrekTransportOptions and calculateTransportVariantQuote honor DB/admin configured fares & server coupon quote', () => {
  const opts = resolveTrekTransportOptions({
    id: 'kudremukh',
    priceInr: 4499,
    pricingTier: {
      with_transport_price_paise: 449900,
      without_transport_price_paise: 329900,
      with_transport_available: true,
      without_transport_available: true,
      transport_details: 'Round-trip Tempo Traveller from Bangalore',
      self_arrival_reporting_point: 'Mullodi base camp 6 AM'
    }
  });
  const qWith = calculateTransportVariantQuote({ option: opts.with_transport, travellerCount: 3, taxRateBps: 500 });
  assert.equal(qWith.subtotalPaise, 1349700);
  assert.equal(qWith.taxPaise, 67485);
  assert.equal(qWith.finalPaise, 1417185);
  const qWithout = calculateTransportVariantQuote({ option: opts.without_transport, travellerCount: 3, taxRateBps: 500 });
  assert.equal(qWithout.subtotalPaise, 989700);
  assert.equal(qWithout.taxPaise, 49485);
  assert.equal(qWithout.finalPaise, 1039185);
  const qServer = calculateTransportVariantQuote({
    option: opts.without_transport,
    travellerCount: 3,
    couponResult: { subtotal_paise: 989700, discount_paise: 50000, tax_paise: 46985, additional_charges_paise: 0, final_amount_paise: 986685 }
  });
  assert.equal(qServer.source, 'server_verified');
  assert.equal(qServer.finalPaise, 986685);
});

await test('BookingModal, PriceEditor, and useAdminCatalogue wire universal transport options cleanly', () => {
  const bm = read('src/components/BookingModal.jsx');
  assert.ok(bm.includes('const supportsVariants = true;'));
  assert.ok(bm.includes('resolveTrekTransportOptions'));
  assert.ok(bm.includes('booking-package-variant-selector'));
  const pe = read('src/admin/editors/PriceEditor.jsx');
  assert.ok(pe.includes('transport-variant-admin-panel'));
  assert.ok(pe.includes('withoutTransportPrice'));
  const uc = read('src/admin/editors/useAdminCatalogue.js');
  assert.ok(uc.includes('with_transport_price_paise') && uc.includes('without_transport_price_paise'));
});

await test('SQL 110 & 111 migrations, verifications, and rollbacks exist with Production abort gates', () => {
  for (const rel of [
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/110_REVIEW_SOFT_DELETE_AND_AUDIT.sql',
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/110V_REVIEW_SOFT_DELETE_VERIFICATION.sql',
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/110R_REVIEW_SOFT_DELETE_ROLLBACK.sql',
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111_TREK_TRANSPORT_VARIANT_PRICING.sql',
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/111V_TREK_TRANSPORT_VARIANT_PRICING_VERIFICATION.sql',
    'ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/111R_TREK_TRANSPORT_VARIANT_PRICING_ROLLBACK.sql'
  ]) {
    const content = read(rel);
    assert.ok(content.length > 200, `Empty SQL: ${rel}`);
    if (!rel.includes('V_')) {
      assert.ok(content.includes('attendance_audit') && content.includes('ABORTED'), `Missing Production abort gate in ${rel}`);
    }
  }
});

await test('isCampaignVariantTrek uses explicit authoritative metadata only (no fragile id substring match) & blocks unconfigured checkout', () => {
  assert.equal(isCampaignVariantTrek({ id: 'kudremukh' }), false);
  assert.equal(isCampaignVariantTrek({ id: 'netravati' }), false);
  assert.equal(isCampaignVariantTrek({ id: 'gokarna-beachside-new-year-2027' }), false);
  assert.equal(isCampaignVariantTrek({ id: 'kudremukh-new-year-2027' }), false);
  assert.equal(isCampaignVariantTrek({ id: 'kyatanamakki-new-year-2027' }), false);
  assert.equal(isCampaignVariantTrek({ id: 'kudremukh-new-year-2027', isCampaignVariant: true }), true);
  assert.equal(isCampaignVariantTrek({ id: 'custom-camp', variantPricing: { isCampaignPackage: true } }), true);
  assert.equal(isCampaignVariantTrek({ id: 'custom-camp', serverPackages: [{ package_id: 'pkg-1', package_key: 'with_transport' }] }), true);
  const regOpts = resolveTrekTransportOptions({ id: 'kudremukh', priceInr: 4499 });
  assert.equal(isTransportOptionBookable(regOpts.with_transport), true);
  assert.equal(isTransportOptionBookable(regOpts.without_transport), false);
  const bm = read('src/components/BookingModal.jsx');
  assert.ok(bm.includes('!activeOptionBookable'), 'BookingModal must disable submit when option is unconfigured');
  assert.ok(bm.includes('Package Transport Variant'), 'BookingModal must retain Package Transport Variant label');
  const bs = read('src/lib/bookingService.js');
  assert.ok(bs.includes('if (isCampaign && variantKey && trek?.id)'), 'bookingService must route only campaign treks to variant RPC');
  assert.ok(bs.includes('Invalid package transport option selected.'), 'bookingService must reject invalid variants');
  assert.ok(bs.includes('Without Transport pricing is not configured for this trek yet'), 'bookingService must block unconfigured without_transport');
  const tip = read('src/modules/design_team/pages/TrekItineraryPage.jsx');
  assert.ok(tip.includes('itinerary-book-disabled'), 'TrekItineraryPage must disable Book Now on unconfigured option');
  assert.ok(tip.includes('priceInr: activeOption?.priceConfigured ? Math.round(activeOption.pricePaise / 100) : null'), 'TrekItineraryPage must not leak With-Transport price onto Without-Transport');
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
