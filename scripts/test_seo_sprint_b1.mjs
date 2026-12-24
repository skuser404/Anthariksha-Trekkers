/**
 * SEO Sprint B1 regression checks (no network, no database, no browser):
 *   B1-1 one title/description builder for the state travel guides, used by both
 *        scripts/prerender.mjs and the state_tourism pages;
 *   B1-2 no repeated district in a title ("…, Madurai" after "Madurai Meenakshi…");
 *   B1-3 static destination and itinerary pages link their neighbours, as the app does;
 *   B1-4 static destination H1 = the app's page heading (the place name);
 *   B1-5 fixed pages link the priority treks (Kudremukh, Netravati, Kyatanamakki) statically.
 * Run: node scripts/test_seo_sprint_b1.mjs [distDir]
 * With a built dist (default ./dist) it also checks every prerendered sitemap page.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stateDestinationSeo, stateItinerarySeo, stateLandingSeo, stateItinerariesSeo, brandTitle } from '../src/config/seoMeta.js';
import { resolvePagePayload, featuredTreks, PRIORITY_TREK_IDS } from './prerender.mjs';
import { TREKS } from '../src/data/trekCatalog.js';
import { TAMIL_NADU_DESTINATIONS } from '../src/data/tamilNaduDestinations.js';
import { TAMIL_NADU_ITINERARIES } from '../src/data/tamilNaduItineraries.js';
import { KERALA_DESTINATIONS } from '../src/data/keralaDestinations.js';
import { KERALA_ITINERARIES } from '../src/data/keralaItineraries.js';
import { MAHARASHTRA_DESTINATIONS } from '../src/data/maharashtraDestinations.js';
import { MAHARASHTRA_ITINERARIES } from '../src/data/maharashtraItineraries.js';
import { ANDHRA_PRADESH_DESTINATIONS } from '../src/data/andhraPradeshDestinations.js';
import { ANDHRA_PRADESH_ITINERARIES } from '../src/data/andhraPradeshItineraries.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const TITLE_MAX = 60;
const DESC_MAX = 158;
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try { await fn(); passed += 1; console.log(`PASS: ${name}`); }
  catch (err) { failed += 1; console.error(`FAIL: ${name}\n  ${err.message}`); }
}

const pub = (list) => list.filter((d) => d.publication_status === 'published' && d.place_type !== 'region');
const STATES = [
  { prefix: '/tamil-nadu', name: 'Tamil Nadu', dest: pub(TAMIL_NADU_DESTINATIONS), itn: TAMIL_NADU_ITINERARIES.filter((i) => i.publication_status === 'published') },
  { prefix: '/kerala', name: 'Kerala', dest: pub(KERALA_DESTINATIONS), itn: KERALA_ITINERARIES.filter((i) => i.publication_status === 'published') },
  { prefix: '/maharashtra', name: 'Maharashtra', dest: pub(MAHARASHTRA_DESTINATIONS), itn: MAHARASHTRA_ITINERARIES.filter((i) => i.publication_status === 'published') },
  { prefix: '/andhra-pradesh', name: 'Andhra Pradesh', dest: pub(ANDHRA_PRADESH_DESTINATIONS), itn: ANDHRA_PRADESH_ITINERARIES.filter((i) => i.publication_status === 'published') }
];
const stripBrand = (t) => t.replace(/ \| Anthariksha Trekkers$/, '');

/* ---------- B1-1 / B1-2: builders ---------- */
await test('B1-2 district already in the name is not repeated; the state is used instead', () => {
  const seo = stateDestinationSeo({ name: 'Madurai Meenakshi Temple & Historic Core', district: 'Madurai', short_summary: 'x' }, 'Tamil Nadu');
  assert.equal(stripBrand(seo.title), 'Madurai Meenakshi Temple & Historic Core, Tamil Nadu');
  assert.match(seo.description, /^Madurai Meenakshi Temple & Historic Core in Tamil Nadu: x$/);
  assert.equal(seo.h1, 'Madurai Meenakshi Temple & Historic Core');
});

await test('B1-2 a short title keeps the district and gets the brand when it fits', () => {
  const seo = stateDestinationSeo({ name: 'Gingee Fort', district: 'Villupuram' }, 'Tamil Nadu');
  assert.equal(seo.title, 'Gingee Fort, Villupuram | Anthariksha Trekkers');
  assert.match(seo.description, /^Gingee Fort in Villupuram, Tamil Nadu: /);
});

await test('B1-2 a long name falls back to a shorter variant, never a longer one', () => {
  const name = 'Maredumilli Eco-Forest, Jalatarangini & Amruthadhara';
  const seo = stateDestinationSeo({ name, district: 'Alluri Sitharama Raju' }, 'Andhra Pradesh');
  assert.ok(seo.title.length <= TITLE_MAX, seo.title);
  assert.ok(seo.title.startsWith(name), seo.title);
});

await test('B1-1 every published state destination: title within limit or the bare name, no repeated district, description within limit', () => {
  const problems = [];
  for (const s of STATES) {
    for (const d of s.dest) {
      const seo = stateDestinationSeo(d, s.name);
      const t = stripBrand(seo.title);
      if (seo.title.length > TITLE_MAX && t !== d.name.trim()) problems.push(`${d.slug}: long title "${seo.title}"`);
      const parts = t.split(',').map((x) => x.trim().toLowerCase());
      if (parts.length > 1 && parts[0].includes(parts[parts.length - 1])) problems.push(`${d.slug}: repeated place "${t}"`);
      if (seo.description.length > DESC_MAX) problems.push(`${d.slug}: description ${seo.description.length} chars`);
      if (!seo.description.startsWith(d.name.trim())) problems.push(`${d.slug}: description does not start with the name`);
    }
  }
  assert.deepEqual(problems, []);
});

await test('B1-1 every published state itinerary, landing and index page: titles and descriptions within limits', () => {
  const problems = [];
  for (const s of STATES) {
    for (const i of s.itn) {
      const seo = stateItinerarySeo(i, s.name);
      if (seo.title !== brandTitle(i.title.trim())) problems.push(`${i.slug}: title changed from brandTitle(title)`);
      if (seo.description.length > DESC_MAX) problems.push(`${i.slug}: description ${seo.description.length}`);
    }
    for (const seo of [stateLandingSeo(s.name, s.dest.length, s.itn.length), stateItinerariesSeo(s.name)]) {
      if (seo.description.length > DESC_MAX) problems.push(`${s.prefix}: description ${seo.description.length}`);
      if (!seo.title.includes(s.name)) problems.push(`${s.prefix}: title without the state name`);
    }
    if (/fact-verified/i.test(stateLandingSeo(s.name, 1, 1).description)) problems.push(`${s.prefix}: unverifiable claim in description`);
  }
  assert.deepEqual(problems, []);
});

await test('B1-1 no two state pages share a title or a description', () => {
  const titles = new Map();
  const descs = new Map();
  for (const s of STATES) {
    const all = [
      [s.prefix, stateLandingSeo(s.name, s.dest.length, s.itn.length)],
      [`${s.prefix}/itineraries`, stateItinerariesSeo(s.name)],
      ...s.dest.map((d) => [`${s.prefix}/destinations/${d.slug}`, stateDestinationSeo(d, s.name)]),
      ...s.itn.map((i) => [`${s.prefix}/itineraries/${i.slug}`, stateItinerarySeo(i, s.name)])
    ];
    for (const [p, seo] of all) {
      assert.ok(!titles.has(seo.title), `${p} and ${titles.get(seo.title)} share the title "${seo.title}"`);
      assert.ok(!descs.has(seo.description), `${p} and ${descs.get(seo.description)} share a description`);
      titles.set(seo.title, p);
      descs.set(seo.description, p);
    }
  }
});

/* ---------- prerender uses the builders ---------- */
await test('B1-1 prerendered state pages use the shared builders (title, description, H1)', () => {
  for (const s of STATES) {
    const land = resolvePagePayload(s.prefix);
    const ls = stateLandingSeo(s.name, s.dest.length, s.itn.length);
    assert.equal(land.title, ls.title, `${s.prefix} title`);
    assert.equal(land.description, ls.description, `${s.prefix} description`);
    const idx = resolvePagePayload(`${s.prefix}/itineraries`);
    assert.equal(idx.title, stateItinerariesSeo(s.name).title);
    assert.equal(idx.description, stateItinerariesSeo(s.name).description);
    for (const d of s.dest) {
      const p = resolvePagePayload(`${s.prefix}/destinations/${d.slug}`);
      const seo = stateDestinationSeo(d, s.name);
      assert.equal(p.title, seo.title, `${d.slug} title`);
      assert.equal(p.description, seo.description, `${d.slug} description`);
      const h1 = /<h1>([^<]*)<\/h1>/.exec(p.body)?.[1];
      assert.equal(h1, seo.h1.replace(/&/g, '&amp;'), `${d.slug} H1`);
    }
    for (const i of s.itn) {
      const p = resolvePagePayload(`${s.prefix}/itineraries/${i.slug}`);
      const seo = stateItinerarySeo(i, s.name);
      assert.equal(p.title, seo.title, `${i.slug} title`);
      assert.equal(p.description, seo.description, `${i.slug} description`);
    }
  }
});

await test('B1-3 static destination pages link nearby stops and covering itineraries when the data has them', () => {
  let withNearby = 0;
  let withCovering = 0;
  for (const s of STATES) {
    const slugs = new Set(s.dest.map((d) => d.slug));
    for (const d of s.dest) {
      const body = resolvePagePayload(`${s.prefix}/destinations/${d.slug}`).body;
      const nearby = (d.nearby_slugs || []).filter((x) => slugs.has(x));
      for (const n of nearby) assert.ok(body.includes(`href="${s.prefix}/destinations/${n}"`), `${d.slug} → ${n}`);
      if (nearby.length) withNearby += 1;
      const covering = s.itn.filter((i) => i.primary_destination_slug === d.slug || (i.days || []).some((x) => (x.stops || []).some((st) => st.destination_slug === d.slug)));
      for (const i of covering) assert.ok(body.includes(`href="${s.prefix}/itineraries/${i.slug}"`), `${d.slug} → ${i.slug}`);
      if (covering.length) withCovering += 1;
    }
  }
  console.log(`  destinations with nearby links: ${withNearby}; with itinerary links: ${withCovering}`);
  assert.ok(withNearby > 0 && withCovering > 0);
});

await test('B1-3 static itinerary stops link their destination guide when one is published', () => {
  for (const s of STATES) {
    const slugs = new Set(s.dest.map((d) => d.slug));
    for (const i of s.itn) {
      const body = resolvePagePayload(`${s.prefix}/itineraries/${i.slug}`).body;
      for (const day of i.days || []) for (const st of day.stops || []) {
        if (st.destination_slug && slugs.has(st.destination_slug)) assert.ok(body.includes(`href="${s.prefix}/destinations/${st.destination_slug}"`), `${i.slug} → ${st.destination_slug}`);
      }
    }
  }
});

await test('B1-5 fixed pages keep the first 12 featured treks and add the priority treks', () => {
  const ids = featuredTreks().map((t) => t.id);
  assert.deepEqual(ids.slice(0, 12), TREKS.slice(0, 12).map((t) => t.id), 'first 12 unchanged');
  for (const id of PRIORITY_TREK_IDS) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length, 'no duplicates');
  for (const p of ['/about', '/faq', '/contact', '/pricing']) {
    const body = resolvePagePayload(p).body;
    for (const id of PRIORITY_TREK_IDS) {
      const t = TREKS.find((x) => x.id === id);
      assert.ok(body.includes(`href="/experiences/${t.slug || t.id}"`), `${p} → ${id}`);
    }
  }
  const all = resolvePagePayload('/experiences').body;
  for (const t of TREKS) assert.ok(all.includes(`href="/experiences/${t.slug || t.id}"`), `/experiences lists ${t.id}`);
});

/* ---------- the running app uses the same builders ---------- */
await test('B1-1 state_tourism pages call the shared builders and no longer build their own text', () => {
  const P = 'src/modules/state_tourism/pages/';
  const expect = {
    'StateDestinationDetailPage.jsx': 'stateDestinationSeo(destination, cfg.name)',
    'StateItineraryDetailPage.jsx': 'stateItinerarySeo(itinerary, cfg.name)',
    'StateLandingPage.jsx': 'stateLandingSeo(cfg.name,',
    'StateItinerariesPage.jsx': 'stateItinerariesSeo(cfg.name)'
  };
  for (const [f, call] of Object.entries(expect)) {
    const src = read(P + f);
    assert.ok(src.includes(call), `${f}: ${call}`);
    assert.ok(src.includes("from '../../../config/seoMeta.js'"), `${f}: import`);
  }
  assert.ok(!/description:\s*cfg\.heroIntro/.test(read(P + 'StateLandingPage.jsx')), 'landing description no longer uses heroIntro');
  assert.ok(!read(P + 'StateDestinationDetailPage.jsx').includes('travel guide, best season, access details & curated circuits'), 'old inline description removed');
});

/* ---------- Built pages (optional) ---------- */
const dist = path.resolve(process.argv[2] || path.join(ROOT, 'dist'));
if (fs.existsSync(path.join(dist, 'sitemap.xml'))) {
  await test('Built pages: every static internal link points at a sitemap page; state guides have more than one static inbound link', () => {
    const locs = [...fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    const set = new Set(locs);
    const inbound = new Map(locs.map((p) => [p, new Set()]));
    const broken = [];
    const titles = new Map();
    for (const p of locs) {
      const html = fs.readFileSync(path.join(dist, p === '/' ? 'index.html' : `${p.slice(1)}.html`), 'utf8');
      const title = /<title>([^<]*)<\/title>/.exec(html)?.[1];
      assert.ok(!titles.has(title), `${p} and ${titles.get(title)} share the title "${title}"`);
      titles.set(title, p);
      const root = html.split('<div id="root">')[1] || '';
      for (const m of root.matchAll(/<a [^>]*href="(\/[^"#?]*)"/g)) {
        const to = m[1].replace(/\/$/, '') || '/';
        if (!set.has(to)) broken.push(`${p} → ${to}`);
        else if (to !== p) inbound.get(to).add(p);
      }
    }
    assert.deepEqual(broken, []);
    const state = locs.filter((p) => /^\/(tamil-nadu|kerala|maharashtra|andhra-pradesh)\/(destinations|itineraries)\//.test(p));
    const counts = state.map((p) => inbound.get(p).size).sort((a, b) => a - b);
    const one = state.filter((p) => inbound.get(p).size <= 1);
    console.log(`  state guide pages: ${state.length}; static inbound links min ${counts[0]}, median ${counts[counts.length >> 1]}, max ${counts[counts.length - 1]}; with ≤1: ${one.length}`);
    assert.ok(counts[counts.length >> 1] > 1, 'median static inbound links above 1');
  });
} else {
  console.log(`SKIP: built-page checks (no sitemap.xml in ${dist}; run npm run build:staging first)`);
}

console.log(`\n${failed ? 'FAILURES' : 'ALL PASSED'}: ${passed} passed, ${failed} failed.`);
if (failed) process.exit(1);
