import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle, Info, CheckCircle2, Megaphone } from 'lucide-react';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { useSiteTheme } from '../lib/theme.js';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely } from '../design/scrollLock.js';

const DISMISSED_KEY = 'anth-ann-dismissed';

const TONE_STYLES = {
  // Tone keys are stored in the `announcements` table — keep them; only the colours changed.
  ember:   { bg: 'bg-forest-900', text: 'text-white', icon: Megaphone },
  info:    { bg: 'bg-sky-700',    text: 'text-white', icon: Info },
  success: { bg: 'bg-success',    text: 'text-white', icon: CheckCircle2 },
  warning: { bg: 'bg-warning-50', text: 'text-warning-700', icon: AlertTriangle }
};

let annSeq = 0;

export default function AnnouncementBanner() {
  const { activeTheme, previewTheme } = useSiteTheme();
  const [items, setItems] = useState([]);
  const [dismissed, setDismissed] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(DISMISSED_KEY) || '[]')); } catch { return new Set(); }
  });
  const bannerRef = useRef(null);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) return;
    let cancelled = false;
    let channel = null;

    async function fetchActive() {
      try {
        const { data, error } = await supabase
          .from('announcements')
          .select('id, title, body, link_url, link_label, tone, display_as, display_order')
          .order('display_order', { ascending: true })
          .limit(5);
        if (!cancelled && !error && data) setItems(data);
      } catch {
        /* non-fatal */
      }
    }

    fetchActive();

    try {
      channel = supabase
        .channel(`realtime:announcements:${++annSeq}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, fetchActive)
        .subscribe();
    } catch {
      /* non-fatal */
    }

    return () => {
      cancelled = true;
      if (channel) {
        try { supabase.removeChannel(channel); } catch { /* ignore */ }
      }
    };
  }, []);

  const visible = items.filter((a) => !dismissed.has(a.id));
  const themeNotice = (previewTheme || activeTheme)?.bannerMessage;
  const themeBanner =
    themeNotice && !dismissed.has(`theme:${(previewTheme || activeTheme)?.slug}`)
      ? {
          id: `theme:${(previewTheme || activeTheme)?.slug}`,
          title: (previewTheme || activeTheme)?.name,
          body: themeNotice,
          tone: 'ember',
          display_as: 'banner'
        }
      : null;
  const banner = visible.find((a) => a.display_as === 'banner' || a.display_as === 'both') || themeBanner;
  const popup = visible.find((a) => a.display_as === 'popup' || a.display_as === 'both') || null;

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

  function dismiss(id) {
    const next = new Set(dismissed);
    next.add(id);
    setDismissed(next);
    try { localStorage.setItem(DISMISSED_KEY, JSON.stringify([...next])); } catch { /* ignore */ }
  }

  return (
    <>
      <AnimatePresence>
        {banner && (
          <Banner refObj={bannerRef} key={banner.id} ann={banner} onDismiss={() => dismiss(banner.id)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {popup && (
          <Popup key={popup.id} ann={popup} onClose={() => dismiss(popup.id)} />
        )}
      </AnimatePresence>
    </>
  );
}

function Banner({ ann, onDismiss, refObj }) {
  const style = TONE_STYLES[ann.tone] || TONE_STYLES.ember;
  const Icon = style.icon;
  return (
    <motion.div
      ref={refObj}
      initial={{ y: -50, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -50, opacity: 0 }}
      transition={{ duration: 0.5, ease: [0.7, 0, 0.2, 1] }}
      className={`fixed top-0 inset-x-0 z-[55] ${style.bg} ${style.text}`}
      role="status"
    >
      <div className="max-w-[1400px] mx-auto px-4 lg:px-10 py-2.5 flex items-center gap-3 text-sm">
        <Icon size={15} className="flex-shrink-0" />
        <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-medium">{ann.title}</span>
          {ann.body && <span className="opacity-85 text-[13px]">{ann.body}</span>}
          {ann.link_url && /^(\/(?!\/)|https:\/\/)/i.test(String(ann.link_url).trim()) && (
            <a
              href={String(ann.link_url).trim()}
              rel={/^https:\/\//i.test(String(ann.link_url).trim()) ? 'noopener noreferrer' : undefined}
              className="font-medium underline underline-offset-4 hover:opacity-80 transition-opacity"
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
          <X size={14} />
        </button>
      </div>
    </motion.div>
  );
}

function Popup({ ann, onClose }) {
  const style = TONE_STYLES[ann.tone] || TONE_STYLES.ember;
  const Icon = style.icon;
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
      transition={{ duration: 0.4 }}
      className="fixed inset-0 z-[150] grid place-items-center bg-forest-950/60 p-6"
      onClick={onClose}
    >
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ann-popup-title"
        initial={{ scale: 0.95, y: 30, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.95, y: 20, opacity: 0 }}
        transition={{ duration: 0.5, ease: [0.7, 0, 0.2, 1] }}
        className="relative max-w-md w-full rounded-panel bg-white text-charcoal p-7 lg:p-9 shadow-modal outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`inline-flex items-center justify-center h-12 w-12 rounded-full ${style.bg} ${style.text} mb-5`}>
          <Icon size={20} aria-hidden />
        </div>
        <h3 id="ann-popup-title" className="serif text-2xl lg:text-3xl mb-3">{ann.title}</h3>
        {ann.body && <p className="text-small text-muted">{ann.body}</p>}
        <div className="mt-6 flex items-center gap-3">
          {ann.link_url && /^(\/(?!\/)|https:\/\/)/i.test(String(ann.link_url).trim()) && (
            <a
              href={String(ann.link_url).trim()}
              rel={/^https:\/\//i.test(String(ann.link_url).trim()) ? 'noopener noreferrer' : undefined}
              className="btn btn-primary"
            >
              {ann.link_label || 'Learn more'} <span className="arrow">→</span>
            </a>
          )}
          <button type="button" onClick={onClose} className="btn btn-ghost">Dismiss</button>
        </div>
        <button
          ref={closeBtnRef}
          onClick={onClose}
          aria-label="Close"
          className="absolute top-3 right-3 h-9 w-9 rounded-full bg-surface-green text-forest-900 hover:bg-mountain-100 grid place-items-center transition-colors outline-none focus-visible:ring-4 focus-visible:ring-sky-500/35"
        >
          <X size={16} aria-hidden />
        </button>
      </motion.div>
    </motion.div>
  );
}
