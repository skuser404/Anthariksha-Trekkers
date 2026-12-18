/**
 * Kyatanamakki New Year 2027: the static catalogue entry must not present an unverified trip
 * as confirmed or bookable.
 *
 * Checks the data (owner-supplied facts only, "To be confirmed" elsewhere, not bookable), then runs
 * it through the real public code: toExperience + computeDisplayPricing (catalogue, search, offers),
 * ExperienceCard (listing cards), TrekModal (trip page), the sitemap, and the New Year fallback.
 * Browser-only modules (Supabase client, platform client) are replaced by inert stubs.
 *
 * Run: node scripts/test_kyatanamakki_ny27_static.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

const root = process.cwd();
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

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
const KYA_ID = 'kyatanamakki-new-year-2027';
const kya = SEASONAL_EXPERIENCES.find((s) => s.id === KYA_ID);
const regularKya = TREKS.find((t) => t.id === 'kyatanamakki');

// Everything a visitor can see (the internal review checklist is excluded on purpose).
const { reviewPendingItems, ...publicFields } = kya || {};
const publicText = JSON.stringify(publicFields);

// ── Bundle the public modules with inert stubs ────────────────────────────────
const STUBS = [
  [/[\\/]services[\\/]platform[\\/]platformClient\.js$/, `
    export const platformClient = {
      isConfigured: () => false,
      repository: { list: async () => ({ data: [], error: null }), rpc: async () => null },
      realtime: { subscribeTable: () => () => {} },
      storage: {}
    };`],
  [/[\\/]lib[\\/]supabase\.js$/, 'export const supabase = null; export const supabaseEnabled = false; export const runtimeEnvironment = { key: "test", label: "Test", maskedRef: "" };']
];
const stubPlugin = {
  name: 'anth-kya-stubs',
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
const cacheDir = path.join(root, 'node_modules', '.cache', 'anth-kya-ny27-test');
fs.mkdirSync(cacheDir, { recursive: true });
const bundleFile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
await esbuild.build({
  stdin: {
    contents: `
      export { computeDisplayPricing } from './src/lib/pricing.js';
      export { toExperience } from './src/lib/catalog.js';
      export { default as ExperienceCard } from './src/modules/design_team/cards/ExperienceCard.jsx';
      export { TrekModal } from './src/components/FeaturedTreks.jsx';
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
const exp = B.toExperience(kya, {});
const inRouter = (el) => renderToStaticMarkup(React.createElement(MemoryRouter, null, el));

// ── 1. The data ───────────────────────────────────────────────────────────────
await test('1. Entry is not bookable, not open, unavailable and not featured', () => {
  assert.ok(kya, 'entry exists');
  assert.equal(kya.bookable, false);
  assert.equal(kya.isOpen, false);
  assert.equal(kya.availabilityStatus, 'unavailable');
  assert.equal(kya.featured, false);
  assert.match(kya.badge, /to be confirmed/i);
});

await test('2. Unverified details are "To be confirmed" (duration, difficulty, altitude, schedule, route, stay, meals, safety)', () => {
  assert.equal(kya.duration, 'To be confirmed');
  assert.equal(kya.difficulty, 'To be confirmed');
  assert.equal(kya.altitude, 'To be confirmed');
  assert.match(kya.distance, /14 km \(to be confirmed\)/);
  assert.match(kya.bestSeason, /dates to be confirmed/);
  const itin = JSON.stringify(kya.itinerary);
  assert.match(itin, /Reporting point, reporting time and departure time: to be confirmed/);
  assert.match(itin, /pickup point and vehicle to be confirmed/);
  assert.match(itin, /Return time and route: to be confirmed/);
  assert.match(itin, /homestay and meals to be confirmed/);
  assert.match(JSON.stringify(kya.inclusions), /Trek leader, permits and entry fees: to be confirmed/);
  assert.match(JSON.stringify(kya.safetyNotes), /to be confirmed before bookings open/);
});

await test('3. Only owner-supplied facts are stated; invented details and unverified stops are gone from everything visitors see', () => {
  for (const fact of [/14 km/, /Hidden waterfalls/, /1 stream and 1 waterfall/, /Western Ghats panoramic scenery/, /New Year party vibes/, /Campfire/, /Kudremukh package/]) {
    assert.match(publicText, fact);
  }
  for (const invented of [/Day 0/, /perennial/i, /Moderate/, /2 Days/, /1 Night/, /1,400/, /Overnight/, /lunchbox/i, /Bangalore/, /meadows/i, /ridgeline/i, /Trek Lead support/, /Option B/]) {
    assert.doesNotMatch(publicText, invented, String(invented));
  }
  assert.doesNotMatch(publicText, /Hanging Bridge|Samse|Belur/i);
  // The location is reused from the existing published Kyatanamakki trip, not invented.
  assert.equal(kya.region, regularKya.region);
});

await test('4. The three stops stay only on the internal checklist (for the owner to verify)', () => {
  const t = reviewPendingItems.join(' ');
  assert.match(t, /Hanging Bridge/);
  assert.match(t, /Samse Tea Estate/);
  assert.match(t, /Belur Temple/);
});

// ── 2. Public pipeline ───────────────────────────────────────────────────────
await test('5. Catalogue, search and offers: shown as closed, no price, no offer, booking not allowed', () => {
  assert.equal(exp.availabilityStatus, 'closed');
  assert.equal(exp.bookingAllowed, false);
  assert.equal(exp.isOpen, false);
  assert.equal(exp.bookable, false);
  assert.equal(exp.price, null, 'no price shown');
  assert.equal(exp.offerPrice, null, 'not listed on the Offers page or the "On offer" filter');
  assert.equal(exp.featured, false);
  assert.equal(exp.durationDays, null);
  assert.equal(exp.difficulty, null, 'not placed in a difficulty filter');
  const p = B.computeDisplayPricing({ priceInr: kya.price, offerPriceInr: kya.offerPrice, trekRow: kya });
  assert.equal(p.bookingAllowed, false);
  assert.equal(p.showPrice, false);
});

await test('6. Listing card: "Bookings Closed", no price, no booking link', () => {
  const html = inRouter(React.createElement(B.ExperienceCard, { exp }));
  assert.match(html, /Bookings Closed/);
  assert.doesNotMatch(html, /3,499|5,999/);
  assert.doesNotMatch(html, /Hanging Bridge|Samse|Belur/i);
});

await test('7. Trip page (TrekModal): no Book button, no price, no unverified stop names, a neutral "being confirmed" note', () => {
  const html = inRouter(React.createElement(B.TrekModal, {
    trek: { ...exp.raw, price: exp.price, offerPrice: exp.offerPrice, pricing: exp.pricing },
    onClose: () => {}
  }));
  assert.match(html, /Bookings Closed/);
  assert.doesNotMatch(html, />\s*Book Now\s*</);
  assert.doesNotMatch(html, /3,499|5,999/);
  assert.match(html, /Details being confirmed/);
  assert.match(html, /To be confirmed/);
  // F4 (owner decision 2026-12-16): no Explore Nearby block on this page, so nothing on it names an unverified stop.
  assert.doesNotMatch(html, /Explore Nearby/);
  assert.doesNotMatch(html, /Hanging Bridge|Samse|Belur/i);
});

await test('7b. F4: Explore Nearby is switched off by a trip-specific flag; the shared default in explorePlaces.js is unchanged', async () => {
  assert.equal(kya.hideExploreNearby, true);
  const { getNearbyPlaces, EXPLORE_PLACES, TREK_NEARBY_MAP } = await import('../src/lib/explorePlaces.js');
  assert.equal(TREK_NEARBY_MAP[KYA_ID], undefined);
  assert.equal(getNearbyPlaces(KYA_ID).length, EXPLORE_PLACES.length, 'shared behaviour untouched');
});

await test('8. Sitemap: the New Year Kyatanamakki page is not listed', async () => {
  const { collectSitemapEntries } = await import('./sitemap.mjs');
  const offline = await collectSitemapEntries({});
  assert.ok(offline.entries.length > 0);
  assert.equal(offline.entries.some((e) => e.loc.includes(KYA_ID)), false);
});

await test('9. Booking entry points that read this catalogue are gated on bookingAllowed / server status', () => {
  const featured = read('src/components/FeaturedTreks.jsx');
  assert.match(featured, /const bookingOpen = p\.bookingAllowed !== false && trek\.isOpen !== false;/);
  const trending = read('src/modules/design_team/home/TrendingSeasonalTreks.jsx');
  assert.match(trending, /const canBook = pv\.bookingAllowed && !isClosed && !isComingSoon;/);
  assert.match(trending, /if \(!canBook\) return;/);
  const cms = read('src/modules/design_team/pages/PublicCmsPages.jsx');
  assert.match(cms, /\{pricing\.bookingAllowed \? \(/);
  const ny = read('src/modules/design_team/home/NewYear2027CampaignSection.jsx');
  assert.match(ny, /if \(!live\.available \|\| !serverCampaign \|\| serverTreks\.length === 0\) return null;/);
  // The trip page no longer lists the internal checklist to visitors.
  assert.doesNotMatch(featured, /reviewPendingItems\.map/);
});

await test('10. New Year fallback config: no Kyatanamakki duration, location, difficulty or highlights', () => {
  const cfg = NEW_YEAR_2027_CAMPAIGN.treks.find((t) => t.id === KYA_ID);
  for (const k of ['duration', 'location', 'difficulty', 'highlights']) {
    assert.equal(Object.prototype.hasOwnProperty.call(cfg, k), false, k);
  }
  assert.doesNotMatch(JSON.stringify(cfg), /Hanging Bridge|Samse|Belur|2 Days|Moderate|Kalasa/i);
});

await test('11. Not changed: regular Kyatanamakki, Kudremukh approved itinerary, Kudremukh New Year entry, Gokarna', () => {
  assert.equal(regularKya.distance, '5 km');
  assert.equal(regularKya.duration, '1 Day');
  assert.equal(regularKya.difficulty, 'Easy');
  const kud = SEASONAL_EXPERIENCES.find((s) => s.id === 'kudremukh-new-year-2027');
  assert.deepEqual(kud.itinerary, TREKS.find((t) => t.id === 'kudremukh').itinerary);
  // F5 (owner decision 2026-12-16): unavailable until the server publishes it; prices preserved.
  assert.equal(kud.bookable, false);
  assert.equal(kud.price, 6499);
  assert.equal(kud.offerPrice, 3549);
  const kudCfg = NEW_YEAR_2027_CAMPAIGN.treks.find((t) => t.id === 'kudremukh-new-year-2027');
  assert.ok(Array.isArray(kudCfg.highlights) && kudCfg.highlights.length === 3);
  const gok = SEASONAL_EXPERIENCES.find((s) => s.id === 'gokarna-beachside-new-year-2027');
  assert.ok(gok && gok.bookable !== false);
});

try { fs.rmSync(bundleFile, { force: true }); } catch { /* ignore */ }
console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed) process.exit(1);
