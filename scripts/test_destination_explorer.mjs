/**
 * Destination explorer, navigation, photo licensing and environment/admin
 * access checks (local only — no network, no database).
 *   npm run test:destinations
 * Browser checks (1440×900, 768×1024, 375×812) are run separately with a
 * headless Chromium against the staging build; see
 * docs/enterprise/DESTINATION_EXPLORER_AND_ADMIN_ACCESS_REPORT.md.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INDIA_STATES, INDIA_UNION_TERRITORIES, INDIA_REGIONS, INDIA_ZONES } from '../src/modules/destination_discovery/data/indiaRegions.js';
import {
  availableIndiaRegions, buildIndiaExplorer, buildInternationalExplorer, buildPopularDestinations, filterIndiaRegions,
  filterCountries, internationalCountryNames, summarizeIndia, EXPLORER_VIEWS
} from '../src/modules/destination_discovery/data/explorerData.js';
import { DESTINATION_PHOTOS, PHOTO_ALIASES, destinationPhoto } from '../src/modules/destination_discovery/data/destinationPhotos.js';
import { getPlaceSync, listPlacesSync, isWithin } from '../src/lib/geography.js';
import { TREK_LOCATIONS } from '../src/data/trekLocations.js';
import { DEFAULT_SECTION_ORDER, ALL_HOME_SECTION_KEYS, placeExplorerSection, FESTIVAL_BY_SLUG } from '../src/lib/themeCatalog.js';
import { sanitizeExperienceConfig } from '../src/lib/themeCore.js';
import { resolveBuildMode, validateViteEnvironment, buildEnvironmentInfo, PRODUCTION_SUPABASE_REF, STAGING_SUPABASE_REF } from './envGuard.mjs';
import { describeEnvironment, adminEnvironmentDiagnostic, maskRef } from '../src/lib/environment.js';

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

const block = (src, start) => {
  const i = src.indexOf(start);
  assert.ok(i >= 0, `missing ${start}`);
  return src.slice(i, src.indexOf('];', i) + 2);
};
const labels = (txt) => [...txt.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
const ROUTES = new Set(['/', ...[...read('src/app/AppRouter.jsx').matchAll(/path="([^"*:]+)"/g)].map((m) => `/${m[1]}`)]);
const STATE_NAMES = ['Tamil Nadu', 'Kerala', 'Maharashtra', 'Andhra Pradesh'];

// Experiences as the catalogue builds them (placeId from TREK_LOCATIONS).
const EXPERIENCES = Object.entries(TREK_LOCATIONS).map(([id, loc]) => ({
  slug: id, id, title: id, placeId: loc.place, image: '/images/web/ridge-peak-1600.webp', categories: loc.categories
}));

// ── 1. Navigation ─────────────────────────────────────────────────────────
await test('Primary navigation: Home, Explore, Destinations, Experiences, Offers, About Us, Contact — no individual states', () => {
  const nav = read('src/modules/design_team/header/navConfig.js');
  const primary = block(nav, 'export const PRIMARY_NAV = [');
  assert.deepEqual(labels(primary), ['Home', 'Explore', 'Destinations', 'Experiences', 'Offers', 'About Us', 'Contact']);
  assert.match(nav, /export const BOOK_A_TREK = \{ label: 'Book a Trek'/);
  const menus = block(nav, 'export const DESTINATION_MENU = [') + block(nav, 'export const EXPERIENCE_MENU = [') + primary;
  for (const s of STATE_NAMES) assert.ok(!menus.includes(s), `${s} is not in the header menus`);
});

await test('Destinations menu: Explore India, Indian States & Union Territories, International, Popular', () => {
  const nav = read('src/modules/design_team/header/navConfig.js');
  const menu = block(nav, 'export const DESTINATION_MENU = [');
  assert.deepEqual(labels(menu), ['Explore India', 'Indian States & Union Territories', 'International Destinations', 'Popular Destinations']);
  assert.match(menu, /to: '\/destinations\?view=india'/);
  assert.match(menu, /to: '\/destinations\?view=india#states-and-uts'/);
  assert.match(menu, /to: '\/destinations\?view=international'/);
  assert.match(menu, /to: '\/destinations\?view=popular'/);
});

await test('Every header and footer link points at a real route', () => {
  const nav = read('src/modules/design_team/header/navConfig.js');
  const header = read('src/modules/design_team/header/MainHeader.jsx');
  const targets = [
    ...[...nav.matchAll(/to: '([^']+)'/g)].map((m) => m[1]),
    ...[...header.matchAll(/to="([^"]+)"/g)].map((m) => m[1])
  ];
  assert.ok(targets.length > 20);
  for (const t of targets) {
    const pathname = t.split(/[?#]/)[0];
    assert.ok(ROUTES.has(pathname), `${t} → route ${pathname} exists`);
  }
});

await test('Header actions: Wishlist, Login / Register and Book a Trek on desktop and in the mobile drawer', () => {
  const header = read('src/modules/design_team/header/MainHeader.jsx');
  assert.equal((header.match(/to="\/wishlist"/g) || []).length, 2, 'wishlist in header and drawer');
  assert.equal((header.match(/Login \/ Register/g) || []).length >= 2, true);
  assert.equal((header.match(/to=\{BOOK_A_TREK\.to\}/g) || []).length, 2, 'Book a Trek in header and drawer');
  assert.match(header, /className="hidden xl:flex[^"]*"/, 'desktop navigation from 1280px');
  assert.match(header, /aria-expanded=\{drawer\}\s+aria-controls="mobile-nav"/, 'menu button controls the drawer');
  assert.match(header, /aria-expanded=\{open\}\s+aria-controls=\{panelId\}/, 'dropdown is a disclosure button');
  assert.match(header, /e\.key === 'Escape'/);
  assert.match(header, /\{PRIMARY_NAV\.map\(\(item, i\) =>/, 'drawer renders the same primary navigation');
});

await test('State pages, routes and content are kept — linked from the Browse Indian States selector and the explorer, not duplicated in footer Navigate', () => {
  const router = read('src/app/AppRouter.jsx');
  for (const slug of ['tamil-nadu', 'kerala', 'maharashtra', 'andhra-pradesh']) {
    assert.match(router, new RegExp(`path="${slug}"`));
    assert.match(router, new RegExp(`path="${slug}/destinations/:slug"`));
    assert.ok(fs.existsSync(path.join(ROOT, 'src/data', `${slug.replace(/-([a-z])/g, (_, c) => c.toUpperCase())}Destinations.js`)), `${slug} dataset kept`);
  }
  const footer = read('src/modules/design_team/footer/MainFooter.jsx');
  assert.match(footer, /Browse Indian States/);
  assert.match(footer, /FOOTER_INDIAN_STATES/);
  assert.doesNotMatch(footer, /STATE_GUIDE_LINKS\.map|TN Itineraries|Kerala Itineraries|MH Itineraries|AP Itineraries/);
  const india = buildIndiaExplorer(EXPERIENCES);
  for (const slug of ['tamil-nadu', 'kerala', 'maharashtra', 'andhra-pradesh']) {
    const r = india.find((x) => x.slug === slug);
    assert.equal(r.primaryLink.to, `/${slug}`, `${slug} card opens its state guide`);
  }
});

// ── 2. India: 28 states and 8 union territories ───────────────────────────
await test('India reference data: exactly 28 states and 8 union territories, official names, unique slugs', () => {
  assert.equal(INDIA_STATES.length, 28);
  assert.equal(INDIA_UNION_TERRITORIES.length, 8);
  const expectedStates = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'];
  const expectedUts = ['Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'];
  assert.deepEqual(INDIA_STATES.map((s) => s.name).sort(), expectedStates.sort());
  assert.deepEqual(INDIA_UNION_TERRITORIES.map((s) => s.name).sort(), expectedUts.sort());
  assert.equal(new Set(INDIA_REGIONS.map((r) => r.slug)).size, 36);
  assert.ok(INDIA_STATES.every((s) => s.type === 'state') && INDIA_UNION_TERRITORIES.every((u) => u.type === 'ut'));
  const zones = new Set(INDIA_ZONES.map((z) => z.key));
  for (const r of INDIA_REGIONS) {
    assert.ok(zones.has(r.zone), `${r.name} zone`);
    assert.ok(r.description.length > 30 && r.description.length < 140, `${r.name} description`);
  }
});

await test('India links reuse the existing systems: geography regions and the four state guides', () => {
  const tourism = read('src/lib/stateTourism.js');
  for (const r of INDIA_REGIONS) {
    if (r.geoId) {
      const p = getPlaceSync(r.geoId);
      assert.ok(p && p.type === 'region' && p.name === r.name, `${r.name} → geography ${r.geoId}`);
    }
    if (r.guideCode) {
      assert.match(tourism, new RegExp(`code: '${r.guideCode}',\\s+slug: '${r.slug}'`), `${r.name} guide ${r.guideCode}`);
    }
  }
  // Every geography region of India is represented.
  for (const p of listPlacesSync((x) => x.type === 'region' && isWithin(x.id, 'in'))) {
    assert.ok(INDIA_REGIONS.some((r) => r.geoId === p.id), `${p.name} has an explorer card`);
  }
  assert.deepEqual(INDIA_REGIONS.filter((r) => r.guideCode).map((r) => r.guideCode).sort(), ['AP', 'KL', 'MH', 'TN']);
});

await test('India counts come only from published trips and verified state guides', () => {
  const india = buildIndiaExplorer(EXPERIENCES);
  const ka = india.find((r) => r.slug === 'karnataka');
  const expectedKa = EXPERIENCES.filter((x) => isWithin(x.placeId, 'in-ka')).length;
  assert.equal(ka.tripCount, expectedKa);
  assert.ok(expectedKa > 10);
  assert.equal(india.find((r) => r.slug === 'kerala').tripCount, 1, 'Wayanad');
  assert.equal(india.find((r) => r.slug === 'himachal-pradesh').tripCount, 1, 'Manali');
  const total = india.reduce((n, r) => n + r.tripCount, 0);
  assert.equal(total, EXPERIENCES.filter((x) => isWithin(x.placeId, 'in')).length, 'every Indian trip counted once');
  // Without loaded guide stats no guide figures are shown; with them, the loader's numbers are used.
  assert.ok(india.filter((r) => r.hasGuide).every((r) => r.guide === null));
  const withGuides = buildIndiaExplorer(EXPERIENCES, { TN: { places: 36, itineraries: 10, placeNames: ['Meenakshi Amman Temple'] } });
  assert.equal(withGuides.find((r) => r.slug === 'tamil-nadu').guide.places, 36);
  // Regions with nothing published are "Planned on request" with a planner hand-off (no links).
  const request = india.filter((r) => r.status === 'request');
  assert.ok(request.length >= 25);
  assert.ok(request.every((r) => r.tripCount === 0 && !r.hasGuide));
  const card = read('src/modules/destination_discovery/components/RegionCard.jsx');
  assert.match(card, /queuePlannerPrefill\(\{ category: 'Trekking', destination: `\$\{region\.name\}, India` \}\)/);
  assert.match(card, /navigate\('\/contact#plan'\)/);
  // The demo geography is never shown as a figure.
  const page = read('src/modules/destination_discovery/pages/DestinationExplorerPage.jsx');
  assert.ok(!/directoryPlaces\.length/.test(page + read('src/modules/destination_discovery/data/explorerData.js').replace(/const directoryPlaces[\s\S]*?: \[\];/, '')));
});

// Published places include some still marked needs_verification; the explorer
// counts only verified ones (brief: "number of destinations where verified").
await test('State guide counts are the verified places and itineraries (local fallback: TN 32/10, KL 23/6, MH 28/7, AP 30/6)', async () => {
  const sets = [
    ['TN', 'tamilNaduDestinations.js', 'TAMIL_NADU_DESTINATIONS', 'tamilNaduItineraries.js', 'TAMIL_NADU_ITINERARIES', 32, 36, 10],
    ['KL', 'keralaDestinations.js', 'KERALA_DESTINATIONS', 'keralaItineraries.js', 'KERALA_ITINERARIES', 23, 28, 6],
    ['MH', 'maharashtraDestinations.js', 'MAHARASHTRA_DESTINATIONS', 'maharashtraItineraries.js', 'MAHARASHTRA_ITINERARIES', 28, 30, 7],
    ['AP', 'andhraPradeshDestinations.js', 'ANDHRA_PRADESH_DESTINATIONS', 'andhraPradeshItineraries.js', 'ANDHRA_PRADESH_ITINERARIES', 30, 30, 6]
  ];
  for (const [code, dFile, dName, iFile, iName, places, published, itins] of sets) {
    const d = (await import(`../src/data/${dFile}`))[dName];
    const i = (await import(`../src/data/${iFile}`))[iName];
    const live = d.filter((x) => x.publication_status === 'published' && x.place_type !== 'region');
    const verified = live.filter((x) => (x.verification_status || 'verified') === 'verified');
    assert.equal(live.length, published, `${code} published places`);
    assert.equal(verified.length, places, `${code} verified places (unverified ones are not counted)`);
    assert.equal(i.filter((x) => x.publication_status === 'published').length, itins, `${code} itineraries`);
  }
  const data = read('src/modules/destination_discovery/data/explorerData.js');
  assert.match(data, /await import\('\.\.\/\.\.\/\.\.\/lib\/stateTourism\.js'\)/, 'guide data loads on demand');
  assert.match(data, /mod\.fetchStateCatalog\(cfg\.code\)/, 'same cached Supabase + verified-local pipeline as the state pages');
  assert.match(data, /\(d\.verification_status \|\| 'verified'\) === 'verified'/);
});

await test('Explorer search and filters: names, aliases, places, regions and availability', () => {
  const india = buildIndiaExplorer(EXPERIENCES, { KL: { places: 28, itineraries: 6, placeNames: ['Alleppey Backwaters'] } });
  const find = (q) => filterIndiaRegions(india, { q }).map((r) => r.slug);
  assert.ok(find('munnar').includes('kerala'));
  assert.ok(find('Pondicherry').includes('puducherry'));
  assert.ok(find('kudremukh').includes('karnataka'), 'trailhead names find their state');
  assert.ok(find('Orissa').includes('odisha'));
  assert.ok(find('J&K').includes('jammu-kashmir'));
  assert.ok(find('dzukou').includes('nagaland'));
  assert.ok(find('Alleppey Backwaters').includes('kerala'), 'guide place names are searchable once loaded');
  assert.deepEqual(find('zzzz-nowhere'), []);
  assert.deepEqual(filterIndiaRegions(india, { zone: 'north-east' }).map((r) => r.slug).sort(),
    ['arunachal-pradesh', 'assam', 'manipur', 'meghalaya', 'mizoram', 'nagaland', 'sikkim', 'tripura']);
  assert.deepEqual(filterIndiaRegions(india, { status: 'guide' }).map((r) => r.slug).sort(), ['andhra-pradesh', 'kerala', 'maharashtra', 'tamil-nadu']);
  assert.ok(filterIndiaRegions(india, { status: 'trips' }).every((r) => r.tripCount > 0));
  const sum = summarizeIndia(india);
  assert.deepEqual([sum.states, sum.uts, sum.withGuides], [28, 8, 4]);
});

await test('Explorer shows only states / UTs with tourism content (trips or a state guide): Haryana, Jharkhand and the rest are hidden', () => {
  const shown = availableIndiaRegions(buildIndiaExplorer(EXPERIENCES));
  assert.ok(shown.every((r) => r.tripCount > 0 || r.hasGuide), 'every shown card has trips or a guide');
  const slugs = shown.map((r) => r.slug);
  for (const s of ['haryana', 'jharkhand', 'bihar', 'punjab', 'delhi', 'chandigarh']) assert.ok(!slugs.includes(s), `${s} hidden`);
  for (const s of ['karnataka', 'kerala', 'tamil-nadu', 'maharashtra', 'andhra-pradesh']) assert.ok(slugs.includes(s), `${s} shown`);
  // A region appears as soon as a trip is published there (Goa: geography region, no trips yet).
  assert.ok(!slugs.includes('goa'), 'Goa hidden while it has no trips');
  assert.ok(getPlaceSync('in-ga'));
  const withGoaTrip = [...EXPERIENCES, { slug: 'goa-test', title: 'Goa test trip', placeId: 'in-ga' }];
  assert.ok(availableIndiaRegions(buildIndiaExplorer(withGoaTrip)).some((r) => r.slug === 'goa'), 'Goa shown once a trip exists');
  assert.equal(INDIA_REGIONS.length, 36, 'reference data kept');
  // Page: filtered list, no "On request" filter, region chips only for regions shown.
  const page = read('src/modules/destination_discovery/pages/DestinationExplorerPage.jsx');
  // Step 50: the admin's state settings (hidden / always shown / unavailable) are applied before filtering.
  assert.match(page, /availableIndiaRegions\(applyStateSettings\(buildIndiaExplorer\(experiences, guides\.data\), stateSettings\)\)/);
  assert.ok(!/key: 'request'/.test(page), 'no "On request" filter');
  assert.match(page, /\{zonesShown\.map\(/);
  assert.ok(!/All 28 states/.test(page));
  // Homepage card and Destinations menu no longer promise all 36.
  const cards = read('src/modules/design_team/home/DestinationExplorerCards.jsx');
  assert.match(cards, /availableIndiaRegions\(applyStateSettings\(buildIndiaExplorer\(experiences\), stateSettings\)\)/);
  assert.ok(!/INDIA_STATES\.length|North-East/.test(cards));
  assert.ok(!/All 28 states/.test(read('src/modules/design_team/header/navConfig.js')));
});

// ── 3. International ──────────────────────────────────────────────────────
await test('International countries come from the destination directory, each with photo, description and destination links', () => {
  const countries = buildInternationalExplorer(EXPERIENCES);
  const directory = listPlacesSync((p) => p.type === 'country' && p.scope === 'international').map((p) => p.id);
  assert.deepEqual(countries.map((c) => c.id), directory);
  assert.deepEqual(directory.sort(), ['bt', 'id', 'lk', 'np', 'th', 'vn']);
  for (const c of countries) {
    assert.ok(c.photo && c.photo.src.endsWith('.webp'), `${c.name} photo`);
    assert.ok(c.description.length > 30, `${c.name} description`);
    assert.ok(c.destinations.length >= 1);
    for (const d of c.destinations) {
      assert.ok(getPlaceSync(d.id)?.type === 'destination', `${d.id} exists`);
      assert.equal(d.to, `/destinations/${d.id}`);
    }
    assert.equal(c.tripCount, 0, 'no fixed international departures in the catalogue');
  }
  const names = internationalCountryNames();
  for (const n of ['Nepal', 'Bhutan', 'Sri Lanka', 'Thailand', 'Bali']) assert.ok(names.includes(n), n);
  assert.deepEqual(filterCountries(countries, 'everest').map((c) => c.id), ['np']);
  assert.deepEqual(filterCountries(countries, 'fansipan').map((c) => c.id), ['vn']);
  const card = read('src/modules/destination_discovery/components/CountryCard.jsx');
  assert.match(card, /Planned on request/);
  assert.match(card, /navigate\('\/contact#plan'\)/);
});

await test('Popular view ranks real catalogue places by published trips', () => {
  const { regions, places } = buildPopularDestinations(EXPERIENCES);
  assert.ok(regions.length >= 3 && places.length >= 10);
  for (let i = 1; i < regions.length; i += 1) assert.ok(regions[i - 1].tripCount >= regions[i].tripCount);
  assert.equal(regions[0].name, 'Chikkamagaluru');
  assert.equal(regions.reduce((n, r) => n + r.tripCount, 0), EXPERIENCES.length);
  assert.ok(places.every((p) => p.to.startsWith('/destinations/') && p.tripCount >= 1));
});

// ── 4. Photographs ────────────────────────────────────────────────────────
const ALLOWED_LICENCES = /^(CC0 1\.0|Public domain|CC BY [0-9.]+|CC BY-SA [0-9.]+)$/;
await test('Every state, union territory, country and homepage card has a local, licensed, attributed photograph', () => {
  const keys = [...INDIA_REGIONS.map((r) => r.slug), 'nepal', 'bhutan', 'sri-lanka', 'vietnam', 'bali', 'thailand', 'card-india', 'card-international', 'dst-abc', 'dst-kathmandu-valley'];
  for (const key of keys) {
    const photo = destinationPhoto(key);
    assert.ok(photo, `${key} photo`);
    assert.ok(photo.alt && photo.alt.length > 15 && !/^image|photo of/i.test(photo.alt), `${key} alt text`);
    assert.ok(photo.width > 0 && photo.height > 0);
    const c = photo.credit;
    assert.ok(c.creator, `${key} creator`);
    if (!c.owned) {
      assert.match(c.licence, ALLOWED_LICENCES, `${key} licence ${c.licence}`);
      assert.match(c.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/, `${key} source`);
      if (/^CC BY/.test(c.licence)) assert.match(c.licenceUrl || '', /^https:\/\/creativecommons\.org\/licenses\//, `${key} licence link`);
    }
    for (const src of photo.srcSet.split(', ').map((s) => s.split(' ')[0])) {
      const file = path.join(ROOT, 'public', src);
      assert.ok(fs.existsSync(file), `${src} exists`);
      const head = fs.readFileSync(file).subarray(0, 12).toString('latin1');
      assert.ok(head.startsWith('RIFF') && head.endsWith('WEBP'), `${src} is WebP`);
      assert.ok(fs.statSync(file).size < 450 * 1024, `${src} is web-sized`);
    }
  }
});

await test('No photograph is repeated across destinations, and unsuitable images are not used', () => {
  const sources = new Map();
  for (const [key, p] of Object.entries(DESTINATION_PHOTOS)) {
    const id = p.source || p.path;
    assert.ok(!sources.has(id), `${key} repeats ${sources.get(id)}`);
    sources.set(id, key);
  }
  for (const [alias, target] of Object.entries(PHOTO_ALIASES)) assert.ok(DESTINATION_PHOTOS[target], `${alias} → ${target}`);
  const files = [...INDIA_REGIONS.map((r) => destinationPhoto(r.slug).src), ...buildInternationalExplorer().map((c) => c.photo.src)];
  assert.equal(new Set(files).size, files.length, 'every explorer card has its own photograph');
  // Homepage: international section and the two explorer cards never share a photo.
  const intl = listPlacesSync((p) => p.type === 'destination' && p.scope !== 'domestic' && isWithin(p.id, 'np') || (p.type === 'destination' && isWithin(p.id, 'bt'))).slice(0, 4);
  const homepage = [...intl.map((p) => destinationPhoto(p.id)?.src), destinationPhoto('card-india').src, destinationPhoto('card-international').src];
  assert.equal(new Set(homepage).size, homepage.length, 'homepage photographs are distinct');
  const data = read('src/modules/destination_discovery/data/destinationPhotos.js');
  assert.ok(!/kashmir\.jpg|meghalaya\.jpg|Kashmir-Pahalgam-Valley-trout|Nohkalikai, Cherrapunji, Meghalay/.test(data), 'trout and signboard photos are not used');
});

await test('Photo inventory lists every asset with source, creator, licence and attribution', () => {
  const doc = read('docs/enterprise/DESTINATION_EXPLORER_AND_ADMIN_ACCESS_REPORT.md');
  for (const [key, p] of Object.entries(DESTINATION_PHOTOS)) {
    assert.ok(doc.includes(`explorer/${p.file}-800.webp`), `${key} file listed`);
    if (p.source) assert.ok(doc.includes(p.source), `${key} source listed`);
  }
});

// ── 5. Homepage and festival themes ───────────────────────────────────────
// Brief: the cards go below the hero search panel and above Trending
// destinations, and keep that place when a festival theme is active.
await test('Homepage: the explorer cards sit below the search panel and above Trending in every theme', () => {
  assert.equal(DEFAULT_SECTION_ORDER[1], 'destination_explorer');
  assert.equal(DEFAULT_SECTION_ORDER[2], 'trending');
  assert.ok(ALL_HOME_SECTION_KEYS.includes('destination_explorer'), 'admins can move it in Theme Studio');
  for (const theme of Object.values(FESTIVAL_BY_SLUG)) {
    const order = theme.experience.sectionOrder;
    const at = order.indexOf('destination_explorer');
    const lead = order[1] === 'category_cards' ? 2 : 1;
    assert.equal(at, lead, `${theme.slug}: explorer right after the hero${lead === 2 ? ' and its category strip' : ''}`);
    if (order.includes('trending')) assert.ok(order.indexOf('trending') > at, `${theme.slug}: explorer above Trending`);
    const others = order.filter((k) => k !== 'destination_explorer');
    assert.equal(new Set(others).size, others.length, `${theme.slug}: no duplicates`);
  }
  // Pongal's curated opening is otherwise unchanged: heritage sightseeing is
  // still the first festival section, now straight after the explorer cards.
  const pongal = FESTIVAL_BY_SLUG.pongal.experience.sectionOrder;
  assert.deepEqual(pongal.slice(0, 4), ['hero', 'category_cards', 'destination_explorer', 'sightseeing']);
  assert.deepEqual(placeExplorerSection(['hero', 'popular']), ['hero', 'destination_explorer', 'popular']);
  assert.deepEqual(placeExplorerSection(['hero', 'category_cards', 'festival_campaign', 'offers']), ['hero', 'category_cards', 'destination_explorer', 'festival_campaign', 'offers']);
  assert.deepEqual(placeExplorerSection(['hero', 'festival_campaign', 'trending']), ['hero', 'destination_explorer', 'festival_campaign', 'trending']);
  assert.deepEqual(placeExplorerSection([]), ['destination_explorer']);
  assert.deepEqual(placeExplorerSection(['hero', 'popular', 'destination_explorer']), ['hero', 'popular', 'destination_explorer'], 'a Theme Studio position is kept');
  const once = placeExplorerSection(['hero', 'trending']);
  assert.deepEqual(placeExplorerSection(once), once, 'idempotent');
  // A theme saved before the section existed gets it under the hero, not at the end.
  const saved = sanitizeExperienceConfig({ sectionOrder: ['hero', 'popular', 'trending', 'offers'] }, 'forest-standard');
  assert.deepEqual(saved.sectionOrder.slice(0, 4), ['hero', 'destination_explorer', 'popular', 'trending']);
  const home = read('src/modules/design_team/pages/HomePage.jsx');
  assert.match(home, /'hero', 'gokarna_ny27', 'destination_explorer', 'trending'/);
  assert.match(home, /destination_explorer: <DestinationExplorerCards key="destination_explorer" \/>/);
  assert.match(home, /const placed = withExplorerSection\(ordered\);/);
});

await test('Homepage cards: copy, buttons and explorer links match the brief; festival accent; unwanted photos & credits removed', () => {
  const src = read('src/modules/design_team/home/DestinationExplorerCards.jsx');
  for (const text of ['title="Explore India"', 'subtitle="Discover trekking destinations across India’s diverse landscapes."', 'cta="Explore Indian States"',
    'title="International Adventures"', 'subtitle="Explore breathtaking trekking and travel experiences beyond India."', 'cta="Explore International Trips"',
    'to="/destinations?view=india"', 'to="/destinations?view=international"']) {
    assert.ok(src.includes(text), text);
  }
  assert.match(src, /md:grid-cols-2/, 'side by side on desktop');
  assert.match(src, /fx-card-accent/, 'festival accent strip');
  assert.ok(!/<PhotoCredit|<ExplorerPhoto/.test(src), 'unwanted photos and credits removed from homepage explorer cards');
  for (const rel of [
    'src/modules/destination_discovery/components/CountryCard.jsx',
    'src/modules/destination_discovery/components/RegionCard.jsx',
    'src/modules/destination_discovery/pages/DestinationExplorerPage.jsx'
  ]) {
    assert.ok(!/<PhotoCredit|<ExplorerPhoto/.test(read(rel)), `${rel} must not render removed third-party photos or credits`);
  }
  assert.ok(!/stateTourism/.test(src), 'homepage does not load the state datasets');
  const sections = read('src/modules/design_team/home/HomepageSections.jsx');
  assert.ok(!/pt-24 sm:pt-28 lg:pt-32/.test(sections), 'the empty gap above Trending is gone');
  assert.match(sections, /image=\{destinationPhoto\(p\.id\)\?\.src \|\|/);
});

await test('Explorer route: views, hash target, directory kept for filter links, accessible states', () => {
  assert.deepEqual(EXPLORER_VIEWS, ['india', 'international', 'popular']);
  const route = read('src/modules/destination_discovery/pages/DestinationsRoutePage.jsx');
  assert.match(route, /if \(activePlace\) \{\s+return <DestinationDetailPage placeId=\{activePlace\} \/>;/);
  assert.match(route, /if \(view === 'all' \|\| DIRECTORY_PARAMS\.some/);
  assert.match(route, /return <DestinationExplorerPage view="india" \/>;/);
  const directory = read('src/modules/destination_discovery/pages/DestinationDiscoveryPage.jsx');
  assert.match(directory, /new URLSearchParams\(\{ view: 'all' \}\)/);
  assert.match(directory, /<ExplorerTabs active="all"/);
  const page = read('src/modules/destination_discovery/pages/DestinationExplorerPage.jsx');
  assert.match(page, /id="states-and-uts"/);
  assert.match(page, /<label htmlFor=\{id\} className="sr-only">/);
  assert.match(page, /aria-pressed=/);
  assert.match(page, /aria-live="polite"/);
  assert.match(page, /<CardSkeleton/, 'loading state');
  assert.match(page, /<ErrorState title="State guide counts could not be loaded" onRetry=/, 'error state');
  assert.match(page, /<NoResults onReset=\{resetFilters\}/, 'empty state');
  const photo = read('src/modules/destination_discovery/components/ExplorerPhoto.jsx');
  assert.match(photo, /loading=\{eager \? 'eager' : 'lazy'\}/);
  assert.match(photo, /onError=\{\(\) => setFailed\(true\)\}/, 'no broken image left on screen');
});

// ── 6. Environment and admin access ───────────────────────────────────────
await test('Builds: Vercel Preview builds staging, Production builds production; staging never falls back to production', () => {
  assert.equal(resolveBuildMode({ vercelEnv: 'preview' }), 'staging');
  assert.equal(resolveBuildMode({ vercelEnv: 'development' }), 'staging');
  assert.equal(resolveBuildMode({ vercelEnv: 'production' }), 'production');
  assert.equal(resolveBuildMode({}), 'production');
  assert.match(read('package.json'), /"build": "node scripts\/build\.mjs"/);
  const prod = `https://${PRODUCTION_SUPABASE_REF}.supabase.co`;
  const stag = `https://${STAGING_SUPABASE_REF}.supabase.co`;
  assert.throws(() => validateViteEnvironment({ mode: 'staging', command: 'build', env: { VITE_SUPABASE_URL: prod, VITE_SUPABASE_ANON_KEY: 'k' } }));
  assert.throws(() => validateViteEnvironment({ mode: 'production', command: 'build', env: { VITE_SUPABASE_URL: stag, VITE_SUPABASE_ANON_KEY: 'k' } }), /Production isolation error/);
  const ok = validateViteEnvironment({ mode: 'staging', command: 'build', env: { VITE_SUPABASE_URL: stag, VITE_SUPABASE_ANON_KEY: 'k' } });
  assert.equal(ok.refKind, 'staging');
  const info = buildEnvironmentInfo({ mode: 'staging', env: { VITE_APP_ENV: 'staging', VITE_SUPABASE_ANON_KEY: 'secret-value' }, check: ok });
  assert.deepEqual(Object.keys(info).sort(), ['appEnv', 'mode', 'refKind']);
  assert.ok(!JSON.stringify(info).includes('secret-value'), 'no key material in the build info');
});

await test('Runtime: a staging build pointed at production is blocked; diagnostics never expose secrets', () => {
  const blocked = describeEnvironment({ build: { mode: 'staging', appEnv: 'staging', refKind: 'production' }, url: `https://${PRODUCTION_SUPABASE_REF}.supabase.co` });
  assert.equal(blocked.blocked, true);
  const prod = describeEnvironment({ build: { mode: 'production', appEnv: 'production', refKind: 'production' }, url: `https://${PRODUCTION_SUPABASE_REF}.supabase.co` });
  assert.equal(prod.blocked, false);
  assert.equal(prod.maskedRef, maskRef(PRODUCTION_SUPABASE_REF));
  assert.ok(!prod.maskedRef.includes(PRODUCTION_SUPABASE_REF));
  const diag = adminEnvironmentDiagnostic(prod, { schemaMissing: true });
  assert.equal(diag.code, 'PROD_ADMIN_NOT_ENABLED');
  const text = JSON.stringify(diag);
  assert.ok(!/admin_role_assignments|PGRST|service_role|anon key|password/i.test(text), 'no table names, error codes or secrets');
  const staging = describeEnvironment({ build: { mode: 'staging', appEnv: 'staging', refKind: 'staging' }, url: `https://${STAGING_SUPABASE_REF}.supabase.co` });
  assert.equal(adminEnvironmentDiagnostic(staging, { schemaMissing: true }).code, 'STAGING_ADMIN_NOT_SET_UP');
  assert.equal(adminEnvironmentDiagnostic(staging, { ok: true }), null);
});

await test('Admin access stays fail-closed: RBAC, MFA and role checks unchanged; no bypass', () => {
  const access = read('src/admin/adminAccess.js');
  assert.match(access, /diagnostic: 'ADMIN_RBAC_MISSING'/);
  assert.ok(!/admin_role_assignments[^'\n]*is not installed/.test(access), 'reason no longer names the table');
  const router = read('src/admin/AdminRouter.jsx');
  assert.match(router, /if \(environmentBlocked\)/);
  // No anonymous pre-sign-in query of admin tables (it leaked whether admin access
  // exists and logged a 401/404 on every visit); the diagnostic follows the role check.
  assert.ok(!/\.select\('role_key'\)\.limit\(0\)/.test(router), 'no anonymous admin-table probe');
  assert.match(router, /if \(!session\) return <AdminLogin linkMessage=\{linkMessage\} \/>;/);
  assert.match(router, /const diagnostic = adminEnvironmentDiagnostic\(runtimeEnvironment, access\);/, 'diagnostic shown at the role check');
  assert.match(router, /auth\/v1\/health`[\s\S]{0,160}apikey:\s*import\.meta\.env\.VITE_SUPABASE_ANON_KEY/, 'health check sends the public key');
  // MFA: assurance level read from Supabase, enrol/challenge steps rendered, and the
  // server admin session only starts once no MFA step is outstanding.
  assert.match(router, /supabase\.auth\.mfa\.getAuthenticatorAssuranceLevel\(\)/, 'MFA assurance level is checked');
  assert.match(router, /const step = access\.ok \? evaluateMfaStep\(\{ assignment, verifiedFactor: mfa\.verifiedFactor, aal: mfa\.aal \}\) : null;/, 'MFA step evaluated only after role check');
  assert.match(router, /if \(step === 'enroll'\)[\s\S]*<MfaEnroll[\s\S]*if \(step === 'challenge'\)[\s\S]*<MfaChallenge/, 'enrol and challenge gates rendered');
  assert.match(router, /if \(!session \|\| !access\.ok \|\| mfa\.error \|\| step !== 'none' \|\| adminSession\.state !== 'idle'\) return;/, 'admin session waits for MFA');
  assert.match(router, /if \(adminSession\.state !== 'ok'\) return <FullScreen>/, 'dashboard needs a server session');
  assert.match(read('src/lib/adminIam.js'), /rpc\('touch_admin_session'/, 'server-side session registration kept');
  assert.ok(!/VITE_ADMIN_BYPASS|skipMfa|bypassRbac/i.test(router + access));
  const supa = read('src/lib/supabase.js');
  assert.match(supa, /export const supabaseEnabled = Boolean\(url && anon\) && !environmentBlocked;/);
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
