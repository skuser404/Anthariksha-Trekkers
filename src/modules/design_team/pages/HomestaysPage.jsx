import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Home, MapPin, BedDouble, Utensils, ShieldCheck, ArrowRight, Handshake, Compass } from 'lucide-react';
import { PageHero, Container, SectionHeader, ButtonLink, CardSkeleton, EmptyState } from '../../../design/primitives.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { computeDisplayPricing, formatMoney, formatPaise } from '../../../lib/pricing.js';
import { usePublicHomestays, homestayBookable, HOMESTAY_PRICE_UNIT_LABELS } from '../../../lib/homestays.js';
import { openBooking } from '../../../components/BookingModal.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';

const STAY_HIGHLIGHTS = [
  { icon: BedDouble, title: 'Curated Basecamp Stays', body: 'Verified local village homestays & estate cottages positioned close to Western Ghats trailheads.' },
  { icon: Utensils, title: 'Regional Hot Meals', body: 'Traditional Malnad, Kodava, or hill-station dinner and morning fuel included where specified.' },
  { icon: ShieldCheck, title: 'Zero Unverified Listings', body: 'Only active packages with verified stay arrangements or open planner enquiries are displayed here.' }
];

function amenitiesFor(exp) {
  const raw = exp?.raw || {};
  const list = [];
  if (Array.isArray(raw.inclusions) && raw.inclusions.length) {
    raw.inclusions.slice(0, 4).forEach((item) => {
      if (item && typeof item === 'string') list.push(item);
    });
  }
  if (!list.length) {
    list.push('Stay & meal inclusions confirmed on enquiry');
  }
  return list.slice(0, 4);
}

export default function HomestaysPage() {
  usePageTitle('Homestays & Mountain Stays');
  const { experiences, loading } = useCatalog();
  const { homestays: dbHomestays, loading: staysLoading } = usePublicHomestays();
  const [regionFilter, setRegionFilter] = useState('All');

  const homestayExperiences = useMemo(
    () =>
      experiences.filter(
        (x) =>
          x.categories?.includes('homestays') ||
          x.experienceCategory === 'homestays' ||
          /homestay|cottage|estate stay/i.test(`${x.text || ''} ${x.title || ''}`)
      ),
    [experiences]
  );

  const regions = useMemo(() => {
    const s = new Set(homestayExperiences.map((x) => x.state || x.region || 'Karnataka').filter(Boolean));
    return ['All', ...Array.from(s).sort()];
  }, [homestayExperiences]);

  const filtered = useMemo(
    () =>
      regionFilter === 'All'
        ? homestayExperiences
        : homestayExperiences.filter((x) => (x.state || x.region || 'Karnataka') === regionFilter),
    [homestayExperiences, regionFilter]
  );

  return (
    <>
      <PageHero
        eyebrow="Mountain Stays & Homestays"
        title="Stay close to the trailhead"
        intro="Explore curated trek-and-stay packages pairing misty Western Ghats trails with verified local homestay hospitality. Availability and tariffs reflect live catalogue records."
        image="/images/web/misty-trees-1600.webp"
      >
        <div className="mt-6 flex flex-wrap gap-2.5">
          <ButtonLink to="/contact?topic=homestay-enquiry#plan" variant="primary">
            <Compass size={15} aria-hidden /> Plan a group stay
          </ButtonLink>
          <ButtonLink to="/contact?topic=homestay-partner" variant="secondary">
            <Handshake size={15} aria-hidden /> Partner your homestay
          </ButtonLink>
        </div>
      </PageHero>

      <section className="bg-mist-50 py-10 lg:py-14" aria-labelledby="homestay-list-heading">
        <Container>
          <div className="grid sm:grid-cols-3 gap-4 mb-10">
            {STAY_HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
              <div key={title} className="glass-card rounded-card p-5">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-surface-green text-mountain-600">
                  <Icon size={19} aria-hidden />
                </span>
                <h2 className="mt-3 text-[16px] font-bold text-forest-900">{title}</h2>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">{body}</p>
              </div>
            ))}
          </div>

          {(!staysLoading && dbHomestays.length > 0) && (
            <div className="mb-12" data-testid="admin-managed-homestays">
              <p className="eyebrow-brand">Admin-Managed Partner Stays</p>
              <h2 className="serif mt-1 mb-5 text-[26px] sm:text-[32px] font-medium text-forest-900">
                Verified Homestays &amp; Estates
              </h2>
              <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {dbHomestays.map((h) => {
                  const canBook = homestayBookable(h);
                  const amenities = Array.isArray(h.amenities) ? h.amenities.slice(0, 4) : [];
                  const tel = h.contact_phone ? `tel:${String(h.contact_phone).replace(/\s+/g, '')}` : null;
                  return (
                    <li key={h.id} className="glass-card flex flex-col rounded-card overflow-hidden">
                      <div className="relative aspect-[4/3] bg-forest-900 overflow-hidden">
                        <DriveImage
                          src={h.cover_image_url || '/images/web/misty-trees-1600.webp'}
                          alt={h.name}
                          className="absolute inset-0 h-full w-full object-cover"
                          sizes="(max-width: 640px) 94vw, (max-width: 1024px) 46vw, 380px"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" aria-hidden="true" />
                        <span className={`absolute top-3 left-3 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] ${
                          canBook ? 'bg-forest-900/90 text-white' : 'bg-charcoal/90 text-amber-100'
                        }`}>
                          {canBook ? 'Available' : 'Currently Unavailable'}
                        </span>
                        <div className="absolute bottom-3 left-3 right-3 text-white">
                          <p className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-sand-100">
                            <MapPin size={12} aria-hidden /> {[h.location, h.district, h.state].filter(Boolean).join(' · ') || 'Karnataka'}
                          </p>
                          <h3 className="serif text-[21px] font-medium leading-tight mt-0.5">{h.name}</h3>
                        </div>
                      </div>
                      <div className="flex flex-1 flex-col p-5">
                        <p className="text-[13.5px] leading-relaxed text-muted line-clamp-3">
                          {h.short_description || h.description || 'Verified homestay property listed by Anthariksha Trekkers.'}
                        </p>
                        {!canBook && h.availability_note && (
                          <p className="mt-2.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] font-semibold text-amber-950">
                            {h.availability_note}
                          </p>
                        )}
                        {amenities.length > 0 && (
                          <ul className="mt-4 pt-3 border-t border-line/70 flex flex-wrap gap-1.5">
                            {amenities.map((a) => (
                              <li key={a} className="rounded-full bg-surface-green px-2.5 py-1 text-[11.5px] font-medium text-forest-900">{a}</li>
                            ))}
                          </ul>
                        )}
                        <div className="mt-auto pt-5 flex items-end justify-between gap-3">
                          <div>
                            {h.price_inr != null && Number(h.price_inr) > 0 ? (
                              <>
                                <span className="text-[18px] font-extrabold text-forest-900">{formatMoney(h.price_inr, 'INR')}</span>
                                <span className="text-[11px] text-muted ml-1">
                                  {HOMESTAY_PRICE_UNIT_LABELS[h.price_unit] || 'per person per night'}
                                </span>
                              </>
                            ) : (
                              <span className="text-[13px] font-bold text-forest-900">Tariff on request</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {tel && (
                              <a href={tel} className="btn btn-secondary btn-sm">Call</a>
                            )}
                            {canBook && (
                              <Link to={`/contact?topic=homestay-enquiry&stay=${encodeURIComponent(h.slug || h.name)}#plan`} className="btn btn-primary btn-sm">
                                Enquire <ArrowRight size={13} aria-hidden />
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
            <div>
              <p className="eyebrow-brand">Stay-inclusive experiences</p>
              <h2 id="homestay-list-heading" className="serif mt-1 text-[28px] sm:text-[34px] font-medium text-forest-900">
                Available &amp; Upcoming Stays
              </h2>
            </div>
            <div role="group" aria-label="Filter homestays by region" className="flex flex-wrap gap-2">
              {regions.map((r) => {
                const active = regionFilter === r;
                return (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRegionFilter(r)}
                    className={`h-9 px-4 rounded-full text-[13px] font-bold border transition-colors ${
                      active
                        ? 'bg-forest-900 text-white border-forest-900'
                        : 'bg-white border-line text-charcoal hover:border-forest-700'
                    }`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>

          {loading && !experiences.length ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[0, 1, 2].map((i) => <CardSkeleton key={i} />)}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Home}
              title="No matching homestay packages right now"
              actions={<ButtonLink to="/contact?topic=homestay-enquiry#plan" variant="dark">Ask our stay team</ButtonLink>}
            >
              Send your dates and preferred region, and our coordinators will share verified partner homestay availability.
            </EmptyState>
          ) : (
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filtered.map((exp) => {
                const pricing = exp.pricing || computeDisplayPricing({
                  priceInr: exp.price,
                  offerPriceInr: exp.offerPrice,
                  pricingTier: exp.pricingTier,
                  trekRow: exp.raw || exp
                });
                const fmtAmount = (paise) => {
                  if (paise == null) return '';
                  if (!pricing.currency || pricing.currency === 'INR') return formatPaise(paise);
                  return formatMoney(Math.round(paise / 100), pricing.currency);
                };
                const amenities = amenitiesFor(exp);
                const statusBadge = pricing.availabilityStatus === 'closed'
                  ? { label: 'Closed', cls: 'bg-charcoal/90 text-white' }
                  : pricing.availabilityStatus === 'coming_soon'
                    ? { label: 'Coming Soon', cls: 'bg-amber-900/90 text-amber-50' }
                    : { label: 'Open for Enquiry', cls: 'bg-forest-900/90 text-white' };

                return (
                  <li key={exp.slug} className="glass-card flex flex-col rounded-card overflow-hidden">
                    <div className="relative aspect-[4/3] bg-forest-900 overflow-hidden">
                      <DriveImage
                        src={exp.image}
                        alt={exp.title}
                        className="absolute inset-0 h-full w-full object-cover"
                        sizes="(max-width: 640px) 94vw, (max-width: 1024px) 46vw, 380px"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" aria-hidden="true" />
                      <span className={`absolute top-3 left-3 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.08em] ${statusBadge.cls}`}>
                        {statusBadge.label}
                      </span>
                      <div className="absolute bottom-3 left-3 right-3 text-white">
                        <p className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-sand-100">
                          <MapPin size={12} aria-hidden /> {exp.location}
                        </p>
                        <h3 className="serif text-[21px] font-medium leading-tight mt-0.5">
                          <Link to={`/experiences/${exp.slug}`} className="hover:underline outline-none focus-visible:underline">
                            {exp.title}
                          </Link>
                        </h3>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-5">
                      <p className="text-[13.5px] leading-relaxed text-muted line-clamp-3">
                        {exp.summary || exp.raw?.short_description || exp.raw?.tag || 'Guided mountain departure featuring overnight village homestay comfort.'}
                      </p>

                      <div className="mt-4 pt-3 border-t border-line/70">
                        <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-mountain-600 mb-2">
                          Included amenities
                        </div>
                        <ul className="flex flex-wrap gap-1.5">
                          {amenities.map((a) => (
                            <li key={a} className="rounded-full bg-surface-green px-2.5 py-1 text-[11.5px] font-medium text-forest-900">
                              {a}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-auto pt-5 flex items-end justify-between gap-3">
                        <div>
                          {pricing.availabilityStatus === 'closed' ? (
                            <span className="text-[13px] font-bold text-charcoal">Bookings Closed</span>
                          ) : pricing.hasPrice ? (
                            <>
                              <span className="block text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">
                                {pricing.availabilityStatus === 'coming_soon' ? 'Expected Tariff' : 'Package + Stay'}
                              </span>
                              <span className="text-[18px] font-extrabold text-forest-900">
                                {fmtAmount(pricing.sellingPaise)}
                              </span>
                              <span className="text-[11px] text-muted ml-1">
                                / {pricing.priceUnit === 'per_group' ? 'group' : 'person'}
                              </span>
                            </>
                          ) : (
                            <span className="text-[13px] font-bold text-forest-900">Coming Soon</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <Link to={`/experiences/${exp.slug}`} className="btn btn-secondary btn-sm">
                            Details
                          </Link>
                          {pricing.bookingAllowed ? (
                            <button
                              type="button"
                              onClick={() => openBooking({
                                id: exp.id || exp.slug,
                                slug: exp.slug,
                                name: exp.title,
                                region: exp.location,
                                priceInr: pricing.hasPrice && pricing.sellingPaise != null ? Math.round(pricing.sellingPaise / 100) : exp.price,
                                displayedUnitPricePaise: pricing.hasPrice && pricing.sellingPaise != null ? Math.round(pricing.sellingPaise) : null,
                                originalPriceInr: exp.price,
                                pricing,
                                pricingTier: exp.pricingTier || null,
                                supportsTransportVariants: true,
                                durationDays: exp.durationDays,
                                availabilityStatus: pricing.availabilityStatus,
                                bookingAllowed: true
                              })}
                              className="btn btn-primary btn-sm"
                            >
                              Enquire <ArrowRight size={13} aria-hidden />
                            </button>
                          ) : (
                            <Link to="/contact?topic=homestay-enquiry#plan" className="btn btn-soft btn-sm">
                              Notify
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Container>
      </section>
    </>
  );
}
