/**
 * Verification tests for:
 *   1. Owner-confirmed official business contact number (+91 91878 76375)
 *      across active source code, index.html, and Edge Functions.
 *   2. Hard Skandagiri Coming Soon lockdown (immune to stale DB rows,
 *      cached prices, direct BookingModal dispatch, and submitCustomerEnquiry).
 *   3. SEO-P1 + SEO-P2 metadata outputs (zero truncated trek descriptions,
 *      Skandagiri Coming Soon meta, abbreviation-safe state descriptions).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { TREK_PRICES, isLockedComingSoonTrek } from '../src/lib/pricingRules.js';
import { trekMeta, stateDestinationSeo, stateItinerarySeo } from '../src/config/seoMeta.js';
import { TREKS } from '../src/data/trekCatalog.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${err?.stack || err}`);
  }
}

test('1. Zero outdated business phone (9902704361 / 99027 04361) in active src/, index.html, or Edge Functions', () => {
  const dirs = ['src', 'supabase/functions'];
  const hits = [];
  function walk(dir) {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.posix.join(dir, e.name);
      if (e.isDirectory()) walk(rel);
      else if (/\.(js|jsx|ts|tsx)$/.test(e.name)) {
        if (/9902704361|99027 04361/.test(read(rel))) hits.push(rel);
      }
    }
  }
  for (const d of dirs) walk(d);
  if (/9902704361|99027 04361/.test(read('index.html'))) hits.push('index.html');
  assert.deepEqual(hits, [], `Outdated business phone found in: ${hits.join(', ')}`);
  assert.match(read('index.html'), /\+91-9187876375/);
  assert.match(read('src/lib/cms.js'), /support_phone: '\+91 91878 76375'/);
  assert.match(read('src/lib/cms.js'), /whatsapp_phone: '\+919187876375'/);
  assert.match(read('src/config/complianceConfig.js'), /tel:\+919187876375/);
  assert.match(read('src/config/complianceConfig.js'), /https:\/\/wa\.me\/919187876375/);
});

test('2. Skandagiri Coming Soon lock enforced across pricingRules, treks, unifiedCatalog, BookingModal, bookingService, TrekItineraryPage', () => {
  assert.equal(isLockedComingSoonTrek('skandagiri'), true);
  assert.equal(isLockedComingSoonTrek('skandagiri-trek-bangalore'), true);
  assert.equal(isLockedComingSoonTrek('kudremukh'), false);
  assert.equal(TREK_PRICES.skandagiri, undefined, 'legacy 1899 fallback price must be removed');

  const treksSrc = read('src/lib/treks.js');
  assert.match(treksSrc, /isLockedComingSoonTrek/);
  assert.match(treksSrc, /availabilityStatus: lockedComingSoon \? 'coming_soon'/);
  assert.match(treksSrc, /bookable: lockedComingSoon \? false/);
  assert.match(treksSrc, /price: lockedComingSoon \? null/);

  const ucSrc = read('src/lib/unifiedCatalog.js');
  assert.match(ucSrc, /isLockedComingSoonTrek/);
  assert.match(ucSrc, /availabilityStatus: 'coming_soon'/);

  assert.match(read('src/components/BookingModal.jsx'), /isLockedComingSoonTrek/);
  assert.match(read('src/lib/bookingService.js'), /isLockedComingSoonTrek/);
  assert.match(read('src/modules/design_team/pages/TrekItineraryPage.jsx'), /skandagiri-coming-soon-notice/);
});

test('3. SEO-P1 & SEO-P2 produce complete Coming Soon metadata for Skandagiri and abbreviation-safe state descriptions', () => {
  const sk = TREKS.find((t) => t.id === 'skandagiri');
  const meta = trekMeta(sk);
  assert.match(meta.title, /Coming Soon/);
  assert.doesNotMatch(meta.title, /Price/);
  assert.doesNotMatch(meta.description, /…$/);
  assert.doesNotMatch(meta.description, /1,899|1899|Year-round/i);

  const fortSt = stateDestinationSeo(
    { name: 'Fort St. George', district: 'Chennai', primary_category: 'heritage_forts', best_season: 'November to February', nearest_airport: 'Chennai', short_summary: 'Historic British East India Company bastion built in 1644 at St. George precinct with museum galleries and assembly halls spanning centuries of coastal history.' },
    'Tamil Nadu'
  );
  assert.ok(!fortSt.description.endsWith('St.'), 'must not stop at St. abbreviation');
  assert.ok(fortSt.description.length <= 158);
  assert.ok(!fortSt.description.endsWith('…'));

  const itn = stateItinerarySeo(
    { title: 'Chennai, Mamallapuram & Kanchipuram Heritage Loop', duration_days: 3, difficulty: 'Easy', best_season: 'November to February (cooler mornings)', overview: 'Very long overview string repeated multiple times to ensure the builder chooses the structured complete fallback instead of cutting mid-sentence at character 158.' },
    'Tamil Nadu'
  );
  assert.ok(itn.description.length <= 158);
  assert.ok(!itn.description.endsWith('…'));
});

async function testAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${err?.stack || err}`);
  }
}

await testAsync('4. Admin workflow guards prevent reopening Skandagiri via TripStatus, PriceEditor, ItineraryEditor, or shared save helpers', async () => {
  const outFile = path.join(os.tmpdir(), `anth-lifecycle-${Date.now()}.mjs`);
  try {
    await esbuild.build({
      stdin: {
        contents: `export { validateLifecycleChange } from './src/lib/tripLifecycle.js';`,
        resolveDir: ROOT,
        sourcefile: 'entry.js'
      },
      bundle: true,
      format: 'esm',
      platform: 'browser',
      outfile: outFile,
      define: {
        'import.meta.env': JSON.stringify({
          VITE_SUPABASE_URL: '',
          VITE_SUPABASE_ANON_KEY: '',
          VITE_PLATFORM_PROVIDER: 'supabase',
          MODE: 'test',
          DEV: false,
          PROD: true
        })
      },
      logLevel: 'silent'
    });
    const { validateLifecycleChange } = await import(pathToFileURL(outFile).href);
    const errOpen = validateLifecycleChange({ trekId: 'skandagiri', state: 'booking_open', reason: 'test', price: 1899 });
    assert.match(String(errOpen || ''), /owner-locked to Coming Soon/i);
    const errPub = validateLifecycleChange({ slug: 'skandagiri-trek-bangalore', state: 'published', reason: 'test', price: 1899 });
    assert.match(String(errPub || ''), /owner-locked to Coming Soon/i);
    assert.equal(validateLifecycleChange({ trekId: 'skandagiri', state: 'coming_soon', reason: 'ok', price: null }), null);
    assert.equal(validateLifecycleChange({ trekId: 'kudremukh', state: 'booking_open', reason: 'ok', price: 4499 }), null);
  } finally {
    fs.rmSync(outFile, { force: true });
  }

  assert.match(read('src/admin/modules/TripStatusView.jsx'), /trekId:\s*editing\.trip\.id/);
  assert.match(read('src/admin/editors/PriceEditor.jsx'), /isLockedComingSoonTrek/);
  assert.match(read('src/admin/editors/ItineraryEditor.jsx'), /isLockedComingSoonTrek/);
  assert.match(read('src/admin/editors/useAdminCatalogue.js'), /isLockedComingSoonTrek/);
});

console.log(`\nCONTACT & SKANDAGIRI LOCK: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
