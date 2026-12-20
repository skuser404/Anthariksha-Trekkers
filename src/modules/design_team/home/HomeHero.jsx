import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useScroll, useTransform, useReducedMotion } from 'framer-motion';
import { ShieldCheck, Users, Bus, ArrowRight, Compass } from 'lucide-react';
import AdventureSearchPanel from '../search/AdventureSearchPanel.jsx';
import { Container } from '../../../design/primitives.jsx';
import { CloudMistLayer, SunriseAtmosphere, EASE_EDITORIAL } from '../../../design/motion.jsx';
import { useSiteSettings } from '../../../lib/cms.js';
import { useSiteTheme } from '../../../lib/theme.js';
import { localVariants } from '../../../lib/media.js';

const HERO = '/images/web/green-ridge-1600.webp';
const HERO_SMALL = '/images/web/green-ridge-800.webp';

/**
 * Full-bleed immersive Western Ghats mountain hero + overlapping search panel.
 * Edge-to-edge full browser width with subtle parallax, gentle background zoom,
 * slow-drifting clouds, atmospheric mist, and natural sunrise warmth.
 */
export default function HomeHero({ category, onCategoryChange }) {
  const settings = useSiteSettings();
  // Theme Studio may override the hero photo for a festival (validated https URL from controlled storage).
  const heroOverride = useSiteTheme().currentTheme?.heroImage || null;
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', reduce ? '0%' : '12%']);

  return (
    <section ref={ref} aria-labelledby="hero-title" className="relative bg-mist-50 pt-header">
      <div className="relative isolate w-full overflow-hidden bg-forest-950 text-white min-h-[540px] sm:min-h-[600px] lg:min-h-[660px]">
        {/* Parallax + slow atmospheric zoom layer */}
        <motion.div style={{ y }} className="absolute inset-0 -z-20 h-[116%] w-full will-change-transform">
          <img
            src={heroOverride || HERO}
            srcSet={heroOverride ? localVariants(heroOverride)?.srcSet : `${HERO_SMALL} 800w, ${HERO} 1600w`}
            sizes="100vw"
            alt="Western Ghats emerald mountain ridgeline rising above swirling morning clouds"
            fetchpriority="high"
            className={`h-full w-full object-cover object-center ${reduce ? '' : 'animate-hero-zoom'}`}
          />
        </motion.div>

        {/* Natural morning sunrise tint & drifting mountain mist/clouds */}
        <SunriseAtmosphere className="-z-10" />
        <CloudMistLayer tone="dark" className="-z-10" />

        {/* Directional dark forest scrims guaranteeing high typography contrast */}
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-forest-950/85 via-forest-950/50 to-forest-950/15" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-3/5 bg-gradient-to-t from-forest-950/85 via-forest-950/35 to-transparent" aria-hidden />

        <Container className="relative pt-12 sm:pt-16 lg:pt-20 pb-28 sm:pb-36 lg:pb-44">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, ease: EASE_EDITORIAL }}
            className="max-w-2xl"
          >
            <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-forest-950/45 px-3.5 py-1.5 text-[12px] font-semibold tracking-[0.06em] text-white">
              <span className="h-1.5 w-1.5 rounded-full bg-sand-100" aria-hidden /> {settings.hero_eyebrow}
            </p>
            <h1 id="hero-title" className="serif mt-5 text-[40px] sm:text-[58px] lg:text-[74px] leading-[0.98] tracking-[-0.03em] font-medium drop-shadow-[0_4px_24px_rgba(0,0,0,0.35)]">
              {settings.hero_headline === 'Born to Trek. Built to Explore.' ? (
                <>
                  Born to Trek.
                  <br />
                  <em className="italic font-light text-sand-100">Built to Explore.</em>
                </>
              ) : (
                settings.hero_headline
              )}
            </h1>
            <p className="mt-5 max-w-xl text-[15.5px] sm:text-[17.5px] leading-relaxed text-white/95">
              {settings.hero_subline}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/experiences" className="group btn btn-on-dark btn-lg shadow-lift">
                Explore treks <ArrowRight size={16} className="transition-transform duration-base group-hover:translate-x-0.5" aria-hidden />
              </Link>
              <Link to="/contact#plan" className="btn btn-outline-on-dark btn-lg bg-forest-950/30">
                <Compass size={16} aria-hidden /> Plan a custom trip
              </Link>
            </div>
          </motion.div>

          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.7 }}
            className="mt-8 hidden sm:flex flex-wrap gap-x-6 gap-y-2 text-[13px] font-semibold text-white/90"
          >
            <li className="inline-flex items-center gap-2"><Users size={15} className="text-sand-100" aria-hidden /> Small groups</li>
            <li className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-sand-100" aria-hidden /> Certified trek leads</li>
            <li className="inline-flex items-center gap-2"><Bus size={15} className="text-sand-100" aria-hidden /> Pickup from Bangalore</li>
          </motion.ul>
        </Container>
      </div>

      <Container id="search" className="relative z-20 -mt-20 sm:-mt-24 lg:-mt-28 scroll-mt-24">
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
    </section>
  );
}
