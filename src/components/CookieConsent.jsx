/**
 * Cookie Consent Banner & Accessible Preference Customization Modal.
 * - Initial non-intrusive bar with Accept All, Reject Optional, Customize Preferences.
 * - Reject Optional and Accept All are equally prominent.
 * - Listens to `anth:open-cookie-settings` so Footer / Legal pages / Privacy Dashboard
 *   can reopen preferences at any time.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { SlidersHorizontal, ShieldCheck, Check } from 'lucide-react';
import Modal from '../design/Modal.jsx';
import {
  COOKIE_CATEGORIES,
  useCookieConsent
} from '../lib/consent.js';
import { PROMO_MODAL_VISIBILITY_EVENT } from '../lib/announcements.js';

export default function CookieConsent() {
  const { consent, decided, acceptAll, rejectOptional, saveCustom } = useCookieConsent();
  const [showPrefs, setShowPrefs] = useState(false);
  const [promoModalOpen, setPromoModalOpen] = useState(() => (typeof window !== 'undefined' ? Boolean(window.__anthHomepagePopupActive) : false));
  const [draft, setDraft] = useState({
    functional: Boolean(consent?.functional),
    analytics: Boolean(consent?.analytics),
    marketing: Boolean(consent?.marketing)
  });

  useEffect(() => {
    setDraft({
      functional: Boolean(consent?.functional),
      analytics: Boolean(consent?.analytics),
      marketing: Boolean(consent?.marketing)
    });
  }, [consent]);

  useEffect(() => {
    const onOpen = () => setShowPrefs(true);
    const onPromoToggle = (e) => setPromoModalOpen(Boolean(e?.detail?.open));
    window.addEventListener('anth:open-cookie-settings', onOpen);
    window.addEventListener(PROMO_MODAL_VISIBILITY_EVENT, onPromoToggle);
    return () => {
      window.removeEventListener('anth:open-cookie-settings', onOpen);
      window.removeEventListener(PROMO_MODAL_VISIBILITY_EVENT, onPromoToggle);
    };
  }, []);

  function onSavePrefs(e) {
    e.preventDefault();
    saveCustom(draft);
    setShowPrefs(false);
  }

  return (
    <>
      <AnimatePresence>
        {!decided && !showPrefs && !promoModalOpen && (
          <motion.aside
            role="region"
            aria-label="Cookie preferences notice"
            initial={{ y: 32, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.24 }}
            className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-4 left-3 right-3 sm:left-4 sm:right-4 z-[95] mx-auto max-w-[960px] max-h-[min(45dvh,calc(100dvh-6rem))] overflow-y-auto rounded-[18px] sm:rounded-[20px] border border-white/15 bg-forest-950/95 p-3.5 sm:p-5 lg:p-6 text-white shadow-lift print:hidden"
          >
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 sm:gap-4">
              <div className="space-y-1 sm:space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2 text-[11px] sm:text-[11.5px] font-bold uppercase tracking-[0.14em] text-sand-100/90">
                  <ShieldCheck size={14} aria-hidden /> Cookie &amp; Embed Preferences
                </div>
                <p className="text-[12.5px] sm:text-[13.5px] lg:text-[14px] leading-snug sm:leading-relaxed text-sand-100">
                  We use essential browser storage to run this website securely. Optional features, such as the
                  interactive map, load only if you allow them. We use no advertising or analytics trackers. Read our{' '}
                  <Link to="/cookie-policy" className="underline text-white font-semibold hover:text-sand-100">
                    Cookie Policy
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy-policy" className="underline text-white font-semibold hover:text-sand-100">
                    Privacy Policy
                  </Link>
                  .
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={rejectOptional}
                  className="h-9 sm:h-10 px-3 sm:px-4 rounded-full border border-white/30 bg-white/10 text-[12px] sm:text-[13px] font-bold text-white hover:bg-white/20 transition-colors"
                >
                  Reject non-essential
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrefs(true)}
                  className="h-9 sm:h-10 px-3 sm:px-4 rounded-full border border-white/25 text-[12px] sm:text-[13px] font-semibold text-sand-100 hover:bg-white/10 transition-colors inline-flex items-center gap-1.5"
                >
                  <SlidersHorizontal size={14} aria-hidden /> Customize
                </button>
                <button
                  type="button"
                  onClick={acceptAll}
                  className="h-9 sm:h-10 px-4 sm:px-5 rounded-full bg-sand-100 text-[12px] sm:text-[13px] font-bold text-forest-950 hover:bg-white transition-colors"
                >
                  Accept all
                </button>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showPrefs && (
          <Modal
            onClose={() => setShowPrefs(false)}
            labelledBy="cookie-prefs-title"
            size="md"
            closeLabel="Close cookie preferences"
          >
            <div className="p-6 sm:p-7 overflow-y-auto">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">Privacy Controls</p>
              <h2 id="cookie-prefs-title" className="serif mt-1 text-[24px] font-medium text-forest-900">
                Customize Cookie Preferences
              </h2>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                Strictly Necessary storage stays on so sign-in and your choices keep working. Optional categories stay
                off unless you turn them on, and you can change this at any time from Cookie Settings in the footer.
              </p>

              <form onSubmit={onSavePrefs} className="mt-5 space-y-3">
                {COOKIE_CATEGORIES.map((cat) => {
                  const checked = cat.required ? true : Boolean(draft[cat.key]);
                  return (
                    <label
                      key={cat.key}
                      className="flex items-start justify-between gap-4 rounded-xl border border-line bg-mist-50 p-4 cursor-pointer"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[14.5px] font-bold text-forest-900">{cat.label}</span>
                          {cat.required && (
                            <span className="rounded-full bg-forest-900/10 px-2 py-0.5 text-[11px] font-semibold text-forest-900">
                              Required
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] leading-relaxed text-muted">{cat.description}</p>
                      </div>

                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={cat.required}
                        onChange={(e) => setDraft((d) => ({ ...d, [cat.key]: e.target.checked }))}
                        aria-label={`Toggle ${cat.label}`}
                        className="mt-1 h-5 w-5 rounded border-line-field accent-forest-900 shrink-0"
                      />
                    </label>
                  );
                })}

                <div className="pt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-line">
                  <button
                    type="button"
                    onClick={() => {
                      rejectOptional();
                      setShowPrefs(false);
                    }}
                    className="btn btn-secondary"
                  >
                    Reject non-essential
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        acceptAll();
                        setShowPrefs(false);
                      }}
                      className="btn btn-secondary"
                    >
                      Accept all
                    </button>
                    <button type="submit" className="btn btn-primary">
                      <Check size={15} aria-hidden /> Save Preferences
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}
