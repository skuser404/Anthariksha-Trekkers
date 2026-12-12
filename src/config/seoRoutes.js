/**
 * One route classification for search engines, shared by:
 *   - scripts/sitemap.mjs (build-time /sitemap.xml),
 *   - src/app/SeoManager.jsx (per-route canonical link and robots meta),
 *   - scripts/test_seo_sitemap.mjs (keeps both in step with src/app/AppRouter.jsx).
 *
 * Plain data and pure functions only: this file is imported by Node at build time,
 * so it must not touch import.meta.env, the DOM or any browser API.
 */

/** The only host that may appear in the sitemap, canonical links and og:url. */
export const SITE_ORIGIN = 'https://antharikshatrekkers.com';

/** Public pages with fixed paths that belong in the sitemap. */
export const INDEXABLE_STATIC_PATHS = [
  '/',
  '/experiences',
  '/destinations',
  '/explore',
  '/packages',
  '/pricing',
  '/offers',
  '/gallery',
  '/faq',
  '/about',
  '/contact',
  '/privacy-policy',
  '/terms-and-conditions',
  '/cancellation-refund-policy',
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
 * noindex in the page, and disallowed in public/robots.txt. A path matches when it
 * equals the prefix or continues with "/".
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
  '/search'
];

/** Old URLs that only redirect in the app; never indexed or listed. */
export const REDIRECT_PATHS = ['/refund-policy'];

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

const STATIC_SET = new Set(INDEXABLE_STATIC_PATHS);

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
 * Search-engine treatment of a route.
 *   kind: 'public'   → indexable; `canonical` is the absolute production URL.
 *         'private'  → account, admin, lead and utility pages: noindex, nofollow.
 *         'redirect' → legacy URL that redirects in the app: noindex.
 *         'unknown'  → no route matches (the 404 page): noindex.
 * Query strings never make a separate canonical URL, except the legacy
 * /destinations?place=<id> form, which points at /destinations/<id>.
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
  if (path === '/destinations' && search) {
    const place = new URLSearchParams(search).get('place');
    const id = place ? place.toLowerCase() : '';
    if (id && SLUG_PATTERN.test(id)) {
      return { kind: 'public', index: true, canonical: absoluteUrl(`/destinations/${id}`), robots: null };
    }
  }
  return { kind: 'public', index: true, canonical: absoluteUrl(path), robots: null };
}
