import { routeSeo, catalogueItemOf, SITE_ORIGIN } from '../config/seoRoutes.js';
import { STATIC_PAGE_META, breadcrumbLd } from '../config/seoMeta.js';
import { TREKS } from '../data/trekCatalog.js';

/*
 * Trek detail pages (/experiences/<slug>) — Sprint A A5.
 * The build writes a page only for listed treks; every other slug gets the app shell, which says
 * "noindex, follow". The app must not lift that until the trek is known to exist:
 *   - "listed"  (the catalogue has the trek, including database-only trips) → indexable;
 *   - "missing" (the live catalogue loaded and has no such trek)          → noindex, follow;
 *   - no verdict yet → indexable only for a published static-catalogue slug, or when the page
 *     was prerendered for this address (build-verified); otherwise noindex, follow.
 *
 * State guide places and itineraries (/<state>/destinations/<slug>, /<state>/itineraries/<slug>)
 * follow the same rule (doc 42, task T-03). Their pages report the verdict once the merged
 * static + database catalogue has settled (src/app/useCatalogueItemSeo.js). Before that, only a
 * prerendered address is indexable, so an unknown slug never shows a self-canonical.
 */
const STATIC_TREK_SLUGS = new Set(
  TREKS.filter((t) => !t.publicationStatus || t.publicationStatus === 'published').map((t) => t.slug || t.id)
);
const UNCONFIRMED_TREK_SEO = Object.freeze({ kind: 'unconfirmed-trek', index: false, canonical: null, robots: 'noindex, follow' });
const UNCONFIRMED_ITEM_SEO = Object.freeze({ kind: 'unconfirmed-item', index: false, canonical: null, robots: 'noindex, follow' });
const trekPageVerdicts = new Map();

const pathKeyOf = (pathname) => String(pathname || '/').replace(/\/+$/, '') || '/';

/** Records whether the catalogue lists the trek (or state place / itinerary) at this address. Returns true when it changed. */
export function setTrekPageVerdict(pathname, verdict) {
  const key = pathKeyOf(pathname);
  if (!catalogueItemOf(key)) return false;
  const next = verdict === 'listed' || verdict === 'missing' ? verdict : null;
  if ((trekPageVerdicts.get(key) || null) === next) return false;
  if (next) trekPageVerdicts.set(key, next);
  else trekPageVerdicts.delete(key);
  return true;
}

/** The same function under a neutral name, for the state guide pages. */
export const setCatalogueItemVerdict = setTrekPageVerdict;

/** Test helper: forget all verdicts. */
export function resetTrekPageVerdicts() {
  trekPageVerdicts.clear();
}

function prerenderedFor(doc, path) {
  // Slugs match SLUG_PATTERN ([a-z0-9-]), so the path is safe inside the attribute selector.
  return Boolean(doc?.head?.querySelector?.(`script[type="application/ld+json"][data-seo-path="${path}"]`));
}

/** routeSeo() plus the runtime trek check above. */
export function resolveRouteSeo(doc, pathname, search = '') {
  const seo = routeSeo(pathname, search);
  const path = pathKeyOf(pathname);
  const item = catalogueItemOf(path);
  if (!seo.index || !item) return seo;
  const unconfirmed = item.type === 'trek' ? UNCONFIRMED_TREK_SEO : UNCONFIRMED_ITEM_SEO;
  const verdict = trekPageVerdicts.get(path);
  if (verdict === 'listed') return seo;
  if (verdict === 'missing') return unconfirmed;
  if (item.type === 'trek' && STATIC_TREK_SLUGS.has(item.slug)) return seo;
  return prerenderedFor(doc, path) ? seo : unconfirmed;
}

function headElement(doc, selector, create) {
  let el = doc.head.querySelector(selector);
  if (!el && create) {
    el = create();
    doc.head.appendChild(el);
  }
  return el;
}

function setMetaAttr(doc, attrKey, attrVal, content) {
  if (!content) return;
  const el = headElement(doc, `meta[${attrKey}="${attrVal}"]`, () => {
    const m = doc.createElement('meta');
    m.setAttribute(attrKey, attrVal);
    return m;
  });
  el.setAttribute('content', content);
}

/**
 * Keeps exactly one canonical link, one og:url and one robots meta in <head>
 * for the current route (see src/config/seoRoutes.js):
 *   public route -> canonical + og:url = production URL, no robots meta;
 *   anything else -> robots noindex, and no canonical link.
 * Also synchronises dynamic description, og:title, og:description, og:image,
 * twitter:title, and twitter:description when supplied or resolved for the route.
 */
export function applyRouteSeo(doc, pathname, search = '', metaOverride = null) {
  if (!doc?.head) return null;
  const seo = resolveRouteSeo(doc, pathname, search);
  const pathKey = seo.canonical ? seo.canonical.slice(SITE_ORIGIN.length) || '/' : null;
  const fallbackMeta = (pathKey && STATIC_PAGE_META[pathKey]) || null;

  const resolvedTitle = metaOverride?.title || fallbackMeta?.title || '';
  const resolvedDesc = metaOverride?.description || fallbackMeta?.description || '';
  const resolvedImg = metaOverride?.image
    ? (String(metaOverride.image).startsWith('http') ? metaOverride.image : `${SITE_ORIGIN}${metaOverride.image}`)
    : null;

  if (resolvedTitle && typeof doc.title === 'string') {
    doc.title = resolvedTitle;
  }

  const canonicalNodes = doc.head.querySelectorAll('link[rel="canonical"]');
  if (seo.canonical) {
    const link = canonicalNodes[0] || headElement(doc, 'link[rel="canonical"]', () => {
      const el = doc.createElement('link');
      el.setAttribute('rel', 'canonical');
      return el;
    });
    link.setAttribute('href', seo.canonical);
    for (let i = 1; i < canonicalNodes.length; i += 1) canonicalNodes[i].remove();
    const ogUrl = headElement(doc, 'meta[property="og:url"]', () => {
      const el = doc.createElement('meta');
      el.setAttribute('property', 'og:url');
      return el;
    });
    ogUrl.setAttribute('content', seo.canonical);
  } else {
    canonicalNodes.forEach((node) => node.remove());
    doc.head.querySelectorAll('meta[property="og:url"]').forEach((node) => node.remove());
  }

  if (resolvedDesc) {
    setMetaAttr(doc, 'name', 'description', resolvedDesc);
    setMetaAttr(doc, 'property', 'og:description', resolvedDesc);
    setMetaAttr(doc, 'name', 'twitter:description', resolvedDesc);
  }
  if (resolvedTitle) {
    setMetaAttr(doc, 'property', 'og:title', resolvedTitle);
    setMetaAttr(doc, 'name', 'twitter:title', resolvedTitle);
    setMetaAttr(doc, 'property', 'og:image:alt', resolvedTitle);
    setMetaAttr(doc, 'name', 'twitter:image:alt', resolvedTitle);
  }
  if (resolvedImg) {
    setMetaAttr(doc, 'property', 'og:image', resolvedImg);
    setMetaAttr(doc, 'name', 'twitter:image', resolvedImg);
    doc.head.querySelectorAll('meta[property="og:image:width"], meta[property="og:image:height"]').forEach((node) => node.remove());
  }

  const robotsNodes = doc.head.querySelectorAll('meta[name="robots"]');
  if (seo.robots) {
    const meta = robotsNodes[0] || headElement(doc, 'meta[name="robots"]', () => {
      const el = doc.createElement('meta');
      el.setAttribute('name', 'robots');
      return el;
    });
    meta.setAttribute('content', seo.robots);
    for (let i = 1; i < robotsNodes.length; i += 1) robotsNodes[i].remove();
  } else {
    robotsNodes.forEach((node) => node.remove());
  }
  return seo;
}

/**
 * Keeps page-level structured data in step with the route. The build writes these blocks with
 * data-seo-path; a block for another path is removed, so nothing from the first page stays behind
 * after in-site navigation, and a prerendered breadcrumb is never repeated.
 */
function syncStructuredData(doc, pathname, canonical) {
  const path = pathKeyOf(pathname);
  doc.head.querySelectorAll('script[type="application/ld+json"][data-seo-path]').forEach((node) => {
    if (!canonical || node.getAttribute('data-seo-path') !== path) node.remove();
  });
  if (!canonical || doc.head.querySelector('#anth-breadcrumb-ld')) return;
  const data = breadcrumbLd(path);
  if (!data) return;
  const el = doc.createElement('script');
  el.type = 'application/ld+json';
  el.id = 'anth-breadcrumb-ld';
  el.setAttribute('data-seo-path', path);
  el.textContent = JSON.stringify(data);
  doc.head.appendChild(el);
}

/**
 * Everything SeoManager applies on a route change: canonical, og:url, robots, hreflang="en-IN"
 * and page structured data. Also called when the trek catalogue settles (useTrekPageSeo).
 */
export function syncRouteSeo(doc, pathname, search = '') {
  if (!doc?.head) return null;
  const seo = applyRouteSeo(doc, pathname, search);
  const altNode = doc.head.querySelector('link[rel="alternate"][hreflang="en-IN"]');
  if (seo?.canonical) {
    const link = altNode || (() => {
      const el = doc.createElement('link');
      el.setAttribute('rel', 'alternate');
      el.setAttribute('hreflang', 'en-IN');
      doc.head.appendChild(el);
      return el;
    })();
    link.setAttribute('href', seo.canonical);
  } else {
    altNode?.remove();
  }
  syncStructuredData(doc, pathname, seo?.canonical);
  return seo;
}
