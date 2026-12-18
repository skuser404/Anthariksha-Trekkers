import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronRight, MapPin, Info, Compass, Send, ArrowLeft, Globe2, AlertCircle
} from 'lucide-react';
import { Container, EmptyState, ButtonLink, CardSkeleton, Breadcrumb } from '../../../design/primitives.jsx';
import ExperienceCard from '../../design_team/cards/ExperienceCard.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import {
  DESTINATION_CATEGORIES,
  buildDestinationRecords,
  getDestinationDetail,
  getRelatedDestinations
} from '../data/destinationAdapter.js';
import DestinationCard from '../components/DestinationCard.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';

const CATEGORY_LABEL = Object.fromEntries(DESTINATION_CATEGORIES.map((c) => [c.key, c.label]));

export default function DestinationDetailPage({ placeId }) {
  const { experiences, loading } = useCatalog();
  const detail = useMemo(() => getDestinationDetail(placeId, experiences), [placeId, experiences]);
  const allRecords = useMemo(() => buildDestinationRecords(experiences), [experiences]);
  const related = useMemo(
    () => (detail ? getRelatedDestinations(detail.place.id, allRecords, 4) : []),
    [detail, allRecords]
  );

  usePageTitle(
    detail ? `${detail.place.name} — Destinations` : 'Destination not found',
    detail
      ? {
          description: `${detail.place.name} (${detail.typeLabel}) trekking & travel guide — trails, nearby stops, departures, and planning with Anthariksha Trekkers.`,
          image: detail.heroImage || undefined
        }
      : null
  );

  if (!detail) {
    return (
      <section className="bg-mist-50 pt-[120px] pb-20 min-h-[70vh]">
        <Container>
          <EmptyState
            icon={AlertCircle}
            title="Destination not found"
            actions={
              <>
                <ButtonLink to="/destinations" variant="dark">
                  <ArrowLeft size={15} aria-hidden /> All destinations
                </ButtonLink>
                <ButtonLink to="/experiences" variant="outline">
                  Browse experiences
                </ButtonLink>
              </>
            }
          >
            We couldn&apos;t find a destination matching &ldquo;{placeId}&rdquo; in our directory.
          </EmptyState>
        </Container>
      </section>
    );
  }

  const { place, path, scope, typeLabel, subtitle, heroImage, attraction, categories, childPlaces, linkedExperiences, nearbyStops, catalogNotes, missingFields, dataStatus } = detail;
  const searchLink = scope === 'international'
    ? `/search?cat=international&country=${path[0]?.id || ''}`
    : `/search?cat=explore&destination=${place.id}`;

  return (
    <>
      {/* Editorial hero (light). Real image only when verified on linked experiences/stops; otherwise contour artwork. */}
      <section className="relative bg-mist-50 pt-header border-b border-line">
        <Container className="py-9 sm:py-12 lg:py-14">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7">
              <Breadcrumb
                className="mb-5"
                items={[
                  { label: 'Destinations', to: '/destinations' },
                  ...path.map((node, i) => (i === path.length - 1 ? { label: node.name } : { label: node.name, to: `/destinations/${node.id}` }))
                ]}
              />

              <div className="flex flex-wrap items-center gap-2 eyebrow-brand">
                <span>{typeLabel}</span>
                <span aria-hidden>·</span>
                <span>{scope === 'international' ? 'International (Demo)' : 'Domestic'}</span>
              </div>

              <h1 className="serif mt-3 text-[34px] sm:text-h1 lg:text-[3.25rem] lg:leading-[1.04] font-medium tracking-[-0.025em] text-forest-900 max-w-3xl">
                {place.name}
              </h1>

              <p className="mt-4 max-w-2xl text-[16.5px] leading-relaxed text-muted">
                {attraction?.description
                  ? attraction.description
                  : subtitle
                    ? `${typeLabel} in ${subtitle}. ${linkedExperiences.length ? `${linkedExperiences.length} listed experience${linkedExperiences.length > 1 ? 's' : ''} connected to this location.` : 'Listed in our demonstration geography directory; custom departures can be requested.'}`
                    : `${typeLabel} in the Anthariksha destination directory.`}
              </p>

              {categories.length > 0 && (
                <div className="mt-6 flex flex-wrap gap-2" aria-label="Available destination categories">
                  {categories.map((cat) => (
                    <Link
                      key={cat}
                      to={`/destinations?category=${cat}`}
                      className="rounded-full border border-line-field bg-white px-3.5 py-1.5 text-[12.5px] font-semibold text-forest-900 transition-colors duration-fast hover:bg-surface-green hover:border-forest-700 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
                    >
                      {CATEGORY_LABEL[cat] || cat}
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="relative isolate aspect-[16/9] lg:aspect-[5/4] overflow-hidden rounded-panel bg-forest-900 shadow-panel">
                {heroImage ? (
                  <DriveImage
                    src={heroImage}
                    alt={place.name}
                    loading="eager"
                    fetchpriority="high"
                    className="absolute inset-0 h-full w-full object-cover"
                    sizes="(max-width: 1024px) 100vw, 520px"
                  />
                ) : (
                  <>
                    <HeroContours />
                    <span className="absolute bottom-3 left-3 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-bold text-forest-900">No verified photo yet</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="bg-mist-50 py-10 lg:py-14">
        <Container className="space-y-12">
          {/* Geographic context + Data Integrity Notice */}
          <div className="grid gap-6 lg:grid-cols-12 items-start">
            <div className="lg:col-span-8 rounded-card border border-line bg-white p-6 shadow-card">
              <h2 className="serif text-[24px] font-medium text-forest-900">Geographic context</h2>
              <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[14px]">
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Hierarchy path</dt>
                  <dd className="mt-1 font-semibold text-charcoal">
                    {path.map((p) => p.name).join(' → ')}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Classification</dt>
                  <dd className="mt-1 font-semibold text-charcoal flex items-center gap-1.5">
                    {scope === 'international' ? <Globe2 size={15} className="text-sky-700" aria-hidden /> : <MapPin size={15} className="text-mountain-600" aria-hidden />}
                    {typeLabel} ({scope})
                  </dd>
                </div>
                {place.aliases?.length > 0 && (
                  <div>
                    <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Also known as</dt>
                    <dd className="mt-1 font-semibold text-charcoal">{place.aliases.join(', ')}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Listed experiences</dt>
                  <dd className="mt-1 font-semibold text-charcoal">
                    {linkedExperiences.length > 0 ? `${linkedExperiences.length} published listing${linkedExperiences.length > 1 ? 's' : ''}` : 'None listed yet (On request)'}
                  </dd>
                </div>
              </dl>

              {attraction?.highlights?.length > 0 && (
                <div className="mt-5 pt-5 border-t border-line">
                  <h3 className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted mb-2.5">Curated stop highlights</h3>
                  <ul className="flex flex-wrap gap-2">
                    {attraction.highlights.map((h) => (
                      <li key={h} className="rounded-full bg-mountain-100 px-3 py-1 text-[12.5px] font-semibold text-mountain-600">
                        {h}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <aside className="lg:col-span-4 rounded-card border border-line bg-sand-100/75 p-6">
              <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.14em] text-forest-900">
                <Info size={15} className="text-sky-700" aria-hidden />
                Data transparency
              </div>
              <p className="mt-2 text-[13.5px] leading-relaxed text-charcoal">
                Hierarchy placement is currently <strong>{dataStatus.geographyStatus}</strong> ({dataStatus.geographyVerification}). No altitude, distance, permit, or live availability figures are invented here.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <ButtonLink to={searchLink} variant="dark" className="h-10 px-4 text-[13px]">
                  <Compass size={14} aria-hidden /> Search in panel
                </ButtonLink>
                <ButtonLink to="/contact#plan" variant="outline" className="h-10 px-4 text-[13px] bg-white">
                  <Send size={14} aria-hidden /> Plan custom trip
                </ButtonLink>
              </div>
            </aside>
          </div>

          {/* Child places / trailheads inside this region/district/city */}
          {childPlaces.length > 0 && (
            <div>
              <h2 className="serif text-[26px] font-medium text-forest-900 mb-4">
                Places inside {place.name}
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {childPlaces.map((child) => (
                  <li key={child.id}>
                    <Link
                      to={`/destinations/${child.id}`}
                      className="group flex items-center gap-3 rounded-card border border-line bg-white p-4 shadow-card transition-all hover:border-sky-500 hover:shadow-lift outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mountain-100 text-mountain-600">
                        <MapPin size={18} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-bold text-forest-900">{child.name}</span>
                        <span className="block text-[12.5px] text-muted">
                          {child.typeLabel} · {child.experienceCount ? `${child.experienceCount} experience${child.experienceCount > 1 ? 's' : ''}` : 'On request'}
                        </span>
                      </span>
                      <ChevronRight size={17} className="text-line-field group-hover:text-forest-900" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Available Experiences at this destination */}
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
              <div>
                <h2 className="serif text-[28px] font-medium text-forest-900">
                  {linkedExperiences.length
                    ? `Available experiences in ${place.name}`
                    : `No listed experiences in ${place.name} yet`}
                </h2>
                {linkedExperiences.length > 0 && (
                  <p className="mt-1 text-[14.5px] text-muted">
                    Select any card to inspect its itinerary, published price, and departure options.
                  </p>
                )}
              </div>
              <ButtonLink to="/experiences" variant="outline">
                All experiences
              </ButtonLink>
            </div>

            {loading && !experiences.length ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}
              </div>
            ) : linkedExperiences.length > 0 ? (
              <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {linkedExperiences.map((exp, idx) => (
                  <li key={exp.slug}>
                    <ExperienceCard exp={exp} index={idx} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={Send}
                title="Custom & on-request destination"
                actions={
                  <>
                    <ButtonLink to="/contact#plan" variant="primary">
                      Talk to a trip planner
                    </ButtonLink>
                    <ButtonLink to="/destinations" variant="outline">
                      Explore other destinations
                    </ButtonLink>
                  </>
                }
              >
                There are no published fixed-itinerary listings under {place.name} right now. Send us your travel window and group size and our coordinators will advise on feasibility.
              </EmptyState>
            )}
          </div>

          {/* Relevant travel information (strictly from published catalogue notes + missing field notice) */}
          <div className="grid gap-6 lg:grid-cols-12">
            {catalogNotes.length > 0 && (
              <div className="lg:col-span-7 rounded-card border border-line bg-white p-6 shadow-card">
                <h2 className="serif text-[24px] font-medium text-forest-900">Travel notes from listed trips</h2>
                <p className="mt-1 text-[13px] text-muted">
                  Carried over from the existing static catalogue (pending independent verification in CONTENT_DESTINATIONS).
                </p>
                <div className="mt-4 divide-y divide-slate-200">
                  {catalogNotes.map((n) => (
                    <div key={n.slug} className="py-3 flex flex-wrap items-center justify-between gap-2 text-[14px]">
                      <Link to={`/experiences/${n.slug}`} className="font-bold text-forest-900 hover:text-sky-700 hover:underline">
                        {n.title}
                      </Link>
                      <div className="flex flex-wrap gap-3 text-[13px] text-muted">
                        {n.durationLabel && <span>Duration: <strong className="text-charcoal">{n.durationLabel}</strong></span>}
                        {n.bestSeason && <span>Season: <strong className="text-charcoal">{n.bestSeason}</strong></span>}
                        {n.fromBangalore && <span>From Bangalore: <strong className="text-charcoal">{n.fromBangalore}</strong></span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className={`${catalogNotes.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'} rounded-card border border-line bg-white p-6 shadow-card`}>
              <h2 className="serif text-[22px] font-medium text-forest-900">Pending verification &amp; backend data</h2>
              <p className="mt-1 text-[13px] text-muted">
                To uphold data integrity, the following fields are omitted until verified in later sectors:
              </p>
              <ul className="mt-3 space-y-2 text-[13.5px] text-charcoal list-disc pl-5">
                {missingFields.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Nearby Sightseeing Stops */}
          {nearbyStops.length > 0 && (
            <div>
              <h2 className="serif text-[26px] font-medium text-forest-900 mb-4">Nearby sightseeing stops</h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {nearbyStops.map((stop) => (
                  <li key={stop.slug} className="overflow-hidden rounded-card border border-line bg-white shadow-card flex flex-col">
                    <div className="relative aspect-[16/10] bg-forest-900 overflow-hidden">
                      <DriveImage src={stop.image} alt={stop.name} className="h-full w-full object-cover" sizes="(max-width: 640px) 92vw, 380px" />
                      <span className="absolute top-3 left-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[11px] font-bold text-forest-900">
                        {stop.type}
                      </span>
                    </div>
                    <div className="p-4">
                      <div className="text-[12px] font-semibold text-muted">{stop.region}</div>
                      <h3 className="mt-1 text-[16px] font-bold text-forest-900">{stop.name}</h3>
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{stop.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Related Destination Recommendations */}
          {related.length > 0 && (
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
                <div>
                  <h2 className="serif text-[26px] font-medium text-forest-900">Related destinations</h2>
                  <p className="mt-1 text-[14px] text-muted">Nearby regions or destinations with similar trail styles.</p>
                </div>
                <Link to="/destinations" className="text-[13.5px] font-bold text-sky-700 hover:underline">
                  View all destinations →
                </Link>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {related.map((dest, idx) => (
                  <li key={dest.id}>
                    <DestinationCard destination={dest} index={idx} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Container>
      </section>
    </>
  );
}

function HeroContours() {
  return (
    <svg className="absolute inset-0 -z-10 h-full w-full text-mountain-500/25" viewBox="0 0 800 360" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="800" height="360" fill="#0C1813" />
      {Array.from({ length: 10 }).map((_, i) => (
        <path
          key={i}
          d={`M-40 ${40 + i * 32} C 160 ${10 + i * 30}, 320 ${95 + i * 24}, 520 ${45 + i * 26} S 720 ${75 + i * 24}, 840 ${30 + i * 28}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}
