import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applyRouteSeo } from '../lib/seo.js';

/** Sets the canonical link and robots meta for every public-site route change. */
export default function SeoManager() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    applyRouteSeo(document, pathname, search);
  }, [pathname, search]);
  return null;
}
