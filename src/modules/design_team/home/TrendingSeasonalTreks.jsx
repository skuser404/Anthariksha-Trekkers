import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Clock,
  Compass,
  MapPin,
  Mountain,
  Tag,
  CalendarDays,
  Palmtree
} from 'lucide-react';
import { Container, SectionHeader, CardSkeleton } from '../../../design/primitives.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import { TRENDING_EXPERIENCE_CONFIG, GOKARNA_NY27_CAMPAIGN } from '../../../data/seasonalCampaignCatalog.js';
import { computeDisplayPricing, formatMoney, formatPaise } from '../../../lib/pricing.js';
import { useCms } from '../../../lib/cms.js';
import { openBooking } from '../../../components/BookingModal.jsx';
import { useLiveCampaign, paiseToRupees } from '../../../lib/campaigns.js';

const TONE_MAP = {
  easy: 'bg-emerald-50 text-emerald-800 border-emerald-200/70',
  moderate: 'bg-amber-50 text-amber-800 border-amber-200/70',
  hard: 'bg-rose-50 text-rose-800 border-rose-200/70'
};

function fmtAmount(paise, currency = 'INR') {
  if (paise == null) return '';
  if (!currency || currency === 'INR') return formatPaise(paise);
  return formatMoney(Math.round(paise / 100), currency);
}

function fmtExpiry(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function TrendingSeasonalTreks({
  experiences = [],
  loading = false,
  compactMobile = false,
  excludeGokarnaCampaign = false
}) {
  const { promotionalBanners } = useCms();
  // Staging step 50: the admin's "trending-treks" campaign decides which trips appear and in what
  // order. Without the feed (step 50 not installed) the built-in list is used as before.
  const trending = useLiveCampaign('trending-treks');
  const gokarnaLive = useLiveCampaign(GOKARNA_NY27_CAMPAIGN.id, GOKARNA_NY27_CAMPAIGN.id);
  const nyCouponCode = gokarnaLive.available ? gokarnaLive.campaign?.coupon?.code || null : GOKARNA_NY27_CAMPAIGN.couponCode;
  const nySavingsInr = gokarnaLive.available ? paiseToRupees(gokarnaLive.trip?.coupon_savings_paise) : GOKARNA_NY27_CAMPAIGN.savingsInr;
  const configList = (trending.available
    ? (trending.campaign?.treks || []).map((t) => TRENDING_EXPERIENCE_CONFIG.find((c) => c.id === t.trek_id) || {
      id: t.trek_id,
      displayTitle: t.name || t.trek_id,
      kind: 'trek',
      eyebrow: 'Trending',
      route: `/experiences/${t.slug || t.trek_id}`
    })
    : TRENDING_EXPERIENCE_CONFIG
  ).filter((cfg) => !(excludeGokarnaCampaign && cfg.id === GOKARNA_NY27_CAMPAIGN.id));

  const seenExp = new Set();
  const items = configList.map((cfg) => {
    const exp = experiences.find((x) => x.slug === cfg.id || x.id === cfg.id);
    if (!exp || seenExp.has(exp.slug)) return null;
    seenExp.add(exp.slug);
    const isAdminEditedTitle = exp.raw?.hasDbTitle || (exp.title && !['Kudremukh Trek', 'Valikunja Trek'].includes(exp.title));
    const displayTitle = isAdminEditedTitle ? exp.title : cfg.displayTitle;
    return { cfg, exp, displayTitle };
  }).filter(Boolean);
  const hasGokarnaCampaignCard = items.some((x) => x.cfg.id === GOKARNA_NY27_CAMPAIGN.id);

  const seasonalBanners = (promotionalBanners || []).filter(
    (b) => b && b.is_active !== false && b.publication_status === 'published'
  );

  if (loading && !items.length) {
    return (
      <section aria-labelledby="trending-seasonal-title" className="bg-mist-50 py-10 lg:py-14">
        <Container>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 lg:gap-6">
            {[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}
          </div>
        </Container>
      </section>
    );
  }

  if (!items.length) return null;

  return (
    <section
      id="trending-treks"
      aria-labelledby="trending-seasonal-title"
      data-testid="trending-seasonal-section"
      className={`relative overflow-hidden ${compactMobile ? 'py-8' : 'bg-white py-section-sm lg:py-section border-y border-line'}`}
    >
      <Container>
        <SectionHeader
          id="trending-seasonal-title"
          eyebrow="Trending & Seasonal Experiences"
          title={hasGokarnaCampaignCard ? 'Seven Trails & Coastal Celebrations This Season' : 'Seasonal Western Ghats Trails'}
          intro={hasGokarnaCampaignCard
            ? 'Western Ghats classics and our curated Gokarna Beachside New Year 2027 edition — every tariff, itinerary, and availability status synced live from our catalogue.'
            : 'Curated Western Ghats ridge trails — every tariff, itinerary, and availability status synced live from our catalogue.'}
          action={{ to: '/experiences', label: 'Full catalogue' }}
        />

        {seasonalBanners.length > 0 && (
          <div className="mb-6 grid gap-3 md:grid-cols-2" data-testid="dynamic-seasonal-banners">
            {seasonalBanners.map((b) => {
              const expiry = fmtExpiry(b.ends_at);
              return (
                <div
                  key={b.id || b.slug}
                  className="glass-surface flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 border border-mountain-600/25"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-700">
                      <Tag size={12} aria-hidden />
                      <span>{b.kicker || 'Seasonal Promotion'}</span>
                      {expiry && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200/70">
                          <CalendarDays size={10} aria-hidden /> Valid till {expiry}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[14.5px] font-bold text-forest-900">{b.title}</div>
                    {b.body && <p className="text-[12.5px] text-muted line-clamp-2">{b.body}</p>}
                  </div>
                  {b.cta_url && /^\/(?!\/)/.test(String(b.cta_url).trim()) && (
                    <Link to={String(b.cta_url).trim()} className="btn btn-primary btn-sm shrink-0">
                      {b.cta_label || 'Explore'} <ArrowRight size={13} aria-hidden />
                    </Link>
                  )}
                  {b.cta_url && /^https:\/\//i.test(String(b.cta_url).trim()) && (
                    <a href={String(b.cta_url).trim()} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm shrink-0">
                      {b.cta_label || 'Explore'} <ArrowRight size={13} aria-hidden />
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 lg:gap-6">
          {items.map(({ cfg, exp, displayTitle }, index) => {
            const isNyCampaign = cfg.id === GOKARNA_NY27_CAMPAIGN.id;
            const pv = exp.pricing || computeDisplayPricing({
              priceInr: exp.price,
              offerPriceInr: exp.offerPrice,
              pricingTier: exp.pricingTier,
              trekRow: exp.raw || exp
            });
            const isClosed = pv.availabilityStatus === 'closed';
            const isComingSoon = pv.availabilityStatus === 'coming_soon';
            const canBook = pv.bookingAllowed && !isClosed && !isComingSoon;
            const toneKey = exp.difficulty === 'DIFFICULT' ? 'hard' : exp.difficulty === 'EASY' || exp.difficulty === 'EASY_MODERATE' ? 'easy' : 'moderate';

            const handleBookClick = () => {
              if (!canBook) return;
              openBooking({
                id: exp.id,
                slug: exp.slug,
                name: displayTitle,
                region: exp.location,
                priceInr: pv.hasPrice && pv.sellingPaise != null ? Math.round(pv.sellingPaise / 100) : exp.price,
                displayedUnitPricePaise: pv.hasPrice && pv.sellingPaise != null ? Math.round(pv.sellingPaise) : null,
                pricing: pv,
                pricingTier: exp.pricingTier || null,
                supportsTransportVariants: true,
                durationDays: exp.durationDays,
                departures: exp.nextDeparture ? [{ date: exp.nextDeparture.start }] : [],
                availabilityStatus: pv.availabilityStatus,
                bookingAllowed: pv.bookingAllowed,
                experienceCategory: exp.experienceCategory || 'trekking',
                prefilledCoupon: isNyCampaign && nyCouponCode ? nyCouponCode : undefined,
              });
            };

            return (
              <motion.article
                key={cfg.id}
                initial={{ opacity: 1, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.01 }}
                transition={{ duration: 0.35, delay: (index % 3) * 0.04 }}
                data-testid={`trending-card-${cfg.id}`}
                className={`group relative flex h-full flex-col overflow-hidden rounded-card transition-[transform,box-shadow] duration-base hover:-translate-y-1 ${
                  isNyCampaign
                    ? 'sm:col-span-2 lg:col-span-2 bg-[#0B1726] text-white border border-amber-300/40 shadow-lift'
                    : 'glass-card text-charcoal hover:shadow-lift'
                }`}
              >
                <div className={`relative overflow-hidden ${isNyCampaign ? 'aspect-[16/9] sm:aspect-[16/8]' : 'aspect-[4/3]'} bg-forest-900`}>
                  <DriveImage
                    src={exp.image}
                    alt={`${displayTitle} landscape photography`}
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
                    sizes={isNyCampaign ? '(max-width: 768px) 96vw, 820px' : '(max-width: 767px) 94vw, (max-width: 1023px) 46vw, 410px'}
                  />
                  <div
                    className={`absolute inset-0 ${
                      isNyCampaign
                        ? 'bg-gradient-to-t from-[#09131F] via-[#09131F]/40 to-transparent'
                        : 'bg-gradient-to-t from-forest-950/60 via-transparent to-transparent'
                    }`}
                    aria-hidden="true"
                  />

                  <div className="absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-1.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.07em] shadow-sm ${
                          isNyCampaign
                            ? 'bg-amber-400 text-[#0B1726]'
                            : 'bg-white/95 text-forest-900'
                        }`}
                      >
                        {isNyCampaign ? <Compass size={11} aria-hidden /> : <Mountain size={11} aria-hidden />}
                        {cfg.eyebrow}
                      </span>

                      {!isNyCampaign && exp.difficultyLabel && (
                        <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-bold leading-none ${TONE_MAP[toneKey]}`}>
                          {exp.difficultyLabel}
                        </span>
                      )}
                    </div>

                    <div className="shrink-0">
                      {isClosed ? (
                        <span className="inline-flex items-center whitespace-nowrap rounded-full bg-rose-950/90 px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.07em] text-rose-100 border border-rose-400/40">
                          Closed
                        </span>
                      ) : isComingSoon ? (
                        <span className="inline-flex items-center whitespace-nowrap rounded-full bg-amber-950/90 px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.07em] text-amber-100 border border-amber-400/40">
                          Coming Soon
                        </span>
                      ) : (
                        <span className="inline-flex items-center whitespace-nowrap rounded-full bg-emerald-950/85 px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.07em] text-emerald-100 border border-emerald-400/40">
                          Available
                        </span>
                      )}
                    </div>
                  </div>

                  {isNyCampaign && (
                    <div className="absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-amber-200 text-[12px] font-semibold">
                      <span className="inline-flex items-center gap-1.5">
                        <Palmtree size={14} aria-hidden /> Bonfire · DJ Night · Masquerade · Fire Show
                      </span>
                      {nyCouponCode && (
                        <span className="rounded-full bg-black/55 border border-amber-300/40 px-2.5 py-0.5 text-[11px] text-amber-200">
                          Code: {nyCouponCode}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4 sm:p-5">
                  <div className={`flex items-center gap-1.5 text-[12px] font-semibold ${isNyCampaign ? 'text-amber-200/90' : 'text-mountain-700'}`}>
                    <MapPin size={13} className="shrink-0" aria-hidden />
                    <span className="truncate">{exp.location}</span>
                  </div>

                  <h3 className={`serif mt-1.5 text-[20px] font-semibold leading-snug ${isNyCampaign ? 'text-white sm:text-[23px]' : 'text-forest-900'}`}>
                    <Link to={cfg.route} className="hover:underline outline-none focus-visible:underline">
                      {displayTitle}
                    </Link>
                  </h3>

                  {exp.tagline && (
                    <p className={`mt-1.5 line-clamp-2 text-[13px] leading-relaxed ${isNyCampaign ? 'text-slate-200/90' : 'text-muted'}`}>
                      {exp.tagline}
                    </p>
                  )}

                  <div className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-medium ${isNyCampaign ? 'text-slate-300' : 'text-muted-strong'}`}>
                    {exp.durationLabel && (
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} aria-hidden /> {exp.durationLabel}
                      </span>
                    )}
                    {isNyCampaign && nyCouponCode && nySavingsInr != null && (
                      <span className="inline-flex items-center gap-1 text-amber-200 font-semibold">
                        <Tag size={12} aria-hidden /> Save {formatMoney(nySavingsInr, 'INR')} with {nyCouponCode}
                      </span>
                    )}
                  </div>

                  <div className={`mt-auto pt-4 flex flex-wrap items-end justify-between gap-3 border-t ${isNyCampaign ? 'border-white/15' : 'border-line'}`}>
                    <div>
                      {isClosed ? (
                        <span className={`text-[13px] font-bold ${isNyCampaign ? 'text-rose-300' : 'text-rose-700'}`}>
                          Unavailable / Closed
                        </span>
                      ) : !pv.showPrice ? (
                        <span className={`text-[13px] font-semibold ${isNyCampaign ? 'text-amber-200' : 'text-muted-strong'}`}>
                          {isComingSoon ? 'Tariff announcing soon' : 'Price on request'}
                        </span>
                      ) : (
                        <div>
                          <div className={`text-[11px] uppercase tracking-[0.1em] font-semibold ${isNyCampaign ? 'text-slate-300' : 'text-muted'}`}>
                            {isNyCampaign ? 'Regular tariff' : 'Starting from'}
                          </div>
                          <div className="flex items-baseline gap-1.5">
                            {pv.hasDiscount && (
                              <span className="text-[12px] line-through opacity-70 tabular-nums">
                                {fmtAmount(pv.originalPaise, pv.currency)}
                              </span>
                            )}
                            <span className={`text-[17px] font-extrabold tabular-nums ${isNyCampaign ? 'text-amber-300' : 'text-forest-900'}`}>
                              {fmtAmount(pv.sellingPaise, pv.currency)}
                            </span>
                            <span className={`text-[11.5px] ${isNyCampaign ? 'text-slate-300' : 'text-muted'}`}>
                              {pv.unitLabel}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Link
                        to={cfg.route}
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12px] font-bold transition-colors ${
                          isNyCampaign
                            ? 'bg-white/15 text-white hover:bg-white/25 border border-white/25'
                            : 'border border-line-field bg-white text-forest-900 hover:bg-mist-50'
                        }`}
                      >
                        Explore
                      </Link>
                      {canBook && (
                        <button
                          type="button"
                          onClick={handleBookClick}
                          className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-[12px] font-bold transition-colors ${
                            isNyCampaign
                              ? 'bg-amber-400 text-[#0B1726] hover:bg-amber-300'
                              : 'bg-forest-900 text-white hover:bg-forest-800'
                          }`}
                        >
                          Book <ArrowRight size={12} aria-hidden />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
