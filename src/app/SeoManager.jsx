import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyRouteSeo } from '../lib/seo.js';
import { breadcrumbLd } from '../config/seoMeta.js';

/**
 * Keeps page-level structured data in step with the route. The build writes these blocks with
 * data-seo-path; a block for another path is removed, so nothing from the first page stays behind
 * after in-site navigation, and a prerendered breadcrumb is never repeated.
 */
function syncStructuredData(pathname, canonical) {
  const path = pathname.replace(/\/+$/, '') || '/';
  document.head.querySelectorAll('script[type="application/ld+json"][data-seo-path]').forEach((node) => {
    if (!canonical || node.getAttribute('data-seo-path') !== path) node.remove();
  });
  if (!canonical || document.head.querySelector('#anth-breadcrumb-ld')) return;
  const data = breadcrumbLd(path);
  if (!data) return;
  const el = document.createElement('script');
  el.type = 'application/ld+json';
  el.id = 'anth-breadcrumb-ld';
  el.setAttribute('data-seo-path', path);
  el.textContent = JSON.stringify(data);
  document.head.appendChild(el);
}

/** Sets canonical link, hreflang="en-IN", BreadcrumbList JSON-LD and robots meta on every route change. */
export default function SeoManager() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    const seo = applyRouteSeo(document, pathname, search);
    const altNode = document.head.querySelector('link[rel="alternate"][hreflang="en-IN"]');
    if (seo?.canonical) {
      const link = altNode || (() => {
        const el = document.createElement('link');
        el.setAttribute('rel', 'alternate');
        el.setAttribute('hreflang', 'en-IN');
        document.head.appendChild(el);
        return el;
      })();
      link.setAttribute('href', seo.canonical);
    } else {
      altNode?.remove();
    }
    syncStructuredData(pathname, seo?.canonical);
  }, [pathname, search]);
  return null;
}
