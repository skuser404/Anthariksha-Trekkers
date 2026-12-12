import { routeSeo } from '../config/seoRoutes.js';

function headElement(doc, selector, create) {
  let el = doc.head.querySelector(selector);
  if (!el && create) {
    el = create();
    doc.head.appendChild(el);
  }
  return el;
}

/**
 * Keeps exactly one canonical link, one og:url and one robots meta in <head>
 * for the current route (see src/config/seoRoutes.js):
 *   public route → canonical + og:url = production URL, no robots meta;
 *   anything else → robots noindex, and no canonical link.
 * index.html ships no canonical link, so search engines never see two.
 */
export function applyRouteSeo(doc, pathname, search = '') {
  if (!doc?.head) return null;
  const seo = routeSeo(pathname, search);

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
