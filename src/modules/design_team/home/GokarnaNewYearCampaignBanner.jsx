import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Flame,
  Music2,
  Palmtree,
  Tag,
  Phone,
  CalendarDays,
  CheckCircle2
} from 'lucide-react';
import { Container, Reveal } from '../../../design/primitives.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import BrandLogo from '../header/BrandLogo.jsx';
import { GOKARNA_NY27_CAMPAIGN, isGokarnaNy27Expired } from '../../../data/seasonalCampaignCatalog.js';
import { openBooking } from '../../../components/BookingModal.jsx';
import { formatMoney, formatPaise } from '../../../lib/pricing.js';
import { useLiveCampaign } from '../../../lib/campaigns.js';

export default function GokarnaNewYearCampaignBanner({ experience, compact = false, homepageOnly = false }) {
  // Server campaign feed (staging step 50). When the feed is available, the admin's campaign
  // settings decide whether the banner shows, and every price and coupon figure comes from the server.
  const live = useLiveCampaign(GOKARNA_NY27_CAMPAIGN.id, GOKARNA_NY27_CAMPAIGN.id);
  if (live.available && !live.loading && (!live.campaign || (homepageOnly && live.campaign.homepage_featured === false))) return null;

  // Hide automatically after campaign expiry (server ends_at or 30 Dec 2026 23:59:59 IST cutoff)
  if (isGokarnaNy27Expired(Date.now(), live.campaign?.ends_at)) return null;

  // Respect admin unpublishing / deactivation if backend removed or closed the campaign row
  if (experience && (experience.raw?.is_active === false || experience.raw?.publication_status === 'archived')) {
    return null;
  }

  const pv = experience?.pricing;
  const regularPaise = live.trip?.list_price_paise ?? pv?.originalPaise ?? GOKARNA_NY27_CAMPAIGN.regularPriceInr * 100;
  const liveCoupon = live.available ? live.campaign?.coupon || null : null;
  const couponCode = live.available ? liveCoupon?.code || null : GOKARNA_NY27_CAMPAIGN.couponCode;
  const couponText = live.available
    ? (liveCoupon && live.trip?.coupon_price_paise != null
      ? `Apply to unlock ${formatPaise(live.trip.coupon_price_paise)}/person (Save ${formatPaise(live.trip.coupon_savings_paise)})`
      : null)
    : 'Apply to unlock ₹5,499/person (Save ₹1,501)';
  const regularPriceText = regularPaise ? formatPaise(regularPaise) : formatMoney(GOKARNA_NY27_CAMPAIGN.regularPriceInr, 'INR');
  const isClosed = pv?.availabilityStatus === 'closed';
  const isComingSoon = pv?.availabilityStatus === 'coming_soon';
  const canBook = !isClosed && !isComingSoon && experience?.bookingAllowed !== false;
  const contactPhone = live.campaign?.contact_phone || GOKARNA_NY27_CAMPAIGN.contactPhone;
  const liveDigits = String(live.campaign?.contact_phone || '').replace(/[^\d+]/g, '');
  const contactTel = liveDigits
    ? `tel:${liveDigits.startsWith('+') ? liveDigits : liveDigits.length === 10 ? `+91${liveDigits}` : liveDigits}`
    : GOKARNA_NY27_CAMPAIGN.contactTel;

  const handleBookNow = () => {
    if (!canBook) return;
    openBooking({
      id: experience?.id || GOKARNA_NY27_CAMPAIGN.id,
      slug: experience?.slug || GOKARNA_NY27_CAMPAIGN.id,
      name: experience?.title || GOKARNA_NY27_CAMPAIGN.title,
      region: experience?.location || 'Gokarna Coast · Karnataka',
      priceInr: Math.round(regularPaise / 100),
      displayedUnitPricePaise: regularPaise != null ? Math.round(regularPaise) : null,
      pricing: pv || null,
      pricingTier: experience?.pricingTier || null,
      supportsTransportVariants: true,
      durationDays: experience?.durationDays || 2,
      departures: experience?.nextDeparture ? [{ date: experience.nextDeparture.start }] : [{ date: '2026-12-30' }],
      availabilityStatus: pv?.availabilityStatus || 'available',
      bookingAllowed: canBook,
      experienceCategory: 'seasonal_campaign',
      prefilledCoupon: couponCode || ''
    });
  };

  return (
    <section
      id="gokarna-ny-2027"
      aria-labelledby="gokarna-ny-campaign-title"
      data-testid="gokarna-ny27-banner"
      className={compact ? 'py-4' : 'bg-mist-50 py-6 lg:py-8'}
    >
      <Container>
        <Reveal className="relative overflow-hidden rounded-panel bg-[#091524] text-white border border-amber-300/35 shadow-panel">
          <div className="grid lg:grid-cols-12 items-stretch">
            <div className="relative lg:col-span-5 min-h-[210px] sm:min-h-[240px] lg:min-h-[280px]">
              <DriveImage
                src={experience?.image || GOKARNA_NY27_CAMPAIGN.image}
                alt="Gokarna Beachside New Year 2027 sunset cove with bonfire, palms, DJ stage and illuminated camps"
                className="absolute inset-0 h-full w-full object-cover object-center"
                sizes="(max-width: 1024px) 100vw, 560px"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#091524] via-[#091524]/30 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-[#091524]/30 lg:to-[#091524]"
                aria-hidden="true"
              />
              <div className="absolute top-3 left-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center rounded-full bg-amber-400 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#091524] shadow-card">
                  New Year 2027 · Coastal Edition
                </span>
                <span className="inline-flex items-center rounded-full bg-black/55 border border-white/25 px-3 py-1 text-[11px] font-bold text-white backdrop-blur-md">
                  2D / 1N
                </span>
              </div>
            </div>

            <div className="lg:col-span-7 p-5 sm:p-6 lg:p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2.5">
                  <BrandLogo size="sm" tone="light" />
                  <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300">
                    Beachfront Celebration
                  </span>
                </div>
                <h2
                  id="gokarna-ny-campaign-title"
                  className="serif mt-1.5 text-[24px] sm:text-[30px] lg:text-[32px] font-semibold leading-[1.08] tracking-[-0.02em] text-white"
                >
                  GOKARNA <em className="italic font-light text-amber-200">BEACHside</em> NEW YEAR 2027
                </h2>
                <p className="mt-2 text-[13.5px] sm:text-[14px] leading-relaxed text-slate-200">
                  Beachside camp stay, Murudeshwara Shiva Temple &amp; Hanging Bridge visit, glowing coastal bonfire, DJ night, masquerade party, fire show, food and entertainment.
                </p>

                <ul className="mt-3 grid grid-cols-2 gap-1.5">
                  {[
                    { icon: Palmtree, label: 'Beach Exploration & Sunset' },
                    { icon: Flame, label: 'Bonfire & Fire Show' },
                    { icon: Music2, label: 'DJ Night & Masquerade Party' },
                    { icon: Tag, label: 'Use Coupon ATNEWYEAR2027' }
                  ].map(({ icon: Icon, label }) => (
                    <li
                      key={label}
                      className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-[12px] font-medium text-white backdrop-blur-md"
                    >
                      <Icon size={14} className="text-amber-300 shrink-0" aria-hidden />
                      <span className="truncate">{label}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px] text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays size={13} className="text-amber-300" aria-hidden />
                    Departure: <strong className="text-white">{GOKARNA_NY27_CAMPAIGN.departureReference}</strong>
                  </span>
                  <a
                    href={contactTel}
                    className="inline-flex items-center gap-1.5 text-amber-200 hover:underline font-semibold"
                  >
                    <Phone size={13} aria-hidden /> {contactPhone}
                  </a>
                </div>
              </div>

              <div className="mt-4 rounded-2xl border border-amber-300/35 bg-white/[0.07] p-3.5 backdrop-blur-md space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-300">
                      Regular Package Price
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-[26px] font-extrabold text-white tabular-nums">
                        {regularPriceText}
                      </span>
                      <span className="text-[13px] text-slate-300">/ person</span>
                    </div>
                  </div>
                  {couponCode && (
                    <div className="rounded-xl border border-amber-300/45 bg-amber-400/15 px-3 py-2 text-right">
                      <div className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-amber-200">
                        <Tag size={11} aria-hidden /> Coupon Code: {couponCode}
                      </div>
                      {couponText && (
                        <div className="text-[12.5px] font-semibold text-white mt-0.5">
                          {couponText}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 text-[11.5px] text-slate-300">
                  <CheckCircle2 size={13} className="text-emerald-400 shrink-0" aria-hidden />
                  <span>Includes Transport, Meals, Stay &amp; Tour guide · Honnavara Boat Ride optional</span>
                </div>

                <div className="pt-1 flex flex-wrap gap-3">
                  <Link
                    to={GOKARNA_NY27_CAMPAIGN.route}
                    className="btn bg-amber-400 text-[#091524] hover:bg-amber-300 h-11 px-5 text-[13.5px] font-extrabold shadow-lift"
                  >
                    View Package &amp; Apply Coupon <ArrowRight size={15} aria-hidden />
                  </Link>
                  {canBook ? (
                    <button
                      type="button"
                      onClick={handleBookNow}
                      className="btn btn-outline-on-dark h-11 px-5 text-[13.5px]"
                    >
                      Enquire / Book Now
                    </button>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-white/25 px-4 py-2 text-[12.5px] font-bold text-amber-200">
                      {isClosed ? 'Currently Unavailable / Closed' : 'Coming Soon'}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
