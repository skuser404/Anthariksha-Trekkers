import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Map as MapIcon, Globe2 } from 'lucide-react';
import { Container } from '../../../design/primitives.jsx';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../../design/motion.jsx';
import { useSiteTheme } from '../../../lib/theme.js';
import { useCatalog } from '../../../lib/catalog.js';
import ExplorerPhoto, { PhotoCredit } from '../../destination_discovery/components/ExplorerPhoto.jsx';
import { destinationPhoto } from '../../destination_discovery/data/destinationPhotos.js';
import { applyStateSettings, availableIndiaRegions, buildIndiaExplorer, internationalCountryNames } from '../../destination_discovery/data/explorerData.js';
import { useCatalogueStates } from '../../../lib/catalogueStates.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Homepage "destination explorer" pair (section key: destination_explorer).
 * Sits between the hero search panel and Trending destinations. Both cards
 * open the explorer (/destinations?view=…). The India figures count only the
 * states / UTs the explorer shows (listed trips or a verified state guide);
 * the international ones come from the destination directory.
 * In a festival theme the cards keep their photographs and layout and pick
 * up the festival accent strip and button colour.
 */
function ExploreCard({ id, eyebrow, icon: Icon, title, subtitle, cta, to, photo, chips, festive, delay = 0 }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.55, ease: EASE_EDITORIAL, delay }}
      className="group relative isolate flex h-full min-h-[380px] flex-col justify-end overflow-hidden rounded-panel bg-forest-900 text-white shadow-panel sm:min-h-[420px]"
      data-explore-card={id}
      aria-labelledby={`explore-card-${id}`}
    >
      {festive && <div aria-hidden="true" className="fx-card-accent absolute inset-x-0 top-0 z-20 h-1.5" />}
      <ExplorerPhoto
        photo={photo}
        sizes="(max-width: 768px) 94vw, (max-width: 1320px) 48vw, 640px"
        className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.04]"
      />
      <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest-950/95 via-forest-950/55 to-forest-950/10" aria-hidden="true" />

      <div className="p-6 sm:p-8">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-forest-950/40 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-sand-100 backdrop-blur-sm sm:text-[11.5px] sm:tracking-[0.14em]">
          <Icon size={13} aria-hidden="true" /> {eyebrow}
        </p>
        <h3 id={`explore-card-${id}`} className="serif mt-3 text-[32px] font-medium leading-[1.05] tracking-[-0.02em] sm:text-[38px]">
          {title}
        </h3>
        <p className="mt-2.5 max-w-md text-[15px] leading-relaxed text-white/90 sm:text-[16px]">{subtitle}</p>
        {chips.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={`${title}: highlights`}>
            {chips.map((c) => (
              <li key={c} className="rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[12px] font-semibold text-white/95 backdrop-blur-sm">
                {c}
              </li>
            ))}
          </ul>
        )}
        <Link
          to={to}
          className="btn btn-primary btn-lg mt-6 shadow-lift outline-none after:absolute after:inset-0 after:content-[''] focus-visible:ring-4 focus-visible:ring-white/60"
          data-explore-cta={id}
        >
          {cta} <ArrowRight size={17} className="transition-transform duration-base group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
        {/* Credit sits on the dark gradient (legible at every width) and above the card-wide link so its links stay clickable. */}
        <PhotoCredit photo={photo} tone="overlay" className="relative z-10 mt-4 max-w-md" />
      </div>
    </motion.article>
  );
}

export default function DestinationExplorerCards() {
  const { currentTheme } = useSiteTheme();
  const festivalDesign = currentTheme?.slug && currentTheme.slug !== 'forest-standard' ? currentTheme?.experience?.festivalDesign || '' : '';
  const countries = internationalCountryNames();
  const { experiences } = useCatalog();
  const stateSettings = useCatalogueStates();
  const india = useMemo(() => {
    const regions = availableIndiaRegions(applyStateSettings(buildIndiaExplorer(experiences), stateSettings));
    const states = regions.filter((r) => r.type === 'state').length;
    const uts = regions.length - states;
    return {
      eyebrow: [plural(states, 'state', 'states'), uts ? plural(uts, 'union territory', 'union territories') : null, 'trips & state guides']
        .filter(Boolean)
        .join(' · '),
      // Most listed trips first, then the state guides.
      chips: regions.filter((r) => r.status !== 'unavailable').sort((a, b) => b.tripCount - a.tripCount).slice(0, 4).map((r) => r.name)
    };
  }, [experiences, stateSettings]);

  return (
    <section
      aria-labelledby="explore-cards-title"
      className="relative bg-mist-50 pb-2 pt-12 sm:pt-14 lg:pt-16"
      data-home-section="destination_explorer"
      data-festival-design={festivalDesign || undefined}
    >
      <Container>
        <div className="mb-6 max-w-2xl">
          <p className="text-eyebrow font-bold uppercase text-mountain-600">Destination explorer</p>
          <h2 id="explore-cards-title" className="serif mt-2 text-[28px] font-medium leading-tight text-forest-900 sm:text-[32px]">
            Where do you want to trek next?
          </h2>
        </div>
        <ul className="grid gap-4 sm:gap-5 md:grid-cols-2">
          <li>
            <ExploreCard
              id="india"
              icon={MapIcon}
              eyebrow={india.eyebrow}
              title="Explore India"
              subtitle="Discover trekking destinations across India’s diverse landscapes."
              cta="Explore Indian States"
              to="/destinations?view=india"
              photo={destinationPhoto('card-india')}
              chips={india.chips}
              festive={Boolean(festivalDesign)}
            />
          </li>
          <li>
            <ExploreCard
              id="international"
              icon={Globe2}
              eyebrow={`${countries.length}+ destinations · worldwide on request`}
              title="International Adventures"
              subtitle="Explore breathtaking trekking and travel experiences beyond India."
              cta="Explore International Trips"
              to="/destinations?view=international"
              photo={destinationPhoto('card-international')}
              chips={countries}
              festive={Boolean(festivalDesign)}
              delay={0.08}
            />
          </li>
        </ul>
      </Container>
    </section>
  );
}
