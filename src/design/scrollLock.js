/**
 * Shared token-based body scroll lock & topmost-only Escape / Tab overlay stack.
 *
 * Ensures stacked modals, drawers, lightboxes, and admin dialogs coordinate
 * `document.body.style.overflow`, mobile `overscrollBehaviorY`, and `window.__lenis`
 * without race conditions, duplicate global keydown listeners, or premature scroll
 * unlocks when closing a nested dialog. Safe in SSR/Node test environments.
 */

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const activeLockTokens = new Set();
let savedBodyOverflow = '';
let savedHtmlOverscroll = '';
let savedScrollY = 0;
let wasLenisStoppedBeforeLock = false;

const overlayStack = [];
let globalKeyListenerAttached = false;

function getLenisInstance() {
  return typeof window !== 'undefined' ? window.__lenis : null;
}

function isLenisCurrentlyStopped(lenis) {
  if (!lenis) return false;
  return Boolean(lenis.isStopped ?? lenis._isStopped);
}

function stopLenis() {
  getLenisInstance()?.stop?.();
}

function startLenisIfOwned() {
  if (!wasLenisStoppedBeforeLock) {
    getLenisInstance()?.start?.();
  }
}

/** Re-asserts lock state when active tokens exist; safe after external mutations. */
export function syncBodyScrollLock() {
  if (typeof document === 'undefined') return;
  if (activeLockTokens.size > 0) {
    if (document.body.style.overflow !== 'hidden') {
      document.body.style.overflow = 'hidden';
    }
    if (document.documentElement?.style && document.documentElement.style.overscrollBehaviorY !== 'contain') {
      document.documentElement.style.overscrollBehaviorY = 'contain';
    }
    stopLenis();
  }
}

/**
 * Acquires a unique scroll-lock token and returns an idempotent release function.
 * Body overflow, overscroll containment, and Lenis resume only when the last
 * token is released (and Lenis is restarted only if it was running prior to lock).
 */
export function acquireScrollLock() {
  const token = Symbol('scroll-lock');
  if (typeof document !== 'undefined') {
    if (activeLockTokens.size === 0) {
      const lenis = getLenisInstance();
      wasLenisStoppedBeforeLock = isLenisCurrentlyStopped(lenis);
      savedBodyOverflow = document.body.style.overflow;
      savedHtmlOverscroll = document.documentElement?.style?.overscrollBehaviorY || '';
      savedScrollY = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
      document.body.style.overflow = 'hidden';
      if (document.documentElement?.style) {
        document.documentElement.style.overscrollBehaviorY = 'contain';
      }
      if (!wasLenisStoppedBeforeLock) stopLenis();
    }
    activeLockTokens.add(token);
  }

  let released = false;
  return function releaseScrollLock() {
    if (released) return;
    released = true;
    if (typeof document === 'undefined') return;
    activeLockTokens.delete(token);
    if (activeLockTokens.size === 0) {
      document.body.style.overflow = savedBodyOverflow;
      if (document.documentElement?.style) {
        document.documentElement.style.overscrollBehaviorY = savedHtmlOverscroll;
      }
      startLenisIfOwned();
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function' && savedScrollY > 0 && window.scrollY !== savedScrollY) {
        window.scrollTo(0, savedScrollY);
      }
      wasLenisStoppedBeforeLock = false;
    } else {
      syncBodyScrollLock();
    }
  };
}

export function getScrollLockCount() {
  return activeLockTokens.size;
}

function isVisibleFocusable(node) {
  if (!node) return false;
  if (node.offsetParent !== null) return true;
  if (typeof document !== 'undefined' && node === document.activeElement) return true;
  return typeof node.getClientRects === 'function' && node.getClientRects().length > 0;
}

function focusDialogContainerFallback(panelEl) {
  if (!panelEl || typeof panelEl.focus !== 'function') return;
  if (!panelEl.hasAttribute?.('tabindex')) {
    panelEl.setAttribute?.('tabindex', '-1');
  }
  panelEl.focus();
}

function onGlobalOverlayKeyDown(e) {
  if (overlayStack.length === 0) return;
  const top = overlayStack[overlayStack.length - 1];
  if (!top) return;

  if (e.key === 'Escape') {
    // Always consume Escape at the topmost overlay so lower dialogs cannot react.
    e.preventDefault();
    e.stopPropagation();
    if (top.dismissible !== false && typeof top.onEscape === 'function') {
      top.onEscape();
    }
    return;
  }

  if (e.key === 'Tab' && top.trapTab !== false && top.panelRef?.current && typeof document !== 'undefined') {
    const nodes = [...top.panelRef.current.querySelectorAll(FOCUSABLE_SELECTOR)].filter(isVisibleFocusable);
    if (nodes.length === 0) {
      e.preventDefault();
      focusDialogContainerFallback(top.panelRef.current);
      return;
    }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const inside = top.panelRef.current.contains(document.activeElement);
    if (!inside) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
      return;
    }
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
    return;
  }

  if (typeof top.onKeyDown === 'function') {
    top.onKeyDown(e);
  }
}

function ensureGlobalKeyListener() {
  if (typeof document === 'undefined' || globalKeyListenerAttached) return;
  document.addEventListener('keydown', onGlobalOverlayKeyDown, true);
  globalKeyListenerAttached = true;
}

function detachGlobalKeyListenerIfIdle() {
  if (typeof document === 'undefined' || !globalKeyListenerAttached) return;
  if (overlayStack.length === 0) {
    document.removeEventListener('keydown', onGlobalOverlayKeyDown, true);
    globalKeyListenerAttached = false;
  }
}

/**
 * Registers an overlay in the LIFO stack so only the topmost eligible overlay
 * handles Escape, Tab focus trapping, and optional custom keys (e.g. ArrowLeft/Right).
 */
export function registerOverlayLayer({
  panelRef = null,
  onEscape = null,
  onKeyDown = null,
  dismissible = true,
  trapTab = true
} = {}) {
  const entry = {
    token: Symbol('overlay-layer'),
    panelRef,
    onEscape,
    onKeyDown,
    dismissible,
    trapTab
  };
  overlayStack.push(entry);
  ensureGlobalKeyListener();

  let removed = false;
  return function unregisterOverlayLayer() {
    if (removed) return;
    removed = true;
    const idx = overlayStack.indexOf(entry);
    if (idx >= 0) overlayStack.splice(idx, 1);
    detachGlobalKeyListenerIfIdle();
  };
}

export function getOverlayStackCount() {
  return overlayStack.length;
}

/**
 * Safely restores focus to the triggering control unless another modal remains
 * open above it that does not contain that control.
 */
export function restoreFocusSafely(previouslyFocused, closingPanelEl = null) {
  if (typeof document === 'undefined') return;
  if (!previouslyFocused || typeof previouslyFocused.focus !== 'function') return;
  if (!document.contains(previouslyFocused)) return;

  const others = [...document.querySelectorAll('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]')]
    .filter((d) => d !== closingPanelEl && !closingPanelEl?.contains(d));
  const topOther = others[others.length - 1];
  if (!topOther || topOther.contains(previouslyFocused)) {
    previouslyFocused.focus();
  }
}

export function resetOverlayCoordinatorForTests() {
  activeLockTokens.clear();
  overlayStack.length = 0;
  detachGlobalKeyListenerIfIdle();
  if (typeof document !== 'undefined') {
    document.body.style.overflow = savedBodyOverflow || '';
    if (document.documentElement?.style) {
      document.documentElement.style.overscrollBehaviorY = savedHtmlOverscroll || '';
    }
  }
  savedBodyOverflow = '';
  savedHtmlOverscroll = '';
  savedScrollY = 0;
  wasLenisStoppedBeforeLock = false;
}
