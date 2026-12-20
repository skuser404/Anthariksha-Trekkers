import { Link, useLocation } from 'react-router-dom';
import { experienceModalLinkState } from '../../../app/experienceNav.js';
import { motion } from 'framer-motion';
import { Heart, MapPin, Clock, Route, Star, CalendarDays, ArrowRight } from 'lucide-react';
import DriveImage from '../../../components/DriveImage.jsx';
import { computeDisplayPricing, formatMoney, formatPaise } from '../../../lib/pricing.js';
import { DIFFICULTY } from '../../../lib/catalog.js';
import { useWishlist } from '../../../lib/wishlist.js';
import { useSiteTheme } from '../../../lib/theme.js';

// Difficulty tones (measured text contrast 4.6–5.4 : 1 on each tint)
const TONES = {
  easy: 'bg-success-50 text-success',
  moderate: 'bg-warning-50 text-warning-700',
  hard: 'bg-error-50 text-error'
};

export function DifficultyBadge({ level, label }) {
  const d = DIFFICULTY[level];
  if (!d && !label) return null;
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.07em] ${TONES[d?.tone] || 'bg-surface-stone text-muted-strong'}`}>
      {d?.label || label}
    </span>
  );
}

const fmtDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/**
 * Experience card. Shows only what the record actually has:
 * - price only when a published price exists ("Price on request" otherwise)
 * - rating only when the DB holds one
 * - departure only from real `batches` rows ("Dates on request" otherwise)
 */
export default function ExperienceCard({ exp, index = 0 }) {
  const location = useLocation();
  const modalState = experienceModalLinkState(location);
  const { has, toggle } = useWishlist();
  const { currentTheme } = useSiteTheme();
  const isFestivalActive = Boolean(currentTheme?.slug && currentTheme.slug !== 'forest-standard');
  const saved = has(exp.slug);
  const href = `/experiences/${exp.slug}`;
  const priceView = exp.pricing || computeDisplayPricing({ priceInr: exp.price, offerPriceInr: exp.offerPrice, pricingTier: exp.pricingTier, trekRow: exp.raw || exp });
  const fmtAmount = (paise) => {
    if (paise == null) return '';
    if (!priceView.currency || priceView.currency === 'INR') return formatPaise(paise);
    return formatMoney(Math.round(paise / 100), priceView.currency);
  };
  const isClosed = priceView.availabilityStatus === 'closed';
  const isComingSoon = priceView.availabilityStatus === 'coming_soon';

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1], delay: (index % 3) * 0.05 }}
      data-card-theme={currentTheme?.slug || 'forest-standard'}
      className="glass-card group relative h-full flex flex-col rounded-card overflow-hidden hover:shadow-lift hover:-translate-y-1 transition-[transform,box-shadow] duration-base"
    >
      {isFestivalActive && (
        <div
          aria-hidden="true"
          className="fx-card-accent h-1 w-full bg-gradient-to-r from-forest-900 via-mountain-600 to-forest-900"
        />
      )}
      <div className="relative aspect-[4/3] overflow-hidden bg-forest-800">
        <DriveImage
          src={exp.image}
          alt={exp.title}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
          sizes="(max-width: 767px) 86vw, (max-width: 1023px) 46vw, 400px"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/45 via-transparent to-transparent" aria-hidden />
        <div className="absolute top-3 left-3 right-14 flex flex-wrap items-start gap-1.5">
          {exp.difficulty && <DifficultyBadge level={exp.difficulty} label={exp.difficultyLabel} />}
          {!isClosed && !isComingSoon && exp.offerPrice != null && (
            <span className="inline-flex items-center whitespace-nowrap rounded-full bg-forest-900 px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.07em] text-white">Offer</span>
          )}
          {isClosed && (
            <span className="inline-flex items-center whitespace-nowrap rounded-full bg-charcoal/85 px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.07em] text-white">Closed</span>
          )}
          {isComingSoon && (
            <span className="inline-flex items-center whitespace-nowrap rounded-full bg-amber-900/90 px-2.5 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.07em] text-amber-50">Coming Soon</span>
          )}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggle(exp.slug);
          }}
          aria-pressed={saved}
          aria-label={saved ? `Remove ${exp.title} from wishlist` : `Save ${exp.title} to wishlist`}
          className="absolute top-3 right-3 z-10 h-9 w-9 grid place-items-center rounded-full bg-white text-forest-900 shadow-card hover:scale-110 transition-transform duration-fast outline-none focus-visible:ring-4 focus-visible:ring-sky-500/40"
        >
          <Heart size={17} className={saved ? 'fill-mountain-600 text-mountain-600' : ''} aria-hidden />
        </button>
        {exp.rating != null && exp.reviewCount > 0 && (
          <span
            className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[12px] font-bold text-charcoal"
            aria-label={`Rated ${exp.rating.toFixed(1)} out of 5 from ${exp.reviewCount} verified review${exp.reviewCount === 1 ? '' : 's'}`}
          >
            <Star size={12} className="fill-[#E2A62A] text-[#E2A62A]" aria-hidden /> {exp.rating.toFixed(1)}
            <span className="font-semibold text-muted" aria-hidden>({exp.reviewCount})</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 lg:p-5">
        <div className="flex items-center gap-1.5 text-[12.5px] text-muted">
          <MapPin size={13} className="shrink-0 text-sky-500" aria-hidden />
          <span className="truncate">{exp.location}</span>
        </div>
        <h3 className="mt-1.5 text-[17px] font-bold leading-snug text-forest-900">
          <Link to={href} state={modalState} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">
            {exp.title}
          </Link>
        </h3>

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px] text-muted">
          {exp.durationLabel && (
            <li className="inline-flex items-center gap-1.5"><Clock size={13} aria-hidden /> {exp.durationLabel}</li>
          )}
          {exp.distance && (
            <li className="inline-flex items-center gap-1.5"><Route size={13} aria-hidden /> {exp.distance}</li>
          )}
          <li className="inline-flex items-center gap-1.5">
            <CalendarDays size={13} aria-hidden />
            {exp.nextDeparture ? `Next: ${exp.nextDeparture.label || fmtDate(exp.nextDeparture.start)}` : 'Dates on request'}
          </li>
        </ul>

        <div className="mt-auto pt-4 flex items-end justify-between gap-3">
          <div>
            {isClosed ? (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted whitespace-nowrap">Availability</div>
                <div className="text-[14px] font-bold text-charcoal">Bookings Closed</div>
                <div className="text-[11px] text-muted">Currently unavailable</div>
              </>
            ) : isComingSoon ? (
              priceView.hasPrice ? (
                <>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-800 whitespace-nowrap">Coming Soon · Est.</div>
                  <div className="text-[18px] font-extrabold text-forest-900">{fmtAmount(priceView.sellingPaise)}</div>
                  <div className="text-[11px] text-muted">{priceView.unitLabel || 'per person'}</div>
                </>
              ) : (
                <>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-amber-800 whitespace-nowrap">Upcoming</div>
                  <div className="text-[14px] font-bold text-forest-900">Coming Soon</div>
                  <div className="text-[11px] text-muted">Price &amp; dates TBA</div>
                </>
              )
            ) : priceView.hasPrice ? (
              <>
                <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted whitespace-nowrap">Starts from</div>
                <div className="flex items-baseline gap-2">
                  <span className="text-[19px] font-extrabold text-forest-900">{fmtAmount(priceView.sellingPaise)}</span>
                  {priceView.hasDiscount && <span className="text-[12.5px] text-muted line-through">{fmtAmount(priceView.originalPaise)}</span>}
                </div>
                <div className="text-[11px] text-muted">{priceView.unitLabel || 'per person'}</div>
              </>
            ) : (
              <div className="text-[13px] font-semibold text-muted">Coming Soon</div>
            )}
          </div>
          {/* A real link to the same href as the title/image. It sits above the
              stretched-link overlay (z-10), so it must navigate itself — the old
              aria-hidden <span> here swallowed clicks. Out of the tab order and the
              accessibility tree because the title link already announces this card. */}
          <Link
            to={href}
            state={modalState}
            tabIndex={-1}
            aria-hidden="true"
            data-testid={`view-details-${exp.slug}`}
            className="relative z-10 shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 h-10 px-3.5 rounded-full bg-forest-900 text-white text-[13px] font-bold group-hover:bg-mountain-600 hover:bg-mountain-600 transition-colors duration-base"
          >
            View Details <ArrowRight size={14} aria-hidden />
          </Link>
        </div>
      </div>
    </motion.article>
  );
}
