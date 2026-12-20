/**
 * Mobile Redesign, Liquid Glass UI, Kudremukh Overview Nav, Homestays,
 * Footer States, Festival Polish & Domain SEO Readiness Tests.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

await test('1. Liquid Glass design tokens & snowfall wind drift exist in index.css', () => {
  const css = read('src/index.css');
  for (const cls of ['.glass-surface', '.glass-header', '.glass-header-festive', '.glass-bottom-nav', '.glass-card', '.glass-pill', '.safe-bottom']) {
    assert.ok(css.includes(cls), `Missing ${cls} in src/index.css`);
  }
  assert.ok(css.includes('@keyframes anthSnowFallAlt'), 'Multi-plane wind snowfall keyframe present');
  assert.ok(css.includes('--anth-c-forest-950: 12 24 19;'), 'Preserves baseline forest token');
});

await test('2. Mobile category sliders removed: fixed 3-column mobile grids across category selectors', () => {
  const advTabs = read('src/modules/design_team/search/AdventureCategoryTabs.jsx');
  assert.match(advTabs, /grid grid-cols-3 md:flex/, 'Search tabs use 3-column grid on mobile');

  const festCat = read('src/modules/themes/FestivalHomeSections.jsx');
  assert.match(festCat, /grid grid-cols-3/, 'Festival category cards use 3-column grid on mobile');

  const mobHome = read('src/modules/design_team/home/MobileHomeDiscovery.jsx');
  assert.equal([...mobHome.matchAll(/grid-cols-3/g)].length, 2, 'Primary & Secondary discovery sections both use 3-col grid');
  for (const svc of ['Treks', 'Homestays', 'Holiday Packages', 'Weekend Getaways', 'Group Trips', 'Custom Trips', 'Adventure Activities', 'Trek Transport', 'Local Experiences']) {
    assert.ok(mobHome.includes(svc), `Missing service ${svc} in MobileHomeDiscovery`);
  }
});

await test('3. Fixed safe-area Mobile Bottom Navigation mounted in AppRouter', () => {
  const bnav = read('src/modules/design_team/navigation/MobileBottomNav.jsx');
  for (const item of ['Home', 'Explore', 'Plan', 'Bookings']) {
    assert.ok(bnav.includes(item), `Missing ${item} in MobileBottomNav`);
  }
  assert.match(bnav, /glass-bottom-nav/);
  assert.match(bnav, /safe-bottom/);
  assert.match(read('src/app/AppRouter.jsx'), /<MobileBottomNav \/>/);
});

await test('4. AnnouncementBanner uses ResizeObserver in useLayoutEffect and festive header sets dark fallback', () => {
  const ann = read('src/components/AnnouncementBanner.jsx');
  assert.match(ann, /useLayoutEffect/);
  assert.match(ann, /ResizeObserver/);
  const hdr = read('src/modules/design_team/header/MainHeader.jsx');
  assert.match(hdr, /--anth-fest-header, #0B1A33/);
  assert.match(hdr, /glass-header-festive/);
});

await test('5. Kudremukh / TrekModal has sticky 5-section overview navigation bar with offset scroll', () => {
  const ft = read('src/components/FeaturedTreks.jsx');
  for (const label of ['Itinerary', 'Price', 'Requirements', 'Things to Carry', "Do's and Don'ts"]) {
    assert.ok(ft.includes(label), `Missing overview nav item ${label}`);
  }
  for (const id of ['trek-sec-itinerary', 'trek-sec-price', 'trek-sec-requirements', 'trek-sec-carry', 'trek-sec-dos-donts']) {
    assert.ok(ft.includes(id), `Missing anchor ${id}`);
  }
  assert.match(ft, /data-testid="trek-overview-nav"/);
});

await test('6. Illustrated mountain strips, header stars & AI festival composites removed; Grand Winter uses winter photography', () => {
  const fhs = read('src/modules/themes/FestivalHomeSections.jsx');
  assert.ok(!fhs.includes('FestivalBandArt'), 'SVG mountain/band art removed from FestivalStateBand');
  assert.ok(fhs.includes('/images/destinations/explorer/karnataka-800.webp'), 'Karnataka uses verified photo');

  assert.ok(!read('src/modules/design_team/header/MainHeader.jsx').includes('FestivalGarland'), 'Header garland/star removed from MainHeader');
  assert.ok(!read('src/modules/design_team/footer/MainFooter.jsx').includes('FestivalBandArt'), 'Footer SVG strip removed from MainFooter');
  assert.ok(!read('src/modules/design_team/home/HomepageSections.jsx').includes('<RidgeHorizon'), 'RidgeHorizon SVG strip removed from HomepageSections');
  assert.ok(!read('src/lib/themeCatalog.js').includes('/images/festivals/'), 'All synthetic /images/festivals/ assets replaced with real photography');

  const ecb = read('src/modules/themes/ExperienceCampaignBand.jsx');
  assert.ok(ecb.includes('/images/treks/brahmatal.jpg'), 'Grand Winter campaign uses Brahmatal winter photo');
  assert.ok(!ecb.includes('ThemeArtworkMotif'), 'Cartoon SVG motif removed from ExperienceCampaignBand');
});

await test('7. Homestays dedicated public interface wired in AppRouter and seoRoutes', () => {
  const page = read('src/modules/design_team/pages/HomestaysPage.jsx');
  assert.match(page, /computeDisplayPricing/);
  assert.match(read('src/app/AppRouter.jsx'), /path="homestays"/);
  assert.match(read('src/config/seoRoutes.js'), /'\/homestays'/);
});

await test('8. Footer contains exact 12 Indian States dropdown/accordion and Booking Policy link', () => {
  const footer = read('src/modules/design_team/footer/MainFooter.jsx');
  for (const st of ['Karnataka', 'Kerala', 'Tamil Nadu', 'Maharashtra', 'Andhra Pradesh', 'Telangana', 'Goa', 'Himachal Pradesh', 'Uttarakhand', 'Rajasthan', 'Meghalaya', 'Sikkim']) {
    assert.ok(footer.includes(st), `Missing state ${st} in footer`);
  }
  assert.ok(footer.includes('/booking-policy'), 'Footer links /booking-policy');
  assert.match(read('src/app/AppRouter.jsx'), /path="booking-policy"/);
});

await test('9. SEO consolidation covers .in and .com without duplicate indexing', () => {
  const routes = read('src/config/seoRoutes.js');
  assert.match(routes, /SITE_ORIGIN = 'https:\/\/antharikshatrekkers\.com'/);
  assert.match(routes, /https:\/\/antharikshatrekkers\.in/);
  const mgr = read('src/app/SeoManager.jsx');
  assert.match(mgr, /hreflang/);
  assert.match(mgr, /BreadcrumbList/);
});

await test('10. Image safety: NearbyExplore uses DriveImage and unifiedCatalog fixes Vietnam WebP', () => {
  const ne = read('src/components/NearbyExplore.jsx');
  assert.match(ne, /<DriveImage/);
  const uc = read('src/lib/unifiedCatalog.js');
  assert.ok(uc.includes('/images/destinations/explorer/vietnam-800.webp'));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
