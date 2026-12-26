import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { setCatalogueItemVerdict, syncRouteSeo } from '../lib/seo.js';

/**
 * Tells the SEO layer whether the state guide place or itinerary at this address exists
 * (doc 42, task T-03; the trek version is useTrekPageSeo.js):
 *   the catalogue has it                                → "listed": indexable, self-canonical;
 *   the merged catalogue has settled and it is missing  → "missing": noindex, follow;
 *   still loading                                       → no verdict: only a prerendered
 *     address stays indexable (resolveRouteSeo in src/lib/seo.js).
 * The state catalogue loader always settles: it falls back to the static catalogue when the
 * database cannot be read, so "settled" is never left pending.
 */
export function useCatalogueItemSeo(slug, found, settled) {
  const { pathname, search } = useLocation();
  useEffect(() => {
    if (!slug || pathname.replace(/\/+$/, '').split('/').pop() !== slug) return;
    const verdict = found ? 'listed' : settled ? 'missing' : null;
    if (!verdict) return;
    if (setCatalogueItemVerdict(pathname, verdict)) syncRouteSeo(document, pathname, search);
  }, [slug, found, settled, pathname, search]);
}
