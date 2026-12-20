import { useEffect } from 'react';
import { SITE_ORIGIN } from '../config/seoRoutes.js';
import { STATIC_PAGE_META, brandTitle, clampDescription } from '../config/seoMeta.js';

const DEFAULT_IMAGE = '/images/web/hero-sunrise-1600.webp';

function upsertMeta(attrKey, attrVal, content) {
  if (!content || typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector(`meta[${attrKey}="${attrVal}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrKey, attrVal);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/**
 * Sets document.title and optionally route-specific description / social meta tags
 * for search crawlers and link previews. Fixed pages use the shared text in
 * src/config/seoMeta.js, so the app shows the same title as the prerendered HTML.
 * The homepage is the exception: a title set in the CMS wins.
 */
export function usePageTitle(title, meta = null) {
  const description = meta?.description || '';
  const image = meta?.image || '';

  useEffect(() => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const fixed = STATIC_PAGE_META[path] || null;
    const fullTitle = fixed && !(path === '/' && title) ? fixed.title : brandTitle(title);
    const text = clampDescription(description || fixed?.description || '');
    document.title = fullTitle;
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('name', 'twitter:title', fullTitle);
    if (text) {
      upsertMeta('name', 'description', text);
      upsertMeta('property', 'og:description', text);
      upsertMeta('name', 'twitter:description', text);
    }
    // Always set, so a picture from the previous page never stays in the link preview.
    const picture = image || fixed?.hero || DEFAULT_IMAGE;
    const absImg = String(picture).startsWith('http') ? picture : `${SITE_ORIGIN}${picture}`;
    upsertMeta('property', 'og:image', absImg);
    upsertMeta('name', 'twitter:image', absImg);
  }, [title, description, image]);
}
