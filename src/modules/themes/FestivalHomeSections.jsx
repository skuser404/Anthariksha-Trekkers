/**
 * Homepage sections that only appear while a festival design is live:
 *   FestivalCategoryCards — eight trip-type shortcuts in the festival colours
 *   FestivalStateBand     — "Explore India by State" on the festival band colour
 * Every link is a real route (src/lib/festivalDesigns.js FESTIVAL_LINKS and
 * the state landing pages in AppRouter.jsx). No prices, ratings or counts.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, MapPin } from 'lucide-react';
import { Container, SectionHeader } from '../../design/primitives.jsx';
import { FestivalBandArt, FestivalIcon, bandArtAnchor, bandArtHeight } from './festival/ornaments.jsx';
import { festivalDesignById } from '../../lib/festivalDesigns.js';
import { useSiteTheme } from '../../lib/theme.js';

export const FESTIVAL_STATES = [
  { name: 'Karnataka', to: '/destinations?place=in-ka', image: '/images/web/green-ridge-800.webp', blurb: 'Western Ghats ridges, coffee valleys & cloud peaks' },
  { name: 'Tamil Nadu', to: '/tamil-nadu', image: '/images/destinations/tamil-nadu.jpg', blurb: 'Nilgiris, Kodaikanal hills & Chola temple trails' },
  { name: 'Kerala', to: '/kerala', image: '/images/destinations/kerala.jpg', blurb: 'Backwaters, Munnar tea estates & rainforest peaks' },
  { name: 'Maharashtra', to: '/maharashtra', image: '/images/destinations/maharashtra.jpg', blurb: 'Sahyadri forts, Konkan Kada & monsoon drops' },
  { name: 'Uttarakhand', to: '/destinations?place=in-uk', image: '/images/destinations/uttarakhand.jpg', blurb: 'High Himalayan meadows, alpine lakes & snow passes' },
  { name: 'Himachal', to: '/destinations?place=in-hp', image: '/images/destinations/himachal.jpg', blurb: 'Dhauladhar snow ridges, cedar forests & winter camps' }
];

const CATEGORY_ICON_TONES = {
  snowflake: { bg: '#E0F2FE', fg: '#0369A1' },
  mountain: { bg: '#DBEAFE', fg: '#1D4ED8' },
  santa_hat: { bg: '#FEE2E2', fg: '#B91C1C' },
  holly: { bg: '#FEE2E2', fg: '#B91C1C' },
  firework: { bg: '#FFEDD5', fg: '#C2410C' },
  rain: { bg: '#CCFBF1', fg: '#0F766E' },
  compass: { bg: '#FEF3C7', fg: '#B45309' },
  users: { bg: '#E0E7FF', fg: '#3730A3' },
  briefcase: { bg: '#EDE9FE', fg: '#5B21B6' },
  pot: { bg: '#FFEDD5', fg: '#C2410C' },
  diya: { bg: '#FEF3C7', fg: '#B45309' },
  kite: { bg: '#DBEAFE', fg: '#1D4ED8' },
  tricolour: { bg: '#DCFCE7', fg: '#15803D' },
  lotus: { bg: '#FCE7F3', fg: '#9D174D' },
  lantern: { bg: '#FEF3C7', fg: '#B45309' },
  sparkles: { bg: '#FEF3C7', fg: '#B45309' }
};

function useFestival() {
  const { currentTheme } = useSiteTheme();
  const exp = (currentTheme && currentTheme.experience) || {};
  const design = festivalDesignById(exp.festivalDesign);
  return { theme: currentTheme, exp, design, palette: exp.palette || (design && design.palette) || null };
}

/**
 * The eight cards with one marked as featured: the theme's featuredCategoryLabel
 * when set (a label not in the recipe becomes the first card), else the recipe's.
 */
export function festivalCategoryCards(design, exp = {}) {
  const cards = (design && Array.isArray(design.categoryCards) ? design.categoryCards : []).slice(0, 8);
  const label = String(exp.featuredCategoryLabel || '').trim();
  if (!label) return cards.map((c) => ({ ...c, featured: Boolean(c.featured) }));
  const idx = cards.findIndex((c) => c.label.toLowerCase() === label.toLowerCase());
  if (idx >= 0) {
    return cards.map((c, i) => ({ ...c, featured: i === idx, to: i === idx && exp.featuredCategoryTo ? exp.featuredCategoryTo : c.to }));
  }
  const first = {
    label,
    to: exp.featuredCategoryTo || exp.heroCtaPrimaryTo || (cards[0] && cards[0].to) || '/explore',
    icon: (cards[0] && cards[0].icon) || 'sparkles',
    featured: true
  };
  return [first, ...cards.map((c) => ({ ...c, featured: false }))].slice(0, 8);
}

export function FestivalCategoryCards() {
  const { exp, design } = useFestival();
  const [selectedLabel, setSelectedLabel] = useState('');
  if (!design) return null;
  const cards = festivalCategoryCards(design, exp);
  if (!cards.length) return null;
  return (
    <section aria-labelledby="festival-categories-title" className="fx-categories relative bg-mist-50 pt-8 pb-4 lg:pt-10" data-festival-design={exp.festivalDesign}>
      <Container>
        <h2 id="festival-categories-title" className="sr-only">Browse trips by type</h2>
        <ul className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-2 scrollbar-none lg:grid lg:grid-cols-8 lg:overflow-visible lg:pb-0 sm:gap-3">
          {cards.map((card) => {
            const isActive = selectedLabel ? selectedLabel === card.label : Boolean(card.featured);
            const tone = CATEGORY_ICON_TONES[card.icon];
            return (
              <li key={`${card.label}-${card.to}`} className="min-w-[116px] shrink-0 snap-start lg:min-w-0">
                <Link
                  to={card.to}
                  onClick={() => setSelectedLabel(card.label)}
                  aria-current={isActive ? 'true' : undefined}
                  className={`fx-cat group flex h-full flex-col items-center gap-2 rounded-2xl border px-2 py-3.5 sm:py-4 text-center text-[12px] sm:text-[13px] font-semibold leading-tight transition-colors duration-base ${isActive ? 'fx-cat-featured' : ''}`}
                >
                  <span
                    className="fx-cat-icon grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-full transition-transform duration-base group-hover:scale-105"
                    style={!isActive && tone ? { backgroundColor: tone.bg, color: tone.fg } : undefined}
                    aria-hidden="true"
                  >
                    <FestivalIcon name={card.icon} size={19} />
                  </span>
                  {card.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </Container>
    </section>
  );
}

export function FestivalStateBand() {
  const { exp, design, palette } = useFestival();
  if (!design) return null;
  const art = design.bandDecor;
  const anchor = bandArtAnchor(art);
  const artH = bandArtHeight(art);
  const top = anchor === 'top';
  return (
    <section aria-labelledby="festival-states-title" className="fx-state-band relative overflow-hidden text-white" data-festival-design={exp.festivalDesign}>
      {artH > 0 && (
        <div className={`pointer-events-none absolute inset-x-0 ${top ? 'top-0' : 'bottom-0'}`} aria-hidden="true">
          <FestivalBandArt kind={art} pal={palette} className="block" />
        </div>
      )}
      <Container
        className="relative z-10 py-section-sm lg:py-section"
        style={artH > 0 ? (top ? { paddingTop: `calc(${artH}px + 1.5rem)` } : { paddingBottom: `calc(${artH}px + 1.25rem)` }) : undefined}
      >
        <SectionHeader
          tone="dark"
          id="festival-states-title"
          eyebrow="Destinations across India"
          title="Explore India by State"
          intro="Discover iconic treks, hidden trails and stunning landscapes across India."
          action={{ to: '/destinations', label: 'All destinations' }}
        />
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {FESTIVAL_STATES.map((s) => (
            <li key={s.name}>
              <Link to={s.to} className="fx-state-card group relative isolate flex aspect-[4/5] flex-col justify-end overflow-hidden rounded-2xl border border-white/20 bg-black/30 p-4 transition-transform duration-base hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40">
                <img
                  src={s.image}
                  alt={`${s.name} scenic mountain trail`}
                  loading="lazy"
                  className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/45 to-transparent" aria-hidden="true" />
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-amber-200">
                  <MapPin size={12} className="fx-state-pin shrink-0" aria-hidden="true" /> India
                </div>
                <span className="serif mt-1 text-[19px] font-semibold leading-tight text-white">{s.name}</span>
                <span className="mt-1 text-[12px] leading-snug text-white/80 line-clamp-2">{s.blurb}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
