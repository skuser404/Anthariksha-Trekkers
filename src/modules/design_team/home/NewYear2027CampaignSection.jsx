import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bus,
  CheckCircle2,
  Compass,
  Flame,
  MapPin,
  Tag,
  Users
} from 'lucide-react';
import { Container } from '../../../design/primitives.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import BrandLogo from '../header/BrandLogo.jsx';
import { NEW_YEAR_2027_CAMPAIGN } from '../../../data/seasonalCampaignCatalog.js';
import { useLiveCampaign } from '../../../lib/campaigns.js';
import { openBooking } from '../../../components/BookingModal.jsx';

function formatRs(inr) {
  if (inr == null || Number.isNaN(Number(inr))) return null;
  return `₹${Number(inr).toLocaleString('en-IN')}`;
}

export default function NewYear2027CampaignSection({ experiences = [], compact = false }) {
  const live = useLiveCampaign(NEW_YEAR_2027_CAMPAIGN.slug);
  const [selectedVariantByTrek, setSelectedVariantByTrek] = useState({
    'kudremukh-new-year-2027': 'with_transport',
    'kyatanamakki-new-year-2027': 'with_transport',
  });

  // Hide only if live server feed returned explicit unpublished/disabled state while live campaign is fetched
  const serverCampaign = live.campaign;
  const serverTreks = Array.isArray(serverCampaign?.treks) ? serverCampaign.treks : [];
  const couponCode = live.available
    ? (serverCampaign?.coupon?.code || NEW_YEAR_2027_CAMPAIGN.couponCode)
    : NEW_YEAR_2027_CAMPAIGN.couponCode;

  const cards = NEW_YEAR_2027_CAMPAIGN.treks.map((cfg) => {
    const exp = experiences.find((x) => x.id === cfg.id || x.slug === cfg.id) || null;
    const srv = serverTreks.find((t) => t.trek_id === cfg.id || t.slug === cfg.id) || null;

    const withOrig =
      srv?.list_price_paise != null
        ? Math.round(Number(srv.list_price_paise) / 100)
        : null;
    // Step 90 feed: offer_price_paise is the campaign price (with the coupon when it is needed).
    const withOffer =
      srv?.offer_price_paise != null
        ? Math.round(Number(srv.offer_price_paise) / 100)
        : srv?.price_paise != null
          ? Math.round(Number(srv.price_paise) / 100)
          : null;

    // Without-transport variant price comes ONLY from Admin configuration (never invented!)
    const withoutOrig = srv?.without_transport_original_inr ?? srv?.without_transport_original_paise != null
      ? Math.round(Number(srv.without_transport_original_paise || srv.without_transport_original_inr * 100) / 100)
      : null;
    const withoutOffer = srv?.without_transport_promo_inr ?? (srv?.without_transport_promo_paise != null
      ? Math.round(Number(srv.without_transport_promo_paise) / 100)
      : null);

    const availSlots = srv?.available_slots != null && Number.isFinite(Number(srv.available_slots))
      ? Number(srv.available_slots)
      : null;

    // Step 90: each transport option comes from the server (price, seats left, status). Nothing is assumed.
    const pkgs = Array.isArray(srv?.packages) ? srv.packages : [];
    const pkgFor = (key) => pkgs.find((p) => p.package_key === key) || null;
    const inr = (paise) => (paise == null || Number.isNaN(Number(paise)) ? null : Math.round(Number(paise) / 100));
    const fromPkg = (key, fallback) => {
      const p = pkgFor(key);
      if (!p) return srv?.has_packages ? { ...fallback, originalInr: null, offerInr: null, status: 'closed', seatsLeft: null } : fallback;
      const incl = Array.isArray(p.inclusions) ? p.inclusions.filter(Boolean) : [];
      return {
        ...fallback,
        label: p.label || fallback.label,
        detail: incl.length ? incl.slice(0, 3).join(' · ') : fallback.detail,
        originalInr: inr(p.list_price_paise),
        offerInr: inr(p.offer_price_paise),
        status: p.status || 'closed',
        seatsLeft: p.seats_left ?? null,
      };
    };

    const bookingOpen = srv?.has_packages
      ? pkgs.some((p) => p.status === 'open')
      : !(srv?.variant_booking_open === false || srv?.bookable === false);

    const highlights = Array.isArray(srv?.highlights) && srv.highlights.length
      ? srv.highlights
      : [];

    const hasServerPackages = Boolean(srv?.has_packages && pkgs.length > 0);
    return {
      ...cfg,
      title: srv?.name || exp?.title || cfg.title,
      location: srv?.region || null,
      image: srv?.image || exp?.image || cfg.image,
      duration: srv?.duration || null,
      difficulty: srv?.difficulty || null,
      bookingOpen,
      hasServerPackages,
      serverPackages: pkgs,
      availSlots,
      highlights,
      variants: {
        with_transport: fromPkg('with_transport', {
          key: 'with_transport',
          label: 'With Transport',
          badge: 'Transport Included',
          detail: 'Inclusions are listed once confirmed by Admin',
          originalInr: withOrig,
          offerInr: withOffer,
        }),
        without_transport: fromPkg('without_transport', {
          key: 'without_transport',
          label: 'Without Transport',
          badge: 'Own Travel',
          detail: 'Inclusions are listed once confirmed by Admin',
          originalInr: withoutOrig,
          offerInr: withoutOffer,
        }),
      },
      exp,
    };
  });

  const handleBookCard = (card) => {
    if (!card.bookingOpen) return;
    const variantKey = selectedVariantByTrek[card.id] || 'with_transport';
    const v = card.variants[variantKey];
    if (v.status && v.status !== 'open') return;
    const activePrice = v.offerInr ?? v.originalInr ?? null;
    if (activePrice == null || Number(activePrice) <= 0) return;

    openBooking({
      id: card.id,
      slug: card.id,
      name: card.title,
      region: card.location,
      priceInr: activePrice,
      originalPriceInr: v.originalInr,
      packageVariant: variantKey,
      variantLabel: v.label,
      isCampaignVariant: card.hasServerPackages,
      serverPackages: card.hasServerPackages ? card.serverPackages : null,
      supportsTransportVariants: true,
      packageOptionBookable: true,
      variantPricing: { ...card.variants, isCampaignPackage: card.hasServerPackages },
      departures: card.exp?.nextDeparture ? [{ date: card.exp.nextDeparture.start }] : [],
      availabilityStatus: 'available',
      bookingAllowed: true,
      experienceCategory: 'seasonal_campaign',
      prefilledCoupon: couponCode,
    });
  };

  if (!live.available || !serverCampaign || serverTreks.length === 0) return null;

  return (
    <section
      id="new-year-2027-campaign"
      data-testid="ny27-dual-campaign"
      aria-labelledby="ny27-dual-heading"
      className={compact ? 'py-6 bg-mist-50' : 'py-10 lg:py-12 bg-mist-50 border-t border-line'}
    >
      <Container>
        <div className="mb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogo size="sm" />
              <span className="h-4 w-px bg-line hidden sm:inline-block" aria-hidden />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 border border-amber-300 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-950">
                New Year 2027 Campaign
              </span>
            </div>
            <h2
              id="ny27-dual-heading"
              className="serif text-[26px] sm:text-[34px] font-semibold leading-tight text-forest-900"
            >
              {serverCampaign?.title || 'New Year 2027 — Twin Chikmagalur Trek Editions'}
            </h2>
            <p className="text-[14px] sm:text-[15px] text-muted max-w-2xl">
              {serverCampaign?.subtitle ||
                'Choose Kudremukh or Kyatanamakki Hill Trek with transport-included or own-travel options. Use coupon ' +
                couponCode +
                ' validated securely at checkout.'}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto rounded-xl border border-forest-900/15 bg-white px-3.5 py-2 shadow-sm">
            <Tag size={14} className="text-mountain-600 shrink-0" aria-hidden />
            <div className="text-[12px]">
              <span className="text-muted">Campaign Coupon: </span>
              <strong className="font-mono font-extrabold text-forest-900 tracking-wider">{couponCode}</strong>
            </div>
          </div>
        </div>

        {/* Two Trek Options Side-by-Side on Desktop, Vertical Stack on Mobile */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {cards.map((card) => {
            const activeVarKey = selectedVariantByTrek[card.id] || 'with_transport';
            const activeVariant = card.variants[activeVarKey];
            const isWithTransport = activeVarKey === 'with_transport';

            return (
              <article
                key={card.id}
                data-testid={`ny27-card-${card.id}`}
                className="surface-card overflow-hidden flex flex-col border border-line shadow-card bg-white"
              >
                <div className="relative aspect-[16/9] bg-forest-900 overflow-hidden">
                  <DriveImage
                    src={card.image}
                    alt={`${card.title} Western Ghats landscape`}
                    className="h-full w-full object-cover object-center transition-transform duration-500 hover:scale-[1.02]"
                    sizes="(max-width: 1024px) 100vw, 640px"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-2">
                    <span className="rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#091524]">
                      {card.optionLabel} · NY 2027 Party Vibes
                    </span>
                    {(activeVariant.seatsLeft ?? card.availSlots) != null && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/65 border border-white/25 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
                        <Users size={11} aria-hidden /> {activeVariant.seatsLeft ?? card.availSlots} seat(s) left
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-3 left-4 right-4 text-white">
                    <div className="flex flex-wrap items-center gap-3 text-[12px] text-white/90">
                      {card.location && <span className="inline-flex items-center gap-1"><MapPin size={12} aria-hidden /> {card.location}</span>}
                      {[card.duration, card.difficulty].filter(Boolean).length > 0 && (
                        <span>· {[card.duration, card.difficulty].filter(Boolean).join(' · ')}</span>
                      )}
                    </div>
                    <h3 className="serif text-[22px] sm:text-[26px] font-semibold leading-snug mt-0.5 text-white">
                      {card.title}
                    </h3>
                  </div>
                </div>

                <div className="p-5 sm:p-6 flex-1 flex flex-col gap-4">
                  {/* Transport vs Without-Transport Visual Variant Selector */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-[0.13em] text-muted">
                      Select Package Transport Option
                    </div>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label={`Transport option for ${card.shortTitle}`}>
                      <button
                        type="button"
                        aria-pressed={isWithTransport}
                        onClick={() => setSelectedVariantByTrek((prev) => ({ ...prev, [card.id]: 'with_transport' }))}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                          isWithTransport
                            ? 'border-forest-900 bg-forest-900 text-white shadow-sm'
                            : 'border-line bg-mist-50 text-charcoal hover:border-forest-700'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[12px] font-extrabold">
                          <Bus size={13} aria-hidden /> With Transport
                        </div>
                        <div className={`text-[11px] mt-0.5 ${isWithTransport ? 'text-sand-100/85' : 'text-muted'}`}>
                          {card.variants.with_transport.offerInr != null
                            ? `${formatRs(card.variants.with_transport.offerInr)} campaign rate`
                            : 'Admin rate'}
                        </div>
                      </button>

                      <button
                        type="button"
                        aria-pressed={!isWithTransport}
                        onClick={() => setSelectedVariantByTrek((prev) => ({ ...prev, [card.id]: 'without_transport' }))}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer ${
                          !isWithTransport
                            ? 'border-mountain-700 bg-mountain-700 text-white shadow-sm'
                            : 'border-line bg-mist-50 text-charcoal hover:border-mountain-600'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[12px] font-extrabold">
                          <Compass size={13} aria-hidden /> Without Transport
                        </div>
                        <div className={`text-[11px] mt-0.5 ${!isWithTransport ? 'text-white/90' : 'text-muted'}`}>
                          {card.variants.without_transport.offerInr != null
                            ? `${formatRs(card.variants.without_transport.offerInr)} campaign rate`
                            : 'Price configured by Admin'}
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Active Variant Pricing Display */}
                  <div className="rounded-xl border border-line bg-mist-50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-mountain-700">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                          isWithTransport ? 'bg-forest-900 text-white' : 'bg-amber-100 text-amber-950 border border-amber-300'
                        }`}>
                          {activeVariant.badge}
                        </span>
                      </div>
                      {activeVariant.offerInr != null ? (
                        <div className="mt-1 flex items-baseline gap-2.5 flex-wrap">
                          <span className="text-[24px] font-extrabold text-forest-900 tabular-nums">
                            {formatRs(activeVariant.offerInr)}
                          </span>
                          {activeVariant.originalInr != null && activeVariant.originalInr > activeVariant.offerInr && (
                            <span className="text-[14px] text-muted line-through tabular-nums">
                              {formatRs(activeVariant.originalInr)}
                            </span>
                          )}
                          <span className="text-[12px] text-muted">/ person</span>
                        </div>
                      ) : (
                        <div className="mt-1 text-[14px] font-bold text-forest-900">
                          Rate confirmed after Admin pricing configuration
                        </div>
                      )}
                      <p className="text-[11.5px] text-muted mt-0.5">{activeVariant.detail}</p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white border border-line px-2.5 py-1 text-[11px] font-bold text-forest-900">
                      <Flame size={12} className="text-ember" aria-hidden /> {couponCode}
                    </span>
                  </div>

                  {/* Key Highlights */}
                  <ul className="space-y-1.5 text-[13px] text-charcoal flex-1">
                    {card.highlights.slice(0, 4).map((hl) => (
                      <li key={hl} className="flex items-start gap-2">
                        <CheckCircle2 size={14} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>


                  {/* Booking CTAs */}
                  <div className="pt-2 border-t border-line flex flex-wrap gap-2.5">
                    {card.bookingOpen && (!activeVariant.status || activeVariant.status === 'open') ? (
                      <button
                        type="button"
                        onClick={() => handleBookCard(card)}
                        className="btn btn-primary h-10 px-4 flex-1 text-[13px] font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <ArrowRight size={14} aria-hidden />
                        <span>Book {activeVariant.label}</span>
                      </button>
                    ) : (
                      <span className="h-10 px-4 flex-1 rounded-field bg-mist-50 border border-line text-[12.5px] font-bold text-muted grid place-items-center">
                        {activeVariant.status === 'sold_out' ? 'Sold Out' : activeVariant.status === 'no_departure' ? 'Dates To Be Announced' : 'Bookings Closed'}
                      </span>
                    )}
                    <Link
                      to={card.route}
                      className="btn btn-secondary h-10 px-4 text-[13px] inline-flex items-center gap-1.5"
                    >
                      <span>Itinerary</span>
                      <ArrowRight size={14} aria-hidden />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
