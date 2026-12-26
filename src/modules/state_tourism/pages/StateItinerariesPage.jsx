import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Calendar, Compass, MapPin, Navigation, Route, SearchX } from 'lucide-react';
import { Badge, Container, EmptyState, LoadingState, PageHero } from '../../../design/primitives.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';
import { stateItinerariesSeo } from '../../../config/seoMeta.js';
import { fetchStateCatalog, getLocalStateCatalogSync, getStateConfig } from '../../../lib/stateTourism.js';

export default function StateItinerariesPage({ stateCode = 'TN' }) {
  const cfg = getStateConfig(stateCode);
  // Same title and description as the prerendered page (src/config/seoMeta.js).
  const indexSeo = stateItinerariesSeo(cfg.name);
  usePageTitle(indexSeo.title, { description: indexSeo.description });
  const [catalog, setCatalog] = useState(() => getLocalStateCatalogSync(cfg.code));
  const [loading, setLoading] = useState(false);
  const [durationFilter, setDurationFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [districtFilter, setDistrictFilter] = useState('');

  useEffect(() => {
    let alive = true;
    setCatalog(getLocalStateCatalogSync(cfg.code));
    fetchStateCatalog(cfg.code).then((res) => {
      if (alive && res) {
        setCatalog(res);
        setLoading(false);
      }
    });
    return () => { alive = false; };
  }, [cfg.code]);

  const allDistricts = useMemo(() => {
    const s = new Set();
    for (const itn of catalog.itineraries) {
      for (const dist of itn.districts_covered || []) s.add(dist);
    }
    return [...s].sort();
  }, [catalog.itineraries]);

  const filtered = useMemo(() => {
    return catalog.itineraries.filter((itn) => {
      if (durationFilter === '3' && itn.duration_days !== 3) return false;
      if (durationFilter === '4' && itn.duration_days !== 4) return false;
      if (durationFilter === '5+' && itn.duration_days < 5) return false;
      if (difficultyFilter !== 'all' && !String(itn.difficulty || '').toLowerCase().includes(difficultyFilter.toLowerCase())) return false;
      if (districtFilter && !(itn.districts_covered || []).includes(districtFilter)) return false;
      return true;
    });
  }, [catalog.itineraries, difficultyFilter, districtFilter, durationFilter]);

  function reset() {
    setDurationFilter('all');
    setDifficultyFilter('all');
    setDistrictFilter('');
  }

  return (
    <>
      <PageHero
        eyebrow={`${cfg.name} Route Architecture`}
        title={`Geographically ordered multi-day ${cfg.name} circuits.`}
        intro="Every route sequences stops smoothly without backtracking across districts, discloses honest distance/drive estimates, includes an ordered Google Maps Directions link, and supports custom enquiries while online tariffs remain Coming Soon."
        breadcrumb={[
          { label: 'Home', to: '/' },
          { label: cfg.name, to: cfg.routePrefix },
          { label: 'Itineraries' }
        ]}
      >
        <div className="mt-5 flex flex-wrap gap-2">
          <Badge tone="sand">Pricing Coming Soon · Online Checkout Disabled</Badge>
          <Badge tone="forest" icon={Compass}>{catalog.itineraries.length} Verified Circuits</Badge>
        </div>
      </PageHero>

      <section className="py-12 lg:py-16 bg-mist-50">
        <Container>
          <div className="bg-white border border-line rounded-card p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'all', label: 'All Durations' },
                { key: '3', label: '3 Days' },
                { key: '4', label: '4 Days' },
                { key: '5+', label: '5–7 Day Tours' }
              ].map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setDurationFilter(d.key)}
                  className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition-colors ${
                    durationFilter === d.key
                      ? 'bg-forest-900 text-white'
                      : 'bg-mist-50 border border-line text-charcoal hover:border-forest-900'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Filter itineraries by district"
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="field-input h-10 py-0 text-[13px] w-48"
              >
                <option value="">All Districts</option>
                {allDistricts.map((dist) => <option key={dist} value={dist}>{dist}</option>)}
              </select>

              <select
                aria-label="Filter itineraries by difficulty"
                value={difficultyFilter}
                onChange={(e) => setDifficultyFilter(e.target.value)}
                className="field-input h-10 py-0 text-[13px] w-40"
              >
                <option value="all">Any Grade</option>
                <option value="Easy">Easy</option>
                <option value="Moderate">Moderate</option>
                <option value="Challenging">Challenging</option>
              </select>

              {(durationFilter !== 'all' || difficultyFilter !== 'all' || districtFilter) && (
                <button type="button" onClick={reset} className="btn btn-secondary btn-sm">
                  Reset
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <LoadingState label={`Loading ${cfg.name} itineraries…`} />
          ) : filtered.length === 0 ? (
            <div className="mt-10">
              <EmptyState
                icon={SearchX}
                title={`No matching ${cfg.name} itineraries`}
                body="Clear filters to see all curated routes."
                action={{ label: 'Reset Filters', onClick: reset }}
              />
            </div>
          ) : (
            <div className="mt-8 grid md:grid-cols-2 gap-6">
              {filtered.map((itn) => (
                <article key={itn.id} className="surface-card p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-mountain-600">
                        <Route size={14} aria-hidden /> {itn.duration_days} Days / {itn.duration_nights} Nights · {itn.difficulty}
                      </span>
                      <span className="rounded-full bg-sand-100 px-3 py-1 text-[11px] font-bold text-[#6B4E12]">
                        Price Coming Soon
                      </span>
                    </div>

                    <h2 className="serif mt-3 text-[24px] font-medium leading-snug text-forest-900">
                      <Link to={`${cfg.routePrefix}/itineraries/${itn.slug}`} className="hover:text-mountain-600">
                        {itn.title}
                      </Link>
                    </h2>
                    <p className="mt-1.5 text-[13.5px] font-semibold text-mountain-600">{itn.theme}</p>
                    <p className="mt-2.5 text-[14px] leading-relaxed text-muted">{itn.overview}</p>

                    <div className="mt-4 flex flex-wrap gap-3 text-[12.5px] text-charcoal">
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} className="text-mountain-600" aria-hidden />
                        {itn.starting_point} → {itn.ending_point}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={13} className="text-mountain-600" aria-hidden />
                        {itn.best_season}
                      </span>
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[12px] text-muted font-semibold">
                      Est. ~{itn.total_distance_km_estimate} km · {itn.districts_covered?.join(', ')}
                    </div>
                    <div className="flex items-center gap-2">
                      {itn.route_maps_url && (
                        <a
                          href={itn.route_maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-secondary btn-sm"
                        >
                          <Navigation size={13} aria-hidden /> View Route
                        </a>
                      )}
                      <Link to={`${cfg.routePrefix}/itineraries/${itn.slug}`} className="btn btn-primary btn-sm">
                        Day Plan <ArrowRight size={13} aria-hidden />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </Container>
      </section>
    </>
  );
}
