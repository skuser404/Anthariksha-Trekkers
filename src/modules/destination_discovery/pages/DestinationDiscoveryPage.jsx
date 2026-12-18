import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Info, Compass, SearchX, Send, X, Sparkles } from 'lucide-react';
import { PageHero, Container, EmptyState, ButtonLink, CardSkeleton } from '../../../design/primitives.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import {
  GEO_SOURCE,
  DESTINATION_CATEGORIES,
  buildDestinationRecords,
  filterDestinations,
  getPlaceSync
} from '../data/destinationAdapter.js';
import DestinationFilters from '../components/DestinationFilters.jsx';
import DestinationCard from '../components/DestinationCard.jsx';
import ExplorerTabs from '../components/ExplorerTabs.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';

const QUICK_SPOTS = [
  { label: 'Chikkamagaluru', params: { country: 'in', region: 'in-ka', district: 'ka-chikkamagaluru' } },
  { label: 'Coorg (Kodagu)', params: { country: 'in', region: 'in-ka', district: 'ka-kodagu' } },
  { label: 'Weekend getaways', params: { category: 'weekend' } },
  { label: 'Nature & wildlife', params: { category: 'nature' } },
  { label: 'International (demo)', params: { category: 'international' } }
];

export default function DestinationDiscoveryPage() {
  usePageTitle('Destinations — Discover places & trailheads');
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const { experiences, loading } = useCatalog();

  const filters = useMemo(
    () => ({
      q: searchParams.get('q') || '',
      category: searchParams.get('category') || '',
      country: searchParams.get('country') || '',
      region: searchParams.get('region') || '',
      district: searchParams.get('district') || '',
      city: searchParams.get('city') || '',
      destination: searchParams.get('destination') || ''
    }),
    [searchParams]
  );

  const allRecords = useMemo(() => buildDestinationRecords(experiences), [experiences]);

  const categoryCounts = useMemo(() => {
    // Count categories within the currently selected geo + search query (excluding category itself)
    const geoScoped = filterDestinations(allRecords, { ...filters, category: '' });
    const counts = { all: geoScoped.length };
    for (const c of DESTINATION_CATEGORIES) {
      if (c.key === 'all') continue;
      counts[c.key] = geoScoped.filter((r) => r.categories.includes(c.key)).length;
    }
    return counts;
  }, [allRecords, filters]);

  const filtered = useMemo(() => filterDestinations(allRecords, filters), [allRecords, filters]);

  function updateFilters(next) {
    // view=all keeps the directory open when every filter is cleared
    // (a bare /destinations opens the destination explorer instead).
    const p = new URLSearchParams({ view: 'all' });
    for (const k of ['q', 'category', 'country', 'region', 'district', 'city', 'destination']) {
      if (next[k]) p.set(k, next[k]);
    }
    setSearchParams(p, { replace: true });
  }

  function resetFilters() {
    setSearchParams({ view: 'all' }, { replace: true });
  }

  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.q) chips.push({ key: 'q', label: `Search: "${filters.q}"` });
    if (filters.category) {
      const cat = DESTINATION_CATEGORIES.find((c) => c.key === filters.category);
      if (cat) chips.push({ key: 'category', label: cat.label });
    }
    for (const k of ['country', 'region', 'district', 'city', 'destination']) {
      if (filters[k]) {
        const p = getPlaceSync(filters[k]);
        if (p) chips.push({ key: k, label: p.name });
      }
    }
    return chips;
  }, [filters]);

  function clearOneFilter(key) {
    if (['country', 'region', 'district', 'city', 'destination'].includes(key)) {
      const order = ['country', 'region', 'district', 'city', 'destination'];
      const idx = order.indexOf(key);
      const next = { ...filters };
      for (const k of order.slice(idx)) next[k] = '';
      updateFilters(next);
    } else {
      updateFilters({ ...filters, [key]: '' });
    }
  }

  return (
    <>
      <PageHero
        eyebrow="Destination Discovery"
        title="Where every ridge leads somewhere real"
        intro="Explore Western Ghats peaks, coastal trails, hill regions and curated stops. Narrow by category or geographic hierarchy to see what runs there."
        image="/images/web/blue-sky-ridge-1600.webp"
      >
        <ExplorerTabs active="all" className="mt-6" />
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.14em] text-muted mr-1">
            <Sparkles size={13} className="text-mountain-600" aria-hidden /> Quick explore:
          </span>
          {QUICK_SPOTS.map((spot) => (
            <button
              key={spot.label}
              type="button"
              onClick={() => updateFilters({ q: '', category: '', country: '', region: '', district: '', city: '', destination: '', ...spot.params })}
              className="rounded-full border border-line-field bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-forest-900 transition-colors duration-fast hover:bg-surface-green hover:border-forest-700 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
            >
              {spot.label}
            </button>
          ))}
          <Link
            to="/tamil-nadu"
            className="rounded-full bg-forest-900 px-3.5 py-1.5 text-[12.5px] font-bold text-white transition-colors hover:bg-forest-800 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
          >
            Tamil Nadu Guide (36 Places) →
          </Link>
          <Link
            to="/kerala"
            className="rounded-full bg-mountain-600 px-3.5 py-1.5 text-[12.5px] font-bold text-white transition-colors hover:bg-forest-800 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
          >
            Kerala Guide (28 Places) →
          </Link>
          <Link
            to="/maharashtra"
            className="rounded-full bg-forest-800 px-3.5 py-1.5 text-[12.5px] font-bold text-white transition-colors hover:bg-forest-900 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
          >
            Maharashtra Guide (30 Places) →
          </Link>
          <Link
            to="/andhra-pradesh"
            className="rounded-full bg-forest-700 px-3.5 py-1.5 text-[12.5px] font-bold text-white transition-colors hover:bg-forest-800 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
          >
            Andhra Pradesh Guide (30 Places) →
          </Link>
        </div>
      </PageHero>

      <section className="overflow-x-clip bg-mist-50 py-10 lg:py-14" aria-labelledby="discovery-heading">
        <Container>
          {/* Demo dataset transparency banner */}
          {GEO_SOURCE.status === 'DEMO' && (
            <div className="mb-6 flex items-start gap-2.5 rounded-card border border-sky-500/20 bg-sky-100/70 px-4 py-3 text-[13.5px] text-charcoal">
              <Info size={16} className="mt-[2px] shrink-0 text-sky-700" aria-hidden />
              <div>
                <span className="font-bold">Demonstration geography directory ({GEO_SOURCE.verification}):</span>{' '}
                Locations without listed experiences show as <em>On request</em> until verified destination records and departure schedules ship in the database.
              </div>
            </div>
          )}

          <DestinationFilters
            filters={filters}
            onChange={updateFilters}
            onReset={resetFilters}
            categoryCounts={categoryCounts}
            mobileOpen={mobileFiltersOpen}
            setMobileOpen={setMobileFiltersOpen}
          />

          {/* Results summary + active filter chips */}
          <div className="mt-8 mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 id="discovery-heading" className="serif text-[28px] sm:text-[34px] font-medium text-forest-900 leading-tight">
                {loading && !allRecords.length
                  ? 'Loading destinations…'
                  : `${filtered.length} ${filtered.length === 1 ? 'destination' : 'destinations'} found`}
              </h2>
              {activeChips.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Active destination filters">
                  {activeChips.map((chip) => (
                    <li key={chip.key}>
                      <button
                        type="button"
                        onClick={() => clearOneFilter(chip.key)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-[12.5px] font-semibold text-charcoal hover:border-error hover:text-error transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      >
                        <span>{chip.label}</span>
                        <X size={13} aria-hidden />
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex items-center rounded-full px-3 py-1 text-[12.5px] font-bold text-sky-700 hover:underline"
                    >
                      Clear all
                    </button>
                  </li>
                </ul>
              )}
            </div>

            <Link
              to="/experiences"
              className="inline-flex items-center gap-1.5 text-[13.5px] font-bold text-sky-700 hover:underline shrink-0"
            >
              <Compass size={15} aria-hidden /> Browse all experiences
            </Link>
          </div>

          {loading && !allRecords.length ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <CardSkeleton key={i} />)}
            </div>
          ) : filtered.length > 0 ? (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filtered.map((dest, idx) => (
                <li key={dest.id}>
                  <DestinationCard destination={dest} index={idx} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={SearchX}
              title="No destinations match these filters"
              actions={
                <>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center justify-center h-11 px-5 rounded-full bg-forest-900 text-white text-[14px] font-bold hover:bg-forest-800 outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                  >
                    Reset filters
                  </button>
                  <ButtonLink to="/contact#plan" variant="primary">
                    <Send size={15} aria-hidden /> Ask our trip planners
                  </ButtonLink>
                </>
              }
            >
              Try broadening the region or clearing your search query. If you have a custom destination in mind, our trip planners can check what is possible.
            </EmptyState>
          )}
        </Container>
      </section>
    </>
  );
}
