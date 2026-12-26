/**
 * FestivalSceneHero — the illustrated homepage hero for a festival theme.
 *
 * Same building blocks as the standard hero (HomeHero.jsx): one h1, the
 * overlapping AdventureSearchPanel (id="search") and honest trust points, but
 * dressed in the festival's own drawn scene (FestivalScene.jsx), ribbon,
 * colours, garland and particles.
 *
 * Layouts (theme.experience.heroScene), drawn behind the text from 1280px:
 *   split    — text left, scene props right
 *   centered — centred text between two prop groups
 *   panorama — text across the top, a wide landscape below
 * Below 1280px the text sits on the scene's sky and the props follow in a
 * drawn "stage" strip, so phones and tablets get the full scene too.
 *
 * The wide art box keeps the scene's 16:7 shape (index.css .fx-art), so the
 * props stay at the same place across the width however tall the text gets;
 * extra height above it is filled with the sky's top colour.
 *
 * Text colours come from heroTreatment(): every combination is checked to
 * keep body text at ≥ 4.6:1 and the accent line at ≥ 3.6:1 (large text).
 * Content (copy, links) is the theme's own sanitised experience config; the
 * trust points repeat claims the site already makes elsewhere.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Bus, CalendarDays, Compass, Headphones, Home as HomeIcon, Leaf, ShieldCheck, Users } from 'lucide-react';
import AdventureSearchPanel from '../design_team/search/AdventureSearchPanel.jsx';
import { Container } from '../../design/primitives.jsx';
import { EASE_EDITORIAL } from '../../design/motion.jsx';
import { FestivalIcon, FestivalParticles } from './festival/ornaments.jsx';
import { heroTreatment } from './festival/sceneColours.js';
import { festivalDesignById } from '../../lib/festivalDesigns.js';
import { localVariants } from '../../lib/media.js';
import { computeCountdownParts, isSafeThemeImageUrl } from '../../lib/themeCore.js';
import { useRegionalFestival } from '../../hooks/useRegionalFestival.js';
import FestivalGreetingRotator from '../../components/FestivalGreetingRotator.jsx';

const TRUST = [
  { icon: Compass, label: 'Curated Trek Experiences' },
  { icon: ShieldCheck, label: 'Safe & Guided Treks' },
  { icon: Users, label: 'Expert Trek Leads' },
  { icon: HomeIcon, label: 'Quality Camps & Stays' },
  { icon: Leaf, label: 'Sustainable Travel' },
  { icon: Headphones, label: '24x7 Trip Support' }
];

// Full class names (Tailwind only keeps classes it can see in the source).
const WIDE = { show: 'hidden xl:block', hide: 'xl:hidden', minH: 'xl:min-h-[700px] 2xl:min-h-[780px]' };
// split: centred vertically beside the art; centered: middle; panorama: top.
const FLEX = { split: 'xl:flex xl:items-center', centered: 'xl:flex xl:items-center', panorama: 'xl:flex xl:items-start' };
// Bottom padding on wide screens: room for the overlapping search panel; the
// panorama also keeps its text above the props (index.css .fx-pano-pad).
const PAD = { split: 'xl:pt-14 xl:pb-40', centered: 'xl:pt-14 xl:pb-40', panorama: 'xl:pt-14 fx-pano-pad' };
const COPY_WIDTH = {
  split: 'max-w-[600px] text-center sm:text-left',
  centered: 'mx-auto max-w-[720px] xl:max-w-[600px] 2xl:max-w-[720px] text-center',
  panorama: 'mx-auto max-w-[720px] xl:max-w-[860px] text-center'
};

const COUNTDOWN_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;

/** Small live countdown; shown only in the last 45 days before the target. */
function CountdownPill({ targetIso, tone }) {
  const target = targetIso ? Date.parse(targetIso) : NaN;
  const [now, setNow] = useState(() => Date.now());
  const live = Number.isFinite(target) && target > now && target - now <= COUNTDOWN_WINDOW_MS;
  useEffect(() => {
    if (!live) return undefined;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [live]);
  if (!live) return null;
  const parts = computeCountdownParts(targetIso, now);
  return (
    <p
      data-testid="festival-countdown"
      className={`mt-5 inline-flex flex-col sm:flex-row items-center gap-0.5 sm:gap-3 rounded-2xl sm:rounded-full px-4 py-2 text-[12.5px] sm:text-[13px] font-semibold tabular-nums max-w-[calc(100%-3.5rem)] sm:max-w-none ${tone === 'dark' ? 'bg-black/35 text-white' : 'bg-white/80 text-charcoal'}`}
    >
      <span className="uppercase tracking-[0.14em] text-[10px] sm:text-[11px] font-bold">Countdown · IST</span>
      <span aria-live="off">{parts.days}d {parts.hours}h {parts.minutes}m {parts.seconds}s</span>
    </p>
  );
}

function Ribbon({ icon, children }) {
  const pictorial = icon === 'santa_hat' || icon === 'holly';
  return (
    <p className="fx-ribbon relative inline-flex items-center gap-2 py-1.5 pl-5 pr-6 text-[11.5px] sm:text-[12px] font-bold uppercase tracking-[0.14em] text-white">
      {pictorial ? (
        <span className="absolute -left-3 -top-3 drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]" aria-hidden="true"><FestivalIcon name={icon} size={30} /></span>
      ) : (
        <FestivalIcon name={icon} size={15} strokeWidth={2.2} />
      )}
      <span className={pictorial ? 'pl-3' : ''}>{children}</span>
    </p>
  );
}

export default function FestivalSceneHero({ theme, category, onCategoryChange }) {
  const regional = useRegionalFestival();
  const exp = (theme && theme.experience) || {};
  const design = festivalDesignById(exp.festivalDesign);
  const layout = ['split', 'centered', 'panorama'].includes(exp.heroScene) ? exp.heroScene : 'split';
  const palette = exp.palette || (design && design.palette) || null;
  const look = useMemo(() => (design ? heroTreatment(design, palette) : null), [design, palette]);
  if (!design || !look) return null;

  const dark = look.tone === 'dark';
  const centredText = layout !== 'split';
  const headline = exp.heroHeadline || theme.name;
  const accent = exp.heroHeadlineAccent || '';
  const displayTitle = headline.length <= 18 && Boolean(accent);
  const showCountdown = exp.layoutArchetype === 'centered_celebration_countdown' && Boolean(exp.countdownTargetIso);
  const primaryTo = exp.heroCtaPrimaryTo || '/explore';
  const secondaryTo = exp.heroCtaSecondaryTo || '';
  const fallbackPhotoByTheme = (() => {
    const k = `${theme?.slug || ''} ${exp?.occasion || ''}`.toLowerCase();
    if (k.includes('christmas') || k.includes('winter') || k.includes('himalaya') || k.includes('snow')) return '/images/treks/kuari-pass.jpg';
    if (k.includes('pongal') || k.includes('tamil')) return '/images/destinations/tamil-nadu.jpg';
    if (k.includes('onam') || k.includes('kerala')) return '/images/destinations/kerala.jpg';
    if (k.includes('monsoon') || k.includes('waterfall')) return '/images/treks/dudhsagar.jpg';
    if (k.includes('new_year') || k.includes('new-year') || k.includes('diwali') || k.includes('sunrise')) return '/images/web/hero-sunrise-1600.webp';
    return '/images/web/ridge-peak-1600.webp';
  })();
  const photoSrc = theme?.heroImage && isSafeThemeImageUrl(theme.heroImage) ? theme.heroImage : fallbackPhotoByTheme;
  const headerRgb = (() => {
    const hex = String(palette?.header || design?.palette?.header || '#0B1A33').replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(hex)) return '10, 22, 46';
    const r = Math.min(48, Math.round(parseInt(hex.slice(0, 2), 16) * 0.55));
    const g = Math.min(48, Math.round(parseInt(hex.slice(2, 4), 16) * 0.55));
    const b = Math.min(54, Math.round(parseInt(hex.slice(4, 6), 16) * 0.55));
    return `${r}, ${g}, ${b}`;
  })();
  const photoBgStyle = `linear-gradient(100deg, rgba(${headerRgb}, 0.88) 0%, rgba(${headerRgb}, 0.66) 46%, rgba(${headerRgb}, 0.22) 78%, rgba(${headerRgb}, 0.14) 100%)`;

  const style = {
    '--fx-ink': photoSrc ? '#FFFFFF' : look.ink,
    '--fx-accent': photoSrc ? (String(exp.festivalDesign || '').includes('pongal') ? '#FACC15' : '#FFD166') : look.accent,
    '--fx-veil': look.wideVeil,
    '--fx-veil-compact': look.compactVeil,
    '--fx-sky-top': photoSrc ? (palette?.header || '#0B1A33') : look.skyTop,
    '--fx-sky-join': photoSrc ? (palette?.band || palette?.header || '#102447') : look.skyJoin,
    '--fx-ground': look.ground
  };

  return (
    <section
      aria-labelledby="hero-title"
      data-hero-archetype={photoSrc ? 'festival_photo_hero' : 'festival_scene'}
      data-hero-scene={layout}
      data-festival-design={exp.festivalDesign}
      className="relative bg-mist-50 pt-header"
    >
      <div
        className={`fx-hero relative isolate w-full overflow-hidden ${WIDE.minH} ${FLEX[layout]}`}
        data-tone={photoSrc ? 'dark' : look.tone}
        data-layout={layout}
        style={style}
      >
        <img
          src={photoSrc}
          srcSet={localVariants(photoSrc)?.srcSet}
          sizes="100vw"
          alt={`${theme?.name || 'Festival'} panoramic mountain landscape`}
          fetchpriority="high"
          onError={(e) => {
            if (!e.currentTarget.dataset.fallbackApplied) {
              e.currentTarget.dataset.fallbackApplied = '1';
              e.currentTarget.removeAttribute('srcset');
              e.currentTarget.src = '/images/web/ridge-peak-1600.webp';
            }
          }}
          className="absolute inset-0 -z-20 h-full w-full object-cover object-[72%_center] sm:object-center"
        />
        <div className="absolute inset-0 -z-10 sm:hidden" style={{ background: `linear-gradient(180deg, rgba(${headerRgb}, 0.42) 0%, rgba(${headerRgb}, 0.68) 48%, rgba(${headerRgb}, 0.88) 100%)` }} aria-hidden="true" />
        <div className="absolute inset-0 -z-10 hidden sm:block" style={{ background: photoBgStyle }} aria-hidden="true" />
        <div className="absolute inset-x-0 bottom-0 h-32 -z-10 bg-gradient-to-t from-black/55 to-transparent" aria-hidden="true" />
        <FestivalParticles kind={design.scene.particles} effect={exp.animationEffect} pal={palette} />

        <div className={`${photoSrc ? 'relative w-full' : 'fx-hero-text relative w-full'}`}>
          <Container className={`relative pt-[76px] sm:pt-16 pb-28 sm:pb-28 xl:pb-40 ${PAD[layout]}`}>
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: EASE_EDITORIAL }}
              className={`fx-hero-copy ${COPY_WIDTH[layout]}`}
            >
              {exp.heroEyebrow && <Ribbon icon={design.ribbonIcon}>{exp.heroEyebrow}</Ribbon>}

              {regional.hasActiveFestival && regional.greetings.length > 0 && (
                <FestivalGreetingRotator
                  greetings={regional.greetings}
                  region={regional.region}
                  onRegionChange={regional.setRegion}
                  variant="hero"
                  showRegionSwitcher
                />
              )}

              <h1 id="hero-title" className="fx-hero-title serif mt-5 font-semibold tracking-[-0.02em]">
                {displayTitle ? (
                  <>
                    <span className="fx-display block italic font-semibold text-[42px] sm:text-[58px] lg:text-[72px] leading-[0.98]">{headline}</span>
                    <span className="fx-accent mt-3 block font-semibold text-[22px] sm:text-[28px] lg:text-[32px] leading-[1.18]">{accent}</span>
                  </>
                ) : (
                  <>
                    <span className="block text-[34px] sm:text-[48px] lg:text-[58px] leading-[1.04]">{headline}</span>
                    {accent && <span className="fx-accent block italic text-[30px] sm:text-[42px] lg:text-[52px] leading-[1.08]">{accent}</span>}
                  </>
                )}
              </h1>

              {exp.heroSubline && (
                <p className={`fx-hero-sub mt-4 text-[15.5px] sm:text-[17px] leading-relaxed ${centredText ? 'mx-auto max-w-2xl' : 'max-w-xl mx-auto sm:mx-0'}`}>
                  {exp.heroSubline}
                </p>
              )}

              {Array.isArray(exp.heroChips) && exp.heroChips.length > 0 && (
                <ul className={`mt-5 flex flex-wrap gap-2 ${centredText ? 'justify-center' : 'justify-center sm:justify-start'}`} aria-label="Highlights">
                  {exp.heroChips.map((chip) => (
                    <li key={chip} className="fx-chip rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold">{chip}</li>
                  ))}
                </ul>
              )}

              <div className={`mt-7 flex flex-wrap gap-3 ${centredText ? 'justify-center' : 'justify-center sm:justify-start'}`}>
                <Link to={primaryTo} className="fx-cta group btn btn-lg shadow-lift">
                  {exp.heroCtaPrimary || 'Explore treks'}
                  <ArrowRight size={16} className="transition-transform duration-base group-hover:translate-x-0.5" aria-hidden />
                </Link>
                {secondaryTo && exp.heroCtaSecondary && (
                  <Link to={secondaryTo} className={`btn btn-lg ${photoSrc || dark ? 'btn-on-dark' : 'fx-cta-outline'}`}>
                    {exp.heroCtaSecondary}
                  </Link>
                )}
              </div>

              {showCountdown && <CountdownPill targetIso={exp.countdownTargetIso} tone={photoSrc ? 'dark' : look.tone} />}
            </motion.div>
          </Container>
        </div>

      {/* Authentic photographic backdrop renders responsively across all viewports; no illustrated strip fallback. */}
      </div>

      <Container id="search" className="relative z-20 -mt-20 sm:-mt-24 lg:-mt-28 scroll-mt-header-gap">
        <motion.div
          className="mx-0 sm:mx-4 lg:mx-8"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.12, ease: EASE_EDITORIAL }}
        >
          <h2 className="sr-only">Search adventures</h2>
          <AdventureSearchPanel initialCategory={category} onCategoryChange={onCategoryChange} idPrefix="home" />
        </motion.div>
      </Container>

      <Container className="relative pt-5">
        <ul className="fx-trust grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3" aria-label="Why trek with Anthariksha">
          {TRUST.map(({ icon: Icon, label }) => (
            <li key={label} className="glass-card flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-[12px] sm:text-[13px] font-semibold text-charcoal">
              <span className="fx-trust-icon grid h-8 w-8 shrink-0 place-items-center rounded-full text-white" aria-hidden="true">
                <Icon size={15} />
              </span>
              {label}
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
