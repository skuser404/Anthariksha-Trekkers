import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin } from 'lucide-react';
import DriveImage from '../../../components/DriveImage.jsx';

/**
 * Destination / place card. Image cards for places we have photos of;
 * a typographic contour card otherwise (no stock imagery is invented).
 *
 * badge: short status text, e.g. "8 experiences" or "Planned on request"
 */
export default function FeaturedDestinationCard({ title, subtitle, image, to, badge, size = 'md', description, fill = false }) {
  const tall = size === 'lg';
  // `fill` = stretch to the grid cell on desktop (bento layouts)
  const shape = tall
    ? 'aspect-[16/11] lg:aspect-auto lg:h-full'
    : fill
      ? 'aspect-[4/5] lg:aspect-auto lg:h-full'
      : 'aspect-[4/5]';
  return (
    <Link
      to={to}
      className={`group relative block overflow-hidden rounded-card bg-forest-900 text-white outline-none focus-visible:ring-4 focus-visible:ring-sky-500/50 ${shape}`}
    >
      <DriveImage
        src={image || '/images/web/ridge-peak-1600.webp'}
        alt={title ? `${title} scenic trek backdrop` : ''}
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.06]"
        sizes="(max-width: 640px) 82vw, 320px"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-forest-950/90 via-forest-950/25 to-transparent" aria-hidden />
      {badge && (
        <span className="absolute top-3 left-3 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-bold text-forest-900 shadow-card">{badge}</span>
      )}
      <span className="absolute top-3 right-3 h-9 w-9 grid place-items-center rounded-full bg-forest-950/35 border border-white/30 transition-all group-hover:bg-white group-hover:text-forest-900" aria-hidden>
        <ArrowUpRight size={17} />
      </span>
      <div className="absolute inset-x-0 bottom-0 p-4 lg:p-5">
        {subtitle && (
          <div className="flex items-center gap-1.5 text-[12px] font-semibold text-sand-100/80">
            <MapPin size={12} aria-hidden /> {subtitle}
          </div>
        )}
        <h3 className={`serif mt-1 font-medium leading-tight ${tall ? 'text-[28px] lg:text-[34px]' : 'text-[22px]'}`}>{title}</h3>
        {description && <p className="mt-1.5 text-[13px] leading-snug text-sand-100/75 line-clamp-2">{description}</p>}
      </div>
    </Link>
  );
}
