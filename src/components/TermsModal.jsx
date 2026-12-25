import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import { supabase, supabaseEnabled } from '../lib/supabase.js';
import { Markdown } from '../lib/markdown.jsx';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely } from '../design/scrollLock.js';

// Versioned policies live on their own pages (src/modules/legal). This modal
// only points to them and never restates fees or terms, so there is one source.
const VERSIONED_KINDS = new Set(['terms', 'cancellation', 'refund', 'privacy']);
const FALLBACK = {
  terms: { title: 'Terms & Conditions', body: '# Terms & Conditions\n\nThe full, current Terms & Conditions are at [/terms-and-conditions](/terms-and-conditions).' },
  cancellation: { title: 'Cancellation & Refund Policy', body: '# Cancellation & Refund Policy\n\nThe full, current policy, including the cancellation fee structure, is at [/cancellation-refund-policy](/cancellation-refund-policy).' },
  privacy: { title: 'Privacy Policy', body: '# Privacy Policy\n\nThe full, current Privacy Policy is at [/privacy-policy](/privacy-policy).' }
};

export default function TermsModal({ kind, onClose }) {
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const closeBtnRef = useRef(null);
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      if (supabaseEnabled && !VERSIONED_KINDS.has(kind)) {
        const { data, error } = await supabase
          .from('terms_documents')
          .select('title, body')
          .eq('kind', kind)
          .eq('is_published', true)
          .maybeSingle();
        if (cancelled) return;
        if (!error && data) {
          setDoc(data);
          setLoading(false);
          return;
        }
      }
      if (!cancelled) {
        setDoc(FALLBACK[kind] || FALLBACK.terms);
        setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [kind]);

  // Lock background scroll cleanly via shared token stack and restore previous focus safely on close
  useEffect(() => {
    const previouslyFocused = document.activeElement;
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
      restoreFocusSafely(previouslyFocused, panelRef.current);
    };
  }, []);

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.4 }}
        className="fixed inset-0 z-[140] flex items-stretch justify-center"
        role="dialog"
        aria-modal="true"
        aria-labelledby="terms-modal-title"
      >
        <motion.div
          className="absolute inset-0 bg-forest-950/60"
          onClick={onClose}
        />

        <motion.div
          ref={panelRef}
          tabIndex={-1}
          initial={{ y: 50, opacity: 0, scale: 0.98 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 30, opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.55, ease: [0.7, 0, 0.2, 1] }}
          className="relative z-10 w-full lg:my-10 lg:mx-6 lg:max-w-3xl bg-white text-charcoal rounded-none lg:rounded-panel overflow-hidden flex flex-col max-h-[100dvh] lg:max-h-[90dvh] outline-none"
        >
          <header className="sticky top-0 z-10 px-6 lg:px-10 py-5 flex items-center justify-between bg-white border-b border-line">
            <div>
              <div className="eyebrow text-mountain-600">Policy</div>
              <div id="terms-modal-title" className="serif text-2xl mt-1">{doc?.title || 'Loading…'}</div>
            </div>
            <button
              ref={closeBtnRef}
              onClick={onClose}
              aria-label="Close"
              className="h-11 w-11 rounded-full bg-mist-50 hover:bg-forest-900 hover:text-white grid place-items-center transition-colors outline-none focus-visible:ring-2 focus-visible:ring-forest-900"
            >
              <X size={18} />
            </button>
          </header>

          <div
            data-lenis-prevent
            className="flex-1 overflow-y-auto modal-scroll px-6 lg:px-10 py-8 lg:py-10"
          >
            {loading && <div className="text-muted text-sm">Loading…</div>}
            {doc && !loading && <Markdown>{doc.body}</Markdown>}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
