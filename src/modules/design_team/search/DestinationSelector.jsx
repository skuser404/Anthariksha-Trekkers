import { useEffect, useId, useRef, useState } from 'react';
import { MapPin, Loader2, X, Search } from 'lucide-react';
import { searchPlaces, getPlaceSync, describePlace, LEVEL_LABEL, GEO_SOURCE } from '../../../lib/geography.js';
import { useDebounce } from '../../../lib/hooks.js';
import { FieldShell, valueClass } from './controls.jsx';

/**
 * Destination autocomplete (WAI-ARIA combobox pattern).
 *
 * Props
 *  - value: selected place id ('' when empty)
 *  - onSelect(placeId)        — '' clears
 *  - types: place types to offer (defaults to districts, cities, destinations)
 *  - within / scope / experience: narrow the suggestions
 */
export default function DestinationSelector({
  label = 'Destination',
  value,
  onSelect,
  types = ['region', 'district', 'city', 'destination'],
  within,
  scope,
  experience,
  placeholder = 'Where do you want to go?',
  error,
  wide,
  autoFocus
}) {
  const id = useId();
  const listId = `${id}-list`;
  const selected = getPlaceSync(value);
  const [text, setText] = useState(selected?.name || '');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const wrapRef = useRef(null);
  const inputRef = useRef(null);
  const q = useDebounce(text, 140);

  // Keep the visible text in sync when the value changes from outside
  useEffect(() => {
    setText(getPlaceSync(value)?.name || '');
  }, [value]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    const query = selected && q === selected.name ? '' : q;
    searchPlaces(query, { types, within, scope, experience, limit: 8 }).then((r) => {
      if (cancelled) return;
      setResults(r);
      setActiveIdx(r.length ? 0 : -1);
      setLoading(false);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, open, within, scope, experience, types.join(',')]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) close(); };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  });

  function close() {
    setOpen(false);
    setText(getPlaceSync(value)?.name || '');
  }

  function choose(place) {
    onSelect(place.id);
    setText(place.name);
    setOpen(false);
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActiveIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && open) {
      if (results[activeIdx]) {
        e.preventDefault();
        choose(results[activeIdx]);
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      close();
    }
  }

  return (
    <FieldShell id={id} label={label} error={error} wide={wide} hint={selected ? describePlace(selected.id).split(' · ')[1] : null}>
      <div ref={wrapRef} className="relative">
        <div className="flex items-center gap-2">
          <MapPin size={16} className="shrink-0 text-sky-500" aria-hidden />
          <input
            ref={inputRef}
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && activeIdx >= 0 ? `${listId}-${activeIdx}` : undefined}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            autoComplete="off"
            autoFocus={autoFocus}
            value={text}
            placeholder={placeholder}
            onChange={(e) => { setText(e.target.value); setOpen(true); if (!e.target.value) onSelect(''); }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className={`${valueClass} py-0.5`}
          />
          {value && (
            <button
              type="button"
              onClick={() => { onSelect(''); setText(''); inputRef.current?.focus(); }}
              className="shrink-0 h-6 w-6 grid place-items-center rounded-full text-muted hover:bg-surface-green hover:text-charcoal"
              aria-label={`Clear ${label.toLowerCase()}`}
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div
          hidden={!open}
          className="absolute left-[-17px] right-[-17px] sm:right-auto sm:w-[360px] sm:max-w-[calc(100vw-3rem)] top-[calc(100%+14px)] z-40 rounded-card border border-line bg-white shadow-lift overflow-hidden"
        >
          <ul id={listId} role="listbox" aria-label={`${label} suggestions`} className="max-h-[320px] overflow-y-auto py-1.5" data-lenis-prevent>
            {open && loading && results.length === 0 && (
              <li className="flex items-center gap-2 px-4 py-3 text-sm text-muted">
                <Loader2 size={15} className="animate-spin" aria-hidden /> Looking up places…
              </li>
            )}
            {open && !loading && results.length === 0 && (
              <li className="px-4 py-4 text-sm text-muted">
                <div className="flex items-center gap-2 font-semibold text-charcoal"><Search size={14} aria-hidden /> No matching places</div>
                <p className="mt-1">Try a nearby town, district or state, or clear the filters above.</p>
              </li>
            )}
            {open && results.map((p, i) => (
              <li
                key={p.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === activeIdx}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(p)}
                onMouseEnter={() => setActiveIdx(i)}
                className={`flex items-start gap-3 px-4 py-2.5 cursor-pointer ${i === activeIdx ? 'bg-sky-100/70' : ''}`}
              >
                <span className="mt-0.5 h-7 w-7 shrink-0 grid place-items-center rounded-lg bg-mist-50 text-mountain-600">
                  <MapPin size={14} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-[14.5px] font-semibold text-charcoal truncate">{p.name}</span>
                  <span className="block text-[12.5px] text-muted truncate">
                    {LEVEL_LABEL[p.type]}
                    {describePlace(p.id).includes(' · ') ? ` · ${describePlace(p.id).split(' · ')[1]}` : ''}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {GEO_SOURCE.status === 'DEMO' && (
            <div className="border-t border-line bg-mist-50 px-4 py-2 text-[11.5px] text-muted">
              Some places have no listed trip yet and are planned on request.
            </div>
          )}
        </div>
      </div>
    </FieldShell>
  );
}
