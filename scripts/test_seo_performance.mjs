// Page-weight rules found in SEO_10: node scripts/test_seo_performance.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_SIZES, capPhoneSizes, localVariants, optimizedSrc, wikimediaSrcSet } from '../src/lib/media.js';
import { toDriveImageURL } from '../src/lib/drive.js';
import { prerenderSitemapRoutes } from './prerender.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`ok   ${name}`);
}

await test('every photo with web copies has both files on disk, and the small one is under 235 KB', () => {
  const keys = [...read('src/lib/media.js').matchAll(/^ {2}'(\/[^']+)': '[a-z0-9-]+',?$/gm)].map((m) => m[1]);
  assert.ok(keys.length > 60, `found ${keys.length} photos`);
  for (const k of keys) {
    const v = localVariants(k);
    for (const u of v.srcSet.split(', ')) {
      const [url, width] = u.split(' ');
      assert.ok(fs.existsSync(path.join(ROOT, 'public', url)), `${k}: ${url} is missing`);
      assert.ok(url.endsWith(`-${parseInt(width, 10)}.webp`), `${url} does not match ${width}`);
    }
    const small = fs.statSync(path.join(ROOT, 'public', v.src)).size;
    assert.ok(small < 235 * 1024, `${v.src} is ${small >> 10} KB`);
  }
});

await test('web copies resolve to themselves, so a 1280 px copy is never asked for at 1600 px', () => {
  assert.equal(optimizedSrc('/images/treks/gokarna.jpg', 1600), '/images/web/trek-gokarna-1280.webp');
  assert.equal(optimizedSrc('/images/web/trek-gokarna-1280.webp', 800), '/images/web/trek-gokarna-800.webp');
  assert.equal(optimizedSrc('/images/web/ridge-peak-800.webp', 1600), '/images/web/ridge-peak-1600.webp');
});

await test('phones ask for the 800 px file for full-width cards; small thumbnails are left alone', () => {
  assert.match(capPhoneSizes('(max-width: 767px) 86vw, 400px'), /^\(max-width: 640px\) 260px, /);
  assert.match(capPhoneSizes('(max-width: 640px) 100vw, 33vw'), /^\(max-width: 640px\) 260px, /);
  assert.equal(capPhoneSizes('(max-width: 640px) 48vw, 300px'), '(max-width: 640px) 48vw, 300px');
  assert.equal(capPhoneSizes('120px'), '120px');
  for (const f of ['src/components/DriveImage.jsx', 'src/modules/destination_discovery/components/ExplorerPhoto.jsx']) {
    assert.match(read(f), /capPhoneSizes\(sizes\)/, f);
  }
});

await test('Google Drive photos are requested as JPEG', () => {
  assert.match(toDriveImageURL('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view', 800), /&sz=w800-rj$/);
});

await test('state-guide photos offer only widths Wikimedia serves', () => {
  const set = wikimediaSrcSet('https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6a/A.jpg/1280px-A.jpg');
  assert.deepEqual(set.split(', ').map((s) => s.split(' ')[1]), ['500w', '960w', '1280w']);
  assert.equal(wikimediaSrcSet('https://example.com/1280px-A.jpg'), undefined);
});

await test('photos below the first screen are not loaded early', () => {
  assert.doesNotMatch(read('src/modules/design_team/home/DestinationExplorerCards.jsx'), /loading="eager"/);
  assert.doesNotMatch(read('src/components/NearbyExplore.jsx'), /loading="eager"/);
});

await test('the campaign popup waits for the page to finish loading and still opens', () => {
  const popup = read('src/components/CampaignPopup.jsx');
  assert.match(popup, /document\.readyState === 'complete'\) schedule\(\);\s*else window\.addEventListener\('load', schedule/);
  assert.match(popup, /removeEventListener\('load', schedule\)/);
  assert.match(popup, /setOpen\(true\)/);
});

await test('the announcement bar measures itself per banner, not per render', () => {
  assert.match(read('src/components/AnnouncementBanner.jsx'), /\}, \[bannerId\]\);/);
});

await test('the homepage preloads no picture; other pages preload their own', () => {
  assert.doesNotMatch(read('index.html'), /rel="preload" as="image"/);
  if (!process.env.SEO_CHECK_DIST) return;
  assert.doesNotMatch(read('dist/index.html'), /rel="preload" as="image"/);
  const trek = read('dist/experiences/kudremukh.html');
  assert.ok(trek.includes(`imagesizes="${HERO_SIZES}"`));
  assert.ok(trek.indexOf('rel="preload" as="image"') < trek.indexOf('fonts.googleapis.com/css2'), 'picture preload comes before fonts and scripts');
  assert.match(read('dist/tamil-nadu/destinations/shore-temple-mahabalipuram.html'), /rel="preload" as="image"[^>]*960px-/);
});

await test('page generation refuses to run twice over one build (it would add a homepage canonical to every page)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seo-prerender-'));
  try {
    fs.writeFileSync(path.join(dir, 'index.html'), read('index.html'));
    await prerenderSitemapRoutes({ outDir: dir });
    await assert.rejects(prerenderSitemapRoutes({ outDir: dir }), /already prerendered/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

console.log(`\n${passed} passed`);
