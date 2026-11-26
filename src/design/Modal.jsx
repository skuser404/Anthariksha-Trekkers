/**
 * Accessible modal / bottom sheet.
 * - role="dialog" + aria-modal, labelled by `labelledBy`
 * - focus moves inside on open, Tab is trapped, focus returns on close
 * - Escape and backdrop click close (unless `dismissible={false}`)
 * - locks page scroll (and Lenis smooth scroll) while open
 * - bottom sheet on mobile, centred panel from `sm`
 * - no backdrop blur (expensive to composite on low-end phones)
 *
 * Render it inside <AnimatePresence> for exit transitions.
 */
import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function Modal({
  onClose,
  labelledBy,
  describedBy,
  size = 'md',
  dismissible = true,
  initialFocusRef,
  closeLabel = 'Close',
  children
}) {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.__lenis?.stop();

    const focusTarget = initialFocusRef?.current || closeRef.current;
    requestAnimationFrame(() => focusTarget?.focus());

    const onKey = (e) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const nodes = [...panelRef.current.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    // Capture phase + stopPropagation: when this modal sits on top of another
    // dialog (e.g. booking form over the trek detail), Escape closes only this one.
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      window.__lenis?.start();
      if (previouslyFocused && typeof previouslyFocused.focus === 'function') previouslyFocused.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const width = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[size] || 'sm:max-w-lg';

  return (
    <motion.div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div
        className="absolute inset-0 bg-forest-950/55"
        aria-hidden
        onClick={() => dismissible && onCloseRef.current?.()}
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
        className={`relative w-full ${width} max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-white text-charcoal rounded-t-panel sm:rounded-panel shadow-modal overflow-hidden`}
      >
        {dismissible && (
          <button
            ref={closeRef}
            type="button"
            onClick={() => onCloseRef.current?.()}
            aria-label={closeLabel}
            className="absolute right-3 top-3 z-10 h-10 w-10 grid place-items-center rounded-full bg-white/95 text-forest-900 border border-line hover:bg-surface-green outline-none focus-visible:ring-4 focus-visible:ring-sky-500/35"
          >
            <X size={18} aria-hidden />
          </button>
        )}
        <div className="overflow-y-auto overscroll-contain modal-scroll" data-lenis-prevent>
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}
