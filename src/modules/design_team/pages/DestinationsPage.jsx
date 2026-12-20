import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useModalAwareSearchParams } from '../../../app/experienceNav.js';
import { ChevronRight, MapPin, Info, Send } from 'lucide-react';
import { PageHero, Container, EmptyState, ButtonLink } from '../../../design/primitives.jsx';
import ExperienceCard from '../cards/ExperienceCard.jsx';
import DestinationSelector from '../search/DestinationSelector.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { getPlaceSync, getPathSync, listChildrenSync, isWithin, LEVEL_LABEL, GEO_SOURCE } from '../../../lib/geography.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

/**
 * Drill-down destination browser:
 * Country → State / Region → District → City → Destination → experiences.
 * Uses the same geography source as the search selectors.
 */
export default function DestinationsPage() {
  const [params, setParams] = useModalAwareSearchParams();
  const placeId = params.get('place') || '';
  const place = getPlaceSync(placeId);
  const { experiences } = useCatalog();
  usePageTitle(place ? `${place.name} — destinations` : 'Destinations');

  const path = place ? getPathSync(place.id) : [];
  const children = listChildrenSync(place?.id || null);
  const countIn = (id) => experiences.filter((x) => x.placeId && isWithin(x.placeId, id)).length;
  const here = useMemo(
    () => (place ? experiences.filter((x) => x.placeId && isWithin(x.placeId, place.id)) : []),
    [experiences, place]
  );

  const go = (id) => setParams(id ? { place: id } : {});
  const searchCat = place && getPathSync(place.id)[0]?.scope === 'international' ? 'international' : 'explore';

  return (
    <>
      <PageHero
        eyebrow="Destinations"
        title={place ? place.name : 'Find your next trailhead'}
        intro={place ? `${LEVEL_LABEL[place.type]}${path.length > 1 ? ` in ${path.slice(0, -1).reverse().map((p) => p.name).join(', ')}` : ''}` : 'Browse by country, state and district, or jump straight to a place.'}
        image="/images/web/blue-sky-ridge-1600.webp"
      >
        <div className="mt-7 max-w-xl text-charcoal">
          <DestinationSelector
            label="Jump to a place"
            value=""
            onSelect={(id) => id && go(id)}
            types={['country', 'region', 'district', 'city', 'destination', 'attraction']}
            placeholder="Search Karnataka, Coorg, Nepal…"
          />
        </div>
      </PageHero>

      <section className="bg-mist-50 py-10 lg:py-14">
        <Container>
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-[13.5px] text-muted mb-6">
            <button type="button" onClick={() => go('')} className={`font-semibold hover:text-forest-900 ${!place ? 'text-forest-900' : ''}`}>All countries</button>
            {path.map((p, i) => (
              <span key={p.id} className="inline-flex items-center gap-1">
                <ChevronRight size={14} aria-hidden />
                {i === path.length - 1 ? (
                  <span aria-current="page" className="font-semibold text-forest-900">{p.name}</span>
                ) : (
                  <button type="button" onClick={() => go(p.id)} className="font-semibold hover:text-forest-900">{p.name}</button>
                )}
              </span>
            ))}
          </nav>

          {children.length > 0 && (
            <div className="mb-12">
              <h2 className="text-[13px] font-bold uppercase tracking-[0.16em] text-muted mb-3">
                {place ? 'Places inside' : 'Countries'}
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {children.map((c) => {
                  const n = countIn(c.id);
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => go(c.id)}
                        className="group w-full flex items-center gap-3 rounded-card border border-line bg-white p-4 text-left hover:border-sky-500 hover:shadow-card transition-all outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                      >
                        <span className="h-10 w-10 shrink-0 grid place-items-center rounded-xl bg-mountain-100 text-mountain-600"><MapPin size={18} aria-hidden /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15.5px] font-bold text-forest-900 truncate">{c.name}</span>
                          <span className="block text-[12.5px] text-muted">
                            {LEVEL_LABEL[c.type]} · {n ? `${n} experience${n > 1 ? 's' : ''}` : 'On request'}
                          </span>
                        </span>
                        <ChevronRight size={17} className="text-line-field group-hover:text-forest-900 transition-colors" aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {place && (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
                <h2 className="serif text-[26px] font-medium text-forest-900">
                  {here.length ? `Experiences in ${place.name}` : `Nothing listed in ${place.name} yet`}
                </h2>
                <ButtonLink to={`/search?cat=${searchCat}&${searchCat === 'international' ? 'country' : 'destination'}=${searchCat === 'international' ? path[0].id : place.id}`} variant="outline">
                  Search this area
                </ButtonLink>
              </div>
              {here.length ? (
                <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {here.map((x, i) => <li key={x.slug}><ExperienceCard exp={x} index={i} /></li>)}
                </ul>
              ) : (
                <EmptyState icon={Send} title="Plan it with us" actions={<ButtonLink to="/contact#plan" variant="primary">Talk to a trip planner</ButtonLink>}>
                  We don't have a listed departure here, but our planners can tell you what's possible.
                </EmptyState>
              )}
            </div>
          )}

          {GEO_SOURCE.status === 'DEMO' && (
            <p className="mt-10 flex items-start gap-2 text-[12.5px] text-muted">
              <Info size={14} className="mt-[2px] shrink-0" aria-hidden />
              Places without a listed trip can be planned on request.
            </p>
          )}
          {!place && (
            <p className="mt-3 text-[13px] text-muted">
              Looking for a specific trek? <Link to="/experiences" className="font-semibold text-sky-700 hover:underline">Browse all experiences</Link>.
            </p>
          )}
        </Container>
      </section>
    </>
  );
}
