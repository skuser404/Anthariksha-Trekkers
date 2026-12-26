import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Compass, MapPin } from 'lucide-react';
import { getTrekNearbyPlaces } from '../lib/trekNearbyPlaces.js';
import { explorePlaceDestinationUrl } from '../lib/exploreDestinations.js';
import DriveImage from './DriveImage.jsx';

/**
 * Compact "Explore Nearby" strip rendered on full-page trek itineraries.
 * Picks destination-accurate locations based on the trek's id & region.
 * Stops with verified destination directory records link directly in the same tab.
 */
export default function NearbyExplore({ trekId, trek = null }) {
  const places = getTrekNearbyPlaces(trekId, trek);
  if (!places || places.length === 0) return null;

  return (
    <section className="mt-12 pt-10 border-t border-line">
      <span className="eyebrow text-muted flex items-center gap-2">
        <Compass size={12} /> Explore Nearby
      </span>
      <p className="mt-3 text-sm text-muted max-w-xl leading-relaxed">
        Worth a detour on the way to or from this trek. Photo stops, temples, and quiet riverbanks.
      </p>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {places.map((p, i) => {
          const destUrl = explorePlaceDestinationUrl(p.slug);
          return (
            <motion.article
              key={p.slug}
              initial={{ opacity: 1, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.01 }}
              transition={{ duration: 0.45, ease: [0.7, 0, 0.2, 1], delay: i * 0.05 }}
              whileHover={{ y: -4 }}
              className="group relative flex flex-col overflow-hidden rounded-xl bg-mist-50 border border-line hover:border-mountain-600/50 transition-colors duration-500"
            >
              <div className="relative aspect-[5/4] overflow-hidden bg-mist-50">
                <DriveImage
                  src={p.image}
                  alt={p.name}
                  width={800}
                  sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 320px"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-[1000ms] group-hover:scale-[1.06]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
                <span className="absolute top-3 left-3 px-2 py-0.5 rounded-full bg-white text-[10px] uppercase tracking-[0.15em] text-charcoal">
                  {p.type}
                </span>
                <div className="absolute bottom-3 left-3 right-3 text-cream">
                  <div className="eyebrow text-cream/85 flex items-center gap-1.5">
                    <MapPin size={10} /> {p.region}
                  </div>
                  <h4 className="serif text-base lg:text-lg mt-0.5 leading-tight font-medium drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
                    {destUrl ? (
                      <Link
                        to={destUrl}
                        className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
                      >
                        {p.name}
                      </Link>
                    ) : (
                      p.name
                    )}
                  </h4>
                </div>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="text-[13px] text-muted leading-relaxed line-clamp-3">{p.description}</p>
                {p.highlights?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.highlights.slice(0, 3).map((h) => (
                      <span key={h} className="px-2 py-0.5 rounded-full text-[10px] uppercase tracking-[0.15em] bg-surface-green text-mountain-600 border border-mountain-600/25">
                        {h}
                      </span>
                    ))}
                  </div>
                )}
                {destUrl && (
                  <div className="mt-auto pt-3 inline-flex items-center gap-1 text-[12px] font-bold text-mountain-700 group-hover:underline" aria-hidden="true">
                    View destination <ArrowRight size={12} />
                  </div>
                )}
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
