/**
 * One route classification for search engines, shared by:
 *   - scripts/sitemap.mjs (build-time /sitemap.xml),
 *   - src/app/SeoManager.jsx (per-route canonical link and robots meta),
 *   - scripts/test_seo_sitemap.mjs (keeps both in step with src/app/AppRouter.jsx).
 *
 * Plain data and pure functions only: this file is imported by Node at build time,
 * so it must not touch import.meta.env, the DOM or any browser API.
 */

/** The authoritative canonical host in sitemaps, canonical links and og:url. */
export const SITE_ORIGIN = 'https://antharikshatrekkers.com';

/**
 * The one brand entity in structured data (Sprint A A4). The full TravelAgency block lives in
 * index.html, which every page carries; other blocks (WebSite, TouristTrip provider) refer to it
 * by this @id instead of repeating the brand's details. Kept equal by scripts/test_seo_content.mjs.
 */
export const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;
export const WEBSITE_ID = `${SITE_ORIGIN}/#website`;

/** Domain aliases consolidated to SITE_ORIGIN to prevent duplicate indexing. */
export const ALTERNATE_ORIGINS = ['https://antharikshatrekkers.in'];

/** Public pages with fixed paths that belong in the sitemap. */
export const INDEXABLE_STATIC_PATHS = [
  '/',
  '/experiences',
  '/destinations',
  '/explore',
  '/homestays',
  '/packages',
  '/pricing',
  '/offers',
  '/new-year-gokarna-2027',
  '/gallery',
  '/faq',
  '/about',
  '/contact',
  '/privacy-policy',
  '/terms-and-conditions',
  '/cancellation-refund-policy',
  '/booking-policy',
  '/cookie-policy',
  '/data-protection',
  '/subprocessors'
];

/**
 * State tourism guides. Must match STATE_CONFIGS[code].routePrefix in
 * src/lib/stateTourism.js (checked by scripts/test_seo_sitemap.mjs).
 */
export const STATE_GUIDES = [
  { code: 'TN', prefix: '/tamil-nadu' },
  { code: 'KL', prefix: '/kerala' },
  { code: 'MH', prefix: '/maharashtra' },
  { code: 'AP', prefix: '/andhra-pradesh' }
];

/**
 * Private, per-visitor or utility paths. Never listed in the sitemap, marked
 * noindex in the page and in the X-Robots-Tag header (vercel.json). Only the staff
 * portals in ROBOTS_DISALLOW_PREFIXES are also disallowed in public/robots.txt.
 * A path matches when it equals the prefix or continues with "/".
 */
export const PRIVATE_PATH_PREFIXES = [
  '/antariksha-control-panel',
  '/control-room',
  '/trek-lead',
  '/lead-portal',
  '/login',
  '/register',
  '/profile',
  '/my-bookings',
  '/account',
  '/wishlist',
  '/unsubscribe',
  '/search',
  '/verify-certificate',
  '/review'
];

/**
 * The only prefixes blocked in public/robots.txt: staff portals that are never
 * linked from public pages. Customer pages (login, account, search …) stay
 * crawlable on purpose: they send `X-Robots-Tag: noindex` (vercel.json) and a
 * noindex meta tag, and a crawler can only obey noindex on a page it may fetch.
 * Blocking them in robots.txt is what produces "Indexed, though blocked by robots.txt".
 */
export const ROBOTS_DISALLOW_PREFIXES = ['/antariksha-control-panel', '/control-room', '/trek-lead', '/lead-portal'];

/** Old URLs; vercel.json redirects them permanently (308). Never indexed or listed. */
export const REDIRECT_PATHS = ['/refund-policy', '/campaigns/gokarna-new-year-2027'];

/** Slugs and place ids used in public URLs. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function normalizePath(pathname) {
  let p = String(pathname || '/').split(/[?#]/)[0].toLowerCase();
  if (!p.startsWith('/')) p = `/${p}`;
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

function matchesPrefix(path, prefix) {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Explorer places with a written guide (src/data/destinationGuides.js). Only these are
 * indexable. The other place pages only repeat the trek listing in a few lines, so they stay
 * available to visitors but are marked `noindex, follow` and left out of the sitemap.
 */
export const GUIDE_PLACE_IDS = [
  'in-ka',
  'ka-chikkamagaluru',
  'ka-dakshina-kannada',
  'ka-shivamogga',
  'ka-kodagu',
  'ka-uttara-kannada',
  'dst-kudremukh',
  'dst-netravati',
  'dst-mullayanagiri',
  'dst-kyatanamakki',
  'dst-gokarna'
];

const STATIC_SET = new Set(INDEXABLE_STATIC_PATHS);
const GUIDE_PLACES = new Set(GUIDE_PLACE_IDS);

function isIndexablePath(path) {
  if (STATIC_SET.has(path)) return true;
  const parts = path.split('/').filter(Boolean);
  if (parts.length === 2 && (parts[0] === 'experiences' || parts[0] === 'destinations')) {
    return SLUG_PATTERN.test(parts[1]);
  }
  const guide = STATE_GUIDES.find((g) => matchesPrefix(path, g.prefix));
  if (!guide) return false;
  const rest = path.slice(guide.prefix.length).split('/').filter(Boolean);
  if (rest.length === 0) return true;
  if (rest.length === 1) return rest[0] === 'itineraries';
  if (rest.length === 2) return (rest[0] === 'destinations' || rest[0] === 'itineraries') && SLUG_PATTERN.test(rest[1]);
  return false;
}

/** Absolute production URL for a normalized path. The homepage keeps its slash. */
export function absoluteUrl(path) {
  const p = normalizePath(path);
  return p === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${p}`;
}

/**
 * The slug of a trek detail address (/experiences/<slug>), or null for any other path.
 * routeSeo() treats every well-formed slug as public; whether the trek really exists is only
 * known from the catalogue, so the app confirms it at runtime (src/lib/seo.js, Sprint A A5).
 */
export function experienceSlugOf(pathname) {
  const parts = normalizePath(pathname).split('/').filter(Boolean);
  return parts.length === 2 && parts[0] === 'experiences' && SLUG_PATTERN.test(parts[1]) ? parts[1] : null;
}

/**
 * The catalogue item an address shows, or null. Whether the item really exists is only known
 * from the catalogue, so the app confirms it at runtime (src/lib/seo.js):
 *   /experiences/<slug>                → { type: 'trek', slug }
 *   /<state>/destinations/<slug>       → { type: 'state-destination', slug, stateCode }
 *   /<state>/itineraries/<slug>        → { type: 'state-itinerary', slug, stateCode }
 */
export function catalogueItemOf(pathname) {
  const path = normalizePath(pathname);
  const trekSlug = experienceSlugOf(path);
  if (trekSlug) return { type: 'trek', slug: trekSlug };
  const guide = STATE_GUIDES.find((g) => matchesPrefix(path, g.prefix));
  if (!guide) return null;
  const rest = path.slice(guide.prefix.length).split('/').filter(Boolean);
  if (rest.length !== 2 || !SLUG_PATTERN.test(rest[1])) return null;
  if (rest[0] === 'destinations') return { type: 'state-destination', slug: rest[1], stateCode: guide.code };
  if (rest[0] === 'itineraries') return { type: 'state-itinerary', slug: rest[1], stateCode: guide.code };
  return null;
}

/**
 * Search-engine treatment of a route.
 *   kind: 'public'   → indexable; `canonical` is the absolute production URL.
 *                      Explorer places without a guide are public but noindex, follow.
 *         'private'  → account, admin, lead and utility pages: noindex, nofollow.
 *         'redirect' → legacy URL that redirects in the app: noindex.
 *         'unknown'  → no route matches (the 404 page): noindex.
 * Query strings never make a separate canonical URL, except the legacy
 * /destinations?place=<id> form, which points at /destinations/<id>.
 * Trek detail slugs are checked against the catalogue in the app (experienceSlugOf above).
 */
export function routeSeo(pathname, search = '') {
  const path = normalizePath(pathname);
  if (PRIVATE_PATH_PREFIXES.some((prefix) => matchesPrefix(path, prefix))) {
    return { kind: 'private', index: false, canonical: null, robots: 'noindex, nofollow' };
  }
  if (REDIRECT_PATHS.includes(path)) {
    return { kind: 'redirect', index: false, canonical: null, robots: 'noindex' };
  }
  if (!isIndexablePath(path)) {
    return { kind: 'unknown', index: false, canonical: null, robots: 'noindex' };
  }
  if (path.startsWith('/destinations/') && !GUIDE_PLACES.has(path.slice('/destinations/'.length))) {
    return { kind: 'public', index: false, canonical: null, robots: 'noindex, follow' };
  }
  if (path === '/destinations' && search) {
    const place = new URLSearchParams(search).get('place');
    const id = place ? place.toLowerCase() : '';
    if (id && SLUG_PATTERN.test(id)) {
      return routeSeo(`/destinations/${id}`);
    }
  }
  return { kind: 'public', index: true, canonical: absoluteUrl(path), robots: null };
}
