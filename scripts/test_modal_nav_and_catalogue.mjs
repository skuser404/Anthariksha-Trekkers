/**
 * Regression suite:
 *   1. URL-driven TrekModal close & React Router history helpers (`src/app/experienceNav.js`)
 *   2. Image preservation & Staging >200-row query ordering in `src/lib/treks.js`
 *   3. Destination-accurate Nearby Explore (`src/lib/trekNearbyPlaces.js` & `NearbyExplore.jsx`)
 *   4. `PackagesPage` visibility (Kudremukh, Kyatanamakki, Gokarna all rendered without .slice(0, 8) truncation)
 *   5. `TrekModal` SSR checks: empty Stat labels hidden on Gokarna NY27, Explore Nearby clean per region
 *
 * Run: node scripts/test_modal_nav_and_catalogue.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}\n  ${err?.stack || err}`);
  }
}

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
  name: 'anth-modal-catalogue-stubs',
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
const cacheDir = path.join(root, 'node_modules', '.cache', 'anth-modal-catalogue-test');
fs.mkdirSync(cacheDir, { recursive: true });
const bundleFile = path.join(cacheDir, `bundle-${process.pid}.mjs`);
await esbuild.build({
  stdin: {
    contents: `
      export * from './src/app/experienceNav.js';
      export { trekOverrideFromRow, mergeTrekWithOverride } from './src/lib/treks.js';
      export { toExperience } from './src/lib/catalog.js';
      export { CatalogProvider } from './src/lib/catalog.js';
      export { CmsProvider } from './src/lib/cms.js';
      export { ThemeProvider } from './src/lib/theme.js';
      export { PackagesPage } from './src/modules/design_team/pages/PublicCmsPages.jsx';
      export { TrekModal } from './src/components/FeaturedTreks.jsx';
      export { getTrekNearbyPlaces } from './src/lib/trekNearbyPlaces.js';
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

const { TREKS } = await import('../src/data/trekCatalog.js');
const { SEASONAL_EXPERIENCES } = await import('../src/data/seasonalCampaignCatalog.js');
const origError = console.error;
const wrapRender = (el, initialEntries = ['/']) => {
  console.error = () => {};
  try {
    return renderToStaticMarkup(
      React.createElement(MemoryRouter, { initialEntries }, el)
    );
  } finally {
    console.error = origError;
  }
};

await test('1. Modal navigation helpers close in-app overlays back to backgroundLocation without homepage jump', () => {
  const pkgLoc = { pathname: '/packages', search: '', hash: '', state: { backgroundLocation: { pathname: '/should-strip' } } };
  const s = B.experienceModalLinkState(pkgLoc);
  assert.deepEqual(s, { backgroundLocation: { pathname: '/should-strip', search: '', hash: '' } });

  const expLoc = { pathname: '/experiences', search: '?filter=weekend', hash: '' };
  const linkState = B.experienceModalLinkState(expLoc);
  assert.equal(B.isBackgroundModalActive({ pathname: '/experiences/kudremukh', state: linkState }), true);
  assert.equal(B.isSameBaseLocation(linkState.backgroundLocation, expLoc), true);

  assert.deepEqual(
    B.resolveCloseExperienceTarget({ backgroundLocation: linkState.backgroundLocation, historyIdx: 2, search: '' }),
    { mode: 'back' }
  );
  // Direct URL visit even when historyIdx > 0 from unrelated homepage visit: closes to /experiences, not -1 or /!
  assert.deepEqual(
    B.resolveCloseExperienceTarget({ backgroundLocation: null, historyIdx: 3, search: '' }),
    { mode: 'to', to: '/experiences', replace: false }
  );
});

await test('2. AppRouter routes /experiences/:slug to standalone TrekItineraryPage & matches SEO wiring regex', () => {
  const routerSrc = read('src/app/AppRouter.jsx');
  assert.match(routerSrc, /<ScrollManager \/>\s*<SeoManager \/>\s*<Routes>/);
  assert.match(routerSrc, /path="experiences\/:slug"\s+element=\{<TrekItineraryPage\s*\/>\}/);
  assert.doesNotMatch(routerSrc, /isBackgroundModalActive/);
  assert.doesNotMatch(routerSrc, /ExperienceModalOverlay/);
});

await test('3. FeaturedTreks TrekModal guards exit double-close & AllTreksModal uses explicit button types', () => {
  const ft = read('src/components/FeaturedTreks.jsx');
  assert.match(ft, /useIsPresent/);
  assert.match(ft, /closedOnceRef/);
  assert.match(ft, /pointer-events-auto absolute top-4 right-4/);
  assert.match(ft, /<button\s+type="button"\s+onClick=\{\(\) => setShowAll\(true\)\}/);
});

await test('4. treks.js preserves curated images when DB row.image is null and orders full up-to-1000 catalog', () => {
  const gokBase = TREKS.find((t) => t.id === 'gokarna');
  const kyaBase = TREKS.find((t) => t.id === 'kyatanamakki');
  const gokMerged = B.mergeTrekWithOverride(gokBase, B.trekOverrideFromRow({ id: 'gokarna', image: null, price: 4899, publication_status: 'published', is_active: true, is_open: true, bookable: true }));
  const kyaMerged = B.mergeTrekWithOverride(kyaBase, B.trekOverrideFromRow({ id: 'kyatanamakki', image: null, price: 3299, publication_status: 'published', is_active: true, is_open: true, bookable: true }));
  assert.equal(gokMerged.image, '/images/treks/gokarna.jpg');
  assert.equal(kyaMerged.image, '/images/web/hanging-bridge-in-kalasa-1-1600.webp');

  const dudh = B.trekOverrideFromRow({ id: 'dudhsagar', image: null, name: 'Dudhsagar Falls Trek' });
  const meg = B.trekOverrideFromRow({ id: 'meghalaya', image: null, name: 'Meghalaya Adventure Expedition' });
  assert.equal(dudh.image, '/images/treks/dudhsagar.jpg');
  assert.equal(meg.image, '/images/destinations/meghalaya.jpg');

  const treksSrc = read('src/lib/treks.js');
  assert.match(treksSrc, /orderBy:\s*'display_order'/);
  assert.match(treksSrc, /limit:\s*1000/);
  assert.match(treksSrc, /mergeTrekWithOverride\(s,\s*dbExtra\)/);
});

await test('5. Gokarna Nearby Explore shows verified coastal stops only (never Kalasa / Horanadu / Samse)', () => {
  const gokPlaces = B.getTrekNearbyPlaces('gokarna');
  assert.ok(gokPlaces.length >= 2);
  assert.doesNotMatch(JSON.stringify(gokPlaces), /Horanadu|Kalasa|Kalaseshwara|Samse|Somavathi/i);

  const gokNyPlaces = B.getTrekNearbyPlaces('gokarna-beachside-new-year-2027');
  assert.ok(gokNyPlaces.length >= 2);
  assert.doesNotMatch(JSON.stringify(gokNyPlaces), /Horanadu|Kalasa|Kalaseshwara|Samse|Somavathi/i);

  assert.deepEqual(B.getTrekNearbyPlaces('manali', { id: 'manali', region: 'Kullu–Manali · Himachal Pradesh' }), []);
  assert.ok(B.getTrekNearbyPlaces('kudremukh').some((p) => /Somavathi/i.test(p.name)));
  assert.deepEqual(B.getTrekNearbyPlaces('kyatanamakki-new-year-2027', { id: 'kyatanamakki-new-year-2027', hideExploreNearby: true }), []);

  const gokExp = B.toExperience(TREKS.find((t) => t.id === 'gokarna'), {});
  const gokHtml = wrapRender(React.createElement(B.TrekModal, { trek: gokExp.raw, onClose: () => {} }));
  assert.match(gokHtml, /Gokarna Coastal|Mahabaleshwara Temple/i);
  assert.doesNotMatch(gokHtml, /Horanadu Annapoorneshwari|Kalaseshwara|Samse Tea Estate|Somavathi Falls/i);
});

await test('6. Gokarna NY27 & DB-sparse treks preserve non-null stats and omit empty Stat labels cleanly', () => {
  const gokNyRaw = SEASONAL_EXPERIENCES.find((s) => s.id === 'gokarna-beachside-new-year-2027');
  const gokDbNullMerge = B.mergeTrekWithOverride(
    gokNyRaw,
    B.trekOverrideFromRow({
      id: 'gokarna-beachside-new-year-2027',
      price: 7000,
      altitude: null,
      distance: null,
      best_season: null,
      from_bangalore: null,
      publication_status: 'published',
      is_active: true,
      is_open: true,
      bookable: true
    })
  );
  const html = wrapRender(React.createElement(B.TrekModal, { trek: gokDbNullMerge, onClose: () => {} }));
  assert.match(html, />Duration</);
  assert.match(html, /Sea Level/);
  assert.match(html, /30 Dec/);
  assert.doesNotMatch(html, />Trail</);

  const sparse = B.toExperience({ id: 'merthi-gudda', name: 'Merthi Gudda Trek', region: 'Kalasa · Karnataka' }, {});
  const sparseHtml = wrapRender(React.createElement(B.TrekModal, { trek: sparse.raw, onClose: () => {} }));
  assert.doesNotMatch(sparseHtml, />Altitude</);
  assert.doesNotMatch(sparseHtml, />Trail</);
  assert.doesNotMatch(sparseHtml, />Best Season</);
  assert.doesNotMatch(sparseHtml, />From BLR</);
});

await test('7. PackagesPage (/packages) displays Kudremukh, Kyatanamakki, and Gokarna without 8-card cutoff', () => {
  const html = wrapRender(
    React.createElement(
      B.ThemeProvider,
      null,
      React.createElement(
        B.CmsProvider,
        null,
        React.createElement(B.CatalogProvider, null, React.createElement(B.PackagesPage))
      )
    )
  );
  assert.match(html, /Kudremukh Trek/);
  assert.match(html, /Kyatanamakki Hill Trek/);
  assert.match(html, /Gokarna Beach Trek/);
  assert.match(html, /Gokarna Beachside New Year 2027/);
});

await test('8. AppRouter normalizes routeBoundaryKey & /experiences links open standalone full-page itineraries', () => {
  const routerSrc = read('src/app/AppRouter.jsx');
  assert.match(routerSrc, /const routeBoundaryKey = rawPath\.startsWith\('\/experiences\/'\)/);
  assert.match(routerSrc, /rawPath\.startsWith\('\/destinations\/'\)/);
  for (const rel of [
    'src/modules/design_team/pages/HomestaysPage.jsx',
    'src/modules/themes/ExperienceCampaignBand.jsx',
    'src/modules/design_team/home/NewYear2027CampaignSection.jsx',
    'src/modules/design_team/footer/MainFooter.jsx'
  ]) {
    const code = read(rel);
    assert.ok(!code.includes('experienceModalLinkState'), `${rel} navigates directly to full-page itinerary without modal state`);
  }
  const kud = TREKS.find((t) => t.id === 'kudremukh');
  const kya = TREKS.find((t) => t.id === 'kyatanamakki');
  const gok = TREKS.find((t) => t.id === 'gokarna');
  assert.notEqual(kud?.image, kya?.image);
  assert.notEqual(kud?.image, gok?.image);
  assert.notEqual(kya?.image, gok?.image);
  execFileSync('git', ['diff', '--quiet', 'HEAD', '--', 'src/lib/explorePlaces.js'], { cwd: root });
});

try { fs.rmSync(bundleFile, { force: true }); } catch { /* ignore */ }
console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed) process.exit(1);
