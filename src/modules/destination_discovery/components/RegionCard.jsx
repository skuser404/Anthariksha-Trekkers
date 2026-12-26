import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mountain, BookOpen, Send, ArrowRight } from 'lucide-react';
import { queuePlannerPrefill } from '../../../lib/plannerHandoff.js';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../../design/motion.jsx';

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * One Indian state or union territory in the explorer.
 * Clean typographic layout without third-party stock photographs or credits.
 */
export default function RegionCard({ region, index = 0, festive = false, guideState = 'ready' }) {
  const navigate = useNavigate();
  const primary = region.primaryLink;
  const secondary = region.links.slice(1);

  function planTrip() {
    queuePlannerPrefill({ category: 'Trekking', destination: `${region.name}, India` });
    navigate('/contact#plan');
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.4, ease: EASE_EDITORIAL, delay: (index % 4) * 0.04 }}
      className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-white shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lift"
      data-region={region.slug}
      data-region-type={region.type}
      data-region-status={region.status}
    >
      {festive && <div aria-hidden="true" className="fx-card-accent absolute inset-x-0 top-0 z-10 h-1" />}
      <div className="bg-gradient-to-br from-forest-950 to-forest-800 px-4 py-4 text-white">
        <span className="inline-block rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-sand-100">
          {region.typeLabel}
        </span>
        <h3 className="serif mt-2.5 text-[22px] font-medium leading-tight text-white">
          {primary ? (
            <Link
              to={primary.to}
              className="outline-none after:absolute after:inset-0 after:content-[''] focus-visible:underline"
            >
              {region.name}
            </Link>
          ) : (
            region.name
          )}
        </h3>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-[13.5px] leading-relaxed text-muted">{region.description}</p>

        <ul className="mt-3 flex flex-wrap items-center gap-1.5 text-[11.5px] font-bold" aria-label={`What is available in ${region.name}`}>
          {region.tripCount > 0 && (
            <li className="inline-flex items-center gap-1 rounded-full bg-surface-green px-2.5 py-1 text-mountain-700" data-trip-count={region.tripCount}>
              <Mountain size={12} aria-hidden="true" /> {plural(region.tripCount, 'trip')} listed
            </li>
          )}
          {region.hasGuide && (
            <li className="inline-flex items-start gap-1 rounded-[14px] bg-sky-100 px-2.5 py-1 text-sky-700" data-guide-places={region.guide?.places ?? undefined}>
              <BookOpen size={12} className="mt-[3px] shrink-0" aria-hidden="true" />
              {region.guide
                ? (
                  <span>
                    <span className="whitespace-nowrap">State guide</span>{' · '}
                    <span className="whitespace-nowrap">{plural(region.guide.places, 'verified place')}</span>{' · '}
                    <span className="whitespace-nowrap">{plural(region.guide.itineraries, 'itinerary', 'itineraries')}</span>
                  </span>
                )
                : guideState === 'loading'
                  ? <span>State guide · <span className="font-semibold">counting places…</span></span>
                  : 'State guide'}
            </li>
          )}
          {region.status === 'request' && (
            <li className="rounded-full border border-line bg-mist-50 px-2.5 py-1 text-forest-900">Planned on request</li>
          )}
          {region.status === 'unavailable' && (
            <li className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-amber-800" data-state-unavailable="true">
              Currently Unavailable
            </li>
          )}
        </ul>
        {region.status === 'unavailable' && region.unavailableMessage && region.unavailableMessage !== 'Currently Unavailable' && (
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{region.unavailableMessage}</p>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
          {primary ? (
            <span className="inline-flex items-center gap-1 text-[13px] font-bold text-sky-700 group-hover:underline" aria-hidden="true">
              {primary.label} <ArrowRight size={14} />
            </span>
          ) : region.status === 'unavailable' ? null : (
            <button
              type="button"
              onClick={planTrip}
              className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-line-field bg-white px-3.5 py-1.5 text-[13px] font-bold text-forest-900 transition-colors hover:bg-surface-green outline-none focus-visible:ring-4 focus-visible:ring-sky-500/35"
            >
              <Send size={13} aria-hidden="true" /> Plan a trip<span className="sr-only"> to {region.name}</span>
            </button>
          )}
          {secondary.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="relative z-10 text-[12.5px] font-semibold text-forest-900 underline decoration-line-field underline-offset-4 hover:decoration-forest-900 outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-sm"
            >
              {l.label}<span className="sr-only"> in {region.name}</span>
            </Link>
          ))}
        </div>
      </div>
    </motion.article>
  );
}
