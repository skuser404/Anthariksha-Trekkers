import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import DriveImage from '../../../components/DriveImage.jsx';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../../design/motion.jsx';

/**
 * Rich photographic activity card with uniform aspect geometry,
 * iconography, crisp typography, smooth hover scale, and navigation.
 */
export default function ActivityCard({ item, countLabel, index = 0 }) {
  const Icon = item.icon;
  return (
    <motion.li
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.5, ease: EASE_EDITORIAL, delay: (index % 4) * 0.05 }}
      className="h-full"
    >
      <Link
        to={item.to}
        className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-white shadow-card transition-[transform,box-shadow,border-color] duration-base hover:-translate-y-1 hover:border-mountain-600 hover:shadow-lift outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
      >
        <div className="relative aspect-[16/10] overflow-hidden bg-forest-900">
          <DriveImage
            src={item.image}
            alt={`${item.label} trips`}
            className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.07]"
            sizes="(max-width: 640px) 48vw, (max-width: 1024px) 25vw, 300px"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-forest-950/75 via-forest-950/20 to-transparent" aria-hidden="true" />
          <span className="absolute top-3 left-3 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-mountain-700 shadow-card transition-colors duration-base group-hover:bg-forest-900 group-hover:text-white">
            <Icon size={17} aria-hidden="true" />
          </span>
          <span className="absolute bottom-2.5 left-3 right-3 truncate text-[11.5px] font-bold uppercase tracking-[0.1em] text-sand-100">
            {countLabel}
          </span>
        </div>

        <div className="flex flex-1 flex-col p-4">
          <h3 className="text-[16px] font-bold leading-snug text-forest-900 group-hover:text-mountain-700 transition-colors">
            {item.label}
          </h3>
          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">
            {item.subtitle}
          </p>
          <span className="mt-auto pt-3 inline-flex items-center gap-1 text-[12.5px] font-bold text-mountain-700">
            Explore <ArrowRight size={13} className="transition-transform duration-base group-hover:translate-x-0.5" aria-hidden="true" />
          </span>
        </div>
      </Link>
    </motion.li>
  );
}
