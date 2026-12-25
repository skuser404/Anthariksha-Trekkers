import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, X, SearchX, Send, Info, Compass } from 'lucide-react';
import { PageHero, Container, EmptyState, ButtonLink, CardSkeleton, ErrorState, Reveal } from '../../../design/primitives.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { useSiteTheme } from '../../../lib/theme.js';
import { usePageTitle } from '../../../app/usePageTitle.js';
import FeaturedDestinationCard from '../../design_team/cards/FeaturedDestinationCard.jsx';
import ExplorerTabs from '../components/ExplorerTabs.jsx';
import RegionCard from '../components/RegionCard.jsx';
import CountryCard from '../components/CountryCard.jsx';
import DestinationCard from '../components/DestinationCard.jsx';
import ExplorerPhoto, { PhotoCredit } from '../components/ExplorerPhoto.jsx';
import {
  INDIA_ZONES,
  applyStateSettings,
  availableIndiaRegions,
  buildIndiaExplorer,
  buildInternationalExplorer,
  buildPopularDestinations,
  filterCountries,
  filterIndiaRegions,
  loadStateGuideStats,
  summarizeIndia
} from '../data/explorerData.js';
import { buildDestinationRecords, filterDestinations } from '../data/destinationAdapter.js';
import { destinationPhoto } from '../data/destinationPhotos.js';
import { useCatalogueStates } from '../../../lib/catalogueStates.js';

const VIEW_COPY = {
  india: {
    title: 'Explore India',
    pageTitle: 'Explore India — States & Union Territories',
    eyebrow: 'Destination explorer · India',
    intro: 'The states where we list trips or publish a verified state guide. See where our listed trips start, open a state guide, or ask our planners about anywhere else.',
    photo: 'card-india'
  },
  international: {
    title: 'International adventures',
    pageTitle: 'International Destinations',
    eyebrow: 'Destination explorer · Worldwide',
    intro: 'Worldwide trekking and travel experiences beyond India, planned around your dates. Browse featured international hubs or ask our planners to arrange an expedition anywhere in the world — every international trip is curated on request.',
    photo: 'card-international'
  },
  popular: {
    title: 'Popular destinations',
    pageTitle: 'Popular Destinations',
    eyebrow: 'Destination explorer · Most listed',
    intro: 'The regions and trailheads with the most published trips in our catalogue.',
    photo: 'karnataka'
  }
};

const STATUS_FILTERS = [
  { key: '', label: 'All' },
  { key: 'trips', label: 'Trips listed' },
  { key: 'guide', label: 'State guides' }
];

function chipClass(active) {
  return `inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-[13px] font-semibold transition-colors duration-fast outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30 ${
    active ? 'border-forest-900 bg-forest-900 text-white' : 'border-line-field/70 bg-white text-forest-900 hover:bg-surface-green'
  }`;
}

function HeroPhoto({ photo }) {
  if (!photo) return null;
  return (
    <figure>
      <div className="relative aspect-[16/9] overflow-hidden rounded-panel bg-forest-900 shadow-panel lg:aspect-[5/4]">
        <ExplorerPhoto photo={photo} eager sizes="(max-width: 1024px) 92vw, 520px" className="absolute inset-0 h-full w-full object-cover" />
      </div>
      <figcaption className="mt-2 px-1">
        <PhotoCredit photo={photo} />
      </figcaption>
    </figure>
  );
}

function SearchField({ id, label, value, onChange, placeholder }) {
  return (
    <div className="relative w-full sm:max-w-md">
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
      <input
        id={id}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="h-12 w-full rounded-full border border-line-field/70 bg-white pl-11 pr-11 text-[15px] text-charcoal placeholder:text-muted shadow-card outline-none transition-shadow focus:border-forest-700 focus:ring-4 focus:ring-sky-500/25"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-surface-green hover:text-forest-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        >
          <X size={16} aria-hidden="true" />
          <span className="sr-only">Clear search</span>
        </button>
      )}
    </div>
  );
}

function NoResults({ onReset, what }) {
  return (
    <EmptyState
      icon={SearchX}
      title={`No ${what} match your search`}
      actions={(
        <>
          <button type="button" onClick={onReset} className="btn btn-secondary">Clear filters</button>
          <ButtonLink to="/contact#plan" variant="primary"><Send size={15} aria-hidden="true" /> Ask our trip planners</ButtonLink>
        </>
      )}
    >
      Try another spelling or a nearby place. If you have somewhere specific in mind, our planners can check what is possible.
    </EmptyState>
  );
}

export default function DestinationExplorerPage({ view = 'india' }) {
  const copy = VIEW_COPY[view] || VIEW_COPY.india;
  usePageTitle(copy.pageTitle);
  const [searchParams, setSearchParams] = useSearchParams();
  const { experiences, loading } = useCatalog();
  const { currentTheme } = useSiteTheme();
  const festive = Boolean(currentTheme?.slug && currentTheme.slug !== 'forest-standard' && currentTheme?.experience?.festivalDesign);

  const q = searchParams.get('q') || '';
  const zone = INDIA_ZONES.some((z) => z.key === searchParams.get('zone')) ? searchParams.get('zone') : '';
  const status = STATUS_FILTERS.some((s) => s.key && s.key === searchParams.get('status')) ? searchParams.get('status') : '';

  const setParam = useCallback((key, value) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('view', view);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
  }, [setSearchParams, view]);

  const resetFilters = useCallback(() => setSearchParams({ view }, { replace: true }), [setSearchParams, view]);

  // Verified state-guide counts (India view only; loaded on demand).
  const [guides, setGuides] = useState({ state: 'loading', data: null });
  const [guideAttempt, setGuideAttempt] = useState(0);
  useEffect(() => {
    if (view !== 'india') return undefined;
    let alive = true;
    setGuides((g) => (g.data ? g : { state: 'loading', data: null }));
    loadStateGuideStats()
      .then((data) => { if (alive) setGuides({ state: 'ready', data }); })
      .catch(() => { if (alive) setGuides({ state: 'error', data: null }); });
    return () => { alive = false; };
  }, [view, guideAttempt]);

  // Only states / UTs with listed trips or a verified state guide are shown, plus the admin's
  // state settings (hidden / always shown / currently unavailable).
  const stateSettings = useCatalogueStates();
  const india = useMemo(
    () => availableIndiaRegions(applyStateSettings(buildIndiaExplorer(experiences, guides.data), stateSettings)),
    [experiences, guides.data, stateSettings]
  );
  const zonesShown = useMemo(() => INDIA_ZONES.filter((z) => india.some((r) => r.zone === z.key)), [india]);
  const indiaFiltered = useMemo(() => filterIndiaRegions(india, { q, zone, status }), [india, q, zone, status]);
  const indiaSummary = useMemo(() => summarizeIndia(india), [india]);
  const countries = useMemo(() => buildInternationalExplorer(experiences), [experiences]);
  const countriesFiltered = useMemo(() => filterCountries(countries, q), [countries, q]);
  const popular = useMemo(() => buildPopularDestinations(experiences), [experiences]);
  const popularPlaces = useMemo(
    () => filterDestinations(buildDestinationRecords(experiences), { q }).filter((r) => r.experienceCount > 0 && r.type === 'destination'),
    [experiences, q]
  );

  const states = indiaFiltered.filter((r) => r.type === 'state');
  const uts = indiaFiltered.filter((r) => r.type === 'ut');
  const catalogPending = loading && !experiences.length;

  return (
    <>
      <PageHero eyebrow={copy.eyebrow} title={copy.title} intro={copy.intro} aside={<HeroPhoto photo={destinationPhoto(copy.photo)} />}>
        <ExplorerTabs active={view} className="mt-7" />
      </PageHero>

      <section className="bg-mist-50 py-10 lg:py-14" aria-labelledby="explorer-results-title" data-explorer-view={view} data-festival-design={festive ? currentTheme.experience.festivalDesign : undefined}>
        <Container>
          {view === 'india' && (
            <>
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <SearchField
                  id="explorer-search-india"
                  label="Search states, union territories and places"
                  value={q}
                  onChange={(v) => setParam('q', v)}
                  placeholder="Search a state or place — e.g. Munnar, Kudremukh"
                />
                <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by availability">
                  {STATUS_FILTERS.map((s) => (
                    <button key={s.key || 'all'} type="button" aria-pressed={status === s.key} onClick={() => setParam('status', s.key)} className={chipClass(status === s.key)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-3 flex gap-2 overflow-x-auto pb-1 scrollbar-none" role="group" aria-label="Filter by region of India">
                <button type="button" aria-pressed={!zone} onClick={() => setParam('zone', '')} className={chipClass(!zone)}>All regions</button>
                {zonesShown.map((z) => (
                  <button key={z.key} type="button" aria-pressed={zone === z.key} onClick={() => setParam('zone', z.key)} className={chipClass(zone === z.key)}>
                    {z.label}
                  </button>
                ))}
              </div>

              <p id="explorer-results-title" className="mt-6 text-[14px] text-muted-strong" aria-live="polite">
                Showing <strong className="text-forest-900">{indiaFiltered.length}</strong> of {india.length} {indiaSummary.uts ? 'states and union territories' : 'states'}
                {catalogPending ? ' · loading listed trips…' : ` · ${indiaSummary.withTrips} with listed trips · ${indiaSummary.withGuides} with state guides`}
              </p>
              {guides.state === 'error' && (
                <div className="mt-4">
                  <ErrorState title="State guide counts could not be loaded" onRetry={() => setGuideAttempt((n) => n + 1)}>
                    The state guides themselves are still available from each card. Check your connection and try again.
                  </ErrorState>
                </div>
              )}

              <div id="states-and-uts" className="scroll-mt-header-gap">
                {indiaFiltered.length === 0 ? (
                  <div className="mt-8"><NoResults onReset={resetFilters} what="states or union territories" /></div>
                ) : (
                  <>
                    {states.length > 0 && (
                      <section aria-labelledby="explorer-states-title" className="mt-8">
                        <div className="mb-5 flex items-end justify-between gap-3">
                          <h2 id="explorer-states-title" className="serif text-[28px] font-medium leading-tight text-forest-900 sm:text-[32px]">States</h2>
                          <span className="text-[13px] font-semibold text-muted">{states.length === indiaSummary.states ? `${indiaSummary.states} states` : `${states.length} of ${indiaSummary.states} states`}</span>
                        </div>
                        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                          {states.map((r, i) => (
                            <li key={r.slug}><RegionCard region={r} index={i} festive={festive} guideState={guides.state} /></li>
                          ))}
                        </ul>
                      </section>
                    )}
                    {uts.length > 0 && (
                      <section aria-labelledby="explorer-uts-title" className="mt-12">
                        <div className="mb-5 flex items-end justify-between gap-3">
                          <h2 id="explorer-uts-title" className="serif text-[28px] font-medium leading-tight text-forest-900 sm:text-[32px]">Union Territories</h2>
                          <span className="text-[13px] font-semibold text-muted">{uts.length === indiaSummary.uts ? `${indiaSummary.uts} union territories` : `${uts.length} of ${indiaSummary.uts} union territories`}</span>
                        </div>
                        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                          {uts.map((r, i) => (
                            <li key={r.slug}><RegionCard region={r} index={i} festive={festive} guideState={guides.state} /></li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </>
                )}
              </div>

              <aside className="mt-12 flex items-start gap-2.5 rounded-card border border-line bg-white px-4 py-3.5 text-[13px] leading-relaxed text-muted-strong" aria-label="How these figures are counted">
                <Info size={16} className="mt-0.5 shrink-0 text-sky-700" aria-hidden="true" />
                <p>
                  <strong className="text-forest-900">How we count:</strong> “trips listed” are published trips in our catalogue; state-guide figures are the verified places and itineraries in each guide.
                  Only states with listed trips or a state guide are shown. Planning somewhere else?{' '}
                  <Link to="/contact#plan" className="font-semibold text-sky-700 hover:underline">Tell our planners</Link> your dates and group size and they will check what is possible.
                </p>
              </aside>
            </>
          )}

          {view === 'international' && (
            <>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <SearchField
                  id="explorer-search-intl"
                  label="Search countries and destinations"
                  value={q}
                  onChange={(v) => setParam('q', v)}
                  placeholder="Search a country or destination — e.g. Everest"
                />
                <p id="explorer-results-title" className="text-[14px] text-muted-strong" aria-live="polite">
                  <strong className="text-forest-900">{countriesFiltered.length}</strong> of {countries.length} countries
                </p>
              </div>
              {countriesFiltered.length === 0 ? (
                <div className="mt-8"><NoResults onReset={resetFilters} what="countries or destinations" /></div>
              ) : (
                <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {countriesFiltered.map((c, i) => (
                    <li key={c.id}><CountryCard country={c} index={i} festive={festive} /></li>
                  ))}
                </ul>
              )}
            </>
          )}

          {view === 'popular' && (
            <>
              <h2 id="explorer-results-title" className="serif text-[28px] font-medium leading-tight text-forest-900 sm:text-[32px]">Regions with the most listed trips</h2>
              <p className="mt-2 text-[14px] text-muted-strong">Ranked by the number of published trips that start in each region.</p>
              {catalogPending ? (
                <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}</div>
              ) : popular.regions.length === 0 ? (
                <div className="mt-6">
                  <EmptyState icon={Compass} title="No trips are listed yet" actions={<ButtonLink to="/contact#plan" variant="primary">Plan a custom trip</ButtonLink>}>
                    Published trips will appear here as soon as they are added to the catalogue.
                  </EmptyState>
                </div>
              ) : (
                <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                  {popular.regions.map((r, i) => (
                    <li key={r.id}>
                      <Reveal delay={Math.min(i, 6) * 0.04}>
                        <FeaturedDestinationCard title={r.name} subtitle={r.area} image={r.image} badge={`${r.tripCount} ${r.tripCount === 1 ? 'trip' : 'trips'}`} to={r.to} />
                      </Reveal>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-12 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="serif text-[28px] font-medium leading-tight text-forest-900 sm:text-[32px]">Trailheads with listed trips</h2>
                  <p className="mt-2 text-[14px] text-muted-strong">Every destination where at least one published trip starts.</p>
                </div>
                <SearchField id="explorer-search-popular" label="Search trailheads" value={q} onChange={(v) => setParam('q', v)} placeholder="Search a trailhead or trek" />
              </div>
              {catalogPending ? (
                <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}</div>
              ) : popularPlaces.length === 0 ? (
                <div className="mt-6"><NoResults onReset={resetFilters} what="trailheads" /></div>
              ) : (
                <ul className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {popularPlaces.map((d, i) => (
                    <li key={d.id}><DestinationCard destination={d} index={i} /></li>
                  ))}
                </ul>
              )}
            </>
          )}

          <div className="mt-12 flex flex-wrap items-center justify-center gap-3 text-[14px]">
            <Link to="/destinations?view=all" className="btn btn-secondary">Browse the full destination directory</Link>
            <Link to="/experiences" className="btn btn-primary">See all experiences</Link>
          </div>
        </Container>
      </section>
    </>
  );
}
