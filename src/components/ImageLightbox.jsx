import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, ImageOff } from 'lucide-react';

/**
 * Fullscreen image viewer.
 * items: [{ src, alt, caption?, meta? }]; index: number; onIndex(i); onClose()
 * Keyboard: ←/→ navigate, Esc closes; focus is trapped and restored.
 * Touch: horizontal swipe navigates.
 */
export default function ImageLightbox({ items, index, onIndex, onClose, labelId = 'lightbox-title' }) {
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const touch = useRef(null);
  const [failed, setFailed] = useState(false);
  const item = items[index];
  const count = items.length;

  // Latest values for the mount-once keyboard handler (no focus jumps on navigation).
  const live = useRef({ index, count, onClose, onIndex });
  live.current = { index, count, onClose, onIndex };

  useEffect(() => { setFailed(false); }, [index]);

  useEffect(() => {
    const prev = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.__lenis?.stop?.();
    closeRef.current?.focus();
    const onKey = (e) => {
      const { index: i, count: n, onClose: close, onIndex: go } = live.current;
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (e.key === 'ArrowRight' && n > 1) go((i + 1) % n);
      else if (e.key === 'ArrowLeft' && n > 1) go((i - 1 + n) % n);
      else if (e.key === 'Tab' && panelRef.current) {
        const nodes = [...panelRef.current.querySelectorAll('button:not([disabled])')];
        if (!nodes.length) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      window.__lenis?.start?.();
      prev?.focus?.();
    };
  }, []);

  if (!item) return null;

  const node = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelId}
      className="fixed inset-0 z-[300] bg-black/95 flex flex-col"
      onTouchStart={(e) => { touch.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        if (touch.current == null || count < 2) return;
        const dx = (e.changedTouches[0]?.clientX ?? touch.current) - touch.current;
        if (Math.abs(dx) > 50) onIndex(dx < 0 ? (index + 1) % count : (index - 1 + count) % count);
        touch.current = null;
      }}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white/80 text-sm">
        <span id={labelId} className="truncate">{item.caption || item.alt || 'Photo'}</span>
        <div className="flex items-center gap-3 shrink-0">
          {count > 1 && <span className="text-xs text-white/55">{index + 1} / {count}</span>}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close viewer"
            className="h-10 w-10 grid place-items-center rounded-full bg-white/10 hover:bg-white/20 outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
      </div>

      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2 sm:px-16" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        {failed || !item.src ? (
          <div className="text-white/60 flex flex-col items-center gap-2 text-sm">
            <ImageOff size={28} aria-hidden /> This image could not be loaded (the link may have expired). Close and reopen to refresh.
          </div>
        ) : (
          <img
            src={item.src}
            alt={item.alt || item.caption || ''}
            className="max-h-full max-w-full object-contain select-none"
            draggable={false}
            onError={() => setFailed(true)}
          />
        )}
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => onIndex((index - 1 + count) % count)}
              aria-label="Previous photo"
              className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 h-11 w-11 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <ChevronLeft size={22} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => onIndex((index + 1) % count)}
              aria-label="Next photo"
              className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 h-11 w-11 grid place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <ChevronRight size={22} aria-hidden />
            </button>
          </>
        )}
      </div>

      {(item.meta || item.description) && (
        <div className="px-4 py-3 text-center text-xs text-white/60 max-w-3xl mx-auto">
          {item.description && <p className="text-white/75 text-sm mb-1">{item.description}</p>}
          {item.meta}
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(node, document.body) : node;
}
