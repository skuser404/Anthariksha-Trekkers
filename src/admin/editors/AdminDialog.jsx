import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely } from '../../design/scrollLock.js';

/** Modal dialog in the admin panel's existing style (coordinated scroll lock, focus trap, Escape & backdrop close). */
export default function AdminDialog({ title, onCancel, children, wide = false, dismissible = true, zClass = 'z-[210]', maxWidthClass = '' }) {
  const panelRef = useRef(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    const prev = document.activeElement;
    const releaseScroll = acquireScrollLock();
    const unregisterLayer = registerOverlayLayer({
      panelRef,
      dismissible,
      trapTab: true,
      onEscape: () => onCancelRef.current?.()
    });
    const rafId = requestAnimationFrame(() => {
      const first = panelRef.current?.querySelector('input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])');
      if (first?.focus) first.focus();
      else panelRef.current?.focus?.();
    });
    return () => {
      cancelAnimationFrame(rafId);
      unregisterLayer();
      releaseScroll();
      restoreFocusSafely(prev, panelRef.current);
    };
  }, [dismissible]);

  const widthClass = maxWidthClass || (wide ? 'max-w-3xl' : 'max-w-lg');

  return (
    <div
      className={`fixed inset-0 ${zClass} bg-black/75 flex items-center justify-center p-3 sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => { if (dismissible && e.target === e.currentTarget) onCancelRef.current?.(); }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`w-full ${widthClass} rounded-2xl border border-cream/20 bg-base p-4 sm:p-6 text-cream shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto overflow-x-hidden modal-scroll modal-scroll-dark focus:outline-none`}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="serif text-xl sm:text-2xl min-w-0 break-words leading-tight">{title}</h2>
          {dismissible && (
            <button
              type="button"
              onClick={() => onCancelRef.current?.()}
              aria-label="Close dialog"
              className="h-9 w-9 shrink-0 rounded-full border border-cream/15 bg-cream/[0.04] grid place-items-center text-cream/75 hover:border-cream/40 hover:text-cream focus:outline-none focus-visible:ring-2 focus-visible:ring-ember"
            >
              <X size={16} aria-hidden />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

/** A labelled list of trips with checkboxes and a filter box. */
export function TrekMultiSelect({ treks, value, onChange, disabled = false, emptyLabel = 'All trips' }) {
  const selected = new Set(Array.isArray(value) ? value : []);
  const toggle = (id) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange?.(Array.from(next));
  };
  return (
    <div className="rounded-lg border border-cream/15 bg-cream/[0.03] max-h-56 overflow-y-auto divide-y divide-cream/10">
      <div className="px-3 py-2 text-[11px] text-cream/55">
        {selected.size === 0 ? emptyLabel : `${selected.size} selected`}
      </div>
      {treks.map((t) => (
        <label key={t.id} className={`flex items-center gap-2 px-3 py-1.5 text-xs ${disabled ? 'opacity-50' : 'cursor-pointer hover:bg-cream/[0.04]'}`}>
          <input type="checkbox" checked={selected.has(t.id)} disabled={disabled} onChange={() => toggle(t.id)} />
          <span className="text-cream/85">{t.name || t.id}</span>
          <span className="ml-auto font-mono text-[10px] text-cream/40">{t.id}</span>
          {t.publication_status && t.publication_status !== 'published' && (
            <span className="text-[10px] uppercase text-amber-300">{t.publication_status}</span>
          )}
        </label>
      ))}
    </div>
  );
}
