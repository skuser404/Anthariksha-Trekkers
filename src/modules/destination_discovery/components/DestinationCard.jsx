import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowUpRight, MapPin, Compass, Clock, Heart } from 'lucide-react';
import DriveImage from '../../../components/DriveImage.jsx';
import { DESTINATION_CATEGORIES } from '../data/destinationAdapter.js';
import { formatINR } from '../../../lib/treks.js';
import { useWishlist } from '../../../lib/wishlist.js';
import { useSiteTheme } from '../../../lib/theme.js';
import { DifficultyBadge } from '../../design_team/cards/ExperienceCard.jsx';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../../design/motion.jsx';

const CATEGORY_LABEL = Object.fromEntries(DESTINATION_CATEGORIES.map((c) => [c.key, c.label.replace(' destinations', '')]));

/**
 * Editorial destination discovery card.
 * Renders real imagery via DriveImage when available, or a subtle topographic
 * contour canvas when no verified image exists (never invents stock photos).
 * Displays difficulty, duration, and price strictly when a real linked
 * experience carries them, plus wishlist support when linked.
 */
export default function DestinationCard({ destination, index = 0 }) {
  const { has, toggle } = useWishlist();
  const { currentTheme } = useSiteTheme();
  const isFestivalActive = Boolean(currentTheme?.slug && currentTheme.slug !== 'forest-standard');
  const href = `/destinations/${destination.id}`;
  const primary = destination.experiences?.[0] || null;
  const saved = primary?.slug ? has(primary.slug) : false;

  const badgeText = destination.experienceCount > 0
    ? `${destination.experienceCount} experience${destination.experienceCount > 1 ? 's' : ''}`
    : destination.scope === 'international'
      ? 'Demo · International'
      : 'Demo · On request';

  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.45, ease: EASE_EDITORIAL, delay: (index % 4) * 0.05 }}
      data-card-theme={currentTheme?.slug || 'forest-standard'}
      className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-white shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lift"
    >
      {isFestivalActive && (
        <div
          aria-hidden="true"
          className="fx-card-accent h-1 w-full bg-gradient-to-r from-forest-900 via-mountain-600 to-forest-900"
        />
      )}
      <div className="relative aspect-[4/3] overflow-hidden bg-forest-900">
        {destination.image ? (
          <DriveImage
            src={destination.image}
            alt={destination.name}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
            sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 310px"
          />
        ) : (
          <ContourFallback label={destination.typeLabel} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/80 via-forest-950/20 to-transparent" aria-hidden />

        <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5 pr-12">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.04em] ${
              destination.experienceCount > 0
                ? 'bg-white text-forest-900 shadow-card'
                : 'bg-forest-950/80 text-sand-100 border border-white/20'
            }`}
          >
            {badgeText}
          </span>
          {primary?.difficulty && (
            <DifficultyBadge level={primary.difficulty} label={primary.difficultyLabel} />
          )}
        </div>

        {primary?.slug ? (
          <button
            type="button"
            onClick={() => toggle(primary.slug)}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${primary.title} from wishlist` : `Save ${primary.title} to wishlist`}
            className="absolute top-3 right-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white text-forest-900 shadow-card transition-transform duration-fast hover:scale-110 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/40"
          >
            <Heart size={16} className={saved ? 'fill-mountain-600 text-mountain-600' : ''} aria-hidden />
          </button>
        ) : (
          <span
            className="absolute top-3 right-3 grid h-9 w-9 place-items-center rounded-full border border-white/30 bg-forest-950/35 text-white transition-colors duration-base group-hover:bg-white group-hover:text-forest-900"
            aria-hidden
          >
            <ArrowUpRight size={16} />
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 p-4 text-white">
          <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-sand-100/85">
            <MapPin size={12} className="shrink-0 text-sky-100" aria-hidden />
            <span className="truncate">{destination.subtitle || destination.typeLabel}</span>
          </div>
          <h3 className="serif mt-1 text-[22px] font-medium leading-tight">
            <Link to={href} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">
              {destination.name}
            </Link>
          </h3>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="line-clamp-2 text-[13.5px] leading-relaxed text-muted">
          {destination.summary}
        </p>

        {(primary?.durationLabel || destination.categories.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {primary?.durationLabel && (
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-green px-2.5 py-0.5 text-[11px] font-semibold text-mountain-700">
                <Clock size={11} aria-hidden /> {primary.durationLabel}
              </span>
            )}
            {destination.categories.slice(0, primary?.durationLabel ? 2 : 3).map((cat) => (
              <span
                key={cat}
                className="rounded-full bg-mist-50 border border-line px-2.5 py-0.5 text-[11px] font-semibold text-forest-900"
              >
                {CATEGORY_LABEL[cat] || cat}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-4 flex items-center justify-between text-[12.5px] font-bold text-sky-700">
          {primary?.price != null ? (
            <span className="text-[14px] font-extrabold text-forest-900">
              {formatINR(primary.offerPrice ?? primary.price)}
              <span className="ml-1 text-[11px] font-semibold text-muted">/ person</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted">
              <Compass size={14} aria-hidden />
              {destination.typeLabel}
            </span>
          )}
          <span className="group-hover:underline">View destination →</span>
        </div>
      </div>
    </motion.article>
  );
}

function ContourFallback({ label }) {
  return (
    <div className="absolute inset-0 bg-forest-900">
      <svg className="h-full w-full text-mountain-500/45" viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <rect width="320" height="240" fill="#14251E" />
        {Array.from({ length: 8 }).map((_, i) => (
          <path
            key={i}
            d={`M-20 ${40 + i * 24} C 60 ${15 + i * 22}, 130 ${85 + i * 18}, 200 ${45 + i * 20} S 290 ${70 + i * 18}, 340 ${30 + i * 22}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
          />
        ))}
      </svg>
      <span className="sr-only">{label} placeholder artwork</span>
    </div>
  );
}
