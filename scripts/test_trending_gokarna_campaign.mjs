/**
 * Regression Tests: 7 Trending Treks, Gokarna Beachside New Year 2027 Campaign,
 * Liquid Glass Design System, Dynamic Admin States & Coupon Validation Contracts.
 *
 * Run: node scripts/test_trending_gokarna_campaign.mjs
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
const {
  SEASONAL_EXPERIENCES,
  TRENDING_EXPERIENCE_CONFIG,
  GOKARNA_NY27_CAMPAIGN,
  isGokarnaNy27Expired
} = await import('../src/data/seasonalCampaignCatalog.js');
const { resolveAdminManagedStates } = await import('../src/lib/stateAvailability.js');

await test('1. All 25 static core TREKS preserved while Seasonal Experiences extend cleanly', () => {
  assert.equal(TREKS.length, 25);
  assert.ok(SEASONAL_EXPERIENCES.some((x) => x.id === 'gadaikallu'));
  assert.ok(SEASONAL_EXPERIENCES.some((x) => x.id === 'bandaje-ballalarayana-durga'));
  assert.ok(SEASONAL_EXPERIENCES.some((x) => x.id === 'gokarna-beachside-new-year-2027'));
});

await test('2. Trending Treks showcase contains exact 7 required destinations', () => {
  const expected = [
    'Kudremukh Peak Trek',
    'Kurinjal Peak Trek',
    'Gadaikallu Trek',
    'Bandaje Falls & Ballalarayana Durga Fort Trek',
    'Valikunja Peak Trek',
    'Netravati Peak Trek',
    'Gokarna Beachside New Year 2027'
  ];
  assert.deepEqual(TRENDING_EXPERIENCE_CONFIG.map((c) => c.displayTitle), expected);
});

await test('3. Gokarna NY 2027 campaign never sets unconditional discounted offerPrice and enforces ATNEWYEAR2027 gating', () => {
  const gok = SEASONAL_EXPERIENCES.find((x) => x.id === 'gokarna-beachside-new-year-2027');
  assert.ok(gok);
  assert.equal(gok.price, 7000);
  assert.equal(gok.offerPrice, null, 'Discounted ₹5,499 must NEVER be unconditional without validated coupon');
  assert.equal(GOKARNA_NY27_CAMPAIGN.regularPriceInr, 7000);
  assert.equal(GOKARNA_NY27_CAMPAIGN.couponOfferPriceInr, 5499);
  assert.equal(GOKARNA_NY27_CAMPAIGN.savingsInr, 1501);
  assert.equal(GOKARNA_NY27_CAMPAIGN.couponCode, 'ATNEWYEAR2027');
  assert.equal(GOKARNA_NY27_CAMPAIGN.departureReference, '30 December night from Bangalore');
  assert.equal(GOKARNA_NY27_CAMPAIGN.contactPhone, '9187876375');
});

await test('4. Gokarna NY 2027 preserves exact 11 highlights, 4 inclusions & 2D/1N itinerary with optional Honnavara', () => {
  const gok = SEASONAL_EXPERIENCES.find((x) => x.id === 'gokarna-beachside-new-year-2027');
  const h = gok.highlights.join(' ').toLowerCase();
  for (const term of ['beach exploration', 'murudeshwara shiva temple', 'hanging bridge', 'honnavara boat ride', 'optional', 'beachside stay', 'bonfire experience', 'dj night', 'open-to-sky celebration', 'masquerade party', 'fire show', 'food and entertainment']) {
    assert.ok(h.includes(term), `Missing highlight phrase: ${term}`);
  }
  assert.deepEqual(gok.inclusions, ['Transport', 'Meals', 'Stay', 'Tour guide']);
  assert.equal(gok.itinerary.length, 3);
  assert.match(gok.itinerary[0].day, /Day 0/i);
  assert.match(gok.itinerary[1].day, /Day 1/i);
  assert.match(gok.itinerary[2].day, /Day 2/i);
});

await test('5. BookingModal & GokarnaNewYearPage validate coupons strictly via backend RPC (validateCouponServer)', () => {
  const modalSrc = read('src/components/BookingModal.jsx');
  assert.match(modalSrc, /partySize:\s*form\.travellerCount/);
  assert.match(modalSrc, /res\.message \|\| res\.error/);

  const pageSrc = read('src/modules/design_team/pages/GokarnaNewYearPage.jsx');
  assert.match(pageSrc, /validateCouponServer/);
  assert.match(pageSrc, /couponResult\.valid \?/);
  assert.match(read('src/app/AppRouter.jsx'), /path="new-year-gokarna-2027"/);
  assert.match(read('src/config/seoRoutes.js'), /'\/new-year-gokarna-2027'/);
});

await test('6. Admin-managed state availability shows enabled vs Currently Unavailable dynamically', () => {
  const fakeExps = [
    { state: 'Karnataka', placeId: 'in-ka', slug: 'kudremukh' },
    { state: 'Rajasthan', placeId: null, slug: 'mount-abu-test' }
  ];
  const resolved = resolveAdminManagedStates({
    experiences: fakeExps,
    destinationsById: { 'st-tn': { slug: 'tamil-nadu', publication_status: 'draft' } },
    sectionsByKey: { disabled_states: { items: ['Goa'] } }
  });
  const ka = resolved.find((s) => s.slug === 'karnataka');
  const rj = resolved.find((s) => s.slug === 'rajasthan');
  const tn = resolved.find((s) => s.slug === 'tamil-nadu');
  const ga = resolved.find((s) => s.slug === 'goa');
  const ts = resolved.find((s) => s.slug === 'telangana');

  assert.equal(ka.available, true, 'Karnataka active with trips');
  assert.equal(rj.available, true, 'Admin-added Rajasthan trip enables Rajasthan dynamically');
  assert.equal(tn.available, false, 'Admin draft state disables Tamil Nadu dynamically');
  assert.equal(ga.available, false, 'sectionsByKey disabled_states disables Goa');
  assert.equal(ts.available, false, 'Unpopulated Telangana marks Currently Unavailable');
  assert.equal(ts.statusLabel, 'Currently Unavailable');
});

await test('7. Generated high-res photographs & Liquid Glass fallbacks exist on disk', () => {
  for (const rel of [
    'public/images/treks/gadaikallu.jpg',
    'public/images/treks/gadaikallu.webp',
    'public/images/campaigns/gokarna-new-year-2027.jpg',
    'public/images/campaigns/gokarna-new-year-2027.webp'
  ]) {
    assert.ok(fs.existsSync(path.join(root, rel)), `Missing asset ${rel}`);
  }
  const css = read('src/index.css');
  assert.match(css, /\.glass-surface/);
  assert.match(css, /\.glass-card/);
  assert.match(css, /\.glass-bottom-nav/);
  assert.match(css, /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

await test('8. Every /images/ path referenced in src/ resolves cleanly in public/ & dist/ (direct or via localVariants WebP)', async () => {
  const { localVariants } = await import('../src/lib/media.js');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
  const srcFiles = walk(path.join(root, 'src')).filter((p) => /\.(js|jsx)$/.test(p));
  const refs = new Set();
  const re = /['"](\/images\/[^'"\s)]+\.(?:webp|jpg|jpeg|png|svg))['"]/g;
  for (const f of srcFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    let m;
    while ((m = re.exec(txt)) !== null) refs.add(m[1]);
  }
  const missing = [];
  for (const r of refs) {
    const directPub = fs.existsSync(path.join(root, 'public', r.slice(1)));
    const directDist = fs.existsSync(path.join(root, 'dist', r.slice(1)));
    const lv = localVariants(r);
    const variantPub = lv && fs.existsSync(path.join(root, 'public', lv.src.slice(1)));
    const variantDist = lv && fs.existsSync(path.join(root, 'dist', lv.src.slice(1)));
    if ((!directPub && !variantPub) || (!directDist && !variantDist)) {
      missing.push(r);
    }
  }
  assert.deepEqual(missing, [], `Missing image files in public/ or dist/: ${missing.join(', ')}`);
  assert.ok(refs.size > 40, `Expected 40+ local image refs audited, found ${refs.size}`);
});

await test('9. Step 50 backend contracts wired into Gokarna NY27, Trending, Homestays, TripExtras, Footer & BookingModal', () => {
  const gokPage = read('src/modules/design_team/pages/GokarnaNewYearPage.jsx');
  assert.match(gokPage, /useLiveCampaign/);
  assert.match(gokPage, /useTripExtras/);
  assert.match(gokPage, /describeTripExtra/);

  const trending = read('src/modules/design_team/home/TrendingSeasonalTreks.jsx');
  assert.match(trending, /useLiveCampaign\(GOKARNA_NY27_CAMPAIGN\.id/);

  const homestays = read('src/modules/design_team/pages/HomestaysPage.jsx');
  assert.match(homestays, /usePublicHomestays/);
  assert.match(homestays, /homestayBookable/);

  const featured = read('src/components/FeaturedTreks.jsx');
  assert.match(featured, /useTripExtras/);
  assert.match(featured, /describeTripExtra/);

  const footer = read('src/modules/design_team/footer/MainFooter.jsx');
  assert.match(footer, /useCatalogueStates/);

  const modal = read('src/components/BookingModal.jsx');
  assert.match(modal, /setCouponInput\(selectedTrek\?\.prefilledCoupon \|\| ''\)/);
  assert.match(modal, /setCouponState\(\{ busy: false, applied: null/);
});

await test('10. Gokarna NY27 campaign auto-expires after 30 Dec 2026 23:59:59 IST (and honors server ends_at)', () => {
  assert.equal(GOKARNA_NY27_CAMPAIGN.endsAt, '2026-12-30T23:59:59+05:30');
  assert.equal(isGokarnaNy27Expired(Date.parse('2026-12-26T12:00:00+05:30')), false);
  assert.equal(isGokarnaNy27Expired(Date.parse('2026-12-30T23:59:59+05:30')), false);
  assert.equal(isGokarnaNy27Expired(Date.parse('2026-12-31T00:00:00+05:30')), true);
  assert.equal(isGokarnaNy27Expired(Date.parse('2027-01-01T10:00:00+05:30')), true);
  assert.equal(isGokarnaNy27Expired(Date.parse('2026-12-29T12:00:00+05:30'), '2026-12-28T23:59:59+05:30'), true);
  assert.equal(isGokarnaNy27Expired(Date.parse('2026-12-31T12:00:00+05:30'), '2027-01-02T23:59:59+05:30'), false);
  assert.match(read('src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx'), /isGokarnaNy27Expired/);
  assert.match(read('src/modules/design_team/pages/GokarnaNewYearPage.jsx'), /isGokarnaNy27Expired/);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
