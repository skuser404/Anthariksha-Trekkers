import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyRouteSeo } from '../lib/seo.js';
import { SITE_ORIGIN } from '../config/seoRoutes.js';

function updateBreadcrumbSchema(pathname, canonical) {
  const id = 'anth-breadcrumb-ld';
  const existing = document.head.querySelector(`#${id}`);
  if (!canonical) {
    existing?.remove();
    return;
  }
  const segments = pathname.split('/').filter(Boolean);
  const itemListElement = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` }
  ];
  let acc = '';
  segments.forEach((seg, idx) => {
    acc += `/${seg}`;
    const label = decodeURIComponent(seg).replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    itemListElement.push({
      '@type': 'ListItem',
      position: idx + 2,
      name: label,
      item: `${SITE_ORIGIN}${acc}`
    });
  });
  const el = existing || (() => {
    const s = document.createElement('script');
    s.type = 'application/ld+json';
    s.id = id;
    document.head.appendChild(s);
    return s;
  })();
  el.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement
  });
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
    updateBreadcrumbSchema(pathname, seo?.canonical);
  }, [pathname, search]);
  return null;
}
