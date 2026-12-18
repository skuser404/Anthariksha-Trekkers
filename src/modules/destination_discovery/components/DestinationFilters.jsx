import { useEffect, useRef } from 'react';
import { Search, X, SlidersHorizontal, MapPin } from 'lucide-react';
import { DESTINATION_CATEGORIES, getGeoFilterOptions } from '../data/destinationAdapter.js';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely } from '../../../design/scrollLock.js';

/**
 * Search, category pills, and Country → State/Region → District → City → Destination
 * filters for Destination Discovery. Does NOT duplicate the Sector 01 booking panel.
 */
export default function DestinationFilters({
  filters,
  onChange,
  onReset,
  categoryCounts,
  mobileOpen,
  setMobileOpen
}) {
  const geoOptions = getGeoFilterOptions(filters);
  const activeGeoCount = ['country', 'region', 'district', 'city', 'destination'].filter((k) => Boolean(filters[k])).length;
  const activeFilterCount = activeGeoCount + (filters.category && filters.category !== 'all' ? 1 : 0) + (filters.q ? 1 : 0);

  function setGeo(level, value) {
    const order = ['country', 'region', 'district', 'city', 'destination'];
    const idx = order.indexOf(level);
    const next = { ...filters, [level]: value };
    for (const deeper of order.slice(idx + 1)) {
      next[deeper] = '';
    }
    onChange(next);
  }

  return (
    <div className="space-y-4">
      {/* Search + mobile filter drawer trigger */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <label htmlFor="dest-search-input" className="sr-only">
            Search destinations by name, district, state, or country
          </label>
          <input
            id="dest-search-input"
            type="search"
            value={filters.q}
            onChange={(e) => onChange({ ...filters, q: e.target.value })}
            placeholder="Search destinations, states, countries or regions (e.g. Kudremukh, Coorg, Nepal)…"
            className="h-12 w-full rounded-card border border-line bg-white pl-11 pr-10 text-[14.5px] text-charcoal placeholder:text-muted shadow-card outline-none transition focus:border-sky-500 focus:ring-2 focus:ring-sky-500/40"
          />
          {filters.q && (
            <button
              type="button"
              onClick={() => onChange({ ...filters, q: '' })}
              aria-label="Clear destination search"
              className="absolute right-3 top-1/2 -translate-y-1/2 grid h-7 w-7 place-items-center rounded-full text-muted hover:bg-surface-green hover:text-charcoal"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="lg:hidden inline-flex w-full sm:w-auto h-12 items-center justify-center gap-2 rounded-field border border-line-field bg-white px-4 text-[14px] font-bold text-forest-900 shadow-card outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
        >
          <SlidersHorizontal size={16} aria-hidden />
          Geographic filters
          {activeGeoCount > 0 && (
            <span className="rounded-full bg-mountain-600 px-2 py-0.5 text-[11px] font-bold text-white">
              {activeGeoCount}
            </span>
          )}
        </button>
      </div>

      {/* Category pills (scrollable on mobile, wrapped on desktop) */}
      <div
        role="group"
        aria-label="Destination category filters"
        className="-mx-4 px-4 sm:mx-0 sm:px-0 flex gap-2 overflow-x-auto sm:flex-wrap scrollbar-none pb-1"
      >
        {DESTINATION_CATEGORIES.map((cat) => {
          const active = (filters.category || 'all') === cat.key;
          const count = categoryCounts[cat.key] ?? 0;
          return (
            <button
              key={cat.key}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ ...filters, category: cat.key === 'all' ? '' : cat.key })}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3.5 h-10 text-[13px] font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                active
                  ? 'border-forest-900 bg-forest-900 text-white'
                  : 'border-line bg-white text-charcoal hover:border-line-field'
              }`}
            >
              <span>{cat.label}</span>
              <span className={`text-[11.5px] ${active ? 'text-sand-100/80' : 'text-muted'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Desktop Geographic Cascade Filters */}
      <div className="hidden lg:block rounded-card border border-line bg-white p-4 shadow-card">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.16em] text-muted">
            <MapPin size={14} className="text-mountain-600" aria-hidden />
            Geographic hierarchy
          </div>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="text-[12.5px] font-bold text-sky-700 hover:underline outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
            >
              Reset all filters ({activeFilterCount})
            </button>
          )}
        </div>
        <GeoSelectGrid filters={filters} geoOptions={geoOptions} setGeo={setGeo} />
      </div>

      {/* Mobile Geographic Filter Drawer */}
      <MobileFilterDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} onReset={onReset} activeCount={activeGeoCount}>
        <GeoSelectGrid filters={filters} geoOptions={geoOptions} setGeo={setGeo} vertical />
      </MobileFilterDrawer>
    </div>
  );
}

function GeoSelectGrid({ filters, geoOptions, setGeo, vertical = false }) {
  const selects = [
    { key: 'country', label: 'Country', options: geoOptions.countries, value: filters.country },
    { key: 'region', label: 'State / Region', options: geoOptions.regions, value: filters.region },
    { key: 'district', label: 'District', options: geoOptions.districts, value: filters.district },
    { key: 'city', label: 'City / Town', options: geoOptions.cities, value: filters.city },
    { key: 'destination', label: 'Destination / Stop', options: geoOptions.destinations, value: filters.destination }
  ];

  return (
    <div className={vertical ? 'grid grid-cols-1 gap-3.5' : 'grid grid-cols-5 gap-3'}>
      {selects.map((s) => (
        <label key={s.key} className="block">
          <span className="block text-[11px] font-bold uppercase tracking-[0.12em] text-muted mb-1">
            {s.label}
          </span>
          <select
            value={s.value || ''}
            onChange={(e) => setGeo(s.key, e.target.value)}
            disabled={s.options.length === 0}
            className="h-10 w-full rounded-xl border border-line bg-mist-50 px-3 text-[13.5px] font-semibold text-charcoal outline-none transition focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/40 disabled:opacity-50"
          >
            <option value="">All {s.label.toLowerCase()}</option>
            {s.options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}

function MobileFilterDrawer({ open, onClose, onReset, activeCount, children }) {
  const closeBtnRef = useRef(null);
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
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
  }, [open]);

  if (!open) return null;

  return (
    <div ref={panelRef} tabIndex={-1} className="fixed inset-0 z-50 lg:hidden outline-none" role="dialog" aria-modal="true" aria-label="Geographic destination filters">
      <div className="fixed inset-0 bg-forest-950/55" onClick={onClose} aria-hidden />
      <div className="fixed inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-panel bg-white p-5 shadow-modal" data-lenis-prevent>
        <div className="flex items-center justify-between pb-4 border-b border-line">
          <div>
            <h2 className="serif text-[22px] font-medium text-forest-900">Filter by location</h2>
            <p className="text-[12.5px] text-muted">Narrow by country, state, district, city, or destination.</p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="grid h-10 w-10 place-items-center rounded-full bg-surface-green text-forest-900 hover:bg-mountain-100 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
          >
            <X size={18} />
          </button>
        </div>

        <div className="py-5">{children}</div>

        <div className="flex items-center gap-3 pt-3 border-t border-line">
          {activeCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="btn btn-secondary"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn btn-primary flex-1"
          >
            Show destinations
          </button>
        </div>
      </div>
    </div>
  );
}
