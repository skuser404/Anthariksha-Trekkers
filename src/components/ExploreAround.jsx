import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, Compass, ArrowRight } from 'lucide-react';
import { EXPLORE_PLACES } from '../lib/explorePlaces.js';
import { explorePlaceDestinationUrl } from '../lib/exploreDestinations.js';
import DriveImage from './DriveImage.jsx';

/** Nearby stops (temples, estates, bridges, waterfalls) — light editorial grid. */
export default function ExploreAround() {
  const places = EXPLORE_PLACES;

  return (
    <section id="explore-around" aria-labelledby="explore-around-title" className="bg-white py-section-sm lg:py-section border-t border-line">
      <div className="mx-auto w-full max-w-container px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
          className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-8 lg:mb-10"
        >
          <div>
            <span className="eyebrow-brand inline-flex items-center gap-2">
              <Compass size={13} aria-hidden /> Explore around
            </span>
            <h2 id="explore-around-title" className="serif mt-3 text-[32px] sm:text-h2 font-medium text-forest-900">
              Beyond the summit, <em className="italic text-mountain-600">a thousand stops.</em>
            </h2>
          </div>
          <p className="max-w-md text-body text-muted">
            Temples, tea estates, suspension bridges and waterfalls — places worth stopping for
            on the way to or from every Western Ghats trek.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6">
          {places.map((p, i) => {
            const destUrl = explorePlaceDestinationUrl(p.slug);
            return (
              <motion.article
                key={p.slug}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.55, ease: [0.2, 0.8, 0.2, 1], delay: (i % 3) * 0.06 }}
                className="group relative flex flex-col overflow-hidden rounded-card bg-white border border-line shadow-card hover:shadow-lift hover:-translate-y-1 transition-[transform,box-shadow] duration-base"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-surface-stone">
                  <DriveImage
                    src={p.image}
                    alt={p.name}
                    className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                  />
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white text-[11px] font-bold uppercase tracking-[0.12em] text-forest-900 shadow-card">
                    {p.type}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5 lg:p-6">
                  <div className="flex items-center gap-1.5 text-[12.5px] font-semibold text-muted">
                    <MapPin size={13} className="text-sky-500" aria-hidden /> {p.region}
                  </div>
                  <h3 className="serif text-[22px] mt-1.5 font-medium leading-tight text-forest-900">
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
                  </h3>
                  <p className="mt-2 text-small text-muted">{p.description}</p>
                  {p.highlights?.length > 0 && (
                    <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={`${p.name} highlights`}>
                      {p.highlights.slice(0, 4).map((h) => (
                        <li key={h} className="px-2.5 py-1 rounded-full text-[11.5px] font-semibold bg-surface-green text-mountain-700">
                          {h}
                        </li>
                      ))}
                    </ul>
                  )}
                  {destUrl && (
                    <div className="mt-auto pt-4 inline-flex items-center gap-1 text-[13px] font-bold text-mountain-700 group-hover:underline" aria-hidden="true">
                      View destination <ArrowRight size={13} className="transition-transform duration-base group-hover:translate-x-0.5" />
                    </div>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
