import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  X,
  AlertTriangle,
  Info,
  CheckCircle2,
  Megaphone,
  Bell,
  Sparkles,
  CalendarClock,
  ArrowRight
} from 'lucide-react';
import { useSiteTheme } from '../lib/theme.js';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely } from '../design/scrollLock.js';
import { useSiteAnnouncements } from '../hooks/useSiteAnnouncements.js';
import {
  DEFAULT_CHRISTMAS_CONFIG,
  DEFAULT_ITINERARY_ADVISORY,
  HOMEPAGE_POPUP_ACTIVE_EVENT,
  ITINERARY_STATUS_META,
  PROMO_MODAL_SHOWN_SESSION_KEY,
  PROMO_MODAL_VISIBILITY_EVENT,
  RIGHT_ALERT_HIDDEN_PREFIXES,
  isAnnouncementLive,
  isChristmasAnnouncementRecord,
  isChristmasWindowActive,
  isDismissedForDuration,
  isHomepagePath,
  isPopupSuppressedPath,
  isSafeAnnouncementUrl,
  shouldShowAnnouncementBannerOnPath,
  shouldShowAnnouncementPopupOnPath,
  shouldShowInRightAlert
} from '../lib/announcements.js';

const DISMISSED_KEY = 'anth-ann-dismissed-v2';
const LEGACY_DISMISSED_KEY = 'anth-ann-dismissed';

const TONE_STYLES = {
  // Tone keys are stored in the `announcements` table — keep them; only the colours changed.
  ember:   { bg: 'bg-forest-900', text: 'text-white', icon: Megaphone },
  info:    { bg: 'bg-sky-700',    text: 'text-white', icon: Info },
  success: { bg: 'bg-success',    text: 'text-white', icon: CheckCircle2 },
  warning: { bg: 'bg-warning-50', text: 'text-warning-700', icon: AlertTriangle }
};

function readDismissedMap() {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    }
    // Migrate legacy array-based dismissals gracefully as timestamped entries.
    const legacyRaw = window.localStorage.getItem(LEGACY_DISMISSED_KEY);
    if (legacyRaw) {
      const arr = JSON.parse(legacyRaw);
      if (Array.isArray(arr)) {
        const now = Date.now();
        return Object.fromEntries(arr.map((id) => [id, now]));
      }
    }
  } catch { /* ignore storage errors */ }
  return {};
}

function saveDismissedEntry(id, currentMap) {
  const next = { ...(currentMap || {}), [id]: Date.now() };
  try { window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  return next;
}

export default function AnnouncementBanner() {
  const { pathname } = useLocation();
  const { activeTheme, previewTheme } = useSiteTheme();
  const { rawRows, liveRows } = useSiteAnnouncements();
  const prefersReduced = useReducedMotion();
  const [dismissedMap, setDismissedMap] = useState(readDismissedMap);
  const [popupReady, setPopupReady] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const bannerRef = useRef(null);
  const alertTriggerRef = useRef(null);

  const isHome = isHomepagePath(pathname);
  const isSuppressedForPopup = isPopupSuppressedPath(pathname);
  const isRightAlertHidden = RIGHT_ALERT_HIDDEN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // Delay the homepage popup slightly so hero paint and LCP never compete.
  useEffect(() => {
    setAlertOpen(false);
    if (!isHome || isSuppressedForPopup) {
      setPopupReady(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setPopupReady(true), 950);
    return () => window.clearTimeout(timer);
  }, [pathname, isHome, isSuppressedForPopup]);

  const nowMs = Date.now();

  const christmasOverride = useMemo(
    () => (rawRows || []).find(isChristmasAnnouncementRecord) || null,
    [rawRows]
  );

  const christmasLive = useMemo(() => {
    if (christmasOverride) {
      return isAnnouncementLive(christmasOverride, nowMs) ? christmasOverride : null;
    }
    return isChristmasWindowActive(nowMs) ? DEFAULT_CHRISTMAS_CONFIG : null;
  }, [christmasOverride, nowMs]);

  const visibleRows = useMemo(
    () => (liveRows || []).filter((a) => !isDismissedForDuration(dismissedMap, a.id, a.dismiss_hours || 24, nowMs)),
    [liveRows, dismissedMap, nowMs]
  );

  const themeNotice = (previewTheme || activeTheme)?.bannerMessage;
  const themeBanner =
    themeNotice && !isDismissedForDuration(dismissedMap, `theme:${(previewTheme || activeTheme)?.slug}`, 24, nowMs)
      ? {
          id: `theme:${(previewTheme || activeTheme)?.slug}`,
          title: (previewTheme || activeTheme)?.name,
          body: themeNotice,
          tone: 'ember',
          display_as: 'banner',
          dismiss_hours: 24
        }
      : null;

  const banner = visibleRows.find((a) => shouldShowAnnouncementBannerOnPath(a, pathname)) || themeBanner;

  // Popup candidate: strictly homepage-only (NEVER on /review, /experiences/*, admin, or auth pages).
  const dbPopup = useMemo(() => {
    if (!isHome || isSuppressedForPopup) return null;
    return visibleRows.find((a) => shouldShowAnnouncementPopupOnPath(a, pathname)) || null;
  }, [visibleRows, isHome, isSuppressedForPopup, pathname]);

  const christmasPopup = useMemo(() => {
    if (!isHome || isSuppressedForPopup || !christmasLive) return null;
    if (christmasLive.show_popup === false) return null;
    const id = christmasLive.id || DEFAULT_CHRISTMAS_CONFIG.id;
    if (isDismissedForDuration(dismissedMap, id, christmasLive.dismiss_hours || 24, nowMs)) return null;
    return {
      ...DEFAULT_CHRISTMAS_CONFIG,
      ...christmasLive,
      id,
      announcement_type: 'festival'
    };
  }, [isHome, isSuppressedForPopup, christmasLive, dismissedMap, nowMs]);

  const popup = popupReady ? (dbPopup || christmasPopup || null) : null;

  // Inform CampaignPopup and CookieConsent whenever a homepage announcement popup is active so overlays never stack.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const active = Boolean(popup);
    window.__anthHomepagePopupActive = active;
    if (active && popup?.id) {
      try { window.sessionStorage.setItem(PROMO_MODAL_SHOWN_SESSION_KEY, `ann:${popup.id}`); } catch { /* ignore */ }
    }
    try {
      window.dispatchEvent(new CustomEvent(HOMEPAGE_POPUP_ACTIVE_EVENT, { detail: { active } }));
      window.dispatchEvent(new CustomEvent(PROMO_MODAL_VISIBILITY_EVENT, { detail: { open: active, source: 'announcement' } }));
    } catch { /* ignore */ }
    return () => {
      window.__anthHomepagePopupActive = false;
      try {
        window.dispatchEvent(new CustomEvent(PROMO_MODAL_VISIBILITY_EVENT, { detail: { open: false, source: 'announcement' } }));
      } catch { /* ignore */ }
    };
  }, [popup]);

  // Right-side alert drawer data: keeps Christmas greeting separate from itinerary advisories!
  const itineraryAdvisoryRow = useMemo(
    () => (liveRows || []).find((a) => a.announcement_type === 'itinerary_advisory') || null,
    [liveRows]
  );

  const generalRightAlerts = useMemo(
    () => (liveRows || []).filter((a) => shouldShowInRightAlert(a) && a.announcement_type !== 'itinerary_advisory' && !isChristmasAnnouncementRecord(a)),
    [liveRows]
  );

  const activeAlertCount =
    (christmasLive && christmasLive.show_right_alert !== false ? 1 : 0) +
    generalRightAlerts.length +
    1; // Itinerary advisory notice is always accessible separately.

  // Keyed on the id: `banner` is a new object on every render, and each run of this effect forces a
  // layout of the whole page. A change of text in the same banner is caught by the ResizeObserver.
  const bannerId = banner?.id ?? null;
  useLayoutEffect(() => {
    let shown = null;
    const updateOffset = () => {
      const h = bannerId && bannerRef.current ? bannerRef.current.offsetHeight : 0;
      if (h === shown) return;
      shown = h;
      document.documentElement.style.setProperty('--ann-h', `${h}px`);
    };
    updateOffset();
    let ro = null;
    if (bannerId && bannerRef.current && typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateOffset);
      ro.observe(bannerRef.current);
    }
    document.fonts?.ready?.then(updateOffset).catch(() => {});
    window.addEventListener('resize', updateOffset);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateOffset);
      document.documentElement.style.setProperty('--ann-h', '0px');
    };
  }, [bannerId]);

  const dismiss = useCallback((id) => {
    setDismissedMap((prev) => saveDismissedEntry(id, prev));
  }, []);

  const showRightAlertTrigger = isHome && !isRightAlertHidden;

  return (
    <>
      <AnimatePresence>
        {banner && (
          <Banner refObj={bannerRef} key={banner.id} ann={banner} onDismiss={() => dismiss(banner.id)} reduced={prefersReduced} />
        )}
      </AnimatePresence>

      {/* Homepage-only Announcement Popup (never shown on /review or inner flows) */}
      <AnimatePresence>
        {popup && (
          <Popup key={popup.id} ann={popup} onClose={() => dismiss(popup.id)} reduced={prefersReduced} />
        )}
      </AnimatePresence>

      {/* Right-side Announcement & Alert Dock (edge-pinned mid-right so it never collides with ContactUsFloat or MobileBottomNav) */}
      {showRightAlertTrigger && (
        <button
          ref={alertTriggerRef}
          type="button"
          data-testid="right-alert-trigger"
          aria-expanded={alertOpen}
          aria-controls="site-alerts-drawer"
          onClick={() => setAlertOpen(true)}
          aria-label={`Open announcements and itinerary alerts (${activeAlertCount} active)`}
          className="fixed right-0 top-[44%] -translate-y-1/2 z-[38] flex flex-col items-center gap-1.5 rounded-l-2xl border border-r-0 border-[#C59B43]/50 bg-[#0E241C] px-2.5 py-3 text-white shadow-[-4px_6px_22px_rgba(14,36,28,0.28)] hover:bg-[#17392C] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C75E]"
        >
          <span className="relative">
            <Bell size={17} className="text-[#F0C75E]" aria-hidden />
            <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#9E2A2B] text-[10px] font-bold text-white grid place-items-center">
              {activeAlertCount}
            </span>
          </span>
          <span className="hidden sm:block text-[10px] font-bold uppercase tracking-[0.14em] text-[#F6E6B8] [writing-mode:vertical-rl] rotate-180">
            Alerts
          </span>
        </button>
      )}

      <AnimatePresence>
        {alertOpen && (
          <RightAlertDrawer
            christmas={christmasLive && christmasLive.show_right_alert !== false ? christmasLive : null}
            generalAlerts={generalRightAlerts}
            itineraryAdvisory={itineraryAdvisoryRow || DEFAULT_ITINERARY_ADVISORY}
            onClose={() => {
              setAlertOpen(false);
              alertTriggerRef.current?.focus?.();
            }}
            reduced={prefersReduced}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function Banner({ ann, onDismiss, refObj, reduced }) {
  const style = TONE_STYLES[ann.tone] || TONE_STYLES.ember;
  const Icon = style.icon;
  return (
    <motion.div
      ref={refObj}
      initial={reduced ? false : { y: -50, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={reduced ? { opacity: 0 } : { y: -50, opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.45, ease: [0.7, 0, 0.2, 1] }}
      className={`fixed top-0 inset-x-0 z-[55] ${style.bg} ${style.text}`}
      role="status"
    >
      <div className="max-w-[1400px] mx-auto px-4 lg:px-10 py-2 sm:py-2.5 flex items-center gap-2.5 sm:gap-3 text-[13px] sm:text-sm">
        <Icon size={15} className="flex-shrink-0" aria-hidden />
        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className="font-semibold">{ann.title}</span>
          {(ann.shortMessage || ann.body) && (
            <span className="opacity-85 text-[12px] sm:text-[13px] line-clamp-1 sm:line-clamp-none">
              <span className="sm:hidden">{ann.shortMessage || ann.body}</span>
              <span className="hidden sm:inline">{ann.body}</span>
            </span>
          )}
          {ann.link_url && isSafeAnnouncementUrl(ann.link_url) && (
            <a
              href={String(ann.link_url).trim()}
              rel={/^https:\/\//i.test(String(ann.link_url).trim()) ? 'noopener noreferrer' : undefined}
              className="font-semibold underline underline-offset-4 hover:opacity-80 transition-opacity whitespace-nowrap"
            >
              {ann.link_label || 'Learn more'} →
            </a>
          )}
        </div>
        <button
          onClick={onDismiss}
          aria-label="Dismiss announcement"
          className="flex-shrink-0 h-7 w-7 grid place-items-center rounded-full hover:bg-black/15 transition-colors"
        >
          <X size={14} aria-hidden />
        </button>
      </div>
    </motion.div>
  );
}

function Popup({ ann, onClose, reduced }) {
  const isFestival = ann.announcement_type === 'festival' || isChristmasAnnouncementRecord(ann);
  const style = TONE_STYLES[ann.tone] || TONE_STYLES.ember;
  const Icon = isFestival ? Sparkles : style.icon;
  const panelRef = useRef(null);
  const closeBtnRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const prevFocused = document.activeElement;
    const releaseScroll = acquireScrollLock();
    const unregisterLayer = registerOverlayLayer({
      panelRef,
      dismissible: true,
      trapTab: true,
      onEscape: () => onCloseRef.current?.()
    });
    requestAnimationFrame(() => closeBtnRef.current?.focus?.());
    return () => {
      unregisterLayer();
      releaseScroll();
      restoreFocusSafely(prevFocused, panelRef.current);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.3 }}
      className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-[#091813]/55 p-4 sm:p-6"
      onClick={onClose}
    >
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        data-testid="homepage-announcement-popup"
        aria-labelledby="ann-popup-title"
        initial={reduced ? false : { scale: 0.96, y: 24, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={reduced ? { opacity: 0 } : { scale: 0.96, y: 16, opacity: 0 }}
        transition={{ duration: reduced ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
        className={`relative max-w-md w-full rounded-3xl shadow-modal outline-none overflow-hidden border ${
          isFestival ? 'bg-[#0E241C] text-white border-[#C59B43]/50' : 'bg-white text-charcoal border-[#E7E1D5]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {isFestival && (
          <div className="h-[3px] w-full bg-gradient-to-r from-[#9E2A2B] via-[#F0C75E] to-[#9E2A2B]" aria-hidden />
        )}
        <div className="p-6 sm:p-7">
          <div
            className={`inline-flex items-center justify-center h-11 w-11 rounded-full mb-4 ${
              isFestival
                ? 'bg-[#9E2A2B] text-[#F6E6B8] ring-2 ring-[#F0C75E]/50'
                : `${style.bg} ${style.text}`
            }`}
          >
            <Icon size={19} aria-hidden />
          </div>
          <div className={`text-[10.5px] font-bold uppercase tracking-[0.18em] mb-1.5 ${isFestival ? 'text-[#F0C75E]' : 'text-mountain-700'}`}>
            {isFestival ? (ann.eyebrow || 'Seasonal Celebration') : 'Announcement'}
          </div>
          <h3 id="ann-popup-title" className={`serif text-2xl sm:text-3xl leading-tight mb-2.5 ${isFestival ? 'text-white' : 'text-forest-900'}`}>
            {ann.title}
          </h3>
          {ann.body && (
            <p className={`text-[14px] leading-relaxed ${isFestival ? 'text-white/85' : 'text-muted'}`}>
              {ann.body}
            </p>
          )}
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            {ann.link_url && isSafeAnnouncementUrl(ann.link_url) && (
              <a
                href={String(ann.link_url).trim()}
                rel={/^https:\/\//i.test(String(ann.link_url).trim()) ? 'noopener noreferrer' : undefined}
                onClick={onClose}
                className={
                  isFestival
                    ? 'inline-flex items-center gap-2 rounded-full bg-[#F0C75E] px-5 py-2.5 text-[13px] font-bold text-[#0E241C] hover:bg-[#F6D782] transition-colors'
                    : 'btn btn-primary btn-sm'
                }
              >
                <span>{ann.link_label || 'Learn more'}</span>
                <ArrowRight size={14} aria-hidden />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className={
                isFestival
                  ? 'rounded-full border border-white/25 px-4 py-2 text-[13px] font-semibold text-white/90 hover:bg-white/10 transition-colors'
                  : 'btn btn-ghost btn-sm'
              }
            >
              Close
            </button>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close announcement popup"
            className={`absolute top-4 right-4 h-9 w-9 rounded-full grid place-items-center transition-colors outline-none focus-visible:ring-2 ${
              isFestival
                ? 'bg-white/10 text-white hover:bg-white/20 focus-visible:ring-[#F0C75E]'
                : 'bg-surface-green text-forest-900 hover:bg-mountain-100 focus-visible:ring-sky-500/40'
            }`}
          >
            <X size={16} aria-hidden />
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function RightAlertDrawer({ christmas, generalAlerts, itineraryAdvisory, onClose, reduced }) {
  const panelRef = useRef(null);
  const closeBtnRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const prev = document.activeElement;
    const releaseScroll = acquireScrollLock();
    const unregister = registerOverlayLayer({
      panelRef,
      dismissible: true,
      trapTab: true,
      onEscape: () => onCloseRef.current?.()
    });
    requestAnimationFrame(() => closeBtnRef.current?.focus?.());
    return () => {
      unregister();
      releaseScroll();
      restoreFocusSafely(prev, panelRef.current);
    };
  }, []);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.25 }}
      className="fixed inset-0 z-[155] bg-[#091813]/50 flex justify-end"
      onClick={onClose}
    >
      <motion.aside
        id="site-alerts-drawer"
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        data-testid="right-alert-drawer"
        aria-label="Announcements and Itinerary Advisories"
        initial={reduced ? false : { x: '100%' }}
        animate={{ x: 0 }}
        exit={reduced ? { opacity: 0 } : { x: '100%' }}
        transition={{ duration: reduced ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-[#FAF8F4] text-charcoal shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="shrink-0 bg-[#0E241C] text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-[#C59B43]/35">
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell size={18} className="text-[#F0C75E] shrink-0" aria-hidden />
            <h2 className="serif text-xl font-medium truncate">Announcements &amp; Alerts</h2>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close alerts panel"
            className="h-9 w-9 shrink-0 rounded-full bg-white/10 hover:bg-white/20 grid place-items-center text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C75E]"
          >
            <X size={16} aria-hidden />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
          {/* 1. Separate Christmas Greeting Card (only when active/unexpired) */}
          {christmas && (
            <section aria-label="Seasonal greeting" className="rounded-2xl border border-[#C59B43]/45 bg-[#0E241C] p-5 text-white shadow-sm">
              <div className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#F0C75E]">
                <Sparkles size={13} aria-hidden /> Seasonal Celebration
              </div>
              <h3 className="serif mt-2 text-2xl text-white">{christmas.title}</h3>
              <p className="mt-1.5 text-[13.5px] text-white/85 leading-relaxed">{christmas.body}</p>
              {christmas.link_url && isSafeAnnouncementUrl(christmas.link_url) && (
                <Link
                  to={christmas.link_url}
                  onClick={onClose}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#F0C75E] hover:underline"
                >
                  {christmas.link_label || 'Explore Seasonal Treks'} <ArrowRight size={13} aria-hidden />
                </Link>
              )}
            </section>
          )}

          {/* 2. Separate Active Operational / General Announcements */}
          {generalAlerts.length > 0 && (
            <section aria-label="Current announcements" className="space-y-3">
              <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#5E6963]">
                Active Announcements
              </div>
              {generalAlerts.map((ann) => (
                <article key={ann.id} className="rounded-2xl border border-[#E7E1D5] bg-white p-4 shadow-sm space-y-1.5">
                  <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[#8E671F]">
                    {ann.announcement_type === 'operational' ? 'Important Operational Notice' : 'Announcement'}
                  </div>
                  <h3 className="serif text-lg font-medium text-forest-900">{ann.title}</h3>
                  {ann.body && <p className="text-[13px] text-muted leading-relaxed">{ann.body}</p>}
                  {ann.link_url && isSafeAnnouncementUrl(ann.link_url) && (
                    <a
                      href={String(ann.link_url).trim()}
                      rel={/^https:\/\//i.test(String(ann.link_url).trim()) ? 'noopener noreferrer' : undefined}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-[#8E671F] hover:underline"
                    >
                      {ann.link_label || 'View details'} <ArrowRight size={12} aria-hidden />
                    </a>
                  )}
                </article>
              ))}
            </section>
          )}

          {/* 3. Always-Separate Itinerary Advisory Notice */}
          <section
            aria-label="Itinerary advisory notice"
            data-testid="drawer-itinerary-advisory"
            className="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 text-[#4A3511] space-y-2.5"
          >
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-900">
              <CalendarClock size={15} aria-hidden /> Itinerary Advisory
            </div>
            <h3 className="serif text-xl font-medium text-amber-950">
              {itineraryAdvisory.title || DEFAULT_ITINERARY_ADVISORY.title}
            </h3>
            <p className="text-[13px] leading-relaxed text-amber-950/90">
              {itineraryAdvisory.body || DEFAULT_ITINERARY_ADVISORY.body}
            </p>
            <div className="pt-2 border-t border-amber-300/70 space-y-1.5">
              <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-amber-900">
                Per-trek Itinerary Status Labels
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(ITINERARY_STATUS_META).map(([k, meta]) => (
                  <span key={k} className="rounded-full border border-amber-400/60 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
                    {meta.label}
                  </span>
                ))}
              </div>
            </div>
            <Link
              to="/experiences"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 pt-2 text-xs font-bold text-amber-950 underline underline-offset-4 hover:text-forest-900"
            >
              View trek itineraries <ArrowRight size={13} aria-hidden />
            </Link>
          </section>
        </div>
      </motion.aside>
    </motion.div>
  );
}
