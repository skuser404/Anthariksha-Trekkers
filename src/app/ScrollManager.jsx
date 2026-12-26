import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { isBackgroundModalActive, isSameBaseLocation } from './experienceNav.js';

function isBackgroundModalTransition(prevLoc, currLoc) {
  if (!prevLoc || !currLoc) return false;
  if (isBackgroundModalActive(currLoc) && isSameBaseLocation(currLoc.state.backgroundLocation, prevLoc)) {
    return true;
  }
  if (isBackgroundModalActive(prevLoc) && isSameBaseLocation(prevLoc.state.backgroundLocation, currLoc)) {
    return true;
  }
  if (isBackgroundModalActive(prevLoc) && isBackgroundModalActive(currLoc)
      && isSameBaseLocation(prevLoc.state.backgroundLocation, currLoc.state.backgroundLocation)) {
    return true;
  }
  return false;
}

/**
 * Route-aware scrolling that cooperates with Lenis smooth scroll:
 * - new pathname → jump to top (skipping /experiences ⇄ /experiences/:slug and
 *   background-location modal transitions so scroll position stays intact)
 * - URL hash     → smooth-scroll to that element once it has rendered (keyed on location.key too)
 * Query-string-only changes (filters, tabs) keep the scroll position.
 */
export default function ScrollManager() {
  const location = useLocation();
  const { pathname, search, hash, key, state } = location;
  const prevLoc = useRef({ pathname, search, state });

  useEffect(() => {
    const previous = prevLoc.current;
    const current = { pathname, search, state };
    const changedPage = previous.pathname !== pathname;
    prevLoc.current = current;

    if (hash) {
      let tries = 0;
      let cancelled = false;
      let timerId = null;
      let rafId = null;
      const tick = () => {
        if (cancelled) return;
        let targetId = '';
        try {
          targetId = decodeURIComponent(hash.slice(1));
        } catch {
          return;
        }
        const el = targetId ? document.getElementById(targetId) : null;
        if (el) {
          if (window.__lenis?.scrollTo) window.__lenis.scrollTo(el, { offset: -90, duration: 1.1 });
          else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (tries++ < 20) {
          timerId = window.setTimeout(tick, 60); // wait for lazy route / data to render
        }
      };
      rafId = window.requestAnimationFrame(tick);
      return () => {
        cancelled = true;
        if (rafId != null) window.cancelAnimationFrame(rafId);
        if (timerId != null) window.clearTimeout(timerId);
      };
    }
    if (changedPage && !isBackgroundModalTransition(previous, current)) {
      if (window.__lenis?.scrollTo) window.__lenis.scrollTo(0, { immediate: true, force: true });
      window.scrollTo(0, 0);
    }
  }, [pathname, search, hash, key, state]);

  return null;
}
