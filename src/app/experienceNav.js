import { useCallback } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

/**
 * Strips nested history state so backgroundLocation references never nest
 * recursively inside window.history.state across repeated modal navigations.
 */
export function sanitizeLocationCopy(loc) {
  if (!loc || typeof loc !== 'object') return null;
  return {
    pathname: loc.pathname || '/',
    search: loc.search || '',
    hash: loc.hash || ''
  };
}

/**
 * True when the current route is an experience detail slug opened as an overlay
 * on top of a recorded background page (`location.state.backgroundLocation`).
 */
export function isBackgroundModalActive(location) {
  if (!location?.state?.backgroundLocation) return false;
  return /^\/experiences\/[^/]+\/?$/.test(location.pathname || '');
}

/** Compares pathname + query string for modal background equivalence. */
export function isSameBaseLocation(a, b) {
  if (!a || !b) return false;
  return (a.pathname || '/') === (b.pathname || '/') && (a.search || '') === (b.search || '');
}

/** Builds router Link state for opening `/experiences/:slug` over the current view. */
export function experienceModalLinkState(location) {
  if (!location) return undefined;
  const bg = location.state?.backgroundLocation || location;
  return { backgroundLocation: sanitizeLocationCopy(bg) };
}

/**
 * Resolves how closing a detail modal (`/experiences/:slug`) should update history:
 * - When opened over an in-app background page, pop the single modal entry (`-1`)
 *   if history allows so scroll, filters, search, and destination state remain intact
 *   and Browser Forward can reopen the modal cleanly.
 * - When loaded directly via URL (even in a tab with unrelated prior history),
 *   navigate cleanly to `/experiences` without jumping back to `/` or replacing
 *   the detail route out of Back/Forward history.
 */
export function resolveCloseExperienceTarget({ backgroundLocation, historyIdx, search = '' }) {
  if (backgroundLocation) {
    if (typeof historyIdx === 'number' && historyIdx > 0) {
      return { mode: 'back' };
    }
    const target = `${backgroundLocation.pathname || '/'}${backgroundLocation.search || ''}${backgroundLocation.hash || ''}`;
    return { mode: 'to', to: target, replace: true };
  }
  const cleanSearch = search && !String(search).startsWith('?') ? `?${search}` : (search || '');
  return { mode: 'to', to: `/experiences${cleanSearch}`, replace: false };
}

/**
 * Executes a resolved detail-close action against React Router `navigate`.
 */
export function performCloseExperience({ backgroundLocation, navigate, search = '' }) {
  const idx = typeof window !== 'undefined' ? window.history.state?.idx : 0;
  const action = resolveCloseExperienceTarget({ backgroundLocation, historyIdx: idx, search });
  if (action.mode === 'back') navigate(-1);
  else navigate(action.to, { replace: action.replace });
}

/**
 * Search string helper that keeps the background listing's query params active
 * while a `/experiences/:slug` modal is displayed on top of it.
 */
export function useModalAwareSearchString() {
  const location = useLocation();
  if (isBackgroundModalActive(location)) {
    return location.state.backgroundLocation.search || '';
  }
  return location.search || '';
}

/**
 * Drop-in replacement for `useSearchParams()` that preserves the background route's
 * query parameters while a modal overlay route `/experiences/:slug` is open.
 */
export function useModalAwareSearchParams() {
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const bgActive = isBackgroundModalActive(location);
  const bgSearch = bgActive ? (location.state.backgroundLocation.search || '') : null;

  const effectiveParams = bgActive ? new URLSearchParams(bgSearch) : params;
  const stableSet = useCallback(
    (next, opts) => setParams(next, opts),
    [setParams]
  );
  return [effectiveParams, stableSet];
}
