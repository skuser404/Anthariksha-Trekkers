import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  CheckCircle2, ExternalLink, Info, Lock, Navigation, Users
} from 'lucide-react';
import { Badge, Container, EmptyState, LoadingState, PageHero } from '../../../design/primitives.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';
import { useCatalogueItemSeo } from '../../../app/useCatalogueItemSeo.js';
import { stateItinerarySeo } from '../../../config/seoMeta.js';
import {
  fetchStateItinerary,
  getLocalStateItinerarySync,
  getStateConfig
} from '../../../lib/stateTourism.js';
import StateRouteTimeline from '../components/StateRouteTimeline.jsx';
import StateEnquiryForm from '../components/StateEnquiryForm.jsx';
import ItineraryApprovalAlert from '../../../components/ItineraryApprovalAlert.jsx';
import { ITINERARY_STATUS_META, isItineraryApproved, normalizeItineraryStatus } from '../../../lib/announcements.js';

export default function StateItineraryDetailPage({ stateCode = 'TN' }) {
  const cfg = getStateConfig(stateCode);
  const { slug } = useParams();
  const [state, setState] = useState(() => {
    const local = getLocalStateItinerarySync(cfg.code, slug);
    return { loading: !local.itinerary, ...local };
  });

  useEffect(() => {
    let alive = true;
    const local = getLocalStateItinerarySync(cfg.code, slug);
    setState({ loading: !local.itinerary, ...local });
    fetchStateItinerary(cfg.code, slug).then((res) => {
      if (alive) setState({ loading: false, ...res });
    });
    return () => { alive = false; };
  }, [cfg.code, slug]);

  const { loading, itinerary, stopDestinations } = state;
  // Same title and description as the prerendered page (src/config/seoMeta.js).
  const seo = itinerary ? stateItinerarySeo(itinerary, cfg.name) : null;
  usePageTitle(seo ? seo.title : `${cfg.name} Itinerary`, seo ? { description: seo.description } : null);
  // Unknown slugs stay noindex with no canonical once the catalogue has settled (doc 42 T-03).
  useCatalogueItemSeo(slug, Boolean(itinerary), !loading);

  if (loading) {
    return (
      <div className="pt-header">
        <Container className="py-16"><LoadingState label="Loading curated itinerary…" /></Container>
      </div>
    );
  }

  if (!itinerary) {
    return (
      <div className="pt-header">
        <Container className="py-16">
          <EmptyState
            title="Itinerary not found"
            body={`This ${cfg.name} itinerary could not be loaded.`}
            action={{ label: 'Browse All Itineraries', to: `${cfg.routePrefix}/itineraries` }}
          />
        </Container>
      </div>
    );
  }

  return (
    <>
      <PageHero
        eyebrow={`${itinerary.theme} · ${itinerary.duration_days} Days / ${itinerary.duration_nights} Nights`}
        title={itinerary.title}
        intro={itinerary.subtitle || itinerary.overview}
        breadcrumb={[
          { label: 'Home', to: '/' },
          { label: cfg.name, to: cfg.routePrefix },
          { label: 'Itineraries', to: `${cfg.routePrefix}/itineraries` },
          { label: itinerary.title }
        ]}
        aside={
          <div className="surface-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold uppercase tracking-wider text-mountain-600">
                Route Quick Brief
              </span>
              <Badge tone="sand" icon={Info}>Price Coming Soon</Badge>
            </div>
            <dl className="space-y-2.5 text-[13.5px]">
              <div className="flex justify-between gap-3 border-b border-line/60 pb-2">
                <dt className="text-muted">Start / End</dt>
                <dd className="font-semibold text-forest-900 text-right">{itinerary.starting_point} → {itinerary.ending_point}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-line/60 pb-2">
                <dt className="text-muted">Total Distance</dt>
                <dd className="font-semibold text-forest-900 text-right">~{itinerary.total_distance_km_estimate} km</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-line/60 pb-2">
                <dt className="text-muted">Grade</dt>
                <dd className="font-semibold text-forest-900">{itinerary.difficulty}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Best Window</dt>
                <dd className="font-semibold text-forest-900 text-right">{itinerary.best_season}</dd>
              </div>
            </dl>

            <div className="pt-2 space-y-2.5">
              {itinerary.route_maps_url && (
                <a
                  href={itinerary.route_maps_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary w-full"
                >
                  <Navigation size={15} aria-hidden /> View Ordered Route in Google Maps <ExternalLink size={13} aria-hidden />
                </a>
              )}
              <button
                type="button"
                disabled
                className="btn btn-secondary w-full opacity-70 cursor-not-allowed"
              >
                <Lock size={14} aria-hidden /> Online Booking Coming Soon
              </button>
              <a href="#state-itn-enquiry" className="btn btn-soft w-full">
                Request Custom Quotation
              </a>
            </div>
          </div>
        }
      >
        <div className="mt-5 flex flex-wrap gap-2">
          {(itinerary.districts_covered || []).map((dist) => (
            <Link
              key={dist}
              to={`${cfg.routePrefix}?district=${encodeURIComponent(dist)}`}
              className="rounded-full bg-white border border-line px-3 py-1 text-[12px] font-semibold text-forest-900 hover:border-forest-900"
            >
              {dist}
            </Link>
          ))}
        </div>
      </PageHero>

      <section className="py-12 lg:py-16 bg-white">
        <Container className="space-y-10">
          {(() => {
            const st = normalizeItineraryStatus(itinerary.itinerary_status);
            const approved = isItineraryApproved(itinerary.itinerary_status, itinerary.publication_status);
            const stMeta = ITINERARY_STATUS_META[st];
            return (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  data-testid="state-itinerary-status-badge"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-bold uppercase tracking-[0.08em] ${
                    approved
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                      : 'border-amber-300 bg-amber-50 text-amber-900'
                  }`}
                >
                  {approved ? 'Confirmed Itinerary' : stMeta.label}
                </span>
                {!approved && (
                  <span className="text-[12px] text-muted">
                    Operational approval pending — research notes do not constitute final confirmation.
                  </span>
                )}
              </div>
            );
          })()}
          <ItineraryApprovalAlert
            status={itinerary.itinerary_status}
            publicationStatus={itinerary.publication_status}
            testId="state-itinerary-approval-alert"
          />
          <div className="grid lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8">
              <h2 className="serif text-[26px] font-medium text-forest-900">Circuit Design &amp; Pacing Notes</h2>
              <p className="mt-3 text-[15.5px] leading-relaxed text-muted-strong">{itinerary.overview}</p>
            </div>
            <div className="lg:col-span-4 surface-card p-5 space-y-3">
              {itinerary.ideal_for?.length > 0 && (
                <div>
                  <h3 className="text-[13px] font-bold uppercase tracking-wider text-mountain-600 flex items-center gap-1.5">
                    <Users size={14} aria-hidden /> Ideal For
                  </h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {itinerary.ideal_for.map((tag) => (
                      <span key={tag} className="rounded-full bg-surface-green px-3 py-1 text-[12px] font-semibold text-forest-900">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {itinerary.highlights?.length > 0 && (
                <div className="pt-3 border-t border-line">
                  <h3 className="text-[13px] font-bold uppercase tracking-wider text-mountain-600">Route Highlights</h3>
                  <ul className="mt-2 space-y-1.5 text-[13px] text-charcoal">
                    {itinerary.highlights.map((h) => (
                      <li key={h} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-card border border-line bg-sand-50 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Info size={18} className="text-[#8B6216] shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-[14px] font-bold text-forest-900">Price Coming Soon · Online Checkout Not Yet Open</p>
                <p className="text-[13px] text-muted-strong">
                  Package pricing depends on group size, pickup railhead/airport, hotel tier, and Forest safari availability. Submit an enquiry below for an official customized quote.
                </p>
              </div>
            </div>
            <a href="#state-itn-enquiry" className="btn btn-primary btn-sm shrink-0">
              Enquire Now
            </a>
          </div>

          <StateRouteTimeline stateCode={cfg.code} itinerary={itinerary} stopDestinations={stopDestinations} />

          {itinerary.sources?.length > 0 && (
            <div className="surface-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-bold text-forest-900">Research References &amp; Official Advisories</h3>
                <span className="text-[12px] text-muted">Verified: {itinerary.last_verified_at || '2026-12-02'}</span>
              </div>
              <ul className="mt-3 space-y-2 text-[13.5px]">
                {itinerary.sources.map((s, idx) => (
                  <li key={s.id || idx} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-strong">
                      <strong className="text-forest-900">{s.title}</strong> ({s.organization}) {s.notes ? `— ${s.notes}` : ''}
                    </span>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-bold text-forest-900 hover:underline shrink-0"
                    >
                      Reference <ExternalLink size={12} aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Container>
      </section>

      <section id="state-itn-enquiry" className="py-12 lg:py-16 bg-surface-green/50 border-t border-line">
        <Container className="max-w-4xl">
          <StateEnquiryForm
            stateCode={cfg.code}
            defaultDestination={itinerary.title}
            destinationSlug={itinerary.primary_destination_slug}
            itinerarySlug={itinerary.slug}
            enquirySource={`${cfg.slug.replace('-', '_')}_itinerary_detail`}
          />
        </Container>
      </section>
    </>
  );
}
