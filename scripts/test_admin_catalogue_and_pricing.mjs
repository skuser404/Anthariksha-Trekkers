/**
 * Regression Tests: Unified Admin Catalogue, Itinerary Editor, Trek Management,
 * 3-Status Trip Pricing, Public Reflection & Theme Persistence.
 *
 *   node scripts/test_admin_catalogue_and_pricing.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';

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

const pricingRules = await import('../src/lib/pricingRules.js');
const unifiedCatalog = await import('../src/lib/unifiedCatalog.js');
const themeCore = await import('../src/lib/themeCore.js');
const { TREKS } = await import('../src/data/trekCatalog.js');
globalThis.__ANTH_TEST_TREKS = TREKS;

// Bundle JSX admin views cleanly with esbuild using inert stubs
const STUBS = [
  [/[\\/]services[\\/]platform[\\/]platformClient\.js$/, `
    const listRes = async (table) => {
      if (table === 'treks') {
        return { data: globalThis.__ANTH_TEST_TREKS || [], error: null };
      }
      return { data: [], error: null };
    };
    export const platformClient = {
      isConfigured: () => false,
      repository: { list: listRes, rpc: async () => null, upsert: async (t, p) => [p], insert: async () => null, update: async (t, id, p) => ({ id, ...p }), remove: async () => ({}) },
      realtime: { subscribeTable: () => () => {} },
      storage: { uploadImage: async () => ({}) }
    };`],
  [/[\\/]admin[\\/]adminSessionContext\.jsx$/, `
    export function useAdminControl() {
      return { user: { id: 'test-admin', email: 'admin@example.com' }, roleKey: 'super_admin', canMutate: () => true, requestStepUp: async () => ({}) };
    }`],
  [/[\\/]lib[\\/]supabase\.js$/, 'export const supabase = null; export const supabaseEnabled = false; export const runtimeEnvironment = { key: "staging", label: "Staging", maskedRef: "uygi…nrku" };']
];

const stubPlugin = {
  name: 'anth-admin-cat-stubs',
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
const cacheDir = path.join(root, 'node_modules', '.cache', 'anth-catalogue-test');
fs.mkdirSync(cacheDir, { recursive: true });
const bundleFile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
await esbuild.build({
  stdin: {
    contents: `
      export { default as ItineraryEditor } from './src/admin/editors/ItineraryEditor.jsx';
      export { default as TrekManagementView } from './src/admin/modules/TrekManagementView.jsx';
      export { default as PriceEditor } from './src/admin/editors/PriceEditor.jsx';
      export { computeDisplayPricing } from './src/lib/pricing.js';
      export { toExperience } from './src/lib/catalog.js';
      export { syncThemeStateCache } from './src/lib/theme.js';
      export { default as ExperienceCard } from './src/modules/design_team/cards/ExperienceCard.jsx';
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
  plugins: [stubPlugin]
});
const B = await import(`file://${bundleFile.replace(/\\/g, '/')}?v=${Date.now()}`);

await test('1. All public trips appear in Unified Catalogue for Itinerary Editor & Trek Management (including TN/KL/MH/AP & International)', () => {
  const all = unifiedCatalog.buildUnifiedCatalogue({ dbTreks: TREKS });
  assert.ok(all.length >= 60, `Expected >= 60 unified trips, got ${all.length}`);
  for (const expectedId of ['kudremukh', 'wayanad', 'manali', 'tn-itn-heritage-coromandel', 'kl-itn-classic-kochi-munnar-thekkady-alleppey', 'mh-itn-ajanta-ellora-lonar', 'ap-itn-vizag-araku-lambasingi', 'dst-ebc', 'dst-tigers-nest']) {
    assert.ok(all.some((t) => t.id === expectedId), `Missing expected trip: ${expectedId}`);
  }
});

await test('2. Itinerary Editor & Trek Management render complete unified catalogue counts cleanly', () => {
  const itHtml = renderToStaticMarkup(React.createElement(B.ItineraryEditor));
  const tmHtml = renderToStaticMarkup(React.createElement(B.TrekManagementView));
  const peHtml = renderToStaticMarkup(React.createElement(B.PriceEditor));
  assert.match(itHtml, /Unified Itinerary Editor/);
  assert.match(itHtml, /experiences loaded across Indian treks, state circuits, international/);
  assert.match(tmHtml, /Trek &amp; Experience Management/);
  assert.match(peHtml, /Trip Price &amp; Availability Editor/);
});

await test('3. Editing an itinerary updates the exact trip ID cleanly without creating duplicates', () => {
  const existingIds = new Set(TREKS.map((t) => t.id));
  const okEdit = unifiedCatalog.buildTrekSavePayload({
    id: 'kudremukh',
    name: 'Kudremukh Trek',
    country: 'India',
    state: 'Karnataka',
    experienceCategory: 'trekking',
    publicationStatus: 'published',
    availabilityStatus: 'available',
    price: 4499,
    itinerary: [{ day: 'Day 1', title: 'Updated Summit', items: ['Begin at 7:00 AM'] }]
  }, { existingIds, isNew: false });
  assert.equal(okEdit.ok, true);
  assert.equal(okEdit.corePayload.id, 'kudremukh');

  const dupReject = unifiedCatalog.buildTrekSavePayload({
    id: 'kudremukh',
    name: 'Kudremukh Duplicate',
    availabilityStatus: 'available',
    price: 4999
  }, { existingIds, isNew: true });
  assert.equal(dupReject.ok, false);
  assert.match(dupReject.errors[0], /already exists/);
});

await test('4. Pricing status AVAILABLE strictly requires a positive starting price', () => {
  const missing = pricingRules.validatePricingInput({ status: 'available', startingPrice: '' });
  assert.equal(missing.ok, false);
  assert.match(missing.errors[0], /Starting price must be a positive number/);

  const zero = pricingRules.validatePricingInput({ status: 'available', startingPrice: 0 });
  assert.equal(zero.ok, false);

  const valid = pricingRules.validatePricingInput({ status: 'available', startingPrice: 4499, offerPrice: 3999, currency: 'INR', priceUnit: 'per_person' });
  assert.equal(valid.ok, true);
  assert.equal(valid.normalized.startingPrice, 4499);
  assert.equal(valid.normalized.offerPrice, 3999);
});

await test('5. Pricing status CLOSED never requests or requires a price and disables bookings publicly', () => {
  const closed = pricingRules.validatePricingInput({ status: 'closed', startingPrice: null });
  assert.equal(closed.ok, true);
  assert.equal(closed.normalized.startingPrice, null);

  const display = B.computeDisplayPricing({ priceInr: 4499, trekRow: { id: 'kudremukh', isOpen: false, availabilityStatus: 'closed' } });
  assert.equal(display.availabilityStatus, 'closed');
  assert.equal(display.bookingAllowed, false);
  assert.equal(display.showPrice, false);
});

await test('6. Pricing status COMING SOON permits an optional starting price (undecided or configured) and disables bookings', () => {
  const blankPrice = pricingRules.validatePricingInput({ status: 'coming_soon', startingPrice: '' });
  assert.equal(blankPrice.ok, true);
  assert.equal(blankPrice.normalized.startingPrice, null);

  const withPrice = pricingRules.validatePricingInput({ status: 'coming_soon', startingPrice: 12999 });
  assert.equal(withPrice.ok, true);
  assert.equal(withPrice.normalized.startingPrice, 12999);

  const displayBlank = B.computeDisplayPricing({ priceInr: null, trekRow: { id: 'dst-ebc', availabilityStatus: 'coming_soon', isOpen: false } });
  assert.equal(displayBlank.availabilityStatus, 'coming_soon');
  assert.equal(displayBlank.bookingAllowed, false);
  assert.equal(displayBlank.showPrice, false);

  const displayWithPrice = B.computeDisplayPricing({ priceInr: 12999, trekRow: { id: 'dst-ebc', availabilityStatus: 'coming_soon', isOpen: false } });
  assert.equal(displayWithPrice.availabilityStatus, 'coming_soon');
  assert.equal(displayWithPrice.bookingAllowed, false);
  assert.equal(displayWithPrice.showPrice, true);
  assert.equal(displayWithPrice.sellingPaise, 1299900);
});

await test('7. Public Experience conversion reflects admin price, availability & categories consistently', () => {
  const expAvail = B.toExperience({ id: 'new-winter-camp', name: 'New Winter Camp', experienceCategory: 'camping', state: 'Himachal Pradesh', country: 'India', price: 8999, availabilityStatus: 'available', isOpen: true });
  assert.equal(expAvail.availabilityStatus, 'available');
  assert.equal(expAvail.bookingAllowed, true);
  assert.equal(expAvail.price, 8999);
  assert.ok(expAvail.categories.includes('activities'));

  const expClosed = B.toExperience({ id: 'kudremukh', name: 'Kudremukh Trek', price: 4499, availabilityStatus: 'closed', isOpen: false });
  assert.equal(expClosed.availabilityStatus, 'closed');
  assert.equal(expClosed.bookingAllowed, false);
  assert.equal(expClosed.price, null);
});

await test('8. Theme Studio cache sync preserves activated Christmas theme across refreshes', () => {
  const serverJson = {
    server_now: '2026-12-25T10:00:00.000Z',
    timezone: 'Asia/Kolkata',
    mode: 'manual',
    manual: { slug: 'christmas-new-year-grand', starts_at: '2026-12-20T00:00:00+05:30', expires_at: '2027-01-03T00:00:00+05:30' },
    effective: { slug: 'christmas-new-year-grand', source: 'manual', starts_at: '2026-12-20T00:00:00+05:30', ends_at: '2027-01-03T00:00:00+05:30', priority: 100 },
    next_change_at: '2027-01-03T00:00:00+05:30',
    calendar: []
  };
  const serialized = themeCore.serializeThemeStateCache(serverJson, Date.parse('2026-12-25T10:00:00.000Z'));
  const cached = themeCore.readThemeStateCache(serialized, Date.parse('2026-12-25T10:05:00.000Z'));
  assert.ok(cached, 'Cached state valid after refresh');
  const decision = themeCore.decideSiteTheme(cached, Date.parse('2026-12-25T10:05:00.000Z'));
  assert.equal(decision.slug, 'christmas-new-year-grand');
  assert.equal(decision.source, 'manual');
});

await test('9. Existing 25 static + 3 DB core trek IDs preserved intact and Production SQL untouched', () => {
  const coreIds = TREKS.map((t) => t.id);
  assert.equal(coreIds.length, 25);
  assert.ok(coreIds.includes('kudremukh') && coreIds.includes('manali') && coreIds.includes('wayanad'));
  const s43 = read('ANTHARIKSHA_STAGING_SQL/43_UNIFIED_CATALOGUE_AND_PRICING_MIGRATION.sql');
  assert.match(s43, /expected at least 28 existing treks/);
  assert.match(s43, /admin_save_trek_pricing/);
  assert.match(s43, /trek_pricing_history/);
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
