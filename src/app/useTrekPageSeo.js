import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { setTrekPageVerdict, syncRouteSeo } from '../lib/seo.js';

/**
 * Sprint A A5: tells the SEO layer whether the trek at /experiences/<slug> exists.
 *   found in the catalogue (static or database-only)  → "listed": indexable, self-canonical;
 *   live catalogue loaded and the trek is not in it     → "missing": noindex, follow;
 *   still loading, or the database could not be read   → no verdict: the safe default stays
 *     (see resolveRouteSeo in src/lib/seo.js), so robots never flip while data is loading.
 * Call with the slug only while this component is the one showing the trek (modal or page).
 */
export function useTrekPageSeo(slug, found, isLive) {
  const { pathname, search } = useLocation();
  useEffect(() => {
    // A page kept mounted behind a modal still has its own slug while the address shows another trek.
    if (!slug || pathname.replace(/\/+$/, '').split('/').pop() !== slug) return;
    const verdict = found ? 'listed' : isLive ? 'missing' : null;
    if (!verdict) return;
    if (setTrekPageVerdict(pathname, verdict)) syncRouteSeo(document, pathname, search);
  }, [slug, found, isLive, pathname, search]);
}
