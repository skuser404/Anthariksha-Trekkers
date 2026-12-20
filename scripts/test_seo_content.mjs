/**
 * Checks the text search engines receive for every sitemap page, without a build or network:
 * titles, descriptions, headings, internal links, structured data and the destination guides.
 * Run: node scripts/test_seo_content.mjs
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_ORIGIN, GUIDE_PLACE_IDS, INDEXABLE_STATIC_PATHS, routeSeo } from '../src/config/seoRoutes.js';
import { STATIC_PAGE_META, brandTitle, breadcrumbTrail, clampDescription, trekMeta } from '../src/config/seoMeta.js';
import { DESTINATION_GUIDES } from '../src/data/destinationGuides.js';
import { TREKS } from '../src/data/trekCatalog.js';
import { getPlaceSync } from '../src/lib/geography.js';
import { collectSitemapEntries } from './sitemap.mjs';
import { resolvePagePayload } from './prerender.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed += 1; console.log(`PASS: ${name}`); }
  catch (err) { failed += 1; console.error(`FAIL: ${name}\n  ${err.message}`); }
}

const { entries } = await collectSitemapEntries({});
const paths = entries.map((e) => e.loc.slice(SITE_ORIGIN.length) || '/');
const pages = paths.map((p) => ({ path: p, ...resolvePagePayload(p) }));
const text = (html) => html.replace(/<nav[\s\S]*?<\/nav>/, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('every sitemap page has HTML, one H1, a title and a description', () => {
  for (const p of pages) {
    assert.ok(p.body, `${p.path}: no content`);
    assert.equal((p.body.match(/<h1>/g) || []).length, 1, `${p.path}: one H1`);
    assert.ok(p.title.length >= 12, `${p.path}: title`);
    assert.ok(p.description.length >= 70 && p.description.length <= 160, `${p.path}: description is ${p.description.length} characters`);
  }
});

test('titles and descriptions are unique; the brand appears at most once', () => {
  for (const key of ['title', 'description']) {
    const seen = new Map();
    for (const p of pages) {
      assert.ok(!seen.has(p[key]), `${p.path} repeats the ${key} of ${seen.get(p[key])}`);
      seen.set(p[key], p.path);
    }
  }
  for (const p of pages) assert.ok(p.title.split('Anthariksha').length <= 2, `${p.path}: ${p.title}`);
});

test('fixed, trek and destination titles fit in a search result', () => {
  for (const p of pages.filter((x) => !/^\/(tamil-nadu|kerala|maharashtra|andhra-pradesh)\//.test(x.path))) {
    assert.ok(p.title.length <= 60, `${p.path}: ${p.title.length} characters: ${p.title}`);
  }
});

test('every fixed page has shared metadata, and the app uses it', () => {
  for (const p of INDEXABLE_STATIC_PATHS) assert.ok(STATIC_PAGE_META[p], p);
  assert.match(fs.readFileSync(path.join(ROOT, 'src/app/usePageTitle.js'), 'utf8'), /STATIC_PAGE_META\[path\]/);
  assert.equal(brandTitle('Offers'), 'Offers | Anthariksha Trekkers');
  assert.equal(brandTitle('X · Anthariksha Trekkers'), 'X · Anthariksha Trekkers', 'brand is not added twice');
  assert.ok(clampDescription('word '.repeat(60)).length <= 158);
});

test('trek metadata never shows empty fields', () => {
  const bare = trekMeta({ name: 'New Trek' });
  assert.equal(bare.description, 'New Trek. See the day-wise plan and booking options.');
  for (const t of TREKS) assert.ok(!/\(\s*,|undefined|null|\s,/.test(trekMeta(t).description), t.id);
});

test('guides: same ids as the indexable list, real places, full content, valid links', () => {
  assert.deepEqual(Object.keys(DESTINATION_GUIDES).sort(), [...GUIDE_PLACE_IDS].sort());
  for (const [id, g] of Object.entries(DESTINATION_GUIDES)) {
    assert.ok(getPlaceSync(id), `${id} is a known place`);
    assert.ok(g.intro.length >= 2 && g.faqs.length >= 1, id);
    for (const key of ['h1', 'title', 'description', 'gettingThere', 'season', 'preparation']) assert.ok(g[key], `${id}.${key}`);
    for (const r of g.related) assert.ok(DESTINATION_GUIDES[r] && r !== id, `${id} → ${r}`);
    assert.ok(!/₹|\bRs\.?\s?\d|INR/.test(JSON.stringify(g)), `${id}: no price in guide text`);
    assert.ok(text(resolvePagePayload(`/destinations/${id}`).body).split(' ').length >= 250, `${id}: enough content`);
  }
  const intros = Object.values(DESTINATION_GUIDES).flatMap((g) => g.intro);
  assert.equal(new Set(intros).size, intros.length, 'no repeated introductions');
});

test('places without a guide are reachable but not indexable', () => {
  for (const id of ['dst-tadiandamol', 'ka-madikeri', 'in-hp']) {
    const seo = routeSeo(`/destinations/${id}`);
    assert.deepEqual([seo.kind, seo.index, seo.robots], ['public', false, 'noindex, follow'], id);
    assert.ok(!paths.includes(`/destinations/${id}`), id);
  }
});

test('internal links in the static HTML lead to pages in the sitemap', () => {
  const known = new Set(paths);
  for (const p of pages) {
    for (const [, href] of p.body.matchAll(/<a href="([^"#?]+)/g)) assert.ok(known.has(href), `${p.path} links to ${href}`);
  }
});

test('every indexable trek and guide is linked from another page (no orphans)', () => {
  const linked = new Map();
  for (const p of pages) for (const [, href] of p.body.matchAll(/<a href="([^"#?]+)/g)) if (href !== p.path) linked.set(href, true);
  for (const p of paths) assert.ok(linked.has(p) || /^\/(new-year|privacy|terms|cancellation|booking-policy|cookie|data-protection|subprocessors)/.test(p), `${p} has no link in the static HTML`);
});

test('breadcrumbs use real names and existing addresses', () => {
  const known = new Set(paths);
  for (const p of paths) {
    const trail = breadcrumbTrail(p);
    if (p === '/') { assert.equal(trail.length, 0); continue; }
    assert.equal(trail.at(-1).path, p);
    for (const c of trail) {
      assert.ok(!/^(Dst|Ka|In|Kl|Hp) /.test(c.name), `${p}: ${c.name}`);
      assert.ok(known.has(c.path) || /^\/destinations\//.test(c.path), `${p}: crumb ${c.path}`);
    }
  }
});

test('structured data: allowed types only, no invented offers, ratings or availability', () => {
  const allowed = new Set(['WebSite', 'TouristTrip', 'TouristDestination']);
  for (const p of pages) {
    for (const s of p.schemas) {
      assert.ok(allowed.has(s['@type']), `${p.path}: ${s['@type']}`);
      assert.ok(!/InStock|aggregateRating|"review"|"offers"/.test(JSON.stringify(s)), p.path);
      assert.ok(String(s.url).startsWith(SITE_ORIGIN), p.path);
    }
  }
});

test('no internal notes in public destination pages', () => {
  const files = ['pages/DestinationDetailPage.jsx', 'pages/DestinationDiscoveryPage.jsx'].map((f) => path.join(ROOT, 'src/modules/destination_discovery', f));
  for (const f of files) assert.ok(!/Pending verification|CONTENT_DESTINATIONS|Data transparency|\(Demo\)|emonstration (geography|directory)/.test(fs.readFileSync(f, 'utf8')), path.basename(f));
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
