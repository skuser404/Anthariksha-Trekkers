import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Calendar, CalendarDays, Check, CheckCircle2, Clock, Info,
  Loader2, MapPin, MessageCircle, Mountain, Navigation, Phone, SearchX,
  ShieldCheck, Sun, Tag, TrendingUp, X, Expand, AlertCircle
} from 'lucide-react';
import DriveImage from '../../../components/DriveImage.jsx';
import ImageLightbox from '../../../components/ImageLightbox.jsx';
import { openBooking } from '../../../components/BookingModal.jsx';
import TrekGuidelines from '../../../components/TrekGuidelines.jsx';
import NearbyExplore from '../../../components/NearbyExplore.jsx';
import TrekReviews from '../../../components/reviews/TrekReviews.jsx';
import GroupPicturesGallery from '../../../components/GroupPicturesGallery.jsx';
import ItineraryApprovalAlert from '../../../components/ItineraryApprovalAlert.jsx';
import { Container, EmptyState, ButtonLink } from '../../../design/primitives.jsx';
import { useCatalog, findExperience } from '../../../lib/catalog.js';
import { computeDisplayPricing, formatPaise, validateCouponServer } from '../../../lib/pricing.js';
import { isLockedComingSoonTrek } from '../../../lib/pricingRules.js';
import { resolveTrekTransportOptions, calculateTransportVariantQuote, isCampaignVariantTrek, isTransportOptionBookable } from '../../../lib/transportOptions.js';
import { useTripExtras, describeTripExtra } from '../../../lib/tripExtras.js';
import { useContactChannels } from '../../../lib/cms.js';
import { ITINERARY_STATUS_META, isItineraryApproved, normalizeItineraryStatus } from '../../../lib/announcements.js';
import { usePageTitle } from '../../../app/usePageTitle.js';
import { useTrekPageSeo } from '../../../app/useTrekPageSeo.js';
import { trekMeta } from '../../../config/seoMeta.js';
import { toDriveImageURL } from '../../../lib/drive.js';
import { optimizedSrc } from '../../../lib/media.js';
import { DifficultyBadge } from '../cards/ExperienceCard.jsx';

const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  return Number.isFinite(d.getTime())
    ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : String(iso);
};

function normalizeGalleryItems(trek, coverImage) {
  const seen = new Set();
  const raw = [coverImage, ...(Array.isArray(trek?.gallery) ? trek.gallery : [])];
  const out = [];
  for (const entry of raw) {
    const srcRaw = typeof entry === 'string' ? entry : entry?.image_url || entry?.src || '';
    const trimmed = String(srcRaw || '').trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    const resolved = /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/') ? trimmed : (toDriveImageURL(trimmed) || optimizedSrc(trimmed) || trimmed);
    out.push({
      raw: trimmed,
      src: resolved,
      alt: `${trek?.name || 'Trek'} — Photo ${out.length + 1}`,
      caption: `${trek?.name || 'Trek'} · ${out.length + 1}`,
    });
  }
  return out;
}

function StatItem({ icon: Icon, label, value }) {
  if (value == null || String(value).trim() === '') return null;
  return (
    <div className="rounded-xl border border-line bg-white px-4 py-3.5 shadow-soft">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-muted">
        <Icon size={13} className="text-mountain-600 shrink-0" aria-hidden />
        <span>{label}</span>
      </div>
      <div className="mt-1.5 serif text-[17px] lg:text-[18px] font-medium text-forest-900 leading-snug">{value}</div>
    </div>
  );
}

/**
 * Dedicated full-page trek itinerary experience (`/experiences/:slug`).
 * Always renders directly as a standalone shareable page (never a popup or modal).
 * Uses strictly verified catalogue / database data; never invents prices, timings, or permits.
 */
export default function TrekItineraryPage() {
  const { slug } = useParams();
  const { experiences, loading, isLive } = useCatalog();
  const detail = slug ? findExperience(experiences, slug) : null;
  const trek = detail?.raw || null;
  const { extras } = useTripExtras(trek?.id);
  const { phoneHref, whatsappHref } = useContactChannels();

  const [lightboxIdx, setLightboxIdx] = useState(null);
  const [openFaqIdx, setOpenFaqIdx] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState('with_transport');
  const [couponInput, setCouponInput] = useState('');
  const [couponState, setCouponState] = useState({ busy: false, applied: null, message: null, error: null });

  // Reset per-trek UI state when navigating between trek itinerary URLs
  useEffect(() => {
    setLightboxIdx(null);
    setOpenFaqIdx(0);
    setSelectedVariant('with_transport');
    setCouponInput('');
    setCouponState({ busy: false, applied: null, message: null, error: null });
  }, [slug]);

  const meta = detail ? trekMeta({ ...detail.raw, region: detail.location }) : null;
  usePageTitle(
    meta ? meta.title : loading ? 'Loading itinerary…' : 'Trek not found',
    meta ? { description: meta.description, image: detail.image } : null
  );

  // Unified Sprint A A5 + offline-safe unknown-trek SEO verdict (single writer via SeoManager/syncRouteSeo).
  // Non-static, non-prerendered slugs stay `noindex, follow` even when `!isLive` (see resolveRouteSeo in src/lib/seo.js).
  useTrekPageSeo(slug, Boolean(detail), isLive);

  const pricing = useMemo(() => {
    if (!detail) return null;
    return detail.pricing || computeDisplayPricing({
      priceInr: detail.price,
      offerPriceInr: detail.offerPrice,
      pricingTier: detail.pricingTier,
      trekRow: trek,
    });
  }, [detail, trek]);

  const galleryItems = useMemo(
    () => (trek ? normalizeGalleryItems(trek, detail?.image) : []),
    [trek, detail?.image]
  );

  // Shared transport options & quote hooks (declared unconditionally above early returns — React Rules of Hooks).
  // Never invents a rupee: unconfigured Without-Transport fare remains null ("Confirmed on enquiry").
  const transportOptions = useMemo(
    () => (trek ? resolveTrekTransportOptions({ ...trek, priceInr: detail?.price, offerPriceInr: detail?.offerPrice, pricingTier: detail?.pricingTier }, pricing) : null),
    [trek, detail?.price, detail?.offerPrice, detail?.pricingTier, pricing]
  );
  const activeOption = transportOptions?.[selectedVariant] || transportOptions?.with_transport || null;
  const variantQuote = useMemo(
    () => calculateTransportVariantQuote({
      option: activeOption,
      travellerCount: 1,
      additionalPaise: Number(pricing?.additionalChargesPaise || 0),
      taxRateBps: Number(pricing?.taxRateBps || 0),
      couponResult: couponState.applied
    }),
    [activeOption, pricing?.additionalChargesPaise, pricing?.taxRateBps, couponState.applied]
  );

  const fmtP = (paise) => {
    if (paise == null || Number.isNaN(Number(paise))) return '';
    if (!pricing?.currency || pricing.currency === 'INR') return formatPaise(paise);
    return `${pricing.currency} ${Math.round(Number(paise) / 100).toLocaleString('en-IN')}`;
  };

  if (loading && !detail) {
    return (
      <div className="min-h-[75vh] bg-mist-50 pt-header pb-20" role="status">
        <div className="pt-12 flex items-start justify-center text-muted">
          <span className="inline-flex items-center gap-2 text-small">
            <Loader2 size={18} className="animate-spin text-mountain-600" aria-hidden /> Loading full trek itinerary…
          </span>
        </div>
      </div>
    );
  }

  if (!detail || !trek) {
    return (
      <section className="min-h-[70vh] bg-mist-50 pt-header pb-20 px-4">
        <Container className="max-w-2xl pt-10">
          <EmptyState
            icon={SearchX}
            title="This trek itinerary isn't available"
            actions={<ButtonLink to="/experiences" variant="dark"><ArrowLeft size={15} aria-hidden /> Browse all treks</ButtonLink>}
          >
            The link may be outdated or this trip may currently be unpublished.
          </EmptyState>
        </Container>
      </section>
    );
  }

  const lockedComingSoon = isLockedComingSoonTrek(trek.id) || isLockedComingSoonTrek(trek.slug);
  const bookingOpen = !lockedComingSoon && Boolean(pricing?.bookingAllowed !== false && trek.isOpen !== false);
  const isClosed = !lockedComingSoon && pricing?.availabilityStatus === 'closed';
  const isComingSoon = lockedComingSoon || pricing?.availabilityStatus === 'coming_soon';
  const inclusions = Array.isArray(trek.inclusions) ? trek.inclusions.filter(Boolean) : (Array.isArray(trek.included) ? trek.included.filter(Boolean) : []);
  const exclusions = Array.isArray(trek.exclusions) ? trek.exclusions.filter(Boolean) : [];
  const itinerary = Array.isArray(trek.itinerary) ? trek.itinerary : [];
  const highlights = Array.isArray(trek.highlights) ? trek.highlights.filter(Boolean) : [];
  const pickupPoints = Array.isArray(trek.pickupPoints) ? trek.pickupPoints.filter(Boolean) : [];
  const thingsToCarry = Array.isArray(trek.thingsToCarry) ? trek.thingsToCarry.filter(Boolean) : [];
  const requirements = Array.isArray(trek.importantInfo)
    ? trek.importantInfo.filter(Boolean)
    : Array.isArray(trek.knowBeforeYouGo)
      ? trek.knowBeforeYouGo.filter(Boolean)
      : [];
  const faqs = Array.isArray(trek.faqs) ? trek.faqs.filter((f) => f && f.q) : [];
  const storyList = Array.isArray(trek.story)
    ? trek.story.filter(Boolean)
    : typeof trek.story === 'string' && trek.story.trim()
      ? [trek.story.trim()]
      : [];

  // Server-authoritative preview math (when coupon RPC validates)
  const additionalPaise = variantQuote.additionalPaise;
  const taxRateBps = Number(pricing?.taxRateBps || 0);
  const serverSubtotalPaise = variantQuote.subtotalPaise;
  const discountPaise = variantQuote.discountPaise;
  const taxPaise = variantQuote.taxPaise;
  const finalPayablePaise = variantQuote.finalPaise;

  async function handleApplyCoupon(ev) {
    if (ev?.preventDefault) ev.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponState({ busy: false, applied: null, message: null, error: 'Enter a coupon code.' });
      return;
    }
    setCouponState({ busy: true, applied: null, message: null, error: null });
    const res = await validateCouponServer({
      couponCode: code,
      trekId: trek.id,
      partySize: 1,
      category: trek.experienceCategory || detail.experienceCategory || 'trekking',
      variant: selectedVariant,
      departureDate: detail.nextDeparture?.start || null,
    });
    if (!res.valid) {
      setCouponState({
        busy: false,
        applied: null,
        message: null,
        error: res.message || res.error || 'Coupon code is not valid or has expired.',
      });
      return;
    }
    if (res.reason === 'coupon_not_needed') {
      setCouponState({
        busy: false,
        applied: null,
        message: res.message || 'The campaign price already applies; no coupon is needed.',
        error: null,
      });
      return;
    }
    setCouponState({
      busy: false,
      applied: res,
      message: `${res.coupon_code || code} verified (${fmtP(res.discount_paise)} off indicative price for 1 person). Final validation runs on booking.`,
      error: null,
    });
  }

  function handleOpenBooking() {
    if (lockedComingSoon || !bookingOpen) return;
    if (!isTransportOptionBookable(activeOption)) return;
    const isCampaign = isCampaignVariantTrek(trek);
    openBooking({
      id: trek.id,
      slug: detail.slug || trek.id,
      name: detail.title,
      region: detail.location,
      // Always pass the verified unit price for the SELECTED option only (never leak With-Transport onto Without-Transport).
      priceInr: activeOption?.priceConfigured ? Math.round(activeOption.pricePaise / 100) : null,
      displayedUnitPricePaise: activeOption?.priceConfigured ? Math.round(activeOption.pricePaise) : null,
      originalPriceInr: selectedVariant === 'without_transport'
        ? (activeOption?.originalPaise != null ? Math.round(activeOption.originalPaise / 100) : null)
        : detail.price,
      pricing,
      pricingTier: detail.pricingTier || null,
      isCampaignVariant: isCampaign,
      supportsTransportVariants: true,
      packageVariant: selectedVariant,
      packageOptionBookable: isTransportOptionBookable(activeOption),
      variantPricing: transportOptions ? {
        isCampaignPackage: isCampaign,
        with_transport: {
          originalInr: transportOptions.with_transport.originalPaise != null ? Math.round(transportOptions.with_transport.originalPaise / 100) : null,
          offerInr: transportOptions.with_transport.pricePaise != null ? Math.round(transportOptions.with_transport.pricePaise / 100) : null,
          available: transportOptions.with_transport.available,
        },
        without_transport: {
          originalInr: transportOptions.without_transport.originalPaise != null ? Math.round(transportOptions.without_transport.originalPaise / 100) : null,
          offerInr: transportOptions.without_transport.pricePaise != null ? Math.round(transportOptions.without_transport.pricePaise / 100) : null,
          available: transportOptions.without_transport.available,
        },
      } : null,
      transportDetails: transportOptions?.with_transport?.details || null,
      selfArrivalReportingPoint: transportOptions?.without_transport?.details || null,
      durationDays: detail.durationDays,
      departures: detail.nextDeparture ? [{ date: detail.nextDeparture.start }] : [],
      prefilledCoupon: couponState.applied?.coupon_code || trek.campaignCode || '',
      availabilityStatus: pricing?.availabilityStatus,
      bookingAllowed: true,
    });
  }

  const jumpLinks = [
    ['itinerary-overview', 'Overview'],
    galleryItems.length > 0 && ['itinerary-gallery', 'Gallery'],
    ['itinerary-plan', 'Itinerary'],
    ['itinerary-pricing', 'Pricing'],
    (inclusions.length > 0 || exclusions.length > 0) && ['itinerary-inclusions', 'Inclusions'],
    pickupPoints.length > 0 && ['itinerary-pickup', 'Pickup'],
    thingsToCarry.length > 0 && ['itinerary-carry', 'Carry'],
    faqs.length > 0 && ['itinerary-faqs', 'FAQs'],
    ['itinerary-reviews', 'Reviews'],
  ].filter(Boolean);

  return (
    <article className="bg-mist-50 min-h-screen pb-20" data-testid="trek-itinerary-page">
      {/* Hero Banner */}
      <header className="relative bg-forest-950 text-white pt-header overflow-hidden">
        {detail.image && (
          <DriveImage
            src={detail.image}
            alt={detail.title}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
            sizes="(max-width: 640px) 260px, 100vw"
            loading="eager"
            fetchpriority="high"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950 via-forest-950/60 to-forest-950/45" aria-hidden />
        <Container className="relative z-10 pt-7 pb-10 sm:pt-10 sm:pb-14">
          <nav aria-label="Breadcrumb" className="mb-5 flex flex-wrap items-center gap-2 text-[12.5px] text-white/80">
            <Link to="/" className="hover:text-white hover:underline">Home</Link>
            <span aria-hidden>/</span>
            <Link to="/experiences" className="hover:text-white hover:underline">Experiences</Link>
            <span aria-hidden>/</span>
            <span className="text-white font-semibold" aria-current="page">{detail.title}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2 mb-3">
            {detail.difficulty && <DifficultyBadge level={detail.difficulty} label={detail.difficultyLabel} />}
            {isClosed && (
              <span className="rounded-full bg-charcoal/85 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.07em] text-white">Bookings Closed</span>
            )}
            {isComingSoon && (
              <span className="rounded-full bg-amber-900/90 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.07em] text-amber-50">Coming Soon</span>
            )}
            {detail.location && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 backdrop-blur-sm px-3 py-1 text-[12px] font-semibold text-white">
                <MapPin size={12} aria-hidden /> {detail.location}
              </span>
            )}
          </div>

          <h1 className="serif text-[32px] sm:text-[44px] lg:text-[52px] font-medium leading-[1.08] tracking-[-0.02em] max-w-4xl">
            {detail.title}
          </h1>
          {detail.tagline && (
            <p className="mt-3 text-[15.5px] sm:text-[17px] text-white/85 max-w-2xl leading-relaxed">
              {detail.tagline}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {!bookingOpen ? (
              <button type="button" disabled className="btn btn-outline-on-dark btn-lg opacity-70 cursor-not-allowed">
                {isClosed ? 'Bookings Closed' : 'Opening Soon'}
              </button>
            ) : !isTransportOptionBookable(activeOption) ? (
              <>
                <button type="button" disabled className="btn btn-outline-on-dark btn-lg opacity-70 cursor-not-allowed">
                  On enquiry — Price not configured
                </button>
                {whatsappHref ? (
                  <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-lg">
                    <MessageCircle size={16} aria-hidden /> Enquire on WhatsApp
                  </a>
                ) : (
                  <Link to="/contact#plan" className="btn btn-primary btn-lg">
                    Request Quote <ArrowRight size={16} aria-hidden />
                  </Link>
                )}
              </>
            ) : (
              <button type="button" onClick={handleOpenBooking} className="btn btn-primary btn-lg">
                Book Now <ArrowRight size={16} aria-hidden />
              </button>
            )}
            <a href="#itinerary-plan" className="btn btn-outline-on-dark btn-lg">
              Day-Wise Itinerary
            </a>
            <Link to="/experiences" className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-white/85 hover:text-white px-2">
              <ArrowLeft size={14} aria-hidden /> All Treks
            </Link>
          </div>
        </Container>
      </header>

      {/* Sticky Section Jump Nav */}
      <nav aria-label="Itinerary sections" className="sticky top-header z-20 border-b border-line bg-white/95 backdrop-blur-md">
        <Container>
          <ul className="flex gap-1.5 py-2.5 overflow-x-auto scrollbar-none">
            {jumpLinks.map(([id, label]) => (
              <li key={id} className="shrink-0">
                <a
                  href={`#${id}`}
                  className="inline-flex items-center h-8 px-3.5 rounded-full text-[12.5px] font-semibold text-charcoal hover:bg-surface-green hover:text-forest-900 transition-colors"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </Container>
      </nav>

      {/* Owner-Locked Coming Soon Notice (Skandagiri) */}
      {lockedComingSoon && (
        <Container className="pt-6">
          <div
            role="note"
            data-testid="skandagiri-coming-soon-notice"
            className="rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:p-5 text-amber-950 space-y-1.5"
          >
            <div className="text-[12px] font-bold uppercase tracking-[0.12em] text-amber-900">
              Coming Soon — Bookings Currently Unavailable
            </div>
            <p className="text-[13.5px] leading-relaxed">
              This trek is currently marked <strong>Coming Soon</strong> and cannot be booked online. No confirmed reopening date has been announced; bookings will remain closed until official confirmation.
            </p>
            <p className="text-[12.5px] leading-relaxed text-amber-900/90">
              Official notice check: the Karnataka Forest Department Aranya Vihaara portal (<code>aranyavihaara.karnataka.gov.in</code>) lists administrative notices and temporary closures (including the reported 19 Dec 2026 notice for 01-01-2027). Always verify current status directly on the official portal before travelling.
            </p>
          </div>
        </Container>
      )}

      {/* Provisional Itinerary Approval Notice (hidden automatically once admin approves) */}
      {!isItineraryApproved(trek.itinerary_status, trek.publicationStatus) && (
        <Container className="pt-6">
          <ItineraryApprovalAlert
            status={trek.itinerary_status}
            publicationStatus={trek.publicationStatus}
          />
        </Container>
      )}

      {/* Key Facts Strip */}
      <Container className="pt-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <StatItem icon={Clock} label="Duration" value={trek.duration || detail.durationLabel} />
          <StatItem icon={TrendingUp} label="Difficulty" value={trek.difficulty || detail.difficultyLabel} />
          <StatItem icon={Mountain} label="Altitude" value={trek.altitude} />
          <StatItem icon={Navigation} label="Distance" value={trek.distance || detail.distance} />
          <StatItem icon={Sun} label="Best Season" value={trek.bestSeason} />
          <StatItem icon={MapPin} label="From Bangalore" value={trek.fromBangalore} />
        </div>
      </Container>

      {/* Main Two-Column Content + Sticky Pricing Sidebar */}
      <Container className="pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left 8 Columns: Full Content */}
          <div className="lg:col-span-8 space-y-10">
            {/* Overview & Highlights */}
            <section id="itinerary-overview" className="scroll-mt-header-nav surface-card p-6 sm:p-8 space-y-6">
              <div>
                <span className="eyebrow text-mountain-600">Overview</span>
                <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1">About {detail.title}</h2>
              </div>

              {storyList.length > 0 ? (
                <div className="space-y-4">
                  {storyList.map((para, i) => (
                    <p key={i} className={i === 0 ? 'text-[16px] text-charcoal leading-relaxed font-medium' : 'text-[15px] text-muted leading-relaxed'}>
                      {para}
                    </p>
                  ))}
                </div>
              ) : (
                <p className="text-[15px] text-muted leading-relaxed">
                  {detail.tagline || 'Detailed route overview is shared by our trek coordinators upon enquiry.'}
                </p>
              )}

              {Array.isArray(trek.campaignCelebrationNotes) && trek.campaignCelebrationNotes.length > 0 && (
                <div className="rounded-xl border border-amber-300/70 bg-amber-50 p-4 text-[13.5px] text-amber-950 space-y-1">
                  <div className="font-bold uppercase tracking-wider text-[11px]">Seasonal Campaign Note</div>
                  {trek.campaignCelebrationNotes.map((n) => <p key={n}>{n}</p>)}
                </div>
              )}

              {Array.isArray(trek.reviewPendingItems) && trek.reviewPendingItems.length > 0 && (
                <div className="rounded-xl border border-sky-300/70 bg-sky-50 p-4 text-[13.5px] text-sky-950">
                  <div className="font-bold uppercase tracking-wider text-[11px] mb-1">Details Being Confirmed</div>
                  <p>Some departure details for this trip are still being verified by our team. Only confirmed information is shown here.</p>
                </div>
              )}

              {highlights.length > 0 && (
                <div className="pt-4 border-t border-line">
                  <h3 className="text-[13px] font-bold uppercase tracking-[0.14em] text-forest-900 mb-4">Trail Highlights</h3>
                  <ul className="grid sm:grid-cols-2 gap-3">
                    {highlights.map((h, i) => (
                      <li key={`${h}-${i}`} className="flex gap-2.5 text-[14.5px] text-charcoal">
                        <span className="mt-0.5 h-5 w-5 rounded-full bg-surface-green text-mountain-600 grid place-items-center shrink-0">
                          <Check size={12} strokeWidth={2.5} aria-hidden />
                        </span>
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* Photo Gallery with Fullscreen Lightbox */}
            {galleryItems.length > 0 && (
              <section id="itinerary-gallery" className="scroll-mt-header-nav surface-card p-6 sm:p-8">
                <div className="flex items-end justify-between gap-3 mb-5">
                  <div>
                    <span className="eyebrow text-mountain-600">Photo Gallery</span>
                    <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1">From the Trail</h2>
                  </div>
                  <span className="text-[12.5px] text-muted">{galleryItems.length} photo{galleryItems.length === 1 ? '' : 's'}</span>
                </div>
                <div className={`grid gap-3 ${galleryItems.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'}`}>
                  {galleryItems.map((img, i) => (
                    <button
                      key={`${img.raw}-${i}`}
                      type="button"
                      onClick={() => setLightboxIdx(i)}
                      className={`group relative overflow-hidden rounded-xl bg-mist-100 text-left outline-none focus-visible:ring-4 focus-visible:ring-sky-500/40 ${i === 0 && galleryItems.length > 2 ? 'col-span-2 aspect-[16/10]' : 'aspect-[4/3]'}`}
                      aria-label={`View photo ${i + 1} of ${galleryItems.length} fullscreen`}
                    >
                      <DriveImage
                        src={img.raw}
                        alt={img.alt}
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        sizes="(max-width: 640px) 50vw, 33vw"
                      />
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-forest-950/75 px-2.5 py-1 text-[11px] font-semibold text-white opacity-90 group-hover:opacity-100">
                        <Expand size={11} aria-hidden /> View
                      </span>
                    </button>
                  ))}
                </div>
                {galleryItems.length === 1 && (
                  <p className="mt-3 text-[12.5px] text-muted">Additional verified trail photographs will appear here as soon as our team publishes them.</p>
                )}
              </section>
            )}

            {/* Complete Day-Wise Itinerary */}
            <section id="itinerary-plan" className="scroll-mt-header-nav surface-card p-6 sm:p-8">
              {(() => {
                const statusKey = normalizeItineraryStatus(trek.itinerary_status);
                const approved = isItineraryApproved(trek.itinerary_status, trek.publicationStatus);
                const statusMeta = ITINERARY_STATUS_META[statusKey];
                const badgeCls =
                  approved
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : statusKey === 'under_review'
                      ? 'border-sky-300 bg-sky-50 text-sky-900'
                      : statusKey === 'updated'
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-900'
                        : 'border-amber-300 bg-amber-50 text-amber-950';
                return (
                  <div className="mb-6 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="eyebrow text-mountain-600 flex items-center gap-1.5"><Calendar size={12} aria-hidden /> Day-Wise Schedule</span>
                        <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1">Complete Itinerary</h2>
                      </div>
                      <span
                        data-testid="trek-itinerary-status-badge"
                        className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] ${badgeCls}`}
                      >
                        Status: {approved ? 'Confirmed' : statusMeta.label}
                      </span>
                    </div>
                    {approved ? (
                      <p
                        data-testid="trek-itinerary-advisory"
                        role="note"
                        className={`rounded-xl border px-3.5 py-2.5 text-[12.5px] leading-relaxed flex items-start gap-2 ${badgeCls}`}
                      >
                        <CheckCircle2 size={15} className="shrink-0 mt-0.5" aria-hidden />
                        <span>{statusMeta.note}</span>
                      </p>
                    ) : (
                      <ItineraryApprovalAlert
                        status={trek.itinerary_status}
                        publicationStatus={trek.publicationStatus}
                        testId="trek-itinerary-advisory"
                        className="shadow-none"
                      />
                    )}
                  </div>
                );
              })()}

              {itinerary.length > 0 ? (
                <ol className="relative space-y-7">
                  <span className="absolute left-[9px] top-3 bottom-3 w-px bg-line" aria-hidden />
                  {itinerary.map((d, i) => (
                    <li key={d?.day || `day-${i}`} className="relative pl-9">
                      <span className="absolute left-0 top-1.5 h-5 w-5 rounded-full bg-mountain-600 ring-4 ring-white" aria-hidden />
                      <div className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-700">{d?.day || `Day ${i + 1}`}</div>
                      {d?.title && <h3 className="serif text-xl sm:text-2xl font-medium text-forest-900 mt-0.5">{d.title}</h3>}
                      {d?.description && <p className="mt-2 text-[14.5px] text-muted leading-relaxed">{d.description}</p>}
                      {(d?.startLocation || d?.travelDistance || d?.estimatedDuration || d?.elevationInfo || d?.meals || d?.accommodation) && (
                        <div className="mt-3 flex flex-wrap gap-2 text-[12px] font-semibold text-forest-900">
                          {d.startLocation && d.endLocation && (
                            <span className="rounded-full bg-surface-green px-2.5 py-0.5">{d.startLocation} → {d.endLocation}</span>
                          )}
                          {d.travelDistance && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">{d.travelDistance}</span>}
                          {d.estimatedDuration && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">{d.estimatedDuration}</span>}
                          {d.elevationInfo && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">{d.elevationInfo}</span>}
                          {d.meals && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">Meals: {d.meals}</span>}
                          {d.accommodation && <span className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5">Stay: {d.accommodation}</span>}
                        </div>
                      )}
                      {Array.isArray(d?.items) && d.items.length > 0 && (
                        <ul className="mt-3 space-y-2 text-[14.5px] text-charcoal leading-relaxed">
                          {d.items.map((it, idx) => (
                            <li key={`${it}-${idx}`} className="flex gap-2.5">
                              <span className="mt-2 h-1.5 w-1.5 rounded-full bg-forest-900/40 shrink-0" aria-hidden />
                              <span>{it}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="rounded-xl border border-line bg-mist-50 p-5 text-[14.5px] text-muted">
                  A verified day-wise schedule is not yet published for this trek. Contact our team before booking to receive the confirmed departure plan.
                </div>
              )}
            </section>

            {/* Inclusions, Exclusions & Optional Extras */}
            {(inclusions.length > 0 || exclusions.length > 0 || extras?.length > 0) && (
              <section id="itinerary-inclusions" className="scroll-mt-header-nav surface-card p-6 sm:p-8 space-y-6">
                <div>
                  <span className="eyebrow text-mountain-600">What&apos;s Covered</span>
                  <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1">Inclusions &amp; Exclusions</h2>
                </div>
                <div className="grid sm:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-[12.5px] font-bold uppercase tracking-[0.12em] text-forest-900 mb-3">Included</h3>
                    {inclusions.length > 0 ? (
                      <ul className="space-y-2.5 text-[14px] text-charcoal">
                        {inclusions.map((it) => (
                          <li key={it} className="flex gap-2.5">
                            <Check size={15} className="text-mountain-600 shrink-0 mt-0.5" aria-hidden />
                            <span>{it}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[13.5px] text-muted">Confirmed on enquiry per batch.</p>
                    )}
                  </div>
                  <div>
                    <h3 className="text-[12.5px] font-bold uppercase tracking-[0.12em] text-charcoal mb-3">Excluded</h3>
                    {exclusions.length > 0 ? (
                      <ul className="space-y-2.5 text-[14px] text-charcoal">
                        {exclusions.map((it) => (
                          <li key={it} className="flex gap-2.5">
                            <X size={15} className="text-error shrink-0 mt-0.5" aria-hidden />
                            <span>{it}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-[13.5px] text-muted">Personal expenses and items not listed under inclusions.</p>
                    )}
                  </div>
                </div>
                {extras?.length > 0 && (
                  <div className="pt-5 border-t border-line">
                    <h3 className="text-[12.5px] font-bold uppercase tracking-[0.12em] text-forest-900 mb-3">Optional Extras &amp; Add-ons</h3>
                    <ul className="grid sm:grid-cols-2 gap-3">
                      {extras.map((ex) => (
                        <li key={ex.id || ex.title} className="rounded-xl border border-line bg-mist-50 px-4 py-3 text-[13.5px]">
                          <div className="font-bold text-forest-900">{ex.title}</div>
                          {ex.description && <p className="text-[12.5px] text-muted mt-0.5">{ex.description}</p>}
                          <div className="mt-1 text-[12px] font-semibold text-mountain-700">{describeTripExtra(ex)}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {/* Pickup & Drop-Off Points */}
            {pickupPoints.length > 0 && (
              <section id="itinerary-pickup" className="scroll-mt-header-nav surface-card p-6 sm:p-8">
                <span className="eyebrow text-mountain-600">Boarding &amp; Transport</span>
                <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1 mb-5">Pickup Points</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {pickupPoints.map((p, idx) => (
                    <div key={`${p?.name || 'pickup'}-${idx}`} className="flex items-center gap-3 rounded-xl border border-line bg-mist-50 px-4 py-3">
                      <span className="h-9 w-9 rounded-full bg-surface-green text-mountain-600 grid place-items-center shrink-0">
                        <MapPin size={15} aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[14px] text-forest-900 truncate">{p?.name || ''}</div>
                        {p?.detail && <div className="text-[12.5px] text-muted">{p.detail}</div>}
                      </div>
                      {p?.time && <span className="text-[12px] font-bold text-mountain-700 whitespace-nowrap">{p.time}</span>}
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-[12.5px] text-muted">Final pickup and drop-off timings are confirmed by our coordinator prior to departure.</p>
              </section>
            )}

            {/* What to Carry */}
            {thingsToCarry.length > 0 && (
              <section id="itinerary-carry" className="scroll-mt-header-nav surface-card p-6 sm:p-8">
                <span className="eyebrow text-mountain-600">Packing Checklist</span>
                <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1 mb-5">Things to Carry</h2>
                <ul className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {thingsToCarry.map((it) => (
                    <li key={it} className="flex items-center gap-2 rounded-xl border border-line bg-mist-50 px-3.5 py-2.5 text-[13.5px] text-charcoal">
                      <span className="h-1.5 w-1.5 rounded-full bg-forest-900 shrink-0" aria-hidden />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Requirements, Eligibility & Permits */}
            <section className="surface-card p-6 sm:p-8 space-y-4">
              <div>
                <span className="eyebrow text-mountain-600">Preparation &amp; Eligibility</span>
                <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1">Requirements &amp; Permits</h2>
              </div>
              {requirements.length > 0 ? (
                <ul className="space-y-2.5 text-[14.5px] text-charcoal leading-relaxed">
                  {requirements.map((it, i) => (
                    <li key={i} className="flex gap-2.5">
                      <ShieldCheck size={15} className="text-mountain-600 shrink-0 mt-1" aria-hidden />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[14.5px] text-muted leading-relaxed">
                  Age, fitness, guide ratio, ID, and forest permit requirements for this trek are confirmed directly by our coordinators before your batch is finalised.
                </p>
              )}
              <TrekGuidelines trekId={trek.id} trekName={trek.name} />
            </section>

            {/* Cancellation & Refund Policy */}
            <section className="surface-card p-6 sm:p-8 space-y-4">
              <div>
                <span className="eyebrow text-mountain-600">Booking Terms</span>
                <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1">Cancellation &amp; Refund Policy</h2>
              </div>
              {Array.isArray(trek.policies?.cancellation) && trek.policies.cancellation.length > 0 ? (
                <ul className="space-y-2 text-[14px] text-charcoal">
                  {trek.policies.cancellation.map((it, i) => (
                    <li key={i} className="flex gap-2.5">
                      <Info size={14} className="text-mountain-600 shrink-0 mt-1" aria-hidden />
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[14.5px] text-muted leading-relaxed">
                  Review our current published cancellation, rescheduling, and refund terms before confirming your booking.
                </p>
              )}
              <div className="flex flex-wrap gap-3 pt-1">
                <Link to="/cancellation-refund-policy" className="text-[13.5px] font-bold text-sky-700 hover:underline">
                  Read Cancellation &amp; Refund Policy →
                </Link>
                <Link to="/terms-and-conditions" className="text-[13.5px] font-bold text-sky-700 hover:underline">
                  Terms &amp; Conditions →
                </Link>
              </div>
            </section>

            {/* FAQs */}
            {faqs.length > 0 && (
              <section id="itinerary-faqs" className="scroll-mt-header-nav surface-card p-6 sm:p-8">
                <span className="eyebrow text-mountain-600">Good to Know</span>
                <h2 className="serif text-2xl sm:text-3xl font-medium text-forest-900 mt-1 mb-5">Frequently Asked Questions</h2>
                <div className="space-y-3">
                  {faqs.map((f, i) => {
                    const isOpen = openFaqIdx === i;
                    return (
                      <div key={f.q} className={`rounded-xl border transition-colors ${isOpen ? 'border-mountain-600/35 bg-surface-green' : 'border-line bg-mist-50'}`}>
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? -1 : i)}
                          aria-expanded={isOpen}
                          className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left"
                        >
                          <span className="serif text-[17px] text-forest-900">{f.q}</span>
                          <span className={`text-mountain-600 text-xl transition-transform ${isOpen ? 'rotate-45' : ''}`} aria-hidden>+</span>
                        </button>
                        {isOpen && <div className="px-5 pb-4 text-[14.5px] text-charcoal leading-relaxed">{f.a}</div>}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Existing Customer Reviews & Group Pictures */}
            <section id="itinerary-reviews" className="scroll-mt-header-nav">
              <TrekReviews trekId={trek.id} trekName={trek.name} />
            </section>

            <GroupPicturesGallery trekId={trek.id} trekNames={{ [trek.id]: trek.name }} title={`Group pictures · ${trek.name}`} />

            {(trek.id === 'gokarna' || trek.slug === 'gokarna') && (
              <section aria-label="Seasonal Gokarna edition" className="rounded-card border border-line bg-mist-50 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">Seasonal Edition</div>
                  <p className="mt-0.5 text-[14.5px] font-semibold text-forest-900">Looking for the New Year coastal batch in Gokarna?</p>
                </div>
                <Link to="/new-year-gokarna-2027" className="btn btn-secondary btn-sm">
                  View Gokarna New Year 2027
                </Link>
              </section>
            )}

            {trek.hideExploreNearby !== true && <NearbyExplore trekId={trek.id} trek={trek} />}
          </div>

          {/* Right 4 Columns: Sticky Transparent Pricing & Booking Card */}
          <aside id="itinerary-pricing" className="scroll-mt-header-nav lg:col-span-4 lg:sticky lg:top-[calc(var(--ann-h,0px)+var(--anth-header-h,calc(4.5rem+var(--anth-header-extra,0px)))+64px)] space-y-4 min-w-0">
            <div className="surface-card p-5 shadow-card border border-line flex flex-col gap-3.5 lg:max-h-[calc(100svh-var(--ann-h,0px)-var(--anth-header-h,calc(4.5rem+var(--anth-header-extra,0px)))-76px)] lg:overflow-hidden">
              <div className="shrink-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                  <Tag size={12} aria-hidden />
                  <span>{isClosed ? 'Availability' : isComingSoon ? 'Upcoming Launch' : 'Transparent Pricing'}</span>
                </div>

                {isClosed ? (
                  <p className="serif text-2xl text-forest-900 mt-1">Bookings Closed</p>
                ) : activeOption?.priceConfigured ? (
                  <div className="mt-1.5 flex items-baseline gap-2.5 flex-wrap">
                    <span className="serif text-3xl sm:text-4xl font-semibold text-forest-900" data-testid="itinerary-active-price">{fmtP(activeOption.pricePaise)}</span>
                    {activeOption.originalPaise != null && activeOption.originalPaise > activeOption.pricePaise && (
                      <span className="text-[16px] text-muted line-through">{fmtP(activeOption.originalPaise)}</span>
                    )}
                    <span className="text-[13px] text-muted">/ {pricing?.priceUnit === 'per_group' ? 'group' : 'person'}</span>
                  </div>
                ) : selectedVariant === 'without_transport' ? (
                  <p className="serif text-xl text-forest-900 mt-1" data-testid="itinerary-active-price">Own-travel quote on enquiry</p>
                ) : (
                  <p className="serif text-2xl text-forest-900 mt-1">{isComingSoon ? 'Pricing TBA' : 'Price on Request'}</p>
                )}
              </div>

              <div data-lenis-prevent className="space-y-4 lg:flex-1 lg:min-h-0 lg:overflow-y-auto modal-scroll pr-1">
              {/* Choose Your Package: With Transport vs Without Transport (all active treks) */}
              {!isClosed && transportOptions && (
                <div className="space-y-2 border-t border-line pt-4" data-testid="itinerary-package-selector">
                  <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-forest-900">
                    Choose Your Package
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    {[transportOptions.with_transport, transportOptions.without_transport].map((opt) => {
                      const active = selectedVariant === opt.key;
                      const disabled = opt.available === false;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={disabled}
                          aria-pressed={active}
                          data-testid={`itinerary-variant-${opt.key}`}
                          onClick={() => {
                            setSelectedVariant(opt.key);
                            setCouponState({ busy: false, applied: null, message: null, error: null });
                          }}
                          className={`rounded-xl border p-3 text-left transition-colors ${
                            disabled
                              ? 'border-line bg-mist-50 text-muted opacity-60 cursor-not-allowed'
                              : active
                                ? 'border-forest-900 bg-forest-900 text-white shadow-soft'
                                : 'border-line-field bg-white text-charcoal hover:border-forest-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[13px] font-extrabold">{opt.label}</span>
                            <span className={`text-[13px] font-bold tabular-nums ${active ? 'text-sand-100' : 'text-forest-900'}`}>
                              {disabled ? 'Unavailable' : opt.priceConfigured ? fmtP(opt.pricePaise) : 'On enquiry'}
                            </span>
                          </div>
                          <p className={`text-[11.5px] mt-0.5 leading-snug ${active ? 'text-white/80' : 'text-muted'}`}>
                            {opt.shortDesc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  {activeOption?.details && (
                    <p className="text-[11.5px] text-muted leading-snug pt-0.5">{activeOption.details}</p>
                  )}
                </div>
              )}

              {/* Next Departure Batch (DB-backed only) */}
              <div className="rounded-xl border border-line bg-mist-50 px-4 py-3 text-[13px] flex items-center gap-2.5">
                <CalendarDays size={16} className="text-mountain-600 shrink-0" aria-hidden />
                <div>
                  <div className="font-bold text-forest-900">
                    {detail.nextDeparture ? (detail.nextDeparture.label || fmtDate(detail.nextDeparture.start)) : 'Dates on request'}
                  </div>
                  <div className="text-[11.5px] text-muted">
                    {detail.nextDeparture ? 'Next listed departure batch' : 'Contact team for upcoming batch schedule'}
                  </div>
                </div>
              </div>

              {/* Transparent Line-Item Breakdown */}
              {variantQuote.priceConfigured && !isClosed && (
                <dl className="space-y-2 text-[13.5px] border-t border-line pt-4">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Base ({activeOption?.label || 'Standard'}, 1 {pricing?.priceUnit === 'per_group' ? 'group' : 'person'})</dt>
                    <dd className="font-semibold text-charcoal tabular-nums">{fmtP(serverSubtotalPaise)}</dd>
                  </div>
                  {additionalPaise > 0 && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted">Additional charges</dt>
                      <dd className="font-semibold text-charcoal tabular-nums">{fmtP(additionalPaise)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted">Taxes</dt>
                    <dd className="font-semibold text-charcoal tabular-nums">
                      {taxRateBps > 0 ? `${(taxRateBps / 100).toFixed(taxRateBps % 100 === 0 ? 0 : 2)}% (${fmtP(taxPaise)})` : 'Not currently configured'}
                    </dd>
                  </div>
                  {discountPaise > 0 && (
                    <div className="flex justify-between gap-2 text-mountain-700 font-semibold">
                      <dt>Coupon discount ({couponState.applied?.coupon_code})</dt>
                      <dd className="tabular-nums">−{fmtP(discountPaise)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2 pt-2.5 border-t border-line text-[15px] font-extrabold text-forest-900">
                    <dt>Estimated payable</dt>
                    <dd className="tabular-nums">{fmtP(finalPayablePaise)}</dd>
                  </div>
                </dl>
              )}

              {/* Server-Validated Coupon Preview (only when selected package has a configured price) */}
              {variantQuote.priceConfigured && bookingOpen && isTransportOptionBookable(activeOption) && (
                <form onSubmit={handleApplyCoupon} className="space-y-2 pt-2 border-t border-line">
                  <label htmlFor="itin-coupon-code" className="block text-[12px] font-bold text-forest-900">
                    Have a coupon code?
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="itin-coupon-code"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        if (couponState.error || (!couponState.applied && couponState.message)) {
                          setCouponState((p) => ({ ...p, error: null, message: null }));
                        }
                      }}
                      placeholder="Enter code"
                      disabled={Boolean(couponState.applied) || couponState.busy}
                      className="flex-1 min-w-0 h-10 rounded-field border border-line-field bg-white px-3 text-[13px] uppercase font-mono outline-none focus:ring-2 focus:ring-sky-500/30"
                    />
                    {couponState.applied ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCouponInput('');
                          setCouponState({ busy: false, applied: null, message: null, error: null });
                        }}
                        className="h-10 px-3 rounded-field border border-line-field bg-white text-[12.5px] font-bold text-error hover:bg-error-50"
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={couponState.busy}
                        className="h-10 px-3.5 rounded-field bg-forest-900 text-white text-[12.5px] font-bold hover:bg-mountain-600 transition-colors"
                      >
                        {couponState.busy ? 'Checking…' : 'Apply'}
                      </button>
                    )}
                  </div>
                  {couponState.message && (
                    <p role="status" className="text-[12px] font-semibold text-mountain-700 leading-snug">{couponState.message}</p>
                  )}
                  {couponState.error && (
                    <p role="alert" className="text-[12px] font-semibold text-error flex items-start gap-1.5 leading-snug">
                      <AlertCircle size={13} className="shrink-0 mt-0.5" aria-hidden /> {couponState.error}
                    </p>
                  )}
                </form>
              )}
              </div>

              {/* Booking CTAs (pinned visible inside viewport on desktop/laptop) */}
              <div className="shrink-0 space-y-2 pt-3 border-t border-line bg-white">
                {!bookingOpen ? (
                  <button type="button" disabled className="btn btn-secondary btn-lg w-full opacity-60 cursor-not-allowed">
                    {isClosed ? 'Bookings Closed' : 'Opening Soon'}
                  </button>
                ) : !isTransportOptionBookable(activeOption) ? (
                  <button
                    type="button"
                    disabled
                    data-testid="itinerary-book-disabled"
                    className="btn btn-secondary btn-lg w-full opacity-70 cursor-not-allowed"
                  >
                    On enquiry — Price not configured
                  </button>
                ) : (
                  <button type="button" onClick={handleOpenBooking} className="btn btn-primary btn-lg w-full">
                    Book Now <ArrowRight size={16} aria-hidden />
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {phoneHref && (
                    <a href={phoneHref} className="btn btn-secondary btn-sm justify-center">
                      <Phone size={14} aria-hidden /> Call Team
                    </a>
                  )}
                  {whatsappHref && (
                    <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="btn btn-soft btn-sm justify-center">
                      <MessageCircle size={14} aria-hidden /> WhatsApp
                    </a>
                  )}
                </div>

                <p className="text-[11px] text-muted leading-snug">
                  Authoritative pricing, coupon eligibility, taxes, and seat availability are re-verified on our server on booking enquiry.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </Container>

      {lightboxIdx != null && galleryItems.length > 0 && (
        <ImageLightbox
          items={galleryItems}
          index={lightboxIdx}
          onIndex={setLightboxIdx}
          onClose={() => setLightboxIdx(null)}
        />
      )}
    </article>
  );
}
