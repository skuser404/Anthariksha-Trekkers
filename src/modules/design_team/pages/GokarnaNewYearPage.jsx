import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Flame,
  Info,
  Loader2,
  MapPin,
  Music2,
  Palmtree,
  Phone,
  ShieldCheck,
  Tag,
  XCircle
} from 'lucide-react';
import { Container } from '../../../design/primitives.jsx';
import BrandLogo from '../header/BrandLogo.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import TrekReviews from '../../../components/reviews/TrekReviews.jsx';
import ItineraryApprovalAlert from '../../../components/ItineraryApprovalAlert.jsx';
import { GOKARNA_NY27_CAMPAIGN, isGokarnaNy27Expired } from '../../../data/seasonalCampaignCatalog.js';
import { findExperience, useCatalog } from '../../../lib/catalog.js';
import { formatMoney, formatPaise, inrToPaise, validateCouponServer } from '../../../lib/pricing.js';
import { useLiveCampaign, paiseToRupees } from '../../../lib/campaigns.js';
import { useTripExtras, describeTripExtra } from '../../../lib/tripExtras.js';
import { openBooking } from '../../../components/BookingModal.jsx';
import { usePageTitle } from '../../../app/usePageTitle.js';

const SECTION_LINKS = [
  { id: 'overview', label: 'Overview' },
  { id: 'highlights', label: 'Highlights' },
  { id: 'itinerary', label: 'Itinerary' },
  { id: 'inclusions', label: 'Inclusions' },
  { id: 'pricing', label: 'Price & Coupon' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'policies', label: 'Policies' }
];

export default function GokarnaNewYearPage() {
  usePageTitle('Gokarna Beachside New Year 2027 · Anthariksha Trekkers');
  const { experiences, loading } = useCatalog();
  const live = useLiveCampaign(GOKARNA_NY27_CAMPAIGN.id, GOKARNA_NY27_CAMPAIGN.id);
  const { extras } = useTripExtras(GOKARNA_NY27_CAMPAIGN.id);
  const experience = findExperience(experiences, GOKARNA_NY27_CAMPAIGN.id);
  const raw = experience?.raw || {};
  const pricing = experience?.pricing;

  const [travellers, setTravellers] = useState(2);
  const [couponInput, setCouponInput] = useState(() => {
    if (typeof window === 'undefined') return '';
    return (new URLSearchParams(window.location.search).get('redeemCoupon') || '').trim().toUpperCase();
  });
  const [couponResult, setCouponResult] = useState({ busy: false, valid: false, data: null, error: null });
  const [copied, setCopied] = useState(false);

  const regularPerPersonInr =
    paiseToRupees(live.trip?.list_price_paise) ??
    (pricing?.originalPaise != null ? Math.round(pricing.originalPaise / 100) : GOKARNA_NY27_CAMPAIGN.regularPriceInr);
  const regularTotalPaise = inrToPaise(regularPerPersonInr) * travellers;

  const liveCoupon = live.available ? live.campaign?.coupon || null : null;
  const activeCouponCode = live.available ? liveCoupon?.code || null : GOKARNA_NY27_CAMPAIGN.couponCode;
  const offerPricePreviewInr = live.available
    ? paiseToRupees(live.trip?.coupon_price_paise)
    : GOKARNA_NY27_CAMPAIGN.couponOfferPriceInr;
  const savingsPreviewInr = live.available
    ? paiseToRupees(live.trip?.coupon_savings_paise)
    : GOKARNA_NY27_CAMPAIGN.savingsInr;

  const contactPhone = live.campaign?.contact_phone || GOKARNA_NY27_CAMPAIGN.contactPhone;
  const liveDigits = String(contactPhone || '').replace(/[^\d+]/g, '');
  const contactTel = liveDigits
    ? `tel:${liveDigits.startsWith('+') ? liveDigits : liveDigits.length === 10 ? `+91${liveDigits}` : liveDigits}`
    : GOKARNA_NY27_CAMPAIGN.contactTel;
  const departureText = live.campaign?.departure_note || raw.fromBangalore || GOKARNA_NY27_CAMPAIGN.departureReference;

  const isExpired = isGokarnaNy27Expired(Date.now(), live.campaign?.ends_at);
  const isClosed = pricing?.availabilityStatus === 'closed';
  const isComingSoon = pricing?.availabilityStatus === 'coming_soon';
  const canBook = !isExpired && !isClosed && !isComingSoon && experience?.bookingAllowed !== false;

  const highlights = live.trip?.highlights?.length
    ? live.trip.highlights
    : raw.highlights?.length
      ? raw.highlights
      : [
    'Beach exploration',
    'Murudeshwara Shiva Temple',
    'Hanging Bridge',
    'Honnavara Boat Ride (Optional unless confirmed included)',
    'Beachside stay',
    'Bonfire experience',
    'DJ night',
    'Open-to-sky celebration',
    'Masquerade party',
    'Fire show',
    'Food and entertainment'
  ];

  const inclusions = raw.inclusions?.length ? raw.inclusions : ['Transport', 'Meals', 'Stay', 'Tour guide'];
  const exclusions = raw.exclusions?.length ? raw.exclusions : [
    'Honnavara Backwaters / Boat Ride (Optional unless admin configuration confirms it is included)',
    'Personal expenses or activities outside published package inclusions',
    'Site tickets not specified as included'
  ];
  const itinerary = raw.itinerary?.length ? raw.itinerary : [
    { day: 'Day 0', title: 'Departure from Bangalore', items: ['Night departure from Bangalore (30 December night reference)'] },
    { day: 'Day 1', title: 'Arrival, Beach Exploration & New Year Party Night', items: ['Arrival at Gokarna', 'Beachside campsite', 'Breakfast', 'Beach exploration', 'Sunset', 'Party night: Bonfire, DJ night, Open-to-sky celebration, Masquerade party & Fire show'] },
    { day: 'Day 2', title: 'Beach, Murudeshwara Temple & Return', items: ['Beach/coffee', 'Breakfast', 'Murudeshwara Temple', 'Optional Honnavara backwaters/boat ride & Hanging Bridge', 'Return journey'] }
  ];

  // Clear stale validated coupon if party size or regular price changes
  useEffect(() => {
    setCouponResult((prev) => (prev.valid ? { busy: false, valid: false, data: null, error: 'Party size changed — re-validate coupon against booking backend.' } : prev));
  }, [travellers, regularPerPersonInr]);

  const handleCopyCode = async () => {
    if (!activeCouponCode) return;
    try {
      await navigator.clipboard.writeText(activeCouponCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCouponInput(activeCouponCode);
    }
  };

  async function handleValidateCoupon(e) {
    e?.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponResult({ busy: false, valid: false, data: null, error: 'Enter a coupon code to validate.' });
      return;
    }
    setCouponResult({ busy: true, valid: false, data: null, error: null });
    const res = await validateCouponServer({
      trekId: GOKARNA_NY27_CAMPAIGN.id,
      partySize: travellers,
      couponCode: code,
      category: experience?.experienceCategory || 'seasonal_campaign'
    });
    if (!res.valid) {
      setCouponResult({
        busy: false,
        valid: false,
        data: null,
        error: res.message || res.error || 'Coupon code is unavailable or expired on backend.'
      });
      return;
    }
    setCouponResult({ busy: false, valid: true, data: res, error: null });
  }

  function handleOpenBooking() {
    if (!canBook) return;
    openBooking({
      id: experience?.id || GOKARNA_NY27_CAMPAIGN.id,
      slug: experience?.slug || GOKARNA_NY27_CAMPAIGN.id,
      name: experience?.title || GOKARNA_NY27_CAMPAIGN.title,
      region: experience?.location || 'Gokarna Coast · Karnataka',
      priceInr: regularPerPersonInr,
      displayedUnitPricePaise: inrToPaise(regularPerPersonInr),
      pricing: pricing || null,
      pricingTier: experience?.pricingTier || null,
      supportsTransportVariants: true,
      durationDays: experience?.durationDays || 2,
      departures: experience?.nextDeparture ? [{ date: experience.nextDeparture.start }] : [{ date: '2026-12-30' }],
      availabilityStatus: pricing?.availabilityStatus || 'available',
      bookingAllowed: canBook,
      experienceCategory: experience?.experienceCategory || 'seasonal_campaign',
      prefilledCoupon: couponResult.valid ? (couponResult.data?.coupon_code || couponInput.trim().toUpperCase()) : ''
    });
  }

  const verifiedDiscountPaise = couponResult.valid ? Number(couponResult.data?.discount_paise || 0) : 0;
  const effectiveTotalPaise = Math.max(0, regularTotalPaise - verifiedDiscountPaise);

  return (
    <div className="bg-mist-50 min-h-screen pt-header pb-24">
      {/* Campaign Hero */}
      <section className="relative overflow-hidden bg-[#081322] text-white">
        <div className="absolute inset-0">
          <DriveImage
            src={experience?.image || GOKARNA_NY27_CAMPAIGN.image}
            fallback={GOKARNA_NY27_CAMPAIGN.imageFallback}
            alt="Gokarna Beachside New Year 2027 sunset palms, bonfire, DJ stage and illuminated camps"
            className="h-full w-full object-cover opacity-55"
            sizes="100vw"
            loading="eager"
            fetchpriority="high"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#081322] via-[#081322]/65 to-[#081322]/35" aria-hidden="true" />
        </div>

        <Container className="relative z-10 py-14 sm:py-20 lg:py-24">
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <div className="rounded-full bg-forest-950/60 border border-white/20 px-3 py-1.5 backdrop-blur-md">
              <BrandLogo tone="light" size="sm" />
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3.5 py-1.5 text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-[#081322]">
              <Flame size={13} aria-hidden /> New Year 2027 Edition
            </span>
          </div>

          <h1 className="serif text-[36px] sm:text-[52px] lg:text-[62px] font-semibold leading-[1.03] tracking-[-0.025em] max-w-4xl">
            GOKARNA <em className="italic font-light text-amber-200">BEACHside</em> NEW YEAR 2027
          </h1>

          <p className="mt-4 max-w-2xl text-[15.5px] sm:text-[17px] leading-relaxed text-slate-200">
            Ring in 2027 along the Gokarna coastline — tropical sunset camp stay, bonfire night, DJ stage, open-to-sky masquerade party, fire show, food and entertainment, plus Murudeshwara Shiva Temple.
          </p>

          <div className="mt-7 flex flex-wrap gap-3 text-[13px] font-semibold">
            <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-white">
              <MapPin size={14} className="text-amber-300" aria-hidden /> Gokarna Coast · Karnataka
            </span>
            <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-white">
              <Clock size={14} className="text-amber-300" aria-hidden /> 2 Days / 1 Night
            </span>
            <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-white">
              <CalendarDays size={14} className="text-amber-300" aria-hidden /> {departureText}
            </span>
            <a
              href={contactTel}
              className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-amber-200 hover:bg-white/25 transition-colors"
            >
              <Phone size={14} aria-hidden /> Contact: {contactPhone}
            </a>
          </div>
        </Container>
      </section>

      {/* Sticky Section Nav */}
      <nav aria-label="Package sections" className="sticky top-header z-30 glass-header border-b border-line">
        <Container className="flex gap-2 overflow-x-auto py-3 scrollbar-none">
          {SECTION_LINKS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="shrink-0 rounded-full border border-line bg-white/80 px-3.5 py-1.5 text-[12.5px] font-bold text-forest-900 hover:bg-forest-900 hover:text-white transition-colors"
            >
              {s.label}
            </a>
          ))}
        </Container>
      </nav>

      <Container className="mt-6">
        <ItineraryApprovalAlert
          status={raw.itinerary_status}
          publicationStatus={raw.publicationStatus}
        />
      </Container>

      <Container className="mt-6 lg:mt-8 grid lg:grid-cols-12 gap-8 items-start">
        {/* Left Main Content */}
        <div className="lg:col-span-7 space-y-8">
          <section id="overview" className="glass-card rounded-card p-6 sm:p-8 scroll-mt-header-nav">
            <div className="text-eyebrow font-bold uppercase text-mountain-600">Overview</div>
            <h2 className="serif mt-1.5 text-[28px] font-medium text-forest-900">
              Coastal Celebration &amp; Heritage Circuit
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-charcoal">
              {raw.fullDescription || raw.shortDescription || experience?.tagline ||
                'Depart Bangalore on 30 December night for an open-to-sky New Year beachside celebration in Gokarna featuring bonfire, DJ night, masquerade party, fire show, beach exploration, and Murudeshwara Shiva Temple.'}
            </p>
            <div className="mt-5 grid sm:grid-cols-2 gap-3 text-[13.5px]">
              <div className="rounded-xl border border-line bg-white/75 p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Departure Reference</div>
                <div className="mt-1 font-bold text-forest-900">{departureText}</div>
              </div>
              <div className="rounded-xl border border-line bg-white/75 p-3.5">
                <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Trip Coordinator Desk</div>
                <a href={contactTel} className="mt-1 inline-flex items-center gap-1.5 font-bold text-mountain-700 hover:underline">
                  <Phone size={14} aria-hidden /> {contactPhone}
                </a>
              </div>
            </div>
          </section>

          <section id="highlights" className="glass-card rounded-card p-6 sm:p-8 scroll-mt-header-nav">
            <div className="text-eyebrow font-bold uppercase text-mountain-600">Package Highlights</div>
            <h2 className="serif mt-1.5 text-[28px] font-medium text-forest-900">What Awaits on the Coast</h2>
            <ul className="mt-4 grid sm:grid-cols-2 gap-2.5">
              {highlights.map((h) => (
                <li key={h} className="flex items-start gap-2.5 rounded-xl border border-line bg-white/75 px-3.5 py-2.5 text-[13.5px] font-medium text-charcoal">
                  <Palmtree size={15} className="mt-0.5 shrink-0 text-mountain-600" aria-hidden />
                  <span>{h}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-950">
              <Info size={15} className="mt-0.5 shrink-0 text-amber-700" aria-hidden />
              <span>
                <strong>Honnavara Backwaters / Boat Ride:</strong> Offered as an optional excursion unless admin package configuration explicitly confirms it as included for your batch.
              </span>
            </p>
          </section>

          <section id="itinerary" className="glass-card rounded-card p-6 sm:p-8 scroll-mt-header-nav">
            <div className="text-eyebrow font-bold uppercase text-mountain-600">2D / 1N Itinerary</div>
            <h2 className="serif mt-1.5 text-[28px] font-medium text-forest-900">Day-by-Day Coastal Flow</h2>
            <ItineraryApprovalAlert
              status={raw.itinerary_status}
              publicationStatus={raw.publicationStatus}
              className="mt-4 shadow-none"
              testId="gokarna-itinerary-approval-alert"
            />
            <ol className="mt-5 space-y-4">
              {itinerary.map((step, i) => (
                <li key={step.day || i} className="rounded-2xl border border-line bg-white/80 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-forest-900 px-3 py-1 text-[11.5px] font-bold text-white">
                      {step.day}
                    </span>
                    <h3 className="text-[16px] font-bold text-forest-900">{step.title}</h3>
                  </div>
                  <ul className="mt-3 space-y-1.5 pl-1">
                    {(step.items || []).map((line) => (
                      <li key={line} className="flex items-start gap-2 text-[14px] text-charcoal">
                        <CheckCircle2 size={14} className="mt-1 shrink-0 text-mountain-600" aria-hidden />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </section>

          <section id="inclusions" className="glass-card rounded-card p-6 sm:p-8 scroll-mt-header-nav">
            <div className="grid sm:grid-cols-2 gap-6">
              <div>
                <div className="text-eyebrow font-bold uppercase text-emerald-700">Inclusions</div>
                <h2 className="serif mt-1 text-[22px] font-medium text-forest-900">Included in Package</h2>
                <ul className="mt-3 space-y-2">
                  {inclusions.map((inc) => (
                    <li key={inc} className="flex items-center gap-2 text-[14px] font-medium text-charcoal">
                      <Check size={15} className="text-emerald-700 shrink-0" aria-hidden />
                      <span>{inc}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-eyebrow font-bold uppercase text-rose-700">Exclusions</div>
                <h2 className="serif mt-1 text-[22px] font-medium text-forest-900">Not Included</h2>
                <ul className="mt-3 space-y-2">
                  {exclusions.map((exc) => (
                    <li key={exc} className="flex items-start gap-2 text-[13.5px] text-muted-strong">
                      <XCircle size={15} className="mt-0.5 text-rose-600 shrink-0" aria-hidden />
                      <span>{exc}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {extras?.length > 0 && (
              <div className="mt-6 pt-5 border-t border-line">
                <div className="text-eyebrow font-bold uppercase text-mountain-600">Admin-Configured Trip Extras</div>
                <ul className="mt-3 grid sm:grid-cols-2 gap-2.5">
                  {extras.map((ex) => (
                    <li key={ex.id || ex.title} className="rounded-xl border border-line bg-white/75 px-3.5 py-2.5 text-[13px]">
                      <div className="font-bold text-forest-900">{ex.title}</div>
                      {ex.description && <p className="text-[12px] text-muted mt-0.5">{ex.description}</p>}
                      <div className="mt-1 text-[11.5px] font-semibold text-mountain-700">{describeTripExtra(ex)}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section id="policies" className="glass-card rounded-card p-6 sm:p-8 scroll-mt-header-nav space-y-4">
            <div className="text-eyebrow font-bold uppercase text-mountain-600">Conditions &amp; Policies</div>
            <h2 className="serif text-[26px] font-medium text-forest-900">Booking Conditions &amp; Cancellation</h2>
            <ul className="space-y-2 text-[14px] text-charcoal">
              {GOKARNA_NY27_CAMPAIGN.bookingConditions.map((cond) => (
                <li key={cond} className="flex items-start gap-2">
                  <ShieldCheck size={15} className="mt-0.5 shrink-0 text-mountain-700" aria-hidden />
                  <span>{cond}</span>
                </li>
              ))}
            </ul>
            <p className="text-[13.5px] text-muted">{GOKARNA_NY27_CAMPAIGN.cancellationSummary}</p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link to="/cancellation-refund-policy" className="text-[13px] font-bold text-mountain-700 hover:underline">
                Read Cancellation &amp; Refund Policy →
              </Link>
              <Link to="/booking-policy" className="text-[13px] font-bold text-mountain-700 hover:underline">
                Read Booking Policy →
              </Link>
            </div>
          </section>

          <section id="reviews" className="glass-card rounded-card p-6 sm:p-8 scroll-mt-header-nav">
            <TrekReviews trekId={GOKARNA_NY27_CAMPAIGN.id} trekName={GOKARNA_NY27_CAMPAIGN.title} />
          </section>
        </div>

        {/* Right Sticky Pricing & Coupon Card */}
        <aside id="pricing" className="lg:col-span-5 lg:sticky lg:top-[calc(var(--ann-h,0px)+var(--anth-header-h,calc(4.5rem+var(--anth-header-extra,0px)))+64px)] scroll-mt-header-nav min-w-0">
          <div className="rounded-panel bg-[#0A1728] text-white border border-amber-300/40 p-5 sm:p-6 shadow-panel flex flex-col gap-4 lg:max-h-[calc(100svh-var(--ann-h,0px)-var(--anth-header-h,calc(4.5rem+var(--anth-header-extra,0px)))-76px)] lg:overflow-hidden">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#0A1728]">
                <Flame size={12} aria-hidden /> Campaign Tariff
              </span>
              <span className="text-[12px] font-bold text-amber-200">
                {loading ? 'Syncing…' : isClosed ? 'Closed' : isComingSoon ? 'Coming Soon' : 'Open for Enquiry'}
              </span>
            </div>

            <div data-lenis-prevent className="space-y-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto modal-scroll pr-1">
            <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 space-y-2">
              <div className="text-[11.5px] uppercase tracking-[0.14em] text-slate-300 font-bold">
                Regular Package Tariff (Before Coupon)
              </div>
              <div className="flex items-baseline gap-2">
                <span className={`text-[32px] font-extrabold tabular-nums ${couponResult.valid ? 'line-through text-slate-400 text-[22px]' : 'text-white'}`}>
                  {formatMoney(regularPerPersonInr, 'INR')}
                </span>
                <span className="text-[13.5px] text-slate-300">/ person</span>
              </div>

              {couponResult.valid ? (
                <div className="pt-2 border-t border-white/15">
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-emerald-300">
                    Coupon Unlocked Offer Price
                  </div>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span className="text-[32px] font-extrabold text-amber-300 tabular-nums">
                      {formatPaise(Math.round(effectiveTotalPaise / travellers))}
                    </span>
                    <span className="text-[13px] text-slate-200">/ person</span>
                  </div>
                  <div className="text-[12.5px] font-semibold text-emerald-300 mt-1">
                    Total savings for {travellers} {travellers === 1 ? 'person' : 'people'}: {formatPaise(verifiedDiscountPaise)} (Total: {formatPaise(effectiveTotalPaise)})
                  </div>
                </div>
              ) : activeCouponCode ? (
                <div className="pt-2 border-t border-white/15 text-[12.5px] text-amber-200">
                  Use coupon <strong className="font-mono text-white">{activeCouponCode}</strong> below to validate
                  {offerPricePreviewInr != null && savingsPreviewInr != null
                    ? ` and unlock ${formatMoney(offerPricePreviewInr, 'INR')}/person (${formatMoney(savingsPreviewInr, 'INR')} savings per person).`
                    : ' live campaign savings.'}
                </div>
              ) : (
                <div className="pt-2 border-t border-white/15 text-[12.5px] text-slate-300">
                  No promotional coupon is active for this batch right now.
                </div>
              )}
            </div>

            {/* Coupon Banner Box */}
            <div className="rounded-2xl border border-dashed border-amber-300/60 bg-amber-400/10 p-4 space-y-3">
              {activeCouponCode && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold uppercase tracking-[0.12em] text-amber-200 flex items-center gap-1.5">
                    <Tag size={13} aria-hidden /> Official Promo Code
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11.5px] font-extrabold text-[#0A1728] hover:bg-amber-300 transition-colors"
                  >
                    {copied ? <Check size={12} aria-hidden /> : <Copy size={12} aria-hidden />}
                    <span>{copied ? 'Copied!' : activeCouponCode}</span>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between text-[13px] text-slate-200">
                <label htmlFor="ny-travellers" className="font-semibold">Number of Travellers</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTravellers((n) => Math.max(1, n - 1))}
                    className="h-8 w-8 rounded-full border border-white/25 bg-white/10 font-bold hover:bg-white/20"
                    aria-label="Decrease travellers"
                  >
                    −
                  </button>
                  <span id="ny-travellers" className="w-6 text-center font-bold tabular-nums">{travellers}</span>
                  <button
                    type="button"
                    onClick={() => setTravellers((n) => Math.min(30, n + 1))}
                    className="h-8 w-8 rounded-full border border-white/25 bg-white/10 font-bold hover:bg-white/20"
                    aria-label="Increase travellers"
                  >
                    +
                  </button>
                </div>
              </div>

              <form onSubmit={handleValidateCoupon} className="flex gap-2">
                <input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder={activeCouponCode ? `Enter ${activeCouponCode}` : 'Enter promo code'}
                  aria-label="Coupon code"
                  className="flex-1 min-w-0 h-10 rounded-xl border border-white/25 bg-white/10 px-3 text-[13px] font-mono uppercase text-white placeholder:text-slate-400 outline-none focus:border-amber-300"
                />
                <button
                  type="submit"
                  disabled={couponResult.busy}
                  className="h-10 rounded-xl bg-white px-4 text-[12.5px] font-extrabold text-[#0A1728] hover:bg-amber-100 disabled:opacity-60"
                >
                  {couponResult.busy ? <Loader2 size={14} className="animate-spin" /> : 'Apply'}
                </button>
              </form>

              {couponResult.valid && (
                <p role="status" className="text-[12px] font-semibold text-emerald-300">
                  ✓ Coupon {couponResult.data?.coupon_code || GOKARNA_NY27_CAMPAIGN.couponCode} verified via backend (−{formatPaise(verifiedDiscountPaise)}).
                </p>
              )}
              {couponResult.error && (
                <p role="alert" className="text-[12px] font-semibold text-amber-200">
                  {couponResult.error}
                </p>
              )}
            </div>
            </div>

            <div className="shrink-0 space-y-2.5 pt-3 border-t border-white/15">
              {canBook ? (
                <button
                  type="button"
                  onClick={handleOpenBooking}
                  className="btn w-full h-12 bg-amber-400 text-[#0A1728] hover:bg-amber-300 text-[15px] font-extrabold shadow-lift"
                >
                  Enquire &amp; Book Package ({formatPaise(effectiveTotalPaise)})
                </button>
              ) : (
                <div className="rounded-xl border border-white/20 bg-white/10 p-3.5 text-center text-[13px] font-bold text-amber-200 space-y-2">
                  <div>
                    {isExpired
                      ? 'Campaign Ended — 30 Dec 2026 Departure Passed'
                      : isClosed
                        ? 'This package is Currently Unavailable / Closed'
                        : 'Package Coming Soon — Bookings Opening Shortly'}
                  </div>
                  {isExpired && (
                    <Link to="/experiences/gokarna" className="inline-flex items-center justify-center rounded-full bg-amber-400 px-4 py-1.5 text-[12px] font-extrabold text-[#0A1728] hover:bg-amber-300">
                      Explore Regular Gokarna Trip
                    </Link>
                  )}
                </div>
              )}

              <a
                href={contactTel}
                className="btn btn-outline-on-dark w-full h-11 text-[13.5px]"
              >
                <Phone size={15} aria-hidden /> Call Coordinator · {contactPhone}
              </a>
            </div>
          </div>
        </aside>
      </Container>
    </div>
  );
}
