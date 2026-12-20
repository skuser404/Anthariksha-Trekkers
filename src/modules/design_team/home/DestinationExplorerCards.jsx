import { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Map as MapIcon, Globe2, MapPin, Calendar, Check, Clock } from 'lucide-react';
import { Container } from '../../../design/primitives.jsx';
import { EASE_EDITORIAL, VIEWPORT_ONCE } from '../../../design/motion.jsx';
import { useSiteTheme } from '../../../lib/theme.js';
import { useCatalog } from '../../../lib/catalog.js';
import DriveImage from '../../../components/DriveImage.jsx';
import { computeDisplayPricing, formatMoney, formatPaise } from '../../../lib/pricing.js';
import { experienceModalLinkState } from '../../../app/experienceNav.js';
import { openBooking } from '../../../components/BookingModal.jsx';
import ExplorerPhoto, { PhotoCredit } from '../../destination_discovery/components/ExplorerPhoto.jsx';
import { destinationPhoto } from '../../destination_discovery/data/destinationPhotos.js';
import { applyStateSettings, availableIndiaRegions, buildIndiaExplorer, internationalCountryNames } from '../../destination_discovery/data/explorerData.js';
import { useCatalogueStates } from '../../../lib/catalogueStates.js';

// Lower homepage featured strip shows Kudremukh and Kyatanamakki only;
// Gokarna is showcased in the upper homepage band (gokarna_ny27) and remains
// untouched in the trek catalogue, search, /experiences/gokarna and booking flows.
const INDIA_DISCOVERY_ORDER = ['kudremukh', 'kyatanamakki'];

function FeaturedIndianTrekCard({ exp, modalState }) {
  const pv = exp.pricing || computeDisplayPricing({
    priceInr: exp.price,
    offerPriceInr: exp.offerPrice,
    pricingTier: exp.pricingTier,
    trekRow: exp.raw || exp
  });
  const fmtAmount = (paise) => {
    if (paise == null) return '';
    if (!pv.currency || pv.currency === 'INR') return formatPaise(paise);
    return formatMoney(Math.round(paise / 100), pv.currency);
  };
  const isClosed = pv.availabilityStatus === 'closed';
  const isComingSoon = pv.availabilityStatus === 'coming_soon';
  const canBook = pv.bookingAllowed && !isClosed && !isComingSoon;
  const highlights = Array.isArray(exp.raw?.highlights) ? exp.raw.highlights.filter(Boolean).slice(0, 2) : [];
  const itinerary = Array.isArray(exp.raw?.itinerary) ? exp.raw.itinerary.filter(Boolean) : [];
  const routeTo = `/experiences/${exp.slug}`;

  return (
    <article
      data-testid={`india-discovery-card-${exp.slug}`}
      className="glass-card group flex h-full flex-col overflow-hidden rounded-card transition-[transform,box-shadow] duration-base hover:-translate-y-1 hover:shadow-lift"
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-forest-900">
        <DriveImage
          src={exp.image}
          alt={exp.title}
          loading="eager"
          width={800}
          sizes="(max-width: 768px) 92vw, 390px"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-forest-950/65 via-transparent to-transparent" aria-hidden="true" />
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.08em] ${
              isClosed
                ? 'bg-charcoal/90 text-white'
                : isComingSoon
                  ? 'bg-amber-900/90 text-amber-50'
                  : 'bg-emerald-700 text-white'
            }`}
          >
            {isClosed ? 'Unavailable' : isComingSoon ? 'Coming Soon' : 'Available'}
          </span>
          {exp.difficultyLabel && (
            <span className="inline-flex items-center rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-forest-900">
              {exp.difficultyLabel}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center gap-1.5 text-[12px] font-semibold text-mountain-700">
          <MapPin size={13} className="shrink-0" aria-hidden="true" />
          <span className="truncate">{exp.location}</span>
        </div>

        <h4 className="serif mt-1.5 text-[22px] font-semibold leading-snug text-forest-900">
          <Link to={routeTo} state={modalState} className="hover:underline outline-none focus-visible:underline">
            {exp.title}
          </Link>
        </h4>

        {exp.tagline && (
          <p className="mt-1.5 line-clamp-2 text-[13.5px] leading-relaxed text-muted">{exp.tagline}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold text-forest-900">
          {exp.durationLabel && (
            <span className="inline-flex items-center gap-1">
              <Clock size={12} className="text-mountain-600" aria-hidden="true" /> {exp.durationLabel}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-muted-strong">
            <Calendar size={12} className="text-mountain-600" aria-hidden="true" />
            {itinerary.length > 0
              ? `${itinerary.length}-step itinerary${itinerary[0]?.title ? ` · Starts: ${itinerary[0].title}` : ''}`
              : 'Schedule confirmed on enquiry'}
          </span>
        </div>

        {highlights.length > 0 && (
          <ul className="mt-3 space-y-1.5 text-[12.5px] text-charcoal">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <Check size={13} className="mt-0.5 shrink-0 text-mountain-600" aria-hidden="true" />
                <span className="line-clamp-1">{item}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-auto pt-4 flex flex-wrap items-end justify-between gap-2 border-t border-line">
          <div>
            {isClosed ? (
              <span className="text-[13px] font-bold text-rose-700">Currently Closed</span>
            ) : !pv.showPrice ? (
              <span className="text-[13px] font-semibold text-muted-strong">
                {isComingSoon ? 'Tariff announcing soon' : 'Price on request'}
              </span>
            ) : (
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">Starting from</div>
                <div className="flex items-baseline gap-1.5">
                  {pv.hasDiscount && (
                    <span className="text-[12px] text-muted line-through tabular-nums">{fmtAmount(pv.originalPaise)}</span>
                  )}
                  <span className="text-[18px] font-extrabold text-forest-900 tabular-nums">{fmtAmount(pv.sellingPaise)}</span>
                  <span className="text-[11.5px] text-muted">{pv.unitLabel}</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Link
              to={routeTo}
              state={modalState}
              className="inline-flex items-center gap-1 rounded-full border border-line-field bg-white px-3.5 py-1.5 text-[12.5px] font-bold text-forest-900 hover:bg-mist-50 transition-colors"
            >
              Explore
            </Link>
            {canBook && (
              <button
                type="button"
                onClick={() =>
                  openBooking({
                    id: exp.id,
                    slug: exp.slug,
                    name: exp.title,
                    region: exp.location,
                    priceInr: pv.hasPrice && pv.sellingPaise != null ? Math.round(pv.sellingPaise / 100) : exp.price,
                    originalPriceInr: exp.price,
                    durationDays: exp.durationDays,
                    departures: exp.nextDeparture ? [{ date: exp.nextDeparture.start }] : [],
                    availabilityStatus: pv.availabilityStatus,
                    bookingAllowed: pv.bookingAllowed,
                    experienceCategory: exp.experienceCategory || 'trekking',
                  })
                }
                className="inline-flex items-center gap-1 rounded-full bg-forest-900 px-3.5 py-1.5 text-[12.5px] font-bold text-white hover:bg-forest-800 transition-colors"
              >
                Book <ArrowRight size={12} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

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
  const location = useLocation();
  const modalState = experienceModalLinkState(location);
  const { currentTheme } = useSiteTheme();
  const festivalDesign = currentTheme?.slug && currentTheme.slug !== 'forest-standard' ? currentTheme?.experience?.festivalDesign || '' : '';
  const countries = internationalCountryNames();
  const { experiences } = useCatalog();
  const stateSettings = useCatalogueStates();
  const featuredIndianTreks = useMemo(
    () => INDIA_DISCOVERY_ORDER.map((slug) => experiences.find((x) => x.slug === slug || x.id === slug)).filter(Boolean),
    [experiences]
  );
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
      className="relative bg-mist-50 pb-4 pt-12 sm:pt-14 lg:pt-16"
      data-home-section="destination_explorer"
      data-festival-design={festivalDesign || undefined}
    >
      <Container>
        <div className="mb-6 max-w-2xl">
          <p className="text-eyebrow font-bold uppercase text-mountain-600">Destination explorer</p>
          <h2 id="explore-cards-title" className="serif mt-2 text-[28px] font-medium leading-tight text-forest-900 sm:text-[32px]">
            What do you want to trek next?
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

        {featuredIndianTreks.length > 0 && (
          <div className="mt-8 sm:mt-10 pt-8 border-t border-line" data-testid="india-trek-discovery">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[11.5px] font-bold uppercase tracking-[0.16em] text-mountain-600">
                  Explore India · Signature Trails
                </p>
                <h3 className="serif mt-1 text-[22px] sm:text-[26px] font-medium text-forest-900">
                  Featured Indian Trekking Destinations
                </h3>
              </div>
              <Link to="/experiences?filter=trekking" className="text-[13px] font-bold text-sky-700 hover:underline">
                View all Indian treks →
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
              {featuredIndianTreks.map((exp) => (
                <FeaturedIndianTrekCard key={exp.slug} exp={exp} modalState={modalState} />
              ))}
            </div>
          </div>
        )}
      </Container>
    </section>
  );
}
