/**
 * New Year 2027 static entries (owner decisions F4 and F5, 2026-12-16).
 *
 * F4: the Kyatanamakki New Year trip page shows no "Explore Nearby" block; every other trip keeps it,
 *     and the shared src/lib/explorePlaces.js is unchanged.
 * F5: the static Kudremukh New Year entry is unavailable, not bookable and not featured until the
 *     server publishes it. Its approved itinerary and its Rs 6,499 / Rs 3,549 prices are preserved.
 *     The server stays authoritative: a database restriction always wins over a static flag, and a
 *     published, enabled database row makes the trip bookable through the existing flow.
 *
 * Runs the real public code (toExperience, computeDisplayPricing, ExperienceCard, TrekModal,
 * NewYear2027CampaignSection, and the treks.js merge rules) with inert stubs for browser-only clients.
 * The live campaign feed is simulated in the shape returned by get_live_campaigns (staging step 90).
 *
 * Run: node scripts/test_ny27_static_availability.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

const root = process.cwd();
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    console.log(`PASS: ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
    failed += 1;
  }
}

const { TREKS } = await import('../src/data/trekCatalog.js');
const { SEASONAL_EXPERIENCES, NEW_YEAR_2027_CAMPAIGN } = await import('../src/data/seasonalCampaignCatalog.js');
const { EXPLORE_PLACES } = await import('../src/lib/explorePlaces.js');
const KUD_NY = 'kudremukh-new-year-2027';
const KYA_NY = 'kyatanamakki-new-year-2027';
const kudNy = SEASONAL_EXPERIENCES.find((s) => s.id === KUD_NY);
const kyaNy = SEASONAL_EXPERIENCES.find((s) => s.id === KYA_NY);
const regularKud = TREKS.find((t) => t.id === 'kudremukh');
const regularKya = TREKS.find((t) => t.id === 'kyatanamakki');
const PLACE_NAMES = EXPLORE_PLACES.map((p) => p.name);
const UNVERIFIED = /Hanging Bridge|Samse|Belur/i;

// ── Bundle the public modules with inert stubs ────────────────────────────────
const STUBS = [
  [/[\\/]services[\\/]platform[\\/]platformClient\.js$/, `
    export const platformClient = {
      isConfigured: () => false,
      repository: { list: async () => ({ data: [], error: null }), rpc: async () => null },
      realtime: { subscribeTable: () => () => {} },
      storage: {}
    };`],
  [/[\\/]lib[\\/]supabase\.js$/, 'export const supabase = null; export const supabaseEnabled = false; export const runtimeEnvironment = { key: "test", label: "Test", maskedRef: "" };'],
  // The live campaign feed (get_live_campaigns) is controlled by the test through globalThis.
  [/[\\/]lib[\\/]campaigns\.js$/, `
    const feed = () => globalThis.__ANTH_LIVE_FEED || { campaigns: [], available: false };
    export async function fetchLiveCampaigns() { return feed(); }
    export function useLiveCampaigns() { return { ...feed(), loading: false }; }
    export function useLiveCampaign(slug, trekId = null) {
      const f = feed();
      const campaign = (f.campaigns || []).find((c) => c.slug === slug) || null;
      const trip = campaign && trekId ? (campaign.treks || []).find((t) => t.trek_id === trekId) || null : null;
      return { campaign, trip, available: f.available, loading: false };
    }
    export function paiseToRupees(p) { return p == null ? null : Math.round(Number(p) / 100); }`]
];
const stubPlugin = {
  name: 'anth-ny27-static-stubs',
  setup(build) {
    build.onResolve({ filter: /^\./ }, (args) => {
      const abs = path.resolve(args.resolveDir, args.path);
      const hit = STUBS.findIndex(([re]) => re.test(abs));
      return hit >= 0 ? { path: abs, namespace: 'anth-stub', pluginData: hit } : undefined;
    });
    build.onLoad({ filter: /.*/, namespace: 'anth-stub' }, (args) => ({ contents: STUBS[args.pluginData][1], loader: 'js' }));
  }
};
const esbuild = await import('esbuild');
const cacheDir = path.join(root, 'node_modules', '.cache', 'anth-ny27-static-test');
fs.mkdirSync(cacheDir, { recursive: true });
const bundleFile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
await esbuild.build({
  stdin: {
    contents: `
      export { computeDisplayPricing } from './src/lib/pricing.js';
      export { toExperience } from './src/lib/catalog.js';
      export { isTrekRowHidden, trekOverrideFromRow, mergeTrekWithOverride } from './src/lib/treks.js';
      export { default as ExperienceCard } from './src/modules/design_team/cards/ExperienceCard.jsx';
      export { TrekModal } from './src/components/FeaturedTreks.jsx';
      export { default as NewYear2027CampaignSection } from './src/modules/design_team/home/NewYear2027CampaignSection.jsx';
    `,
    resolveDir: root,
    loader: 'js'
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  jsx: 'automatic',
  outfile: bundleFile,
  external: ['react', 'react-dom', 'react-router-dom', 'lucide-react', 'framer-motion'],
  plugins: [stubPlugin],
  logLevel: 'error'
});
const B = await import(`file://${bundleFile.replace(/\\/g, '/')}?v=${Date.now()}`);

// Keep React's server-render warnings (useLayoutEffect etc.) out of the test output.
const origError = console.error;
const quiet = (fn) => { console.error = () => {}; try { return fn(); } finally { console.error = origError; } };
const inRouter = (el) => quiet(() => renderToStaticMarkup(React.createElement(MemoryRouter, null, el)));
const card = (exp) => inRouter(React.createElement(B.ExperienceCard, { exp }));
const page = (exp) => inRouter(React.createElement(B.TrekModal, {
  trek: { ...exp.raw, price: exp.price, offerPrice: exp.offerPrice, pricing: exp.pricing },
  onClose: () => {}
}));
const nySection = (liveFeed) => {
  globalThis.__ANTH_LIVE_FEED = liveFeed;
  try { return inRouter(React.createElement(B.NewYear2027CampaignSection, { experiences: [] })); }
  finally { delete globalThis.__ANTH_LIVE_FEED; }
};

// A database row as staging step 94 creates it (copy of the approved Kudremukh content), then as
// the owner would publish it. Only the publication fields differ between the two.
const dbRowDraft = {
  id: KUD_NY, slug: KUD_NY, name: 'Kudremukh Trek — New Year 2027', region: regularKud.region,
  price: 6499, offer_price: null, itinerary: regularKud.itinerary, highlights: regularKud.highlights,
  duration: regularKud.duration, difficulty: regularKud.difficulty,
  is_active: true, is_open: true, bookable: true, availability_status: 'available', publication_status: 'draft', featured: false
};
const dbRowPublished = { ...dbRowDraft, publication_status: 'published' };
const fromDb = (staticEntry, row) => B.toExperience(B.mergeTrekWithOverride(staticEntry, B.trekOverrideFromRow(row)), {});

// A simulated live feed (shape of get_live_campaigns with step 90 packages).
const liveFeed = (pkgStatus) => ({
  available: true,
  campaigns: [{
    slug: 'new-year-2027', title: 'New Year 2027 Treks', subtitle: 'Kudremukh or Kyatanamakki Hill Trek', coupon: { code: 'ATNEWYEAR2027' },
    treks: [{
      trek_id: KUD_NY, name: 'Kudremukh Trek — New Year 2027', region: regularKud.region, duration: regularKud.duration, difficulty: regularKud.difficulty,
      highlights: ['Kudremukh summit trek', 'New Year party vibes'], has_packages: true, available_slots: pkgStatus === 'open' ? 30 : null,
      list_price_paise: 649900, price_paise: 649900, offer_price_paise: 354900, variant_booking_open: pkgStatus === 'open',
      packages: [{ package_key: 'with_transport', label: 'With transport', list_price_paise: 649900, offer_price_paise: 354900,
        coupon_price_paise: 354900, seats_left: pkgStatus === 'open' ? 30 : null, status: pkgStatus, inclusions: [] }]
    }]
  }]
});

// ── F5: Kudremukh New Year 2027 ───────────────────────────────────────────────
await test('F5-1. Static Kudremukh New Year entry is unavailable, not open, not bookable and not featured', () => {
  assert.equal(kudNy.availabilityStatus, 'unavailable');
  assert.equal(kudNy.isOpen, false);
  assert.equal(kudNy.bookable, false);
  assert.equal(kudNy.featured, false);
});

await test('F5-2. Approved itinerary byte-for-byte; Rs 6,499 base and Rs 3,549 campaign prices preserved', () => {
  assert.equal(JSON.stringify(kudNy.itinerary), JSON.stringify(regularKud.itinerary));
  assert.ok(kudNy.itinerary.length > 0);
  assert.equal(kudNy.price, 6499);
  assert.equal(kudNy.offerPrice, 3549);
  const cfg = NEW_YEAR_2027_CAMPAIGN.treks.find((t) => t.id === KUD_NY);
  assert.equal(cfg.originalPriceInr, 6499);
  assert.equal(cfg.campaignPriceInr, 3549);
});

await test('F5-3. While unavailable: catalogue/search/offers show it closed, with no price and no offer', () => {
  const exp = B.toExperience(kudNy, {});
  assert.equal(exp.availabilityStatus, 'closed');
  assert.equal(exp.bookingAllowed, false);
  assert.equal(exp.price, null);
  assert.equal(exp.offerPrice, null, 'not on the Offers page or the "On offer" filter');
  assert.equal(exp.featured, false);
});

await test('F5-4. While unavailable: no price and no Book button on the card or the trip page', () => {
  const exp = B.toExperience(kudNy, {});
  const c = card(exp);
  assert.match(c, /Bookings Closed/);
  assert.doesNotMatch(c, /6,499|3,549/);
  const p = page(exp);
  assert.match(p, /Bookings Currently Closed|Bookings Closed/);
  assert.doesNotMatch(p, />\s*Book Now\s*</);
  assert.doesNotMatch(p, /6,499|3,549/);
});

await test('F5-5. New Year campaign hidden before server publication (no feed, feed unavailable, or campaign not in the feed)', () => {
  assert.equal(nySection(undefined), '');
  assert.equal(nySection({ available: false, campaigns: [] }), '');
  assert.equal(nySection({ available: true, campaigns: [] }), '');
  assert.equal(nySection({ available: true, campaigns: [{ slug: 'gokarna-beachside-new-year-2027', treks: [{ trek_id: 'gokarna-beachside-new-year-2027' }] }] }), '');
});

await test('F5-6. Server authoritative: the draft database row hides the static copy entirely', () => {
  assert.equal(B.isTrekRowHidden(dbRowDraft), true);
  assert.equal(B.isTrekRowHidden({ ...dbRowPublished, is_active: false }), true);
  assert.equal(B.isTrekRowHidden(dbRowPublished), false);
});

await test('F5-7. Server authoritative: a static "bookable" flag never overrides a database restriction', () => {
  const permissiveStatic = { ...kudNy, availabilityStatus: 'available', isOpen: true, bookable: true };
  assert.equal(fromDb(permissiveStatic, { ...dbRowPublished, bookable: false }).bookingAllowed, false, 'database bookable=false wins');
  assert.equal(fromDb(permissiveStatic, { ...dbRowPublished, is_open: false }).bookingAllowed, false, 'database is_open=false wins');
  assert.equal(fromDb(permissiveStatic, { ...dbRowPublished, availability_status: 'closed' }).bookingAllowed, false, 'database closed wins');
  assert.equal(fromDb(permissiveStatic, { ...dbRowPublished, availability_status: 'coming_soon' }).bookingAllowed, false, 'database coming soon wins');
});

await test('F5-8. Once the server publishes and enables the trip, the existing flow makes it visible and bookable', () => {
  const exp = fromDb(kudNy, dbRowPublished);
  assert.equal(exp.availabilityStatus, 'available');
  assert.equal(exp.bookingAllowed, true);
  assert.equal(exp.price, 6499);
  assert.equal(JSON.stringify(exp.raw.itinerary), JSON.stringify(regularKud.itinerary), 'approved itinerary shown');
  const c = card(exp);
  assert.match(c, /6,499/);
  assert.doesNotMatch(c, /Bookings Closed/);
  assert.match(page(exp), />\s*Book Now\s*</);
});

await test('F5-9. Campaign card follows the server feed: hidden until live; Rs 3,549 and Book only when the server option is open', () => {
  const open = nySection(liveFeed('open'));
  assert.match(open, /data-testid="ny27-card-kudremukh-new-year-2027"/);
  assert.match(open, /₹3,549/);
  assert.match(open, /₹6,499/);
  assert.match(open, /Book With transport/);
  assert.match(open, /30 seat\(s\) left/);
  const closed = nySection(liveFeed('closed'));
  assert.match(closed, /Bookings Closed/);
  assert.doesNotMatch(closed, /Book With transport/);
  const noDate = nySection(liveFeed('no_departure'));
  assert.match(noDate, /Dates To Be Announced/);
  assert.doesNotMatch(noDate, /Book With transport/);
});

// ── F4: Kyatanamakki New Year 2027 Explore Nearby ─────────────────────────────
await test('F4-1. Kyatanamakki New Year page: no Explore Nearby, no nearby place names, no unverified stops', () => {
  assert.equal(kyaNy.hideExploreNearby, true);
  const p = page(B.toExperience(kyaNy, {}));
  assert.doesNotMatch(p, /Explore Nearby/);
  for (const name of PLACE_NAMES) assert.equal(p.includes(name), false, `nearby place shown: ${name}`);
  assert.doesNotMatch(p, UNVERIFIED);
  assert.doesNotMatch(p, /hanging-bridge|samse/i, 'no nearby place images either');
});

await test('F4-2. Still hidden after the trip is published (the flag is not a database column)', () => {
  const published = { ...dbRowPublished, id: KYA_NY, slug: KYA_NY, name: 'Kyatanamakki Hill Trek — New Year 2027', itinerary: kyaNy.itinerary, highlights: kyaNy.highlights };
  const p = page(fromDb(kyaNy, published));
  assert.doesNotMatch(p, /Explore Nearby/);
  assert.doesNotMatch(p, UNVERIFIED);
});

await test('F4-3. Every other trip keeps Explore Nearby: regular Kyatanamakki, regular Kudremukh, Kudremukh New Year', () => {
  assert.match(page(B.toExperience(regularKya, {})), /Explore Nearby/);
  const kud = page(B.toExperience(regularKud, {}));
  assert.match(kud, /Explore Nearby/);
  assert.match(kud, /Somavathi Falls/, 'regular Kudremukh keeps its own nearby list');
  assert.match(page(B.toExperience(kudNy, {})), /Explore Nearby/);
  for (const s of SEASONAL_EXPERIENCES) if (s.id !== KYA_NY) assert.notEqual(s.hideExploreNearby, true, s.id);
});

// ── Unchanged ─────────────────────────────────────────────────────────────────
await test('U-1. Shared files preserve HEAD baseline (explorePlaces.js exact; trekCatalog.js alters only Kyatanamakki image)', () => {
  let gitOk = true;
  try { execFileSync('git', ['--version'], { stdio: 'ignore' }); } catch { gitOk = false; }
  if (gitOk) {
    execFileSync('git', ['diff', '--quiet', 'HEAD', '--', 'src/lib/explorePlaces.js'], { cwd: root });
    const norm = (s) => s.replace(/\r\n/g, '\n');
    const headCatalog = norm(execFileSync('git', ['show', 'HEAD:src/data/trekCatalog.js'], { cwd: root, encoding: 'utf8' }));
    const workCatalog = norm(fs.readFileSync(path.join(root, 'src/data/trekCatalog.js'), 'utf8'));
    const expectedFromHead = headCatalog
      .replace(
        "  kalasa: '/images/web/kalasa-front-view-1600.webp',\n",
        "  kalasa: '/images/web/kalasa-front-view-1600.webp',\n  kalasaBridge: '/images/web/hanging-bridge-in-kalasa-1-1600.webp',\n"
      )
      .replace(
        "    id: 'kyatanamakki',\n    name: 'Kyatanamakki Hill Trek',\n    region: 'Kalasa · Chikmagalur',\n    image: IMG.groupTrek,",
        "    id: 'kyatanamakki',\n    name: 'Kyatanamakki Hill Trek',\n    region: 'Kalasa · Chikmagalur',\n    image: IMG.kalasaBridge,"
      );
    assert.equal(workCatalog, expectedFromHead, 'Only the approved Kyatanamakki image update may differ from HEAD in trekCatalog.js');
  }
  const regularGok = TREKS.find((t) => t.id === 'gokarna');
  assert.equal(regularKya.image, '/images/web/hanging-bridge-in-kalasa-1-1600.webp');
  assert.ok(fs.existsSync(path.join(root, 'public', regularKya.image.replace(/^\//, ''))));
  assert.notEqual(regularKya.image, regularKud.image);
  assert.notEqual(regularKya.image, regularGok.image);
  assert.equal(regularKya.distance, '5 km');
  assert.equal(regularKya.duration, '1 Day');
  assert.equal(regularKya.difficulty, 'Easy');
  assert.equal(regularKya.bookable, undefined);
  assert.equal(regularKud.bookable, undefined);
  assert.ok(Array.isArray(regularKud.itinerary) && regularKud.itinerary.length > 0);
});

await test('U-2. Gokarna New Year static entry unchanged (available, bookable, featured, Rs 7,000)', () => {
  const g = SEASONAL_EXPERIENCES.find((s) => s.id === 'gokarna-beachside-new-year-2027');
  assert.equal(g.availabilityStatus, 'available');
  assert.equal(g.bookable, true);
  assert.equal(g.featured, true);
  assert.equal(g.price, 7000);
  assert.notEqual(g.hideExploreNearby, true);
});

try { fs.rmSync(bundleFile, { force: true }); } catch { /* ignore */ }
console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed) process.exit(1);
