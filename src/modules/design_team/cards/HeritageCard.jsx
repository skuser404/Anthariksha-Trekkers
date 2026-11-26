import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Landmark, MapPin } from 'lucide-react';
import DriveImage from '../../../components/DriveImage.jsx';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../../design/motion.jsx';

/**
 * Architectural & heritage monument discovery card.
 * Pairs verified landmark photography with scroll reveal, subtle hover zoom,
 * location metadata, short description, and a "View destination" action.
 */
export default function HeritageCard({ monument, index = 0, featured = false }) {
  const to = `/destinations/${monument.placeId}`;

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.55, ease: EASE_EDITORIAL, delay: (index % 4) * 0.06 }}
      className={`group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-white shadow-card transition-[transform,box-shadow] duration-base hover:-translate-y-1 hover:shadow-lift ${
        featured ? 'sm:col-span-2 lg:col-span-2' : ''
      }`}
    >
      <div className={`relative overflow-hidden bg-forest-900 ${featured ? 'aspect-[16/10] sm:aspect-[16/9]' : 'aspect-[4/3]'}`}>
        <DriveImage
          src={monument.image}
          alt={monument.imageAlt || monument.title}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
          sizes={featured ? '(max-width: 1024px) 100vw, 640px' : '(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 310px'}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/75 via-forest-950/15 to-transparent" aria-hidden="true" />
        <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold tracking-[0.04em] text-forest-900 shadow-card">
          <Landmark size={12} className="text-mountain-600" aria-hidden="true" />
          {monument.era}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-muted">
          <MapPin size={13} className="shrink-0 text-mountain-600" aria-hidden="true" />
          <span>{monument.location}</span>
        </div>

        <h3 className="serif mt-1.5 text-[20px] sm:text-[22px] font-medium leading-snug text-forest-900">
          <Link to={to} className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline">
            {monument.title}
          </Link>
        </h3>

        <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-muted">
          {monument.description}
        </p>

        <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-line/70 text-[13px] font-bold text-mountain-700">
          <span>View destination</span>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-surface-green text-forest-900 transition-colors duration-base group-hover:bg-forest-900 group-hover:text-white" aria-hidden="true">
            <ArrowRight size={14} className="transition-transform duration-base group-hover:translate-x-0.5" />
          </span>
        </div>
      </div>
    </motion.article>
  );
}
