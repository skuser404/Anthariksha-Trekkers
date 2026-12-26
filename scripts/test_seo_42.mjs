/**
 * Doc 42 regression checks (no network, no database, no browser):
 *   T-03 unknown state places and itineraries stay noindex after the app starts;
 *   T-04 the sitemap lists only URLs that have a prerendered page;
 *   T-05 state hubs take the newest lastmod of what they list (never an invented date).
 * Run: node scripts/test_seo_42.mjs [distDir]
 * With a built dist/ it also checks that every sitemap URL has a page that is indexable.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SITE_ORIGIN, catalogueItemOf, experienceSlugOf, routeSeo } from '../src/config/seoRoutes.js';
import { resolveRouteSeo, setTrekPageVerdict, setCatalogueItemVerdict, resetTrekPageVerdicts, syncRouteSeo } from '../src/lib/seo.js';
import { collectSitemapEntries, setLastmodIfKnown, prerenderedFileFor, writeSitemapEntries, partitionByPrerenderedPage } from './sitemap.mjs';
import { TREKS } from '../src/data/trekCatalog.js';
import { TAMIL_NADU_DESTINATIONS } from '../src/data/tamilNaduDestinations.js';

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try { await fn(); passed += 1; console.log(`PASS: ${name}`); }
  catch (err) { failed += 1; console.error(`FAIL: ${name}\n  ${err.message}`); }
}

/* minimal <head> DOM, as in test_seo_sprint_a.mjs */
function makeEl(tag, attrs = {}) {
  const el = {
    tagName: tag, attrs: { ...attrs }, textContent: '', parent: null,
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    hasAttribute(k) { return k in this.attrs; }, remove() { this.parent?.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
  };
  Object.defineProperty(el, 'type', { get() { return el.attrs.type; }, set(v) { el.attrs.type = v; } });
  Object.defineProperty(el, 'id', { get() { return el.attrs.id; }, set(v) { el.attrs.id = v; } });
  return el;
}
function matches(el, selector) {
  if (selector.startsWith('#')) return el.attrs.id === selector.slice(1);
  const m = /^([a-z]+)((?:\[[^\]]+\])*)$/.exec(selector);
  if (!m || m[1] !== el.tagName) return false;
  return [...m[2].matchAll(/\[([\w:-]+)(?:="([^"]*)")?\]/g)].every(([, k, v]) => (v === undefined ? k in el.attrs : el.attrs[k] === v));
}
function fakeDoc(nodes = []) {
  const head = { children: [], appendChild(el) { el.parent = head; head.children.push(el); return el; },
    querySelectorAll(s) { return head.children.filter((e) => matches(e, s)); }, querySelector(s) { return head.children.find((e) => matches(e, s)) || null; } };
  nodes.forEach((n) => head.appendChild(n));
  return { head, title: '', createElement: (t) => makeEl(t) };
}
const prerendered = (p) => fakeDoc([makeEl('script', { type: 'application/ld+json', 'data-seo-path': p })]);
const robotsOf = (d) => d.head.querySelectorAll('meta[name="robots"]').map((e) => e.attrs.content);
const canonicalOf = (d) => d.head.querySelectorAll('link[rel="canonical"]').map((e) => e.attrs.href);

const realTn = TAMIL_NADU_DESTINATIONS.find((d) => d.publication_status === 'published' && d.place_type !== 'region').slug;

/* ---------- T-03 ---------- */
await test('T-03a catalogueItemOf classifies trek, state place and state itinerary addresses', () => {
  assert.deepEqual(catalogueItemOf('/experiences/kudremukh'), { type: 'trek', slug: 'kudremukh' });
  assert.deepEqual(catalogueItemOf('/tamil-nadu/destinations/no-such-place/'), { type: 'state-destination', slug: 'no-such-place', stateCode: 'TN' });
  assert.deepEqual(catalogueItemOf('/kerala/itineraries/no-such-trail'), { type: 'state-itinerary', slug: 'no-such-trail', stateCode: 'KL' });
  for (const p of ['/', '/tamil-nadu', '/kerala/itineraries', '/destinations/dst-kudremukh', '/tamil-nadu/destinations/Bad_Slug', '/tamil-nadu/other/x']) {
    assert.equal(catalogueItemOf(p), null, p);
  }
  assert.equal(experienceSlugOf('/tamil-nadu/destinations/x'), null, 'experienceSlugOf unchanged');
});

await test('T-03b an unknown state place with no verdict and no prerendered page is noindex, no canonical', () => {
  resetTrekPageVerdicts();
  const seo = resolveRouteSeo(fakeDoc(), '/tamil-nadu/destinations/no-such-place');
  assert.equal(seo.index, false);
  assert.equal(seo.canonical, null);
  assert.equal(seo.robots, 'noindex, follow');
  const itn = resolveRouteSeo(fakeDoc(), '/kerala/itineraries/no-such-trail');
  assert.equal(itn.index, false);
});

await test('T-03c a prerendered state place stays indexable before the catalogue settles', () => {
  resetTrekPageVerdicts();
  const p = `/tamil-nadu/destinations/${realTn}`;
  const seo = resolveRouteSeo(prerendered(p), p);
  assert.equal(seo.index, true);
  assert.equal(seo.canonical, `${SITE_ORIGIN}${p}`);
});

await test('T-03d verdicts: "missing" wins over a prerendered page; "listed" makes a database-only place indexable', () => {
  resetTrekPageVerdicts();
  const p = `/tamil-nadu/destinations/${realTn}`;
  assert.equal(setCatalogueItemVerdict(p, 'missing'), true);
  assert.equal(resolveRouteSeo(prerendered(p), p).index, false);
  const dbOnly = '/maharashtra/destinations/db-only-place';
  setCatalogueItemVerdict(dbOnly, 'listed');
  assert.equal(resolveRouteSeo(fakeDoc(), dbOnly).index, true);
  assert.equal(setCatalogueItemVerdict('/tamil-nadu', 'listed'), false, 'a hub is not a catalogue item');
  resetTrekPageVerdicts();
});

await test('T-03e syncRouteSeo on an unknown state place leaves robots noindex and no canonical in <head>', () => {
  resetTrekPageVerdicts();
  const p = '/andhra-pradesh/destinations/no-such-place';
  const d = fakeDoc([makeEl('link', { rel: 'canonical', href: `${SITE_ORIGIN}${p}` })]);
  setCatalogueItemVerdict(p, 'missing');
  syncRouteSeo(d, p);
  assert.deepEqual(canonicalOf(d), []);
  assert.ok(robotsOf(d).some((r) => /noindex/.test(r)), `robots: ${robotsOf(d)}`);
  resetTrekPageVerdicts();
});

await test('T-03f trek behaviour is unchanged (static slug indexable, unknown slug not, verdicts as before)', () => {
  resetTrekPageVerdicts();
  const staticSlug = TREKS[0].slug || TREKS[0].id;
  assert.equal(resolveRouteSeo(fakeDoc(), `/experiences/${staticSlug}`).index, true);
  const unknown = resolveRouteSeo(fakeDoc(), '/experiences/no-such-trek-xyz');
  assert.equal(unknown.index, false);
  assert.equal(unknown.kind, 'unconfirmed-trek');
  setTrekPageVerdict('/experiences/db-only-trek', 'listed');
  assert.equal(resolveRouteSeo(fakeDoc(), '/experiences/db-only-trek').index, true);
  resetTrekPageVerdicts();
});

await test('T-03g both state detail pages call useCatalogueItemSeo before any early return', () => {
  for (const f of ['StateDestinationDetailPage.jsx', 'StateItineraryDetailPage.jsx']) {
    const src = fs.readFileSync(new URL(`../src/modules/state_tourism/pages/${f}`, import.meta.url), 'utf8');
    const hook = src.indexOf('useCatalogueItemSeo(slug');
    const firstReturn = src.indexOf('if (loading)');
    assert.ok(hook > 0, `${f}: hook call missing`);
    assert.ok(hook < firstReturn, `${f}: hook must run before the loading return`);
  }
});

/* ---------- T-04 ---------- */
await test('T-04a prerenderedFileFor maps sitemap URLs to the files prerender writes', () => {
  assert.equal(prerenderedFileFor('/out', `${SITE_ORIGIN}/`), path.join('/out', 'index.html'));
  assert.equal(prerenderedFileFor('/out', `${SITE_ORIGIN}/experiences/kudremukh`), path.join('/out', 'experiences/kudremukh.html'));
});

await test('T-04b a production sitemap can contain a database-only state place (the case the build guard removes)', async () => {
  const fetchImpl = async (url) => {
    const u = String(url);
    const body = u.includes('/destinations?') ? [{ id: 'x1', slug: 'db-only-place', state_code: 'TN', publication_status: 'published', place_type: 'attraction', updated_at: '2026-12-20T10:00:00Z' }]
      : u.includes('/itineraries?') ? [] : u.includes('get_hidden_trek_ids') ? [] : [];
    return { ok: true, status: 200, json: async () => body };
  };
  const r = await collectSitemapEntries({ useDatabase: true, supabaseUrl: 'https://example.invalid', anonKey: 'test', fetchImpl });
  assert.ok(r.entries.some((e) => e.loc.endsWith('/tamil-nadu/destinations/db-only-place')), 'DB-only place listed');
  const hub = r.entries.find((e) => e.loc === `${SITE_ORIGIN}/tamil-nadu`);
  assert.equal(hub.lastmod, '2026-12-20', 'T-05: hub lastmod from its newest item');
});

await test('T-04c writeSitemapEntries writes exactly the given entries', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sm42-'));
  const file = path.join(dir, 'sitemap.xml');
  await writeSitemapEntries(file, [{ loc: `${SITE_ORIGIN}/` }, { loc: `${SITE_ORIGIN}/faq` }]);
  const xml = fs.readFileSync(file, 'utf8');
  assert.equal((xml.match(/<loc>/g) || []).length, 2);
  fs.rmSync(dir, { recursive: true, force: true });
});

await test('T-04d partitionByPrerenderedPage keeps URLs with a page and drops the rest; the plugin uses it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp42-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<html></html>');
  fs.mkdirSync(path.join(dir, 'tamil-nadu/destinations'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tamil-nadu/destinations/real.html'), '<html></html>');
  const entries = [`${SITE_ORIGIN}/`, `${SITE_ORIGIN}/tamil-nadu/destinations/real`, `${SITE_ORIGIN}/tamil-nadu/destinations/db-only-place`].map((loc) => ({ loc }));
  const { kept, missing } = partitionByPrerenderedPage(dir, entries);
  assert.deepEqual(kept.map((e) => e.loc), entries.slice(0, 2).map((e) => e.loc));
  assert.deepEqual(missing.map((e) => e.loc), [`${SITE_ORIGIN}/tamil-nadu/destinations/db-only-place`]);
  fs.rmSync(dir, { recursive: true, force: true });
  const src = fs.readFileSync(new URL('./sitemapPlugin.mjs', import.meta.url), 'utf8');
  assert.match(src, /partitionByPrerenderedPage\(outDir, result\.entries\)/);
  assert.match(src, /writeSitemapEntries\(outFile, result\.entries\)/);
});

/* ---------- T-05 ---------- */
await test('T-05 setLastmodIfKnown takes the newest valid date and never invents one', () => {
  const entries = [{ loc: 'a' }, { loc: 'b' }];
  setLastmodIfKnown(entries, 'a', [{ lastmod: '2026-11-02' }, { lastmod: '2026-12-01' }, { lastmod: 'bad' }, {}]);
  setLastmodIfKnown(entries, 'b', [{ lastmod: null }, {}]);
  assert.equal(entries[0].lastmod, '2026-12-01');
  assert.equal('lastmod' in entries[1], false);
});

/* ---------- optional: built dist ---------- */
const distDir = process.argv[2];
if (distDir) {
  await test('DIST every sitemap URL has a prerendered page that is indexable and self-canonical', () => {
    const xml = fs.readFileSync(path.join(distDir, 'sitemap.xml'), 'utf8');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.ok(locs.length > 0);
    const bad = [];
    for (const loc of locs) {
      const f = prerenderedFileFor(distDir, loc);
      if (!fs.existsSync(f)) { bad.push(`${loc}: no file`); continue; }
      const html = fs.readFileSync(f, 'utf8');
      if (/<meta[^>]+name="robots"[^>]+noindex/i.test(html)) bad.push(`${loc}: noindex`);
      const canon = /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i.exec(html)?.[1];
      if (canon !== loc) bad.push(`${loc}: canonical ${canon}`);
    }
    assert.deepEqual(bad, []);
    console.log(`  ${locs.length} sitemap URLs checked`);
  });
  await test('DIST unknown state places get no page of their own (Vercel serves the noindex shell)', () => {
    assert.equal(fs.existsSync(path.join(distDir, 'tamil-nadu/destinations/no-such-place.html')), false);
    const shell = fs.readFileSync(path.join(distDir, 'app-shell.html'), 'utf8');
    assert.match(shell, /<meta[^>]+name="robots"[^>]+noindex/i);
  });
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
