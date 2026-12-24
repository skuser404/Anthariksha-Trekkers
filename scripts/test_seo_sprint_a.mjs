/**
 * SEO Sprint A regression checks (no network, no database, no browser):
 *   A1 logo click on the homepage, A2 supported BrandLogo props, A4 one brand entity,
 *   A5 unknown trek addresses stay noindex after the app starts, A7 static footer links,
 *   and the Phase 2 behaviour Sprint A must keep.
 * Run: node scripts/test_seo_sprint_a.mjs
 * With a built dist/ (npm run build:staging) it also checks every prerendered sitemap page.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_ORIGIN, ORGANIZATION_ID, WEBSITE_ID, INDEXABLE_STATIC_PATHS, experienceSlugOf } from '../src/config/seoRoutes.js';
import { applyRouteSeo, resolveRouteSeo, setTrekPageVerdict, resetTrekPageVerdicts, syncRouteSeo } from '../src/lib/seo.js';
import { STATIC_FOOTER_LINKS, footerLinksHtml, resolvePagePayload } from './prerender.mjs';
import { TREKS } from '../src/data/trekCatalog.js';
import { acquireScrollLock } from '../src/design/scrollLock.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try { await fn(); passed += 1; console.log(`PASS: ${name}`); }
  catch (err) { failed += 1; console.error(`FAIL: ${name}\n  ${err.message}`); }
}

/* ---------- minimal DOM for <head> (selectors used by src/lib/seo.js) ---------- */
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
const robotsOf = (d) => d.head.querySelectorAll('meta[name="robots"]').map((e) => e.attrs.content);
const canonicalOf = (d) => d.head.querySelectorAll('link[rel="canonical"]').map((e) => e.attrs.href);
const appShell = () => fakeDoc([makeEl('meta', { name: 'robots', content: 'noindex, follow' })]);
const firstPublished = TREKS.find((t) => !t.publicationStatus || t.publicationStatus === 'published');
const STATIC_SLUG = firstPublished.slug || firstPublished.id;

/* ---------- A5: unknown trek addresses ---------- */
await test('A5: experienceSlugOf recognises only /experiences/<slug>', () => {
  assert.equal(experienceSlugOf('/experiences/kudremukh'), 'kudremukh');
  assert.equal(experienceSlugOf('/experiences/kudremukh/'), 'kudremukh');
  assert.equal(experienceSlugOf('/experiences'), null);
  assert.equal(experienceSlugOf('/experiences/a/b'), null);
  assert.equal(experienceSlugOf('/destinations/dst-gokarna'), null);
});

await test('A5: an unknown slug keeps "noindex, follow" and gets no canonical when the app starts', () => {
  resetTrekPageVerdicts();
  const d = appShell();
  applyRouteSeo(d, '/experiences/no-such-trek-xyz');
  assert.deepEqual(robotsOf(d), ['noindex, follow']);
  assert.deepEqual(canonicalOf(d), []);
});

await test('A5: a published static trek stays indexable with a self-canonical before the catalogue loads', () => {
  resetTrekPageVerdicts();
  const d = fakeDoc();
  applyRouteSeo(d, `/experiences/${STATIC_SLUG}`);
  assert.deepEqual(robotsOf(d), []);
  assert.deepEqual(canonicalOf(d), [`${SITE_ORIGIN}/experiences/${STATIC_SLUG}`]);
});

await test('A5: a page prerendered for its address (database slug) stays indexable before the catalogue loads', () => {
  resetTrekPageVerdicts();
  const d = fakeDoc([makeEl('script', { type: 'application/ld+json', 'data-seo-path': '/experiences/db-renamed-trek' })]);
  assert.equal(resolveRouteSeo(d, '/experiences/db-renamed-trek').index, true);
});

await test('A5: a database-only trip becomes indexable once the catalogue lists it (and robots never flip back while loading)', () => {
  resetTrekPageVerdicts();
  const d = appShell();
  syncRouteSeo(d, '/experiences/db-only-trip');
  assert.deepEqual(robotsOf(d), ['noindex, follow'], 'safe default while loading');
  assert.equal(setTrekPageVerdict('/experiences/db-only-trip', 'listed'), true);
  syncRouteSeo(d, '/experiences/db-only-trip');
  assert.deepEqual(robotsOf(d), []);
  assert.deepEqual(canonicalOf(d), [`${SITE_ORIGIN}/experiences/db-only-trip`]);
  assert.equal(d.head.querySelectorAll('link[rel="alternate"][hreflang="en-IN"]').length, 1);
  assert.equal(setTrekPageVerdict('/experiences/db-only-trip', 'listed'), false, 'same verdict is not a change');
});

await test('A5: a trek the live catalogue does not list is noindex, even if its slug is in the static catalogue', () => {
  resetTrekPageVerdicts();
  const d = fakeDoc();
  setTrekPageVerdict(`/experiences/${STATIC_SLUG}`, 'missing');
  syncRouteSeo(d, `/experiences/${STATIC_SLUG}`);
  assert.deepEqual(robotsOf(d), ['noindex, follow']);
  assert.deepEqual(canonicalOf(d), []);
  assert.equal(d.head.querySelectorAll('script[type="application/ld+json"][data-seo-path]').length, 0);
  resetTrekPageVerdicts();
});

await test('A5: verdicts apply only to trek addresses; other routes keep their rules', () => {
  resetTrekPageVerdicts();
  assert.equal(setTrekPageVerdict('/about', 'missing'), false);
  assert.equal(resolveRouteSeo(fakeDoc(), '/about').index, true);
  assert.equal(resolveRouteSeo(fakeDoc(), '/destinations/not-a-guide-place').robots, 'noindex, follow');
  assert.equal(resolveRouteSeo(fakeDoc(), '/my-bookings').robots, 'noindex, nofollow');
});

await test('A5: the trek page and the trek modal both report to the SEO layer; the hook ignores a stale background slug', () => {
  for (const f of ['src/modules/design_team/pages/TrekItineraryPage.jsx', 'src/modules/design_team/components/ExperienceModalOverlay.jsx']) {
    assert.match(read(f), /useTrekPageSeo\(slug, Boolean\(detail\), isLive\)/, f);
  }
  const hook = read('src/app/useTrekPageSeo.js');
  assert.match(hook, /split\('\/'\)\.pop\(\) !== slug/);
  assert.match(hook, /found \? 'listed' : isLive \? 'missing' : null/);
  assert.match(read('src/app/SeoManager.jsx'), /syncRouteSeo\(document, pathname, search\)/);
});

/* ---------- A1: logo click ---------- */
function stubWindow() {
  const frames = [];
  const calls = { scroll: [], lenis: [] };
  globalThis.window = {
    requestAnimationFrame: (fn) => frames.push(fn),
    matchMedia: () => ({ matches: false }),
    scrollTo: (o) => calls.scroll.push(o),
    __lenis: null
  };
  const flush = (n = 5) => { for (let i = 0; i < n && frames.length; i += 1) frames.shift()(); };
  return { calls, flush, frames };
}
const clickEvent = (over = {}) => ({ button: 0, defaultPrevented: false, metaKey: false, altKey: false, ctrlKey: false, shiftKey: false, prevented: false, preventDefault() { this.prevented = true; }, ...over });

await test('A1: on "/" the logo stays on the page (no new history entry) and scrolls to the top', async () => {
  const { handleHomeLinkClick } = await import('../src/app/scrollToTop.js');
  const w = stubWindow();
  const e = clickEvent();
  handleHomeLinkClick(e, { pathname: '/', search: '', hash: '' });
  assert.equal(e.prevented, true);
  w.flush();
  assert.deepEqual(w.calls.scroll, [{ top: 0, behavior: 'smooth' }]);
});

await test('A1: on "/#section" or "/?tab=x" the router goes to a clean "/" and the page scrolls to the top', async () => {
  const { handleHomeLinkClick } = await import('../src/app/scrollToTop.js');
  for (const loc of [{ pathname: '/', search: '', hash: '#reviews' }, { pathname: '/', search: '?tab=treks', hash: '' }]) {
    const w = stubWindow();
    const e = clickEvent();
    handleHomeLinkClick(e, loc);
    assert.equal(e.prevented, false, JSON.stringify(loc));
    w.flush();
    assert.equal(w.calls.scroll.length, 1);
  }
});

await test('A1: from another page the router navigates home (ScrollManager scrolls); modified clicks keep the browser default', async () => {
  const { handleHomeLinkClick } = await import('../src/app/scrollToTop.js');
  const w = stubWindow();
  const e = clickEvent();
  handleHomeLinkClick(e, { pathname: '/experiences', search: '', hash: '' });
  w.flush();
  assert.equal(e.prevented, false);
  assert.equal(w.calls.scroll.length, 0);
  for (const mod of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }, { defaultPrevented: true }]) {
    const m = clickEvent(mod);
    handleHomeLinkClick(m, { pathname: '/', search: '', hash: '' });
    w.flush();
    assert.equal(m.prevented, false, JSON.stringify(mod));
  }
  assert.equal(w.calls.scroll.length, 0);
});

await test('A1: from the mobile drawer the scroll waits until the drawer releases the scroll lock', async () => {
  const { scrollPageToTop } = await import('../src/app/scrollToTop.js');
  const w = stubWindow();
  globalThis.document = globalThis.document || { body: { style: {} }, documentElement: { style: {} } };
  const release = acquireScrollLock();
  scrollPageToTop();
  w.flush(3);
  assert.equal(w.calls.scroll.length, 0, 'no scroll while the drawer still holds the lock');
  release();
  w.flush(3);
  assert.equal(w.calls.scroll.length, 1);
  delete globalThis.document;
});

await test('A1: reduced motion jumps instantly; Lenis is used when present', async () => {
  const { scrollPageToTop } = await import('../src/app/scrollToTop.js');
  const w = stubWindow();
  window.matchMedia = () => ({ matches: true });
  const lenisCalls = [];
  window.__lenis = { scrollTo: (...a) => lenisCalls.push(a) };
  scrollPageToTop();
  w.flush();
  assert.deepEqual(lenisCalls, [[0, { immediate: true, force: true }]]);
  delete globalThis.window;
});

await test('A1: BrandLogo is a real link to "/" with an accessible name and uses the home-click handler', () => {
  const src = read('src/modules/design_team/header/BrandLogo.jsx');
  assert.match(src, /<Link\s+to="\/"/);
  assert.match(src, /aria-label="Anthariksha Trekkers — home"/);
  assert.match(src, /handleHomeLinkClick\(event, location\)/);
  assert.match(src, /onClick\?\.\(event\)/, 'the drawer still closes first');
});

/* ---------- A2: supported props only ---------- */
await test('A2: every <BrandLogo> passes only tone, size and onClick, with valid values', () => {
  const files = [];
  const walk = (dir) => { for (const f of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) { const p = `${dir}/${f.name}`; if (f.isDirectory()) walk(p); else if (/\.jsx$/.test(f.name)) files.push(p); } };
  walk('src');
  let uses = 0;
  for (const f of files) {
    for (const m of read(f).matchAll(/<BrandLogo\b([^>]*?)\/?>/g)) {
      uses += 1;
      const attrs = m[1].replace(/\{[^}]*\}/g, '{}').replace(/"[^"]*"/g, '""');
      const props = [...attrs.matchAll(/([A-Za-z]+)(?==|\s|$)/g)].map((x) => x[1]);
      for (const p of props) assert.ok(['tone', 'size', 'onClick'].includes(p), `${f}: unsupported prop "${p}"`);
      const tone = /tone=(?:"([^"]+)"|\{[^}]*'([^']+)'[^}]*'([^']+)'[^}]*\})/.exec(m[1]);
      if (tone) for (const v of tone.slice(1).filter(Boolean)) assert.ok(['light', 'dark'].includes(v), `${f}: tone "${v}"`);
      const size = /size="([^"]+)"/.exec(m[1]);
      if (size) assert.ok(['sm', 'md'].includes(size[1]), `${f}: size "${size[1]}"`);
    }
  }
  assert.ok(uses >= 8, `found ${uses} uses`);
});

await test('A2: the Gokarna card (dark background) shows the light wordmark', () => {
  const src = read('src/modules/design_team/home/GokarnaNewYearCampaignBanner.jsx');
  assert.match(src, /<BrandLogo size="sm" tone="light" \/>/);
  assert.match(src, /bg-gradient-to-t from-\[#091524\]/, 'card is still dark');
});

/* ---------- A7: static footer ---------- */
await test('A7: the static footer links the contact page and all seven legal pages, all indexable', () => {
  const legal = ['/privacy-policy', '/terms-and-conditions', '/cancellation-refund-policy', '/booking-policy', '/cookie-policy', '/data-protection', '/subprocessors'];
  const hrefs = STATIC_FOOTER_LINKS.map(([h]) => h);
  for (const p of [...legal, '/contact']) assert.ok(hrefs.includes(p), p);
  for (const p of hrefs) assert.ok(INDEXABLE_STATIC_PATHS.includes(p), `${p} is indexable`);
  const html = footerLinksHtml();
  assert.match(html, /^<footer class="anth-prerender-footer"><nav aria-label="Policies and contact"><ul>/);
  assert.equal((html.match(/<a href=/g) || []).length, hrefs.length);
  assert.match(html, /Terms &amp; Conditions/);
});

await test('A7: the footer is outside the page payload, so page text and word counts are unchanged', () => {
  const p = resolvePagePayload('/contact');
  assert.ok(!p.body.includes('anth-prerender-footer'));
});

/* ---------- A4: brand entity ---------- */
const indexHtml = read('index.html');
const indexLd = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(indexHtml)[1]);

await test('A4: index.html holds the one TravelAgency entity, with the shared @id and only verified details', () => {
  assert.equal(indexLd['@type'], 'TravelAgency');
  assert.equal(indexLd['@id'], ORGANIZATION_ID);
  assert.equal(indexLd.name, 'Anthariksha Trekkers');
  assert.equal(indexLd.url, `${SITE_ORIGIN}/`);
  assert.deepEqual(indexLd.sameAs, ['https://www.instagram.com/anthariksha_trekkers/', 'https://www.linkedin.com/company/anthariksha-trekkers/'], 'only verified public Instagram and LinkedIn company profiles');
  for (const k of ['aggregateRating', 'review', 'offers', 'alternateName', 'legalName', 'streetAddress', 'award']) assert.ok(!(k in indexLd), `no ${k}`);
  assert.ok(!('streetAddress' in (indexLd.address || {})), 'no street address');
  assert.ok(fs.existsSync(path.join(ROOT, 'public', new URL(indexLd.logo).pathname)), 'logo file exists');
});

await test('A4: the WebSite block and every TouristTrip provider refer to the brand by @id', () => {
  const home = resolvePagePayload('/');
  const site = home.schemas.find((s) => s['@type'] === 'WebSite');
  assert.equal(site['@id'], WEBSITE_ID);
  assert.deepEqual(site.publisher, { '@id': ORGANIZATION_ID });
  const trek = resolvePagePayload(`/experiences/${STATIC_SLUG}`);
  const trip = trek.schemas.find((s) => s['@type'] === 'TouristTrip');
  assert.deepEqual({ ...trip.provider }, { '@type': 'TravelAgency', '@id': ORGANIZATION_ID, name: 'Anthariksha Trekkers' });
});

/* ---------- Phase 2 behaviour that must stay ---------- */
await test('Phase 2 kept: fonts link in index.html, no homepage picture preload, double-run guard, after-load popup', () => {
  assert.match(indexHtml, /<link href="https:\/\/fonts\.googleapis\.com\/css2/);
  assert.ok(!/<link rel="preload" as="image"/.test(indexHtml), 'no picture preload in index.html');
  const pre = read('scripts/prerender.mjs');
  assert.match(pre, /is already prerendered\. Run a full build instead\./);
  assert.match(pre, /const preload = pathname !== '\/' && heroPreload\(payload\.hero\)/);
  assert.match(pre, /out\.replace\(FONTS_LINK, \(\) => `\$\{preload\}\\n {4}\$\{FONTS_LINK\}`\)/);
  const popup = read('src/components/CampaignPopup.jsx');
  assert.match(popup, /window\.addEventListener\('load', schedule, \{ once: true \}\)/);
});

/* ---------- Built pages (optional: needs dist/) ---------- */
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(path.join(dist, 'sitemap.xml'))) {
  await test('Build: every sitemap page has one footer, one brand entity, providers by @id, one H1 and its canonical', () => {
    const locs = [...fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    assert.ok(locs.length >= 200, `${locs.length} pages`);
    for (const p of locs) {
      const html = fs.readFileSync(path.join(dist, p === '/' ? 'index.html' : `${p.slice(1)}.html`), 'utf8');
      assert.equal((html.match(/class="anth-prerender-footer"/g) || []).length, 1, `${p}: footer`);
      for (const [href] of STATIC_FOOTER_LINKS) assert.ok(html.includes(`<a href="${href}">`), `${p}: ${href}`);
      const lds = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
      const full = lds.filter((l) => l['@type'] === 'TravelAgency');
      assert.equal(full.length, 1, `${p}: one top-level brand block`);
      assert.equal(full[0]['@id'], ORGANIZATION_ID);
      for (const l of lds) if (l.provider) assert.equal(l.provider['@id'], ORGANIZATION_ID, `${p}: provider`);
      assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, `${p}: one H1`);
      const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
      assert.equal(canonical, p === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${p}`, `${p}: canonical`);
      assert.ok(!/<meta name="robots"/.test(html), `${p}: indexable`);
    }
    for (const shell of ['app-shell.html', '404.html']) {
      const html = fs.readFileSync(path.join(dist, shell), 'utf8');
      assert.match(html, /<meta name="robots" content="noindex/, shell);
      assert.ok(!html.includes('anth-prerender-footer'), `${shell}: no page text`);
    }
  });
} else {
  console.log('SKIP: built-page checks (no dist/; run npm run build:staging first)');
}

console.log(`\n${failed ? 'FAILURES' : 'ALL PASSED'}: ${passed} passed, ${failed} failed.`);
if (failed) process.exit(1);
