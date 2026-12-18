/**
 * Shared filter toolbar for the Unified Admin Catalogue
 * (used by Itinerary Editor, Trek Management, and Trip Price Editor).
 */
import { EXPERIENCE_CATEGORIES, SOURCE_KIND_LABELS } from '../../lib/unifiedCatalog.js';
import { TextInput, Select } from './_shared.jsx';

export function filterCatalogueTrips(trips, { search = '', category = 'all', country = 'all', state = 'all', pubStatus = 'all', pricingStatus = 'all', completeness = 'all' } = {}) {
  const q = search.trim().toLowerCase();
  return (trips || []).filter((t) => {
    if (category !== 'all' && t.experienceCategory !== category) return false;
    if (country !== 'all' && String(t.country || '') !== country) return false;
    if (state !== 'all' && String(t.state || '') !== state) return false;
    if (pubStatus !== 'all' && String(t.publicationStatus || 'published') !== pubStatus) return false;
    if (pricingStatus !== 'all' && String(t.availabilityStatus || 'coming_soon') !== pricingStatus) return false;
    if (completeness === 'incomplete' && t.completeness?.complete) return false;
    if (completeness === 'complete' && !t.completeness?.complete) return false;
    if (!q) return true;
    return [t.name, t.id, t.slug, t.destination, t.district, t.state, t.country, t.region, SOURCE_KIND_LABELS[t.sourceKind]]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
}

export function CatalogueFilterBar({
  trips = [],
  filters,
  onChange,
  includeLandmarks = false,
  onToggleLandmarks = null,
  showCompleteness = true,
  showPricingFilter = true
}) {
  const countries = ['all', ...Array.from(new Set(trips.map((t) => t.country).filter(Boolean))).sort()];
  const states = [
    'all',
    ...Array.from(
      new Set(
        trips
          .filter((t) => filters.country === 'all' || t.country === filters.country)
          .map((t) => t.state)
          .filter(Boolean)
      )
    ).sort()
  ];

  const update = (k, v) => onChange({ ...filters, [k]: v, ...(k === 'country' ? { state: 'all' } : {}) });

  return (
    <div className="space-y-3 mb-5 rounded-2xl border border-cream/10 bg-cream/[0.02] p-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        <div className="lg:col-span-2">
          <TextInput
            value={filters.search}
            onChange={(v) => update('search', v)}
            placeholder="Search by trip, country, state, district, or ID…"
            aria-label="Search trips"
          />
        </div>
        <Select
          aria-label="Filter by experience category"
          value={filters.category}
          onChange={(v) => update('category', v)}
          options={[
            { value: 'all', label: 'All Categories' },
            ...EXPERIENCE_CATEGORIES.map((c) => ({ value: c.value, label: c.label }))
          ]}
        />
        <Select
          aria-label="Filter by country"
          value={filters.country}
          onChange={(v) => update('country', v)}
          options={countries.map((c) => ({ value: c, label: c === 'all' ? 'All Countries' : c }))}
        />
        <Select
          aria-label="Filter by state"
          value={filters.state}
          onChange={(v) => update('state', v)}
          options={states.map((s) => ({ value: s, label: s === 'all' ? 'All States / Regions' : s }))}
        />
        <Select
          aria-label="Filter by publication status"
          value={filters.pubStatus}
          onChange={(v) => update('pubStatus', v)}
          options={[
            { value: 'all', label: 'All Pub. Statuses' },
            { value: 'published', label: 'Published' },
            { value: 'draft', label: 'Draft' },
            { value: 'archived', label: 'Archived' }
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-cream/65">
        <div className="flex flex-wrap items-center gap-2">
          {showPricingFilter && (
            <select
              aria-label="Filter by availability status"
              value={filters.pricingStatus}
              onChange={(e) => update('pricingStatus', e.target.value)}
              className="px-3 py-1.5 rounded-full bg-cream/[0.05] border border-cream/15 text-xs text-cream"
            >
              <option value="all" className="bg-base">All Availability</option>
              <option value="available" className="bg-base">Available</option>
              <option value="closed" className="bg-base">Closed</option>
              <option value="coming_soon" className="bg-base">Coming Soon</option>
            </select>
          )}
          {showCompleteness && (
            <select
              aria-label="Filter by completeness"
              value={filters.completeness}
              onChange={(e) => update('completeness', e.target.value)}
              className="px-3 py-1.5 rounded-full bg-cream/[0.05] border border-cream/15 text-xs text-cream"
            >
              <option value="all" className="bg-base">All Records</option>
              <option value="incomplete" className="bg-base">Missing Fields / Incomplete</option>
              <option value="complete" className="bg-base">Complete Profiles</option>
            </select>
          )}
          {onToggleLandmarks && (
            <label className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cream/15 cursor-pointer hover:border-ember/40">
              <input
                type="checkbox"
                checked={includeLandmarks}
                onChange={(e) => onToggleLandmarks(e.target.checked)}
              />
              <span>Include State Landmark POIs (TN/KL/MH/AP)</span>
            </label>
          )}
        </div>
        <button
          type="button"
          onClick={() => onChange({ search: '', category: 'all', country: 'all', state: 'all', pubStatus: 'all', pricingStatus: 'all', completeness: 'all' })}
          className="text-ember hover:underline"
        >
          Reset filters
        </button>
      </div>
    </div>
  );
}
