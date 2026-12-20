import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useModalAwareSearchString } from '../../../app/experienceNav.js';
import { SearchX, Send, Compass, Info, MapPin, SlidersHorizontal } from 'lucide-react';
import AdventureSearchPanel from '../search/AdventureSearchPanel.jsx';
import ExperienceCard from '../cards/ExperienceCard.jsx';
import FeaturedDestinationCard from '../cards/FeaturedDestinationCard.jsx';
import { Container, EmptyState, CardSkeleton, Breadcrumb } from '../../../design/primitives.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { fromSearchParams, matchExperiences, summarize, deepestLocation, validate } from '../search/searchQuery.js';
import { buildPlannerDetail } from '../search/plannerDetail.js';
import { queuePlannerPrefill } from '../../../lib/plannerHandoff.js';
import { getCategory } from '../search/categoryConfig.js';
import { isWithin, listPlacesSync, describePlace, getPlaceSync } from '../../../lib/geography.js';
import { EXPLORE_PLACES } from '../../../lib/explorePlaces.js';
import { HERITAGE_MONUMENTS } from '../../../data/heritageMonuments.js';
import { ATTRACTION_FOR_PLACE, PRIORITY_IDS } from '../home/HomepageSections.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';

const IMAGE_FOR_ATTRACTION = {
  ...Object.fromEntries(
    Object.entries(ATTRACTION_FOR_PLACE).map(([slug, att]) => [att, EXPLORE_PLACES.find((p) => p.slug === slug)])
  ),
  ...Object.fromEntries(
    HERITAGE_MONUMENTS.map((m) => [m.placeId, { image: m.image, description: m.description }])
  )
};

const SORTS = {
  recommended: { label: 'Recommended', fn: (a, b) => rank(a) - rank(b) },
  'price-asc': { label: 'Price: low to high', fn: (a, b) => (a.offerPrice ?? a.price ?? Infinity) - (b.offerPrice ?? b.price ?? Infinity) },
  'price-desc': { label: 'Price: high to low', fn: (a, b) => (b.offerPrice ?? b.price ?? -1) - (a.offerPrice ?? a.price ?? -1) },
  duration: { label: 'Shortest first', fn: (a, b) => (a.durationDays ?? 99) - (b.durationDays ?? 99) }
};
function rank(x) {
  const i = PRIORITY_IDS.indexOf(x.slug);
  return i === -1 ? PRIORITY_IDS.length : i;
}

export default function SearchPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const effectiveSearch = useModalAwareSearchString();
  const { category, values } = useMemo(() => fromSearchParams(new URLSearchParams(effectiveSearch)), [effectiveSearch]);
  const { experiences, loading } = useCatalog();
  const [sort, setSort] = useState('recommended');
  const meta = getCategory(category);
  usePageTitle(`${meta.title} search`);

  const invalid = Object.keys(validate(category, values)).length > 0;
  const results = useMemo(
    () => [...matchExperiences(category, values, experiences)].sort(SORTS[sort].fn),
    [category, values, experiences, sort]
  );
  const chips = summarize(category, values, experiences);
  const loc = deepestLocation(category, values);

  const attractions = useMemo(() => {
    if (category !== 'sightseeing') return [];
    return listPlacesSync((p) => p.type === 'attraction' && (!loc || isWithin(p.id, loc)));
  }, [category, loc]);

  const hasDate = values.date || values.checkin || values.from;
  const inventoryGap = category === 'homestays' || category === 'international';

  function toPlanner() {
    queuePlannerPrefill(buildPlannerDetail(category, values, experiences));
    navigate('/contact#plan');
  }

  return (
    <>
      <section className="bg-surface-green pt-header border-b border-line">
        <Container className="pt-6 pb-8">
          <Breadcrumb className="mb-4" items={[{ label: 'Home', to: '/' }, { label: 'Search' }]} />
          <AdventureSearchPanel key={location.search} compact initialCategory={category} initialValues={values} idPrefix="search" />
        </Container>
      </section>

      <section className="bg-mist-50 py-10 lg:py-14 min-h-[50vh]" aria-labelledby="results-title">
        <Container>
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-6">
            <div>
              <h1 id="results-title" className="serif text-[28px] sm:text-[34px] font-medium text-forest-900 leading-tight">
                {loading && !results.length
                  ? 'Searching…'
                  : category === 'international' && !results.length
                    ? 'International trips, planned on request'
                    : category === 'homestays'
                    ? `${results.length} trip${results.length === 1 ? '' : 's'} with a homestay night`
                    : `${results.length} ${results.length === 1 ? 'experience' : 'experiences'} found`}
              </h1>
              <ul className="mt-3 flex flex-wrap gap-2" aria-label="Your search">
                {chips.map((c) => (
                  <li key={c} className="rounded-full bg-white border border-line px-3 py-1 text-[12.5px] font-semibold text-charcoal">{c}</li>
                ))}
              </ul>
            </div>
            {results.length > 1 && (
              <label className="flex items-center gap-2 text-[13.5px] text-muted">
                <SlidersHorizontal size={15} aria-hidden /> Sort
                <select value={sort} onChange={(e) => setSort(e.target.value)} className="h-10 rounded-full border border-line bg-white px-3 text-[13.5px] font-semibold text-charcoal outline-none focus:ring-2 focus:ring-sky-500">
                  {Object.entries(SORTS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                </select>
              </label>
            )}
          </div>

          {invalid && (
            <Notice>This search is missing some details, so we're showing the closest matches. Adjust the panel above to refine it.</Notice>
          )}
          {hasDate && !inventoryGap && (
            <Notice>Departure dates and seats are confirmed by our team. Listings show “Dates on request” until a departure is published.</Notice>
          )}
          {inventoryGap && (
            <Notice>
              {category === 'homestays'
                ? 'Standalone homestay bookings are not open yet — partner listings are being verified. Send your dates and we will suggest a stay.'
                : 'International trips are planned on request; there are no fixed departures listed yet.'}
            </Notice>
          )}

          {category === 'international' && loc && (
            <div className="mb-8 max-w-[260px]">
              <FeaturedDestinationCard title={getPlaceSync(loc)?.name} subtitle={describePlace(loc).split(' · ')[1]} badge="Planned on request" to={`/destinations?place=${loc}`} />
            </div>
          )}

          {attractions.length > 0 && (
            <div className="mb-10">
              <h2 className="text-[13px] font-bold uppercase tracking-[0.16em] text-muted mb-3">Attractions in this area</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {attractions.map((a) => {
                  const img = IMAGE_FOR_ATTRACTION[a.id];
                  return (
                    <FeaturedDestinationCard
                      key={a.id}
                      title={a.name}
                      subtitle={describePlace(a.id).split(' · ')[1]}
                      image={img?.image}
                      badge="Near our trails"
                      description={img?.description}
                      to={`/destinations?place=${a.id}`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {loading && !results.length ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}</div>
          ) : results.length ? (
            <>
              {category === 'sightseeing' && <h2 className="text-[13px] font-bold uppercase tracking-[0.16em] text-muted mb-3">Trips that include sightseeing</h2>}
              <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {results.map((x, i) => <li key={x.slug}><ExperienceCard exp={x} index={i} /></li>)}
              </ul>
            </>
          ) : (
            <EmptyState
              icon={inventoryGap ? MapPin : SearchX}
              title={inventoryGap ? `No ${meta.title.toLowerCase()} listings yet` : 'No listed experiences match'}
              actions={
                <>
                  <button type="button" onClick={toPlanner} className="btn btn-primary">
                    <Send size={16} aria-hidden /> Send this request to our planners
                  </button>
                  <Link to="/experiences" className="btn btn-secondary">
                    <Compass size={16} aria-hidden /> Browse all experiences
                  </Link>
                </>
              }
            >
              {inventoryGap
                ? 'We can still arrange this. Send the details and our team will reply with options, dates and pricing.'
                : 'Try a wider region, another difficulty, or send these details to our trip planners — they will tell you what is possible.'}
            </EmptyState>
          )}

          {results.length > 0 && (
            <div className="mt-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-card bg-white border border-line p-5">
              <p className="text-[14.5px] text-charcoal"><span className="font-bold">Didn't find the right fit?</span> Our planners can tailor dates, group size and stays.</p>
              <button type="button" onClick={toPlanner} className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-forest-900 hover:bg-forest-800 text-white text-[14px] font-bold">
                <Send size={16} aria-hidden /> Send to planners
              </button>
            </div>
          )}
        </Container>
      </section>
    </>
  );
}

function Notice({ children }) {
  return (
    <p className="mb-6 flex items-start gap-2.5 rounded-xl bg-sky-100/70 border border-sky-500/20 px-4 py-3 text-[13.5px] text-charcoal">
      <Info size={16} className="mt-[1px] shrink-0 text-sky-700" aria-hidden /> {children}
    </p>
  );
}
