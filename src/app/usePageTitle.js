import { useEffect } from 'react';
import { SITE_ORIGIN } from '../config/seoRoutes.js';

const BASE = 'Anthariksha Trekkers';
const HOME = 'Anthariksha Trekkers — Treks, Homestays & Adventures from Bangalore';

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
 * for search crawlers and link previews.
 */
export function usePageTitle(title, meta = null) {
  const description = meta?.description || '';
  const image = meta?.image || '';

  useEffect(() => {
    const fullTitle = title ? `${title} · ${BASE}` : HOME;
    document.title = fullTitle;
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('name', 'twitter:title', fullTitle);
    if (description) {
      upsertMeta('name', 'description', description);
      upsertMeta('property', 'og:description', description);
      upsertMeta('name', 'twitter:description', description);
    }
    if (image) {
      const absImg = String(image).startsWith('http') ? image : `${SITE_ORIGIN}${image}`;
      upsertMeta('property', 'og:image', absImg);
      upsertMeta('name', 'twitter:image', absImg);
    }
  }, [title, description, image]);
}
