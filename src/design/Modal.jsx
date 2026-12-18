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
import { motion, useIsPresent, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely, syncBodyScrollLock } from './scrollLock.js';

const EASE_OUT = [0.22, 1, 0.36, 1];
let openDialogs = 0;
let savedOverflow = '';
const isWide = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 640px)').matches);

/**
 * Panel motion. 'default' is the original rise-and-fade used by every existing dialog.
 * 'sheet' (opt-in, used by the customer sign-in modal): a full bottom-sheet slide on
 * phones and a short lift-and-settle on wider screens; a plain short fade, with no
 * starting offset, when the OS asks for reduced motion.
 */
function panelMotion(preset, wide, reduce) {
  if (preset === 'sheet' && reduce) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1, transition: { duration: 0.15 } },
      exit: { opacity: 0, transition: { duration: 0.12 } }
    };
  }
  if (preset !== 'sheet') {
    return {
      initial: { y: 40, opacity: 0 },
      animate: { y: 0, opacity: 1 },
      exit: { y: 30, opacity: 0 },
      transition: { duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }
    };
  }
  return wide
    ? {
        initial: { opacity: 0, y: 14, scale: 0.98 },
        animate: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.3, ease: EASE_OUT } },
        exit: { opacity: 0, y: 8, scale: 0.985, transition: { duration: 0.18, ease: 'easeIn' } }
      }
    : {
        initial: { y: '100%' },
        animate: { y: 0, transition: { duration: 0.36, ease: EASE_OUT } },
        exit: { y: '100%', transition: { duration: 0.24, ease: 'easeIn' } }
      };
}

export default function Modal({
  onClose,
  labelledBy,
  describedBy,
  size = 'md',
  dismissible = true,
  initialFocusRef,
  closeLabel = 'Close',
  preset = 'default',
  children
}) {
  const reduceMotion = useReducedMotion();
  const isPresent = useIsPresent();
  const motionProps = panelMotion(preset, isWide(), reduceMotion);
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isPresent) return undefined;
    const previouslyFocused = document.activeElement;
    // Dialogs can overlap (the sign-in modal closes while the enquiry form opens):
    // the page stays locked until the LAST one closes, whatever the closing order.
    if (openDialogs === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    openDialogs += 1;
    const releaseScroll = acquireScrollLock();

    const focusTarget = initialFocusRef?.current || closeRef.current || panelRef.current;
    requestAnimationFrame(() => focusTarget?.focus());

    const unregisterLayer = registerOverlayLayer({
      panelRef,
      dismissible,
      trapTab: true,
      onEscape: () => onCloseRef.current?.()
    });
    return () => {
      unregisterLayer();
      openDialogs = Math.max(0, openDialogs - 1);
      if (openDialogs === 0) {
        document.body.style.overflow = savedOverflow;
      }
      releaseScroll();
      syncBodyScrollLock();
      restoreFocusSafely(previouslyFocused, panelRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPresent]);

  const width = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[size] || 'sm:max-w-lg';

  return (
    <motion.div
      className={`fixed inset-0 z-[120] flex items-end sm:items-center justify-center sm:p-6 ${isPresent ? '' : 'pointer-events-none'}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: preset === 'sheet' ? 0.22 : 0.2 }}
    >
      <div
        className="absolute inset-0 bg-forest-950/55 backdrop-blur-[5px]"
        aria-hidden
        onClick={() => isPresent && dismissible && onCloseRef.current?.()}
      />
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        {...motionProps}
        className={`relative w-full ${width} max-h-[92dvh] sm:max-h-[88dvh] flex flex-col bg-white/95 backdrop-blur-xl text-charcoal rounded-t-panel sm:rounded-panel shadow-modal overflow-hidden safe-bottom outline-none`}
      >
        {preset === 'sheet' && (
          <span aria-hidden className="sm:hidden absolute left-1/2 top-2 z-10 h-1 w-10 -translate-x-1/2 rounded-full bg-line" />
        )}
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
