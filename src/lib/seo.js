import { routeSeo, SITE_ORIGIN } from '../config/seoRoutes.js';
import { STATIC_PAGE_META } from '../config/seoMeta.js';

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
  const seo = routeSeo(pathname, search);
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
  }

  if (resolvedDesc) {
    setMetaAttr(doc, 'name', 'description', resolvedDesc);
    setMetaAttr(doc, 'property', 'og:description', resolvedDesc);
    setMetaAttr(doc, 'name', 'twitter:description', resolvedDesc);
  }
  if (resolvedTitle) {
    setMetaAttr(doc, 'property', 'og:title', resolvedTitle);
    setMetaAttr(doc, 'name', 'twitter:title', resolvedTitle);
  }
  if (resolvedImg) {
    setMetaAttr(doc, 'property', 'og:image', resolvedImg);
    setMetaAttr(doc, 'name', 'twitter:image', resolvedImg);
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
