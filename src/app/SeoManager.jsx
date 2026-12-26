import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { syncRouteSeo } from '../lib/seo.js';

/**
 * Sets canonical link, hreflang="en-IN", BreadcrumbList JSON-LD and robots meta on every route
 * change (logic in src/lib/seo.js, syncRouteSeo). Trek detail addresses are confirmed against the
 * catalogue by useTrekPageSeo, which re-runs the same sync when the catalogue settles.
 */
export default function SeoManager() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    syncRouteSeo(document, pathname, search);
  }, [pathname, search]);
  return null;
}
