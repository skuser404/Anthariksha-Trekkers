import { getScrollLockCount } from '../design/scrollLock.js';

/**
 * Scrolls the page to the top, cooperating with Lenis and the shared scroll lock.
 *
 * A drawer or dialog that is closing still holds the scroll lock, and releasing it
 * restores the saved scroll position. So this waits (a few frames at most) until no
 * lock is held, then scrolls. Honours `prefers-reduced-motion` with an instant jump.
 * Safe to call in Node tests (no window → no-op).
 */
export function scrollPageToTop({ maxWaitMs = 1500 } = {}) {
  if (typeof window === 'undefined') return;
  const reduced = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const started = Date.now();
  const run = () => {
    if (getScrollLockCount() > 0 && Date.now() - started < maxWaitMs) {
      window.requestAnimationFrame(run);
      return;
    }
    const lenis = window.__lenis;
    if (lenis?.scrollTo) lenis.scrollTo(0, { immediate: reduced, force: true });
    else window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };
  window.requestAnimationFrame(run);
}

/** True for a plain primary-button click that the router would handle in-page. */
export function isPlainLeftClick(event) {
  return Boolean(event)
    && !event.defaultPrevented
    && (event.button === undefined || event.button === 0)
    && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey;
}

/**
 * Click behaviour for links to the homepage (brand logo):
 * - on another page → let the router navigate; ScrollManager jumps to the top;
 * - on "/" with no query or hash → stay (no duplicate history entry) and scroll to the top;
 * - on "/" with a query or hash → let the router go to a clean "/" and scroll to the top.
 * Modified clicks (new tab/window) keep the browser's default behaviour.
 */
export function handleHomeLinkClick(event, location) {
  if (!isPlainLeftClick(event) || !location || location.pathname !== '/') return;
  if (!location.search && !location.hash) event.preventDefault();
  scrollPageToTop();
}
