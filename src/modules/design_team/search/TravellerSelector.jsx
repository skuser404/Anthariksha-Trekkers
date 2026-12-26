import { useEffect, useId, useRef, useState } from 'react';
import { Users, Minus, Plus, ChevronDown } from 'lucide-react';
import { FieldShell } from './controls.jsx';

/**
 * Counter popover for travellers / participants / guests + rooms.
 *
 * rows: [{ key, label, hint?, min, max }]
 * values: { [key]: number }
 * onChange(key, number)
 * summary(values) → string shown in the tile
 */
export default function TravellerSelector({ label = 'Travellers', rows, values, onChange, summary, error }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const text = summary
    ? summary(values)
    : rows.map((r) => `${values[r.key]} ${r.label.toLowerCase()}`).join(' · ');

  return (
    <FieldShell id={id} label={label} error={error}>
      <div ref={wrapRef} className="relative">
        <button
          id={id}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="w-full flex items-center gap-2 text-left py-0.5 outline-none"
        >
          <Users size={16} className="shrink-0 text-mountain-600" aria-hidden />
          <span className="flex-1 truncate text-[16px] sm:text-[17px] font-semibold text-charcoal">{text}</span>
          <ChevronDown size={16} className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>

        {open && (
          <div
            role="dialog"
            aria-label={`${label} selection`}
            className="absolute right-[-17px] left-[-17px] sm:left-auto sm:w-[300px] sm:max-w-[calc(100vw-3rem)] top-[calc(100%+14px)] z-40 rounded-card border border-line bg-white p-4 shadow-lift"
          >
            <div className="space-y-3">
              {rows.map((r) => {
                const v = values[r.key];
                return (
                  <div key={r.key} className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[14.5px] font-semibold text-charcoal">{r.label}</div>
                      {r.hint && <div className="text-[12px] text-muted">{r.hint}</div>}
                    </div>
                    <div className="flex items-center gap-2" role="group" aria-label={r.label}>
                      <button
                        type="button"
                        onClick={() => onChange(r.key, Math.max(r.min, v - 1))}
                        disabled={v <= r.min}
                        aria-label={`Fewer ${r.label.toLowerCase()}`}
                        className="h-9 w-9 grid place-items-center rounded-full border border-line text-charcoal hover:border-sky-500 disabled:opacity-35 disabled:hover:border-line"
                      >
                        <Minus size={15} />
                      </button>
                      <output aria-live="polite" className="w-7 text-center text-[15px] font-bold text-charcoal">{v}</output>
                      <button
                        type="button"
                        onClick={() => onChange(r.key, Math.min(r.max, v + 1))}
                        disabled={v >= r.max}
                        aria-label={`More ${r.label.toLowerCase()}`}
                        className="h-9 w-9 grid place-items-center rounded-full border border-line text-charcoal hover:border-sky-500 disabled:opacity-35 disabled:hover:border-line"
                      >
                        <Plus size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-4 w-full h-10 rounded-full bg-forest-900 text-white text-sm font-semibold hover:bg-forest-800"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </FieldShell>
  );
}
