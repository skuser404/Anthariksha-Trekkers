import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowRight, Calendar, CheckCircle2, Clock, ExternalLink, Info,
  Lock, MapPin, Mountain, Navigation, Plane, Route, ShieldAlert, TrainFront
} from 'lucide-react';
import { Badge, Container, EmptyState, LoadingState, PageHero } from '../../../design/primitives.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';
import { useCatalogueItemSeo } from '../../../app/useCatalogueItemSeo.js';
import { stateDestinationSeo } from '../../../config/seoMeta.js';
import ImageLightbox from '../../../components/ImageLightbox.jsx';
import {
  fetchStateDestination,
  formatAttributionLine,
  getLocalStateDestinationSync,
  getStateConfig,
  TOURISM_CATEGORY_MAP
} from '../../../lib/stateTourism.js';
import TamilNaduImage from '../../tamil_nadu/components/TamilNaduImage.jsx';
import StateEnquiryForm from '../components/StateEnquiryForm.jsx';

export default function StateDestinationDetailPage({ stateCode = 'TN' }) {
  const cfg = getStateConfig(stateCode);
  const { slug } = useParams();
  const [state, setState] = useState(() => {
    const local = getLocalStateDestinationSync(cfg.code, slug);
    return { loading: !local.destination, ...local };
  });
  const [lightboxIdx, setLightboxIdx] = useState(-1);

  useEffect(() => {
    let alive = true;
    const local = getLocalStateDestinationSync(cfg.code, slug);
    setState({ loading: !local.destination, ...local });
    fetchStateDestination(cfg.code, slug).then((res) => {
      if (alive) setState({ loading: false, ...res });
    });
    return () => { alive = false; };
  }, [cfg.code, slug]);

  const { loading, destination, relatedItineraries, nearbyDestinations } = state;
  // Same title and description as the prerendered page (src/config/seoMeta.js).
  const seo = destination ? stateDestinationSeo(destination, cfg.name) : null;
  usePageTitle(
    seo ? seo.title : `${cfg.name} Destination`,
    seo ? { description: seo.description, image: destination.primary_image?.image_url || undefined } : null
  );
  // Unknown slugs stay noindex with no canonical once the catalogue has settled (doc 42 T-03).
  useCatalogueItemSeo(slug, Boolean(destination), !loading);

  if (loading) {
    return (
      <div className="pt-header">
        <Container className="py-16"><LoadingState label="Loading destination guide…" /></Container>
      </div>
    );
  }

  if (!destination) {
    return (
      <div className="pt-header">
        <Container className="py-16">
          <EmptyState
            title={`${cfg.name} destination not found`}
            body="This destination may have been archived or moved."
            action={{ label: `Back to ${cfg.name} Guide`, to: cfg.routePrefix }}
          />
        </Container>
      </div>
    );
  }

  const images = destination.images || [];
  const primaryImage = destination.primary_image || images[0] || null;
  const lightboxItems = images.map((img) => ({
    src: img.image_url,
    alt: img.alt_text,
    caption: `${img.caption || destination.name} — ${formatAttributionLine(img)}`
  }));

  const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destination.map_query || `${destination.name}, ${destination.district}, ${cfg.name}`)}`;

  return (
    <>
      <PageHero
        eyebrow={`${destination.district} District · ${destination.region_zone || cfg.name}`}
        title={destination.name}
        intro={destination.short_summary}
        breadcrumb={[
          { label: 'Home', to: '/' },
          { label: cfg.name, to: cfg.routePrefix },
          { label: destination.name }
        ]}
        aside={
          <div className="rounded-panel overflow-hidden shadow-panel border border-line bg-white">
            <TamilNaduImage
              image={primaryImage}
              alt={`${destination.name} in ${destination.district}, ${cfg.name}`}
              aspect="aspect-[5/4]"
              eager
              onClick={images.length ? () => setLightboxIdx(0) : undefined}
            />
            {images.length > 0 && (
              <div className="px-4 py-2.5 bg-mist-50 border-t border-line flex items-center justify-between text-[12px]">
                <button
                  type="button"
                  onClick={() => setLightboxIdx(0)}
                  className="font-semibold text-forest-900 hover:underline underline-offset-4"
                >
                  Open full photo &amp; credits ({images.length})
                </button>
                <span className="text-muted">{primaryImage?.licence_name}</span>
              </div>
            )}
          </div>
        }
      >
        <div className="mt-5 flex flex-wrap gap-2">
          {(destination.categories || []).map((cKey) => (
            <Badge key={cKey} tone="forest">
              {TOURISM_CATEGORY_MAP[cKey]?.label || cKey}
            </Badge>
          ))}
          {destination.trek_difficulty && (
            <Badge tone="sand" icon={Mountain}>Trail Grade: {destination.trek_difficulty}</Badge>
          )}
          {destination.verification_status === 'needs_verification' && (
            <Badge tone="warning" icon={ShieldAlert}>Confirm Seasonal Permits / Flow Locally</Badge>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a href="#state-dest-enquiry" className="btn btn-primary">
            Request Custom Enquiry
          </a>
          <button
            type="button"
            disabled
            title={`Online booking & package tariffs for ${cfg.name} are currently Coming Soon`}
            className="btn btn-secondary opacity-70 cursor-not-allowed"
          >
            <Lock size={14} aria-hidden /> Online Booking Coming Soon
          </button>
          <a
            href={mapsLink}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-ghost btn-sm"
          >
            <Navigation size={14} aria-hidden /> Google Maps <ExternalLink size={12} aria-hidden />
          </a>
        </div>
      </PageHero>

      <section className="py-12 lg:py-16 bg-white">
        <Container>
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10">
            <div className="lg:col-span-8 space-y-10">
              <div>
                <h2 className="serif text-[26px] font-medium text-forest-900">Overview &amp; Significance</h2>
                <p className="mt-3 text-[15.5px] leading-relaxed text-muted-strong">{destination.overview}</p>
              </div>

              {(destination.highlights?.length > 0 || destination.things_to_do?.length > 0) && (
                <div className="grid sm:grid-cols-2 gap-6">
                  {destination.highlights?.length > 0 && (
                    <div className="surface-card p-5">
                      <h3 className="text-[15px] font-bold uppercase tracking-wider text-mountain-600">Key Highlights</h3>
                      <ul className="mt-3 space-y-2.5 text-[14px] text-charcoal">
                        {destination.highlights.map((h) => (
                          <li key={h} className="flex items-start gap-2">
                            <CheckCircle2 size={15} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                            <span>{h}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {destination.things_to_do?.length > 0 && (
                    <div className="surface-card p-5">
                      <h3 className="text-[15px] font-bold uppercase tracking-wider text-mountain-600">Recommended Experiences</h3>
                      <ul className="mt-3 space-y-2.5 text-[14px] text-charcoal">
                        {destination.things_to_do.map((t) => (
                          <li key={t} className="flex items-start gap-2">
                            <ArrowRight size={15} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                            <span>{t}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {images.length > 1 && (
                <div>
                  <h2 className="serif text-[22px] font-medium text-forest-900 mb-4">Verified Image Credits Gallery</h2>
                  <div className="grid sm:grid-cols-2 gap-4">
                    {images.map((img, i) => (
                      <button
                        key={img.id || img.image_url}
                        type="button"
                        onClick={() => setLightboxIdx(i)}
                        className="text-left rounded-card overflow-hidden border border-line hover:shadow-card transition-shadow"
                      >
                        <TamilNaduImage image={img} alt={img.alt_text} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-panel bg-sand-50 border border-line p-6 space-y-4">
                <div className="flex items-center gap-2 text-forest-900">
                  <AlertTriangle size={18} className="text-[#9A6B16]" aria-hidden />
                  <h2 className="serif text-[22px] font-medium">Permits, Safety &amp; Local Etiquette</h2>
                </div>
                <div className="grid sm:grid-cols-2 gap-4 text-[13.5px] leading-relaxed text-charcoal">
                  <div>
                    <span className="block font-bold text-forest-900">Permits &amp; Access Rules</span>
                    <p className="mt-1 text-muted-strong">{destination.permit_requirements}</p>
                  </div>
                  <div>
                    <span className="block font-bold text-forest-900">Safety Advisory</span>
                    <p className="mt-1 text-muted-strong">{destination.safety_advisory}</p>
                  </div>
                </div>
                {destination.local_etiquette && (
                  <div className="pt-3 border-t border-line text-[13.5px] text-muted-strong">
                    <strong className="text-forest-900">Respectful Travel Note:</strong> {destination.local_etiquette}
                  </div>
                )}
              </div>

              {destination.sources?.length > 0 && (
                <div className="surface-card p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-forest-900">Official Sources &amp; Fact Verification</h3>
                    <span className="text-[12px] text-muted">Last checked: {destination.last_verified_at || '2026-12-02'}</span>
                  </div>
                  <ul className="mt-3 space-y-2.5 text-[13.5px]">
                    {destination.sources.map((src, idx) => (
                      <li key={src.id || idx} className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-2.5 first:border-t-0 first:pt-0">
                        <div>
                          <span className="font-semibold text-charcoal">{src.title}</span>
                          <span className="block text-[12px] text-muted">{src.organization}{src.notes ? ` · ${src.notes}` : ''}</span>
                        </div>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[12.5px] font-bold text-forest-900 hover:underline"
                        >
                          Official Portal <ExternalLink size={12} aria-hidden />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <aside className="lg:col-span-4 space-y-6">
              <div className="surface-card p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-line">
                  <h2 className="serif text-[20px] font-medium text-forest-900">Visitor Planning Facts</h2>
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-sand-100 px-2.5 py-0.5 text-[11px] font-bold text-[#6B4E12]">
                    Price Coming Soon
                  </span>
                </div>

                <div className="space-y-3.5 text-[13.5px]">
                  <div className="flex items-start gap-2.5">
                    <Calendar size={16} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                    <div>
                      <strong className="block text-forest-900">Best Season</strong>
                      <span className="text-muted-strong">{destination.best_season}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Clock size={16} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                    <div>
                      <strong className="block text-forest-900">Recommended Stay</strong>
                      <span className="text-muted-strong">{destination.recommended_duration}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Info size={16} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                    <div>
                      <strong className="block text-forest-900">Official Timings &amp; Closures</strong>
                      <span className="text-muted-strong">{destination.official_timings}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Info size={16} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                    <div>
                      <strong className="block text-forest-900">Government Entry Tariffs</strong>
                      <span className="text-muted-strong">{destination.entry_fee_notes}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 pt-2 border-t border-line">
                    <TrainFront size={16} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                    <div>
                      <strong className="block text-forest-900">Nearest Railhead</strong>
                      <span className="text-muted-strong">{destination.nearest_railway_station}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Plane size={16} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                    <div>
                      <strong className="block text-forest-900">Nearest Airport</strong>
                      <span className="text-muted-strong">{destination.nearest_airport}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <MapPin size={16} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                    <div>
                      <strong className="block text-forest-900">Road Access</strong>
                      <span className="text-muted-strong">{destination.road_connectivity}</span>
                    </div>
                  </div>
                </div>
              </div>

              {relatedItineraries.length > 0 && (
                <div className="surface-card p-6">
                  <h3 className="serif text-[19px] font-medium text-forest-900 flex items-center gap-2">
                    <Route size={17} className="text-mountain-600" aria-hidden /> Itineraries Covering This Place
                  </h3>
                  <div className="mt-4 space-y-3">
                    {relatedItineraries.map((itn) => (
                      <Link
                        key={itn.id}
                        to={`${cfg.routePrefix}/itineraries/${itn.slug}`}
                        className="block rounded-card border border-line p-3.5 hover:border-forest-900 hover:bg-mist-50 transition-colors"
                      >
                        <div className="text-[11px] font-bold uppercase text-mountain-600">
                          {itn.duration_days}D / {itn.duration_nights}N · ~{itn.total_distance_km_estimate} km
                        </div>
                        <div className="mt-0.5 font-bold text-[14px] text-forest-900">{itn.title}</div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {nearbyDestinations.length > 0 && (
                <div className="surface-card p-6">
                  <h3 className="serif text-[19px] font-medium text-forest-900">Nearby {cfg.name} Stops</h3>
                  <ul className="mt-3 space-y-2.5 text-[13.5px]">
                    {nearbyDestinations.map((nb) => (
                      <li key={nb.id}>
                        <Link
                          to={`${cfg.routePrefix}/destinations/${nb.slug}`}
                          className="flex items-center justify-between text-forest-900 hover:text-mountain-600 font-semibold"
                        >
                          <span>{nb.name} <span className="text-muted font-normal">({nb.district})</span></span>
                          <ArrowRight size={13} aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </aside>
          </div>
        </Container>
      </section>

      <section id="state-dest-enquiry" className="py-12 lg:py-16 bg-surface-green/50 border-t border-line">
        <Container className="max-w-4xl">
          <StateEnquiryForm
            stateCode={cfg.code}
            defaultDestination={`${destination.name}, ${destination.district} (${cfg.name})`}
            destinationSlug={destination.slug}
            enquirySource={`${cfg.slug.replace('-', '_')}_destination_detail`}
          />
        </Container>
      </section>

      {lightboxIdx >= 0 && (
        <ImageLightbox
          items={lightboxItems}
          index={lightboxIdx}
          onIndex={setLightboxIdx}
          onClose={() => setLightboxIdx(-1)}
        />
      )}
    </>
  );
}
