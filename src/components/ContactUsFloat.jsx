import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageCircle, Phone, X, Headset } from 'lucide-react';
import { useContactChannels } from '../lib/cms.js';

const HIDDEN_PATHS = ['/login', '/register'];

/**
 * Floating "Contact us" action. The number is no longer printed on every page;
 * it appears only after the visitor opens this panel. This is a presentation
 * choice — the number is public business information, not a secret.
 * Channels come from Website CMS → Site settings (useContactChannels); any
 * channel that is not configured is left out.
 */
export default function ContactUsFloat() {
  const { pathname } = useLocation();
  const { phoneDisplay, phoneHref, whatsappHref } = useContactChannels();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); }
    };
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  if (HIDDEN_PATHS.some((p) => pathname.startsWith(p))) return null;
  if (!phoneHref && !whatsappHref) return null;

  const option = 'flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-forest-900 hover:bg-surface-green outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30 transition-colors';

  return (
    <div ref={rootRef} className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-3 md:bottom-6 md:right-6 z-30 flex flex-col items-end gap-3">
      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            role="group"
            aria-label="Contact options"
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="glass-surface w-[min(18rem,calc(100vw-2.5rem))] rounded-2xl p-2 shadow-lift"
          >
            <div className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Talk to our trek team</div>
            {phoneHref && (
              <a href={phoneHref} className={option} aria-label={`Call Anthariksha Trekkers on ${phoneDisplay}`}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-forest-900 text-white"><Phone size={16} aria-hidden /></span>
                <span>
                  <span className="block text-[14px] font-bold">Call us</span>
                  <span className="block text-[12.5px] text-muted">{phoneDisplay}</span>
                </span>
              </a>
            )}
            {whatsappHref && (
              <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className={option} aria-label="Chat with Anthariksha Trekkers on WhatsApp (opens in a new tab)">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#1f8f4e] text-white"><MessageCircle size={16} aria-hidden /></span>
                <span>
                  <span className="block text-[14px] font-bold">WhatsApp</span>
                  <span className="block text-[12.5px] text-muted">Usually the quickest reply</span>
                </span>
              </a>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        ref={triggerRef}
        type="button"
        data-testid="contact-us-float"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={open ? 'Close contact options' : 'Contact us'}
        title={open ? 'Close' : 'Contact us'}
        initial={{ scale: 0, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 1.2, type: 'spring', stiffness: 200, damping: 18 }}
        className="inline-flex h-11 w-11 md:h-auto md:w-auto items-center justify-center gap-2 rounded-full bg-forest-900 p-0 md:px-4 md:py-3 text-sm font-semibold text-white shadow-lg shadow-black/25 hover:bg-mountain-600 transition-colors outline-none focus-visible:ring-4 focus-visible:ring-sky-500/40"
      >
        {open ? <X size={18} aria-hidden /> : <Headset size={18} aria-hidden />}
        <span className="hidden md:inline">{open ? 'Close' : 'Contact us'}</span>
      </motion.button>
    </div>
  );
}
