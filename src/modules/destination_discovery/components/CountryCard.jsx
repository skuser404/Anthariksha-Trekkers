import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Globe2, ArrowUpRight, Send, Mountain } from 'lucide-react';
import ExplorerPhoto, { PhotoCredit } from './ExplorerPhoto.jsx';
import { queuePlannerPrefill } from '../../../lib/plannerHandoff.js';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../../design/motion.jsx';

/**
 * One international country from the destination directory: photograph,
 * description, links to each destination's detail page, and a planner hand-off.
 * There are no fixed international departures, so the status stays
 * "Planned on request" unless the catalogue lists trips there.
 */
export default function CountryCard({ country, index = 0, festive = false }) {
  const navigate = useNavigate();

  function planTrip() {
    queuePlannerPrefill({
      category: 'International trip',
      destination: country.destinations.length === 1 ? `${country.destinations[0].name}, ${country.countryName}` : country.countryName
    });
    navigate('/contact#plan');
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.45, ease: EASE_EDITORIAL, delay: (index % 3) * 0.05 }}
      className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-white shadow-card"
      data-country={country.id}
    >
      {festive && <div aria-hidden="true" className="fx-card-accent absolute inset-x-0 top-0 z-10 h-1" />}
      <div className="relative aspect-[16/10] overflow-hidden bg-forest-900">
        <ExplorerPhoto
          photo={country.photo}
          sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 420px"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/85 via-forest-950/10 to-transparent" aria-hidden="true" />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-forest-900 shadow-card">
          <Globe2 size={12} aria-hidden="true" /> International
        </span>
        <h3 className="serif absolute inset-x-0 bottom-0 p-4 text-[25px] font-medium leading-tight text-white">{country.name}</h3>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[14px] leading-relaxed text-muted">{country.description}</p>

        <h4 className="mt-4 text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">
          Destinations in {country.countryName}
        </h4>
        <ul className="mt-2 flex flex-col gap-1.5">
          {country.destinations.map((d) => (
            <li key={d.id}>
              <Link
                to={d.to}
                className="group/link flex items-center justify-between gap-3 rounded-field border border-line bg-mist-50 px-3 py-2 text-[13.5px] font-semibold text-forest-900 transition-colors hover:border-forest-700 hover:bg-surface-green outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
              >
                <span className="min-w-0">
                  <span className="block truncate">{d.name}</span>
                  {d.area && <span className="block text-[11.5px] font-medium text-muted">{d.area}</span>}
                </span>
                <ArrowUpRight size={15} className="shrink-0 transition-transform group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
          {country.tripCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-green px-2.5 py-1 text-[11.5px] font-bold text-mountain-700">
              <Mountain size={12} aria-hidden="true" /> {country.tripCount} {country.tripCount === 1 ? 'trip' : 'trips'} listed
            </span>
          ) : (
            <span className="rounded-full border border-line bg-mist-50 px-2.5 py-1 text-[11.5px] font-bold text-forest-900">Planned on request</span>
          )}
          <button
            type="button"
            onClick={planTrip}
            className="inline-flex items-center gap-1.5 rounded-full bg-forest-900 px-3.5 py-1.5 text-[13px] font-bold text-white transition-colors hover:bg-forest-800 outline-none focus-visible:ring-4 focus-visible:ring-sky-500/35"
          >
            <Send size={13} aria-hidden="true" /> Plan this trip<span className="sr-only"> to {country.countryName}</span>
          </button>
        </div>
        <PhotoCredit photo={country.photo} className="mt-3" />
      </div>
    </motion.article>
  );
}
