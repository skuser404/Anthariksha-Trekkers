/**
 * Sitemap, robots.txt and canonical/robots-meta checks (local only — no network).
 *   npm run test:seo
 * With SEO_CHECK_DIST=1 it also validates the built dist/sitemap.xml.
 * Production checks against https://antharikshatrekkers.com are run separately
 * after deployment; see docs/enterprise/84_SITEMAP_AND_SEO_REPORT.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SITE_ORIGIN,
  INDEXABLE_STATIC_PATHS,
  STATE_GUIDES,
  PRIVATE_PATH_PREFIXES,
  REDIRECT_PATHS,
  ROBOTS_DISALLOW_PREFIXES,
  routeSeo
} from '../src/config/seoRoutes.js';
import {
  collectSitemapEntries, renderSitemapXml, renderSitemapIndexXml, splitSitemap, writeSitemap, SITEMAP_MAX_URLS, SITEMAP_NAMESPACE
} from './sitemap.mjs';
import { applyRouteSeo } from '../src/lib/seo.js';
import { TREKS } from '../src/data/trekCatalog.js';
import { TAMIL_NADU_DESTINATIONS } from '../src/data/tamilNaduDestinations.js';
import { TAMIL_NADU_ITINERARIES } from '../src/data/tamilNaduItineraries.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL: ${name}\n  ${err.message}`);
  }
}

const routerSource = read('src/app/AppRouter.jsx');
const routePaths = [...routerSource.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);
const samplePath = (p) => `/${p.replace(/:[A-Za-z]+/g, 'sample-slug')}`;
const isPrivate = (p) => PRIVATE_PATH_PREFIXES.some((x) => p === x || p.startsWith(`${x}/`));

/** Vercel source pattern (path-to-regexp subset used in vercel.json) → anchored RegExp. */
function vercelSourceToRegExp(src) {
  const body = src
    .replace(/:(\w+)\(([^)]*)\)/g, '($2)')
    .replace(/:(\w+)/g, '([^/]+)');
  return new RegExp(`^${body}$`);
}

const offline = await collectSitemapEntries({});
const offlineLocs = offline.entries.map((e) => e.loc);

// ---------------------------------------------------------------- route rules
await test('every AppRouter route has the intended search treatment', () => {
  assert.ok(routePaths.length >= 40, `parsed ${routePaths.length} routes`);
  assert.match(routerSource, /<Route index element=\{<HomePage \/>\} \/>/);
  assert.equal(routeSeo('/').kind, 'public');
  for (const p of routePaths) {
    if (p === '*') continue;
    const url = samplePath(p);
    const seo = routeSeo(url);
    if (isPrivate(url)) assert.equal(seo.kind, 'private', url);
    else if (REDIRECT_PATHS.includes(url)) assert.equal(seo.kind, 'redirect', url);
    else assert.equal(seo.kind, 'public', `${url} should be indexable`);
  }
  assert.equal(routeSeo('/no-such-page').kind, 'unknown');
  assert.equal(routeSeo('/experiences/a/b').kind, 'unknown');
  assert.equal(routeSeo('/kerala/unknown-section').kind, 'unknown');
});

await test('fixed sitemap pages exist in the router; private routes are covered', () => {
  for (const p of INDEXABLE_STATIC_PATHS) {
    if (p === '/') continue;
    assert.ok(routePaths.includes(p.slice(1)), `${p} has a <Route>`);
  }
  const app = read('src/App.jsx');
  const portal = [...app.matchAll(/(?:ADMIN|LEAD)_PATHS = \[([^\]]+)\]/g)].flatMap((m) => [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]));
  assert.ok(portal.length === 4, 'admin and lead portal paths parsed');
  for (const p of portal) assert.ok(PRIVATE_PATH_PREFIXES.includes(p), `${p} is private`);
  for (const p of ['login', 'register', 'profile', 'my-bookings', 'account/privacy', 'wishlist', 'unsubscribe', 'search']) {
    assert.ok(routePaths.includes(p), `route ${p} exists`);
    assert.equal(routeSeo(`/${p}`).kind, 'private', p);
  }
});

await test('state guide prefixes match src/lib/stateTourism.js', () => {
  const src = read('src/lib/stateTourism.js');
  const configs = [...src.matchAll(/code: '([A-Z]{2})',[\s\S]*?routePrefix: '([^']+)'/g)].map((m) => ({ code: m[1], prefix: m[2] }));
  assert.deepEqual(configs, STATE_GUIDES);
});

await test('canonical URLs: production host, lower case, no query, no trailing slash', () => {
  assert.equal(routeSeo('/').canonical, `${SITE_ORIGIN}/`);
  assert.equal(routeSeo('/About/').canonical, `${SITE_ORIGIN}/about`);
  assert.equal(routeSeo('/experiences?category=trekking').canonical, `${SITE_ORIGIN}/experiences`);
  assert.equal(routeSeo('/experiences/kudremukh', '?ref=home').canonical, `${SITE_ORIGIN}/experiences/kudremukh`);
  assert.equal(routeSeo('/destinations', '?place=dst-gokarna').canonical, `${SITE_ORIGIN}/destinations/dst-gokarna`);
  assert.equal(routeSeo('/destinations', '?place=%3Cx%3E').canonical, `${SITE_ORIGIN}/destinations`);
  assert.equal(routeSeo('/control-room/anything').canonical, null);
  assert.equal(routeSeo('/control-room').robots, 'noindex, nofollow');
  assert.equal(routeSeo('/missing').robots, 'noindex');
});

// ---------------------------------------------------------------- sitemap content
await test('offline sitemap: expected sections and counts', () => {
  const c = offline.counts;
  assert.equal(offline.source, 'static catalogue');
  assert.equal(offline.warning, null);
  assert.equal(c.pages, INDEXABLE_STATIC_PATHS.length);
  assert.equal(c.treks, TREKS.length);
  assert.equal(c.stateGuides, STATE_GUIDES.length * 2);
  assert.ok(c.explorerPlaces > 0 && c.stateDestinations > 0 && c.stateItineraries > 0);
  assert.equal(offline.entries.length, Object.values(c).reduce((a, b) => a + b, 0) - c.excludedTreks - c.comingSoonTreks);
  assert.equal(offline.skipped.length, 0, `skipped: ${offline.skipped.join(', ')}`);
  assert.equal(offlineLocs[0], `${SITE_ORIGIN}/`);
  assert.ok(offlineLocs.includes(`${SITE_ORIGIN}/experiences/kudremukh`));
  assert.ok(offlineLocs.includes(`${SITE_ORIGIN}/destinations/dst-kudremukh`));
  assert.ok(offlineLocs.includes(`${SITE_ORIGIN}/tamil-nadu/itineraries`));
  assert.ok(offlineLocs.includes(`${SITE_ORIGIN}/tamil-nadu/destinations/${TAMIL_NADU_DESTINATIONS[0].slug}`));
  assert.ok(offlineLocs.includes(`${SITE_ORIGIN}/tamil-nadu/itineraries/${TAMIL_NADU_ITINERARIES[0].slug}`));
  assert.ok(!offlineLocs.includes(`${SITE_ORIGIN}/destinations/in`), 'country node is not a page');
});

await test('offline sitemap: every URL is unique, canonical, public and on the production host', () => {
  assert.equal(new Set(offlineLocs).size, offlineLocs.length, 'no duplicates');
  for (const loc of offlineLocs) {
    assert.ok(loc.startsWith(`${SITE_ORIGIN}/`), loc);
    assert.ok(!/[?#]/.test(loc), `no query or fragment: ${loc}`);
    assert.ok(loc === `${SITE_ORIGIN}/` || !loc.endsWith('/'), `no trailing slash: ${loc}`);
    const p = loc.slice(SITE_ORIGIN.length);
    const seo = routeSeo(p);
    assert.equal(seo.kind, 'public', loc);
    assert.equal(seo.canonical, loc, `sitemap URL equals its canonical: ${loc}`);
    assert.ok(!isPrivate(p), loc);
  }
});

await test('XML: declaration, sitemap namespace, one <loc> per URL, escaping, size limits', () => {
  const xml = renderSitemapXml(offline.entries);
  assert.equal(SITEMAP_NAMESPACE, 'http://www.sitemaps.org/schemas/sitemap/0.9');
  assert.ok(xml.startsWith(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_NAMESPACE}">\n`));
  assert.ok(xml.endsWith('</urlset>\n'));
  const body = xml.split('\n').slice(2, -2);
  assert.equal(body.length, offline.entries.length);
  for (const line of body) assert.match(line, /^ {2}<url><loc>https:\/\/antharikshatrekkers\.com\/[a-z0-9/-]*<\/loc>(?:<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>)?<\/url>$/);
  assert.ok(offline.entries.length <= 50000 && Buffer.byteLength(xml) < 50 * 1024 * 1024, 'within the 50,000 URL / 50 MB limits');
  assert.ok(!/vercel\.app|localhost|staging|127\.0\.0\.1/i.test(xml), 'no preview, staging or local hosts');
  const escaped = renderSitemapXml([{ loc: `${SITE_ORIGIN}/a?b=1&c=<2>` }]);
  assert.match(escaped, /<loc>https:\/\/antharikshatrekkers\.com\/a\?b=1&amp;c=&lt;2&gt;<\/loc>/);
});

await test('large catalogues: sitemap.xml becomes a sitemap index over numbered files; small ones stay one file', async () => {
  assert.equal(SITEMAP_MAX_URLS, 45000, 'margin below the 50,000-URL protocol limit');
  assert.equal(splitSitemap(offline.entries), null, 'the current catalogue fits one file');
  const many = Array.from({ length: 7 }, (_, i) => ({ loc: `${SITE_ORIGIN}/page-${i}` }));
  const parts = splitSitemap(many, 3);
  assert.deepEqual(parts.map((p) => [p.name, p.url, p.entries.length]), [
    ['sitemap-1.xml', `${SITE_ORIGIN}/sitemap-1.xml`, 3], ['sitemap-2.xml', `${SITE_ORIGIN}/sitemap-2.xml`, 3], ['sitemap-3.xml', `${SITE_ORIGIN}/sitemap-3.xml`, 1]]);
  const idx = renderSitemapIndexXml(parts.map((p) => p.url));
  assert.ok(idx.startsWith(`<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="${SITEMAP_NAMESPACE}">\n`));
  assert.equal((idx.match(/<sitemap><loc>/g) || []).length, 3);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitemap-split-'));
  try {
    const one = await writeSitemap(path.join(dir, 'sitemap.xml'), { useDatabase: false });
    assert.equal(one.index, false);
    assert.deepEqual(fs.readdirSync(dir), ['sitemap.xml']);
    const split = await writeSitemap(path.join(dir, 'sitemap.xml'), { useDatabase: false }, { maxUrls: 100 });
    assert.equal(split.index, true);
    const files = fs.readdirSync(dir).sort();
    assert.equal(files.length, Math.ceil(offline.entries.length / 100) + 1);
    assert.match(fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8'), /<sitemapindex /);
    const total = files.filter((f) => f !== 'sitemap.xml')
      .reduce((n, f) => n + (fs.readFileSync(path.join(dir, f), 'utf8').match(/<url><loc>/g) || []).length, 0);
    assert.equal(total, offline.entries.length, 'every URL is in exactly one part');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- database merge
function mockFetch(tables, { status = 200 } = {}) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const table = new URL(url).pathname.split('/').pop();
    return { ok: status >= 200 && status < 300, status, json: async () => tables[table] ?? [] };
  };
  fn.calls = calls;
  return fn;
}
const MOCK = { supabaseUrl: 'https://mock-project.supabase.co', anonKey: 'mock-anon-key-value' };
const tnStaticDest = TAMIL_NADU_DESTINATIONS.filter((d) => d.publication_status === 'published' && d.place_type !== 'region');
const tnStaticItn = TAMIL_NADU_ITINERARIES.filter((i) => i.publication_status === 'published');

await test('database: inactive, draft and database-only treks are not listed; database slug wins', async () => {
  const fetchImpl = mockFetch({
    treks: [
      { id: 'kudremukh', slug: 'kudremukh', is_active: false, publication_status: 'published', updated_at: '2026-07-17T00:00:00Z' },
      { id: 'coorg', slug: 'coorg', is_active: true, publication_status: 'draft' },
      { id: 'netravati', slug: 'netravati-peak', is_active: true, publication_status: 'published', updated_at: '2026-11-02T10:00:00Z' },
      { id: 'dudhsagar', slug: 'dudhsagar', is_active: true, publication_status: 'published' }
    ],
    destinations: [],
    itineraries: []
  });
  const r = await collectSitemapEntries({ useDatabase: true, fetchImpl, ...MOCK });
  const locs = r.entries.map((e) => e.loc);
  assert.equal(r.source, 'static catalogue + production database');
  assert.equal(r.warning, null);
  assert.equal(r.counts.excludedTreks, 2);
  assert.ok(!locs.includes(`${SITE_ORIGIN}/experiences/kudremukh`), 'inactive trek left out');
  assert.ok(!locs.includes(`${SITE_ORIGIN}/experiences/coorg`), 'draft trek left out');
  assert.ok(!locs.includes(`${SITE_ORIGIN}/experiences/dudhsagar`), 'database-only trek is not rendered by the app, so not listed');
  assert.ok(!locs.includes(`${SITE_ORIGIN}/experiences/netravati`));
  assert.deepEqual(r.entries.find((e) => e.loc.endsWith('/experiences/netravati-peak')), { loc: `${SITE_ORIGIN}/experiences/netravati-peak`, lastmod: '2026-11-02' });
  assert.ok(!locs.includes(`${SITE_ORIGIN}/destinations/dst-kudremukh`), 'explorer place with no listed trek left out');
  assert.ok(!locs.includes(`${SITE_ORIGIN}/destinations/dst-coorg`));
  assert.ok(locs.includes(`${SITE_ORIGIN}/destinations/ka-chikkamagaluru`), 'district with other treks kept');
  assert.equal(fetchImpl.calls.length, 4, 'three table reads + the hidden-trips lookup');
  for (const call of fetchImpl.calls) {
    assert.ok(call.url.startsWith(`${MOCK.supabaseUrl}/rest/v1/`)
      && (/select=/.test(call.url) || call.url.endsWith('/rest/v1/rpc/get_hidden_trek_ids')), 'read-only REST select or hidden-ids lookup');
    assert.equal(call.init.method, undefined, 'GET only');
    assert.equal(call.init.headers.apikey, MOCK.anonKey);
  }
});

await test('database: unpublished trips (hidden ids) and Coming Soon trips are not listed', async () => {
  const fetchImpl = mockFetch({
    treks: [
      { id: 'bandaje', slug: 'bandaje', is_active: true, publication_status: 'published', availability_status: 'coming_soon' },
      { id: 'kudremukh', slug: 'kudremukh', is_active: true, publication_status: 'published', availability_status: 'available', bookable: false }
    ],
    destinations: [],
    itineraries: [],
    // Visitors cannot read an unpublished row; the step-50 feed names it.
    get_hidden_trek_ids: ['coorg']
  });
  const r = await collectSitemapEntries({ useDatabase: true, fetchImpl, ...MOCK });
  const locs = r.entries.map((e) => e.loc);
  assert.ok(!locs.includes(`${SITE_ORIGIN}/experiences/coorg`), 'unpublished trip (only in the hidden-ids feed) left out');
  assert.ok(!locs.includes(`${SITE_ORIGIN}/experiences/bandaje`), 'Coming Soon trip left out');
  assert.ok(locs.includes(`${SITE_ORIGIN}/experiences/kudremukh`), 'published (listed, not bookable) trip stays');
  assert.equal(r.counts.excludedTreks, 1);
  assert.equal(r.counts.comingSoonTreks, 1);
  // Before step 50 the feed answers 404: nothing extra is hidden and the build does not fail.
  const before50 = async (url, init) => (url.endsWith('/rpc/get_hidden_trek_ids')
    ? { ok: false, status: 404, json: async () => ({ code: 'PGRST202' }) }
    : mockFetch({ treks: [], destinations: [], itineraries: [] })(url, init));
  const r2 = await collectSitemapEntries({ useDatabase: true, fetchImpl: before50, ...MOCK });
  assert.equal(r2.warning, null);
  assert.ok(r2.entries.some((e) => e.loc === `${SITE_ORIGIN}/experiences/coorg`));
});

await test('database: state guides use published rows and drop drafts, regions and in- rows', async () => {
  const [d0, d1] = tnStaticDest;
  const [i0] = tnStaticItn;
  const fetchImpl = mockFetch({
    treks: [],
    destinations: [
      { id: d1.id, slug: d1.slug, state_code: 'TN', publication_status: 'published', place_type: 'destination', updated_at: '2026-12-06T08:00:00Z' },
      { id: d0.id, slug: d0.slug, state_code: 'TN', publication_status: 'draft', place_type: 'destination' },
      { id: 'tn-db-only', slug: 'tn-db-only-place', state_code: 'TN', publication_status: 'published', place_type: 'destination', updated_at: '2026-12-01' },
      { id: 'tn-region', slug: 'tamil-nadu-region', state_code: 'TN', publication_status: 'published', place_type: 'region' },
      { id: 'in-tn-x', slug: 'in-row', state_code: 'TN', publication_status: 'published', place_type: 'destination' }
    ],
    itineraries: [
      { id: i0.id, slug: i0.slug, state_code: 'TN', publication_status: 'archived' },
      { id: 'tn-itn-db', slug: 'tn-db-only-route', state_code: 'TN', publication_status: 'published', updated_at: '2026-12-03' }
    ]
  });
  const r = await collectSitemapEntries({ useDatabase: true, fetchImpl, ...MOCK });
  const locs = r.entries.map((e) => e.loc);
  const tn = (s) => `${SITE_ORIGIN}/tamil-nadu/${s}`;
  assert.ok(!locs.includes(tn(`destinations/${d0.slug}`)), 'draft destination left out');
  assert.deepEqual(r.entries.find((e) => e.loc === tn(`destinations/${d1.slug}`)), { loc: tn(`destinations/${d1.slug}`), lastmod: '2026-12-06' });
  assert.ok(locs.includes(tn('destinations/tn-db-only-place')), 'published database-only destination listed');
  assert.ok(!locs.includes(tn('destinations/tamil-nadu-region')) && !locs.includes(tn('destinations/in-row')));
  assert.ok(!locs.includes(tn(`itineraries/${i0.slug}`)), 'archived itinerary left out');
  assert.ok(locs.includes(tn('itineraries/tn-db-only-route')));
  assert.equal(r.counts.stateDestinations, offline.counts.stateDestinations - 1 + 1);
  assert.equal(r.counts.stateItineraries, offline.counts.stateItineraries - 1 + 1);
  // Kerala had no rows in this response: its static guide is listed unchanged.
  assert.equal(locs.filter((l) => l.startsWith(`${SITE_ORIGIN}/kerala/`)).length, offlineLocs.filter((l) => l.startsWith(`${SITE_ORIGIN}/kerala/`)).length);
});

await test('database failures fall back to the static catalogue without leaking settings', async () => {
  const cases = {
    'network error': Object.assign(async () => { throw new TypeError(`fetch failed for ${MOCK.supabaseUrl}?apikey=${MOCK.anonKey}`); }, {}),
    'HTTP 401': mockFetch({}, { status: 401 }),
    'HTTP 503': mockFetch({}, { status: 503 }),
    'non-array body': async () => ({ ok: true, status: 200, json: async () => ({ message: 'x' }) }),
    timeout: (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
  };
  for (const [label, fetchImpl] of Object.entries(cases)) {
    const r = await collectSitemapEntries({ useDatabase: true, fetchImpl, timeoutMs: 50, ...MOCK });
    assert.equal(r.source, 'static catalogue', label);
    assert.match(r.warning || '', /static catalogue used/, label);
    assert.ok(!r.warning.includes(MOCK.anonKey) && !r.warning.includes('mock-project'), `${label}: warning hides URL and key`);
    assert.deepEqual(r.entries.map((e) => e.loc), offlineLocs, label);
  }
  const missing = await collectSitemapEntries({ useDatabase: true, fetchImpl: mockFetch({}) });
  assert.match(missing.warning, /settings missing/);
  assert.deepEqual(missing.entries.map((e) => e.loc), offlineLocs);
});

// ---------------------------------------------------------------- robots.txt, index.html, wiring
await test('robots.txt: absolute sitemap, staff portals disallowed, customer pages crawlable (noindex header), public pages open', () => {
  const robots = read('public/robots.txt');
  const lines = robots.split(/\r?\n/).map((l) => l.trim());
  assert.ok(lines.includes('User-agent: *'));
  assert.ok(lines.includes(`Sitemap: ${SITE_ORIGIN}/sitemap.xml`));
  assert.equal(lines.filter((l) => /^sitemap:/i.test(l)).length, 1);
  const disallow = lines.filter((l) => /^disallow:/i.test(l)).map((l) => l.replace(/^disallow:\s*/i, ''));
  assert.deepEqual([...disallow].sort(), [...ROBOTS_DISALLOW_PREFIXES].sort(), 'only the staff portals are disallowed');
  for (const p of ROBOTS_DISALLOW_PREFIXES) assert.ok(PRIVATE_PATH_PREFIXES.includes(p), `${p} is also private`);
  // A blocked page cannot show its noindex to a crawler ("Indexed, though blocked by robots.txt"):
  // customer pages are crawlable and carry X-Robots-Tag: noindex instead.
  const vercelHeaders = JSON.parse(read('vercel.json')).headers;
  for (const p of PRIVATE_PATH_PREFIXES.filter((x) => !ROBOTS_DISALLOW_PREFIXES.includes(x))) {
    const noindexFor = (u) => vercelHeaders.some((h) => vercelSourceToRegExp(h.source).test(u) && h.headers.some((x) => x.key === 'X-Robots-Tag' && /noindex/.test(x.value)));
    assert.ok(noindexFor(p), `${p} sends X-Robots-Tag: noindex`);
    assert.ok(vercelHeaders.some((h) => vercelSourceToRegExp(h.source).test(`${p}/x`) && h.headers.some((x) => x.key === 'X-Robots-Tag' && /noindex/.test(x.value))), `${p}/… sends X-Robots-Tag: noindex`);
  }
  assert.ok(!vercelHeaders.some((h) => h.headers.some((x) => x.key === 'X-Robots-Tag') && (vercelSourceToRegExp(h.source).test('/experiences/kudremukh') || vercelSourceToRegExp(h.source).test('/searching-for-treks'))), 'no noindex header on public pages');
  assert.ok(!disallow.includes('/') && !disallow.includes(''), 'site not blocked');
  for (const d of disallow) {
    assert.ok(!/^\/(assets|images|videos|fonts)/.test(d), `assets not blocked: ${d}`);
    for (const loc of offlineLocs) assert.ok(!loc.slice(SITE_ORIGIN.length).startsWith(d), `${loc} blocked by ${d}`);
  }
  assert.ok(!/[^\x09\x0a\x0d\x20-\x7e]/.test(robots), 'ASCII only');
});

await test('index.html: no static canonical, production host in social and structured data', () => {
  const html = read('index.html');
  assert.ok(!/rel="canonical"/.test(html), 'canonical is set per route, never twice');
  assert.ok(!/property="og:url"/.test(html), 'og:url is set per route');
  assert.ok(!/vercel\.app/.test(html), 'no vercel.app URLs');
  assert.match(html, /<meta property="og:image" content="https:\/\/antharikshatrekkers\.com\/images\/logo\.png" \/>/);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/antharikshatrekkers\.com\/images\/logo\.png" \/>/);
  const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
  assert.equal(ld.url, `${SITE_ORIGIN}/`);
  assert.equal(ld.logo, `${SITE_ORIGIN}/images/logo.png`);
  assert.ok(!/name="robots"[^>]*noindex/.test(html), 'public shell is not noindex');
  assert.ok(fs.existsSync(path.join(ROOT, 'public/images/logo.png')), 'og:image file exists');
});

await test('wiring: plugin in vite.config.js, SeoManager mounted, portals marked noindex, no static copy', () => {
  assert.match(read('vite.config.js'), /plugins: \[react\(\), devOriginPlugin\(DEV_PORT\), sitemapPlugin\(\)\]/);
  assert.match(routerSource, /<ScrollManager \/>\s*<SeoManager \/>\s*<Routes>/);
  assert.match(read('src/App.jsx'), /if \(isAdmin \|\| isLead\) applyRouteSeo\(document, window\.location\.pathname\);/);
  assert.ok(!fs.existsSync(path.join(ROOT, 'public/sitemap.xml')), 'one implementation: generated at build time only');
  const vercel = JSON.parse(read('vercel.json'));
  const rules = [...(vercel.rewrites || []), ...(vercel.redirects || []), ...(vercel.routes || [])];
  assert.ok(rules.every((r) => !/sitemap|robots/.test(JSON.stringify(r))), 'no rule rewrites sitemap.xml or robots.txt');
  // Only real routes are rewritten to the app; anything else falls through to 404.html (HTTP 404).
  const rewrites = vercel.rewrites.map((r) => ({ ...r, re: vercelSourceToRegExp(r.source) }));
  // /index.html is not served while cleanUrls is on (it redirects to "/"): live rewrites to it answered 404.
  assert.ok(rewrites.every((r) => r.destination === '/app-shell'));
  const routed = (u) => rewrites.some((r) => r.re.test(u));
  for (const p of routePaths) {
    if (p === '*') continue;
    const u = samplePath(p);
    if (REDIRECT_PATHS.includes(u)) continue;
    assert.ok(routed(u), `${u} is rewritten to the app`);
  }
  for (const portal of ['/control-room', '/control-room/setup', '/antariksha-control-panel', '/trek-lead', '/lead-portal/x/y']) assert.ok(routed(portal), portal);
  for (const missing of ['/no-such-page', '/experiences/a/b', '/kerala/unknown-section', '/assets/app.js', '/treks/kudremukh', '/images/missing.webp']) {
    assert.ok(!routed(missing), `${missing} is not rewritten (404)`);
  }
  assert.equal(vercel.trailingSlash, false, 'one URL per page: trailing slashes redirect');
  for (const p of REDIRECT_PATHS) {
    assert.ok(vercel.redirects.some((r) => r.source === p && r.permanent === true && !r.has), `${p} redirects permanently on the server`);
  }
  const hostRedirect = vercel.redirects.find((r) => r.has?.some((h) => h.type === 'host' && h.value === 'anthariksha-trekkers.vercel.app'));
  assert.ok(hostRedirect && hostRedirect.permanent === true && hostRedirect.destination.startsWith(`${SITE_ORIGIN}/`), 'vercel.app host redirects to the production domain');
  assert.match(read('scripts/sitemapPlugin.mjs'), /await writeUtilityShells\(\{ outDir \}\);[\s\S]*await prerenderSitemapRoutes/, 'build writes 404.html and app-shell.html before the homepage text');
  const plugin = read('scripts/sitemapPlugin.mjs') + read('scripts/sitemap.mjs');
  assert.ok(!/console\.(log|warn|error)\([^)]*(anonKey|supabaseUrl|VITE_SUPABASE|env\.)/.test(plugin), 'never logs settings');
});

await test('applyRouteSeo keeps one canonical / og:url / robots tag per route', () => {
  const doc = fakeDocument([
    { tag: 'link', attrs: { rel: 'canonical', href: 'https://example.invalid/' } },
    { tag: 'link', attrs: { rel: 'canonical', href: 'https://example.invalid/dup' } },
    { tag: 'meta', attrs: { name: 'robots', content: 'noindex' } }
  ]);
  applyRouteSeo(doc, '/experiences/kudremukh', '?x=1');
  assert.deepEqual(doc.find('link', 'rel', 'canonical').map((e) => e.attrs.href), [`${SITE_ORIGIN}/experiences/kudremukh`]);
  assert.deepEqual(doc.find('meta', 'property', 'og:url').map((e) => e.attrs.content), [`${SITE_ORIGIN}/experiences/kudremukh`]);
  assert.equal(doc.find('meta', 'name', 'robots').length, 0);
  applyRouteSeo(doc, '/my-bookings');
  assert.equal(doc.find('link', 'rel', 'canonical').length, 0);
  assert.deepEqual(doc.find('meta', 'name', 'robots').map((e) => e.attrs.content), ['noindex, nofollow']);
  applyRouteSeo(doc, '/no-such-page');
  assert.deepEqual(doc.find('meta', 'name', 'robots').map((e) => e.attrs.content), ['noindex']);
  applyRouteSeo(doc, '/');
  assert.deepEqual(doc.find('link', 'rel', 'canonical').map((e) => e.attrs.href), [`${SITE_ORIGIN}/`]);
  assert.equal(doc.find('meta', 'name', 'robots').length, 0);
  assert.equal(doc.find('meta', 'property', 'og:url').length, 1);
});

if (process.env.SEO_CHECK_DIST === '1') {
  await test('built dist/sitemap.xml and dist/robots.txt', () => {
    const xml = read('dist/sitemap.xml');
    assert.ok(xml.startsWith(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="${SITEMAP_NAMESPACE}">`));
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    assert.ok(locs.length >= offlineLocs.length - 10, `${locs.length} URLs`);
    assert.equal(new Set(locs).size, locs.length);
    for (const loc of locs) assert.equal(routeSeo(loc.slice(SITE_ORIGIN.length)).canonical, loc);
    assert.equal(read('dist/robots.txt'), read('public/robots.txt'));
    for (const f of ['dist/404.html', 'dist/app-shell.html']) {
      const html = read(f);
      assert.match(html, /<meta name="robots" content="noindex/, `${f} is noindex`);
      assert.ok(html.includes('<div id="root"></div>') && /<script type="module"/.test(html), `${f} starts the app`);
      assert.ok(!/rel="canonical"|data-prerender/.test(html), `${f} carries no page content or canonical`);
    }
    console.log(`  dist/sitemap.xml: ${locs.length} URLs`);
  });

  await test('pre-rendered dist HTML files exist for sitemap routes with unique title, description, canonical, and H1', () => {
    assert.ok(JSON.parse(read('vercel.json')).cleanUrls === true, 'vercel cleanUrls enabled for static .html routing');
    const seenTitles = new Set();
    const seenDescs = new Set();
    const xml = read('dist/sitemap.xml');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    let checked = 0;
    for (const loc of locs) {
      const p = loc.slice(SITE_ORIGIN.length) || '/';
      const fileRel = p === '/' ? 'dist/index.html' : `dist/${p.slice(1)}.html`;
      assert.ok(fs.existsSync(path.join(ROOT, fileRel)), `missing pre-rendered HTML: ${fileRel}`);
      const html = read(fileRel);
      assert.ok(html.includes('data-prerender="true"') && /<h1>[^<]+<\/h1>/.test(html), `empty HTML body in ${fileRel}`);
      assert.ok(!/Loading destination guide|Loading curated itinerary/.test(html), `loading placeholder leaked in ${fileRel}`);
      const title = /<title>([^<]+)<\/title>/.exec(html)?.[1] || '';
      const desc = /<meta name="description" content="([^"]+)"/.exec(html)?.[1] || '';
      assert.ok(title.length >= 12 && desc.length >= 50, `thin meta tags in ${fileRel}`);
      seenTitles.add(title);
      seenDescs.add(desc);
      assert.equal(html.split(`<link rel="canonical" href="${loc}" />`).length, 2, `one canonical in ${fileRel}`);
      checked += 1;
    }
    assert.equal(seenTitles.size, checked, 'every sitemap route must have a unique <title>');
    assert.equal(seenDescs.size, checked, 'every sitemap route must have a unique <meta name="description">');
    console.log(`  pre-rendered & verified ${checked}/${locs.length} static HTML pages`);
  });
}

function fakeDocument(initial) {
  const head = { children: [] };
  const make = (tag, attrs = {}) => {
    const el = {
      tag,
      attrs: { ...attrs },
      setAttribute(k, v) { el.attrs[k] = String(v); },
      remove() { head.children = head.children.filter((c) => c !== el); }
    };
    return el;
  };
  const parse = (sel) => {
    const m = /^(\w+)\[(\w+)="([^"]+)"\]$/.exec(sel);
    return (el) => el.tag === m[1] && el.attrs[m[2]] === m[3];
  };
  head.querySelector = (sel) => head.children.find(parse(sel)) || null;
  head.querySelectorAll = (sel) => head.children.filter(parse(sel));
  head.appendChild = (el) => { head.children.push(el); return el; };
  for (const i of initial) head.children.push(make(i.tag, i.attrs));
  return {
    head,
    createElement: (tag) => make(tag),
    find: (tag, k, v) => head.children.filter((c) => c.tag === tag && c.attrs[k] === v)
  };
}

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
