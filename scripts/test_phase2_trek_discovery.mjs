/**
 * Phase 2 Regression Tests:
 * 1. "What do you want to trek next?" Indian Discovery order (Kudremukh -> Kyatanamakki -> Gokarna Beach)
 * 2. Deduplicated Gokarna Beachside New Year 2027 campaign rendering (banner once, not repeated in #trending-treks)
 * 3. Safe TrekModal rendering for sparse / partial / missing DB fields (prevents "Something went wrong")
 * 4. Static + Supabase merge slug deduplication in treks.js
 *
 * Run: node scripts/test_phase2_trek_discovery.mjs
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
  [/[\\/]lib[\\/]supabase\.js$/, 'export const supabase = null; export const supabaseEnabled = false; export const runtimeEnvironment = { key: "test", label: "Test", maskedRef: "" };'],
  [/[\\/]lib[\\/]campaigns\.js$/, `
    export async function fetchLiveCampaigns() { return { campaigns: [], available: false }; }
    export function useLiveCampaigns() { return { campaigns: [], available: false, loading: false }; }
    export function useLiveCampaign() { return { campaign: null, trip: null, available: false, loading: false }; }
    export function paiseToRupees(p) { return p == null ? null : Math.round(Number(p) / 100); }`]
];

const stubPlugin = {
  name: 'anth-phase2-stubs',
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
const cacheDir = path.join(root, 'node_modules', '.cache', 'anth-phase2-test');
fs.mkdirSync(cacheDir, { recursive: true });
const bundleFile = path.join(cacheDir, `bundle-${process.pid}.mjs`);

await esbuild.build({
  stdin: {
    contents: `
      export { TREKS } from './src/data/trekCatalog.js';
      export { SEASONAL_EXPERIENCES } from './src/data/seasonalCampaignCatalog.js';
      export { toExperience } from './src/lib/catalog.js';
      export { mergeTrekWithOverride } from './src/lib/treks.js';
      export { default as DestinationExplorerCards } from './src/modules/design_team/home/DestinationExplorerCards.jsx';
      export { default as TrendingSeasonalTreks } from './src/modules/design_team/home/TrendingSeasonalTreks.jsx';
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
const experiences = [...B.TREKS, ...B.SEASONAL_EXPERIENCES].map((t) => B.toExperience(t, {}));
const inRouter = (el) => renderToStaticMarkup(React.createElement(MemoryRouter, null, el));

await test('1. Homepage places Gokarna in the upper band and ONLY Kudremukh + Kyatanamakki in the lower featured discovery strip', () => {
  const html = inRouter(React.createElement(B.DestinationExplorerCards));
  assert.ok(html.includes('What do you want to trek next?'));
  assert.ok(html.includes('Explore India'));
  assert.ok(html.includes('International Adventures'));

  const idxKud = html.indexOf('data-testid="india-discovery-card-kudremukh"');
  const idxKya = html.indexOf('data-testid="india-discovery-card-kyatanamakki"');
  assert.ok(idxKud > 0 && idxKya > idxKud, 'Lower strip order must be Kudremukh -> Kyatanamakki');
  assert.ok(!html.includes('data-testid="india-discovery-card-gokarna"'), 'Gokarna must NOT repeat in the lower discovery strip');
  assert.ok(!html.includes('gokarna-beachside-new-year-2027'), 'Duplicate Gokarna NY27 campaign must not appear in lower discovery strip');
  assert.ok(html.includes('Kudremukh Trek'));
  assert.ok(html.includes('Kyatanamakki Hill Trek'));
  assert.equal((html.match(/>Explore<\/a>/g) || []).length, 2, 'Lower discovery strip shows exactly 2 Explore buttons');

  const homeSrc = read('src/modules/design_team/pages/HomePage.jsx');
  assert.match(homeSrc, /'hero',\s*'gokarna_ny27',\s*'destination_explorer'/, 'gokarna_ny27 must sit above destination_explorer');
  assert.match(homeSrc, /excludeGokarna=\{gokarnaNyVisible\}/, 'WeekendGetaways must exclude duplicate Gokarna on homepage');
  assert.ok(B.TREKS.some((t) => t.id === 'gokarna'), 'Gokarna must remain intact in core trek catalog');
});

await test('2. TrendingSeasonalTreks excludes Gokarna NY27 when banner is rendered above on homepage', () => {
  const htmlDeduped = inRouter(
    React.createElement(B.TrendingSeasonalTreks, { experiences, excludeGokarnaCampaign: true })
  );
  assert.ok(!htmlDeduped.includes('trending-card-gokarna-beachside-new-year-2027'), 'Duplicate NY27 card suppressed when excludeGokarnaCampaign=true');
  assert.ok(htmlDeduped.includes('trending-card-kudremukh'));
  assert.ok(htmlDeduped.includes('Six Curated Trails') || htmlDeduped.includes('Seasonal Western Ghats Trails'));

  const homeSrc = read('src/modules/design_team/pages/HomePage.jsx');
  assert.match(homeSrc, /excludeGokarnaCampaign=\{gokarnaNyVisible\}/);
});

await test('3. TrekModal renders sparse/null fields (himalayan-basecamp, missing d.items, string story) without throwing', () => {
  const sparseTrek = {
    id: 'sparse-test',
    slug: 'sparse-test',
    name: 'Himalayan Sparse Expedition',
    region: 'Garhwal · Uttarakhand',
    image: '/images/treks/har-ki-dun.jpg',
    tag: 'High altitude trail',
    story: 'Single string story instead of array',
    highlights: null,
    itinerary: [{ day: 'Day 1', title: 'Arrival at Base' }],
    inclusions: null,
    exclusions: null,
    importantInfo: 'Carry ID',
    policies: { confirmation: null, cancellation: ['Standard policy'] },
    price: 19999
  };
  const html = inRouter(React.createElement(B.TrekModal, { trek: sparseTrek, onClose: () => {} }));
  assert.ok(html.includes('Himalayan Sparse Expedition'));
  assert.ok(html.includes('Arrival at Base'));
  assert.ok(html.includes('Verified trail highlights for this expedition are shared'));
});

await test('4. mergeTrekWithOverride normalizes highlights/itinerary/gallery arrays safely and treks.js dedupes by slug', () => {
  const merged = B.mergeTrekWithOverride({ id: 'x', name: 'X' }, { id: 'x', name: 'X' });
  assert.deepEqual(merged.highlights, []);
  assert.deepEqual(merged.itinerary, []);
  assert.match(read('src/lib/treks.js'), /seenKeys/);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
