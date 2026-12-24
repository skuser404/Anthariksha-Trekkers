import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, Compass, MapPin, Mountain, Search, SearchX, Route, ShieldAlert, Clock
} from 'lucide-react';
import { Badge, CardSkeleton, Container, EmptyState, PageHero, SectionHeader } from '../../../design/primitives.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';
import { stateLandingSeo } from '../../../config/seoMeta.js';
import {
  fetchStateCatalog,
  getLocalStateCatalogSync,
  getStateConfig,
  TOURISM_CATEGORIES,
  TOURISM_CATEGORY_MAP
} from '../../../lib/stateTourism.js';
import TamilNaduImage from '../../tamil_nadu/components/TamilNaduImage.jsx';
import StateEnquiryForm from '../components/StateEnquiryForm.jsx';

export default function StateLandingPage({ stateCode = 'TN' }) {
  const cfg = getStateConfig(stateCode);
  // Same title and description as the prerendered page: counts from the published static
  // catalogue, as the sitemap and scripts/prerender.mjs use (src/config/seoMeta.js).
  const landingSeo = useMemo(() => {
    const local = getLocalStateCatalogSync(cfg.code);
    return stateLandingSeo(cfg.name, local.destinations.length, local.itineraries.length);
  }, [cfg.code, cfg.name]);
  usePageTitle(landingSeo.title, { description: landingSeo.description });
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState(() => getLocalStateCatalogSync(cfg.code));
  const [loading, setLoading] = useState(false);

  const q = searchParams.get('q') || '';
  const category = searchParams.get('category') || 'all';
  const district = searchParams.get('district') || '';
  const difficulty = searchParams.get('difficulty') || '';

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

  function setFilter(key, val) {
    const p = new URLSearchParams(searchParams);
    if (!val || val === 'all') p.delete(key);
    else p.set(key, val);
    setSearchParams(p, { replace: true });
  }

  function resetAll() {
    setSearchParams({}, { replace: true });
  }

  const filteredDestinations = useMemo(() => {
    const query = q.trim().toLowerCase();
    return catalog.destinations.filter((d) => {
      if (category && category !== 'all' && !(d.categories || []).includes(category)) return false;
      if (district && d.district !== district) return false;
      if (difficulty) {
        if (difficulty === 'trek_only' && !d.trek_difficulty) return false;
        if (difficulty !== 'trek_only') {
          const grade = String(d.trek_difficulty || '');
          if (!grade.toLowerCase().includes(difficulty.toLowerCase())) return false;
        }
      }
      if (query) {
        const haystack = [d.name, d.district, d.region_zone, d.short_summary, ...(d.highlights || [])]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [catalog.destinations, category, district, difficulty, q]);

  const categoryCounts = useMemo(() => {
    const counts = { all: catalog.destinations.length };
    for (const c of TOURISM_CATEGORIES) {
      counts[c.key] = catalog.destinations.filter((d) => (d.categories || []).includes(c.key)).length;
    }
    return counts;
  }, [catalog.destinations]);

  const featuredItineraries = useMemo(
    () => catalog.itineraries.slice(0, 4),
    [catalog.itineraries]
  );

  const heroDest = catalog.destinations.find((d) => d.slug === cfg.heroFeaturedSlug) || catalog.destinations[0];
  const heroImage = heroDest?.primary_image?.image_url;

  return (
    <>
      <PageHero
        eyebrow={cfg.heroEyebrow}
        title={cfg.heroTitle}
        intro={cfg.heroIntro}
        breadcrumb={[
          { label: 'Home', to: '/' },
          { label: 'Destinations', to: '/destinations' },
          { label: cfg.name }
        ]}
        image={heroImage}
        imageAlt={heroDest?.primary_image?.alt_text || `${cfg.name} featured landscape`}
      >
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to={`${cfg.routePrefix}/itineraries`} className="btn btn-primary">
            <Route size={16} aria-hidden /> Browse {catalog.itineraries.length || cfg.itineraries.length} Curated Itineraries
          </Link>
          <a href="#state-custom-enquiry" className="btn btn-secondary">
            Request Custom Quote
          </a>
          <Badge tone="sand" icon={Clock}>Pricing Coming Soon · Enquiry Only</Badge>
        </div>
        <div className="mt-5 flex flex-wrap gap-4 text-[13px] font-semibold text-muted-strong">
          <span className="inline-flex items-center gap-1.5"><MapPin size={14} className="text-mountain-600" aria-hidden /> {catalog.destinations.length || cfg.destinations.length} Curated Places</span>
          <span className="inline-flex items-center gap-1.5"><Compass size={14} className="text-mountain-600" aria-hidden /> {catalog.districts.length} {cfg.name} Districts</span>
          <span className="inline-flex items-center gap-1.5"><Mountain size={14} className="text-mountain-600" aria-hidden /> 10 Travel Categories</span>
        </div>
      </PageHero>

      <section className="bg-surface-green/60 border-b border-line py-12 lg:py-16">
        <Container>
          <SectionHeader
            tone="tinted"
            eyebrow="Ordered Route Blueprints"
            title={`Curated ${cfg.name} Itineraries`}
            intro="Chronological multi-day circuits engineered without zig-zagging, linking ghats, coastal towns, heritage corridors, and wildlife reserves with direct Google Maps route links."
            action={{ to: `${cfg.routePrefix}/itineraries`, label: `All ${catalog.itineraries.length || cfg.itineraries.length} Itineraries` }}
          />
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
            {featuredItineraries.map((itn) => (
              <Link
                key={itn.id}
                to={`${cfg.routePrefix}/itineraries/${itn.slug}`}
                className="surface-card p-5 flex flex-col justify-between hover:shadow-panel hover:-translate-y-0.5 transition-all group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11.5px] font-bold uppercase tracking-wider text-mountain-600">
                    <span>{itn.duration_days}D / {itn.duration_nights}N</span>
                    <span className="rounded-full bg-sand-100 px-2.5 py-0.5 text-[10.5px] text-[#6B4E12]">
                      Price Coming Soon
                    </span>
                  </div>
                  <h3 className="serif mt-2.5 text-[19px] font-medium leading-snug text-forest-900 group-hover:text-mountain-600 transition-colors">
                    {itn.title}
                  </h3>
                  <p className="mt-2 text-[13px] leading-relaxed text-muted line-clamp-3">
                    {itn.subtitle || itn.overview}
                  </p>
                </div>
                <div className="mt-4 pt-3 border-t border-line flex items-center justify-between text-[12px] font-semibold text-forest-900">
                  <span>{itn.districts_covered?.length || 2} districts · ~{itn.total_distance_km_estimate} km</span>
                  <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" aria-hidden />
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="py-12 lg:py-16 bg-mist-50">
        <Container>
          <SectionHeader
            eyebrow="District-Wide Directory"
            title={`Explore ${cfg.name} by Category & District`}
            intro={`Filter across all 10 categories spanning ${catalog.districts.length} districts — from cool hill stations and wildlife reserves to forts, waterfalls, and coastlines.`}
          />

          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none" role="tablist" aria-label={`${cfg.name} categories`}>
            <button
              type="button"
              onClick={() => setFilter('category', 'all')}
              className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
                category === 'all'
                  ? 'bg-forest-900 text-white'
                  : 'bg-white border border-line text-charcoal hover:border-forest-900'
              }`}
            >
              All ({categoryCounts.all || cfg.destinations.length})
            </button>
            {TOURISM_CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setFilter('category', c.key)}
                className={`shrink-0 rounded-full px-4 py-2 text-[13px] font-semibold transition-colors ${
                  category === c.key
                    ? 'bg-forest-900 text-white'
                    : 'bg-white border border-line text-charcoal hover:border-forest-900'
                }`}
              >
                {c.shortLabel} ({categoryCounts[c.key] || 0})
              </button>
            ))}
          </div>

          <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-12 gap-3 bg-white border border-line rounded-card p-4 shadow-sm">
            <div className="lg:col-span-5 relative">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
              <input
                type="search"
                aria-label={`Search ${cfg.name} destinations`}
                value={q}
                onChange={(e) => setFilter('q', e.target.value)}
                placeholder={`Search ${cfg.name} destinations, waterfalls, hills, forts...`}
                className="field-input pl-10"
              />
            </div>
            <div className="lg:col-span-3">
              <select
                aria-label={`Filter by ${cfg.name} district`}
                value={district}
                onChange={(e) => setFilter('district', e.target.value)}
                className="field-input"
              >
                <option value="">All Districts ({catalog.districts.length})</option>
                {catalog.districts.map((dist) => (
                  <option key={dist} value={dist}>{dist}</option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <select
                aria-label="Filter by trekking requirement"
                value={difficulty}
                onChange={(e) => setFilter('difficulty', e.target.value)}
                className="field-input"
              >
                <option value="">All Access Levels</option>
                <option value="trek_only">Has Hike / Trek</option>
                <option value="Easy">Easy Trail</option>
                <option value="Moderate">Moderate Trek</option>
                <option value="Challenging">Challenging / Steep</option>
              </select>
            </div>
            <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-2">
              <span className="text-[12.5px] font-semibold text-muted">
                {filteredDestinations.length} shown
              </span>
              {(q || category !== 'all' || district || difficulty) && (
                <button type="button" onClick={resetAll} className="btn btn-secondary btn-sm">
                  Reset
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}
            </div>
          ) : filteredDestinations.length === 0 ? (
            <div className="mt-10">
              <EmptyState
                icon={SearchX}
                title={`No ${cfg.name} destinations matched`}
                body="Try clearing your search keyword or switching district and category filters."
                action={{ label: 'Show All Destinations', onClick: resetAll }}
              />
            </div>
          ) : (
            <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredDestinations.map((dest, idx) => {
                const catObj = TOURISM_CATEGORY_MAP[dest.primary_category];
                return (
                  <article
                    key={dest.id}
                    className="surface-card overflow-hidden flex flex-col justify-between hover:shadow-panel transition-shadow"
                  >
                    <div>
                      <Link to={`${cfg.routePrefix}/destinations/${dest.slug}`} className="block">
                        <TamilNaduImage
                          image={dest.primary_image}
                          alt={`${dest.name}, ${dest.district} District, ${cfg.name}`}
                          linkSource={false}
                          eager={idx < 6}
                        />
                      </Link>
                      <div className="p-5">
                        <div className="flex flex-wrap items-center gap-2 text-[11.5px] font-bold">
                          <span className="rounded-full bg-surface-green px-2.5 py-0.5 text-forest-900">
                            {dest.district} District
                          </span>
                          {catObj && (
                            <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5 text-mountain-600">
                              {catObj.shortLabel}
                            </span>
                          )}
                          {dest.verification_status === 'needs_verification' && (
                            <span
                              title="Hours, flow status or forest entry permits vary seasonally — check official notice"
                              className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2.5 py-0.5 text-warning-700"
                            >
                              <ShieldAlert size={11} aria-hidden /> Confirm Before Travel
                            </span>
                          )}
                        </div>

                        <h3 className="serif mt-3 text-[21px] font-medium leading-snug text-forest-900">
                          <Link
                            to={`${cfg.routePrefix}/destinations/${dest.slug}`}
                            className="hover:text-mountain-600 transition-colors"
                          >
                            {dest.name}
                          </Link>
                        </h3>
                        <p className="mt-2 text-[13.5px] leading-relaxed text-muted line-clamp-3">
                          {dest.short_summary}
                        </p>
                      </div>
                    </div>

                    <div className="px-5 pb-5 pt-3 border-t border-line/70 flex items-center justify-between gap-2 text-[12.5px]">
                      <span className="inline-flex items-center gap-1 text-muted font-medium truncate">
                        <Clock size={13} aria-hidden /> {dest.recommended_duration || 'Flexible'}
                      </span>
                      <Link
                        to={`${cfg.routePrefix}/destinations/${dest.slug}`}
                        className="inline-flex items-center gap-1 font-bold text-forest-900 hover:text-mountain-600 shrink-0"
                      >
                        Explore <ArrowRight size={14} aria-hidden />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Container>
      </section>

      <section id="state-custom-enquiry" className="py-12 lg:py-16 bg-sand-50 border-t border-line">
        <Container className="max-w-4xl">
          <StateEnquiryForm stateCode={cfg.code} />
          <div className="mt-6 text-center text-[13px] text-muted">
            Looking for Karnataka &amp; Western Ghats fixed-departure group treks?{' '}
            <Link to="/experiences" className="font-semibold text-forest-900 underline underline-offset-4">
              Explore Fixed-Departure Treks
            </Link>
          </div>
        </Container>
      </section>
    </>
  );
}
