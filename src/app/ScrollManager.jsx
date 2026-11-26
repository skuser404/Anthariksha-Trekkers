import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const isExpModalTransition = (a, b) =>
  (a === '/experiences' && b.startsWith('/experiences/')) ||
  (b === '/experiences' && a.startsWith('/experiences/'));

/**
 * Route-aware scrolling that cooperates with Lenis smooth scroll:
 * - new pathname → jump to top (skipping /experiences ⇄ /experiences/:slug modal toggles)
 * - URL hash     → smooth-scroll to that element once it has rendered (keyed on location.key too)
 * Query-string-only changes (filters, tabs) keep the scroll position.
 */
export default function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  const prevPath = useRef(pathname);

  useEffect(() => {
    const previous = prevPath.current;
    const changedPage = previous !== pathname;
    prevPath.current = pathname;

    if (hash) {
      let tries = 0;
      const tick = () => {
        const el = document.getElementById(decodeURIComponent(hash.slice(1)));
        if (el) {
          if (window.__lenis?.scrollTo) window.__lenis.scrollTo(el, { offset: -90, duration: 1.1 });
          else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (tries++ < 20) {
          setTimeout(tick, 60); // wait for lazy route / data to render
        }
      };
      requestAnimationFrame(tick);
      return;
    }
    if (changedPage && !isExpModalTransition(previous, pathname)) {
      if (window.__lenis?.scrollTo) window.__lenis.scrollTo(0, { immediate: true, force: true });
      window.scrollTo(0, 0);
    }
  }, [pathname, hash, key]);

  return null;
}
