import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, Compass, Mountain, ShieldCheck } from 'lucide-react';
import { Container } from '../../design/primitives.jsx';
import AdventureSearchPanel from '../design_team/search/AdventureSearchPanel.jsx';
import HomeHero from '../design_team/home/HomeHero.jsx';
import FestivalSceneHero from './FestivalSceneHero.jsx';
import { CountdownWidget } from './ThemeDecorations.jsx';
import { useSiteTheme } from '../../lib/theme.js';
import { localVariants } from '../../lib/media.js';

const SAFE_HERO_FALLBACK = '/images/web/green-ridge-1600.webp';

function HeroPhotoBackdrop({ src, alt, overlayClass }) {
  const [imgSrc, setImgSrc] = React.useState(src || SAFE_HERO_FALLBACK);
  React.useEffect(() => {
    setImgSrc(src || SAFE_HERO_FALLBACK);
  }, [src]);

  return (
    <>
      <img
        src={imgSrc}
        srcSet={localVariants(imgSrc)?.srcSet}
        sizes="100vw"
        onError={() => {
          if (imgSrc !== SAFE_HERO_FALLBACK) setImgSrc(SAFE_HERO_FALLBACK);
        }}
        alt={alt}
        fetchpriority="high"
        className="absolute inset-0 -z-20 h-full w-full object-cover object-center"
      />
      <div className={`absolute inset-0 -z-10 ${overlayClass}`} aria-hidden="true" />
    </>
  );
}

/**
 * Multi-architecture Festival & Seasonal Hero Engine.
 * Default / editorial_left preserves the signature Western Ghats HomeHero.
 * Festive & seasonal themes render completely distinct visual compositions across
 * mobile, tablet, and desktop.
 */
export default function ExperienceHero({ category, onCategoryChange }) {
  const { currentTheme } = useSiteTheme();
  const exp = currentTheme?.experience || {};
  const archetype = exp.layoutArchetype || 'editorial_left';
  const heroSrc = currentTheme?.heroImage || SAFE_HERO_FALLBACK;

  // Festival themes with an illustrated scene (festivalDesign + heroScene) get the
  // drawn festival hero. Seasonal campaigns keep heroScene 'off' and fall through.
  if (exp.festivalDesign && exp.heroScene && exp.heroScene !== 'off' && currentTheme?.slug !== 'forest-standard') {
    return <FestivalSceneHero theme={currentTheme} category={category} onCategoryChange={onCategoryChange} />;
  }

  // Forest Standard & editorial variants preserve original HomeHero untouched
  if (archetype === 'editorial_left' || currentTheme?.slug === 'forest-standard') {
    return <HomeHero category={category} onCategoryChange={onCategoryChange} />;
  }

  // ── 1. Centered Celebration & Countdown (New Year / Countdown / Christmas+NY / Sunrise) ──
  if (archetype === 'centered_celebration_countdown') {
    const showCountdown = Boolean(exp.countdownTargetIso) || String(currentTheme?.slug || '').includes('countdown') || currentTheme?.slug === 'christmas-new-year-grand';
    return (
      <section aria-labelledby="hero-title" data-hero-archetype={archetype} className="relative bg-mist-50 pt-header">
        <div className="relative isolate w-full overflow-hidden bg-forest-950 text-white min-h-[560px] sm:min-h-[620px] lg:min-h-[680px]">
          <HeroPhotoBackdrop
            src={heroSrc}
            alt={`${currentTheme?.name || 'Celebration'} scenic mountain panorama`}
            overlayClass="bg-gradient-to-b from-forest-950/90 via-forest-950/70 to-forest-950/92"
          />

          <Container className="relative pt-10 sm:pt-14 lg:pt-16 pb-28 sm:pb-36 lg:pb-44 text-center flex flex-col items-center">
            <div className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 bg-white/10 text-amber-200 backdrop-blur-sm">
              <CalendarDays size={26} aria-hidden />
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 backdrop-blur-sm px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200">
              <Mountain size={13} aria-hidden /> {exp.heroEyebrow}
            </div>
            <h1 id="hero-title" className="serif mt-4 max-w-3xl text-[36px] sm:text-[52px] lg:text-[62px] font-semibold leading-[1.03] tracking-[-0.025em]">
              {exp.heroHeadline}
            </h1>
            <p className="mt-4 max-w-2xl text-[15.5px] sm:text-[17px] text-white/85 leading-relaxed">
              {exp.heroSubline}
            </p>

            {showCountdown && (
              <div className="mt-6">
                <CountdownWidget
                  targetIso={exp.countdownTargetIso}
                  label={currentTheme?.slug === 'christmas-new-year-grand' ? 'Grand Holiday Countdown (IST)' : 'New Year Countdown (IST)'}
                />
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link to="/explore" className="btn btn-on-dark h-12 px-7 text-[14.5px]">
                {exp.heroCtaPrimary || 'Explore Departures'} <ArrowRight size={16} aria-hidden />
              </Link>
              <Link to="/explore?category=camping" className="btn btn-outline-on-dark h-12 px-6 text-[14.5px]">
                {exp.heroCtaSecondary || 'Weekend Batches'}
              </Link>
            </div>
          </Container>
        </div>

        <Container className="-mt-20 sm:-mt-24 relative z-20 pb-8">
          <h2 className="sr-only">Search adventures</h2>
          <AdventureSearchPanel initialCategory={category} onCategoryChange={onCategoryChange} idPrefix="home" />
        </Container>
      </section>
    );
  }

  // ── 2. Cultural Panoramic Arch (Diwali / Pongal / Shivaratri / Onam / Christmas Luxury) ──
  if (archetype === 'cultural_panoramic_arch') {
    return (
      <section aria-labelledby="hero-title" data-hero-archetype={archetype} className="relative bg-mist-50 pt-header">
        <div className="relative isolate w-full overflow-hidden bg-forest-950 text-white min-h-[540px] sm:min-h-[600px] lg:min-h-[650px]">
          <HeroPhotoBackdrop
            src={heroSrc}
            alt={`${currentTheme?.name || 'Cultural festival'} trail backdrop`}
            overlayClass="bg-gradient-to-r from-forest-950/92 via-forest-950/72 to-forest-950/48"
          />

          {/* Subtle golden cultural arch border frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-4 sm:inset-x-10 top-4 bottom-24 rounded-t-[60px] sm:rounded-t-[110px] border border-amber-200/30"
          />

          <Container className="relative pt-12 sm:pt-16 pb-28 sm:pb-36 lg:pb-44">
            <div className="grid lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/12 border border-amber-200/35 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-100">
                  <Mountain size={13} aria-hidden /> {exp.heroEyebrow}
                </div>
                <h1 id="hero-title" className="serif mt-4 text-[34px] sm:text-[48px] lg:text-[56px] font-semibold leading-[1.04] tracking-[-0.02em]">
                  {exp.heroHeadline}
                </h1>
                <p className="mt-4 max-w-xl text-[15.5px] sm:text-[17px] text-white/85 leading-relaxed">
                  {exp.heroSubline}
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link to={exp.campaignCtaTo || '/explore'} className="btn btn-on-dark h-12 px-7">
                    {exp.heroCtaPrimary || 'Explore Festival Trails'} <ArrowRight size={16} aria-hidden />
                  </Link>
                  <Link to="/destinations" className="btn btn-outline-on-dark h-12 px-6">
                    {exp.heroCtaSecondary || 'Heritage Destinations'}
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-5 flex justify-center lg:justify-end">
                <div className="rounded-t-[90px] rounded-b-3xl border border-amber-200/35 bg-black/40 backdrop-blur-md p-6 sm:p-8 text-center max-w-[300px] shadow-panel">
                  <div className="w-14 h-14 mx-auto rounded-2xl border border-amber-200/35 bg-white/10 grid place-items-center text-amber-100">
                    <Compass size={26} aria-hidden />
                  </div>
                  <div className="mt-4 text-[12px] font-bold uppercase tracking-[0.16em] text-amber-200">
                    {currentTheme?.name}
                  </div>
                  <p className="mt-1.5 text-[12px] text-white/80 leading-relaxed">
                    Curated small-group departures · Verified Trail Leads
                  </p>
                </div>
              </div>
            </div>
          </Container>
        </div>

        <Container className="-mt-20 sm:-mt-24 relative z-20 pb-8">
          <h2 className="sr-only">Search adventures</h2>
          <AdventureSearchPanel initialCategory={category} onCategoryChange={onCategoryChange} idPrefix="home" />
        </Container>
      </section>
    );
  }

  // ── 3. Patriotic Tricolour Frame (Independence Day / Republic Day / Gandhi Jayanti) ──
  if (archetype === 'patriotic_tricolour_frame') {
    return (
      <section aria-labelledby="hero-title" data-hero-archetype={archetype} className="relative bg-mist-50 pt-header">
        <div className="relative isolate w-full overflow-hidden bg-forest-950 text-white min-h-[540px] sm:min-h-[600px] lg:min-h-[660px]">
          <HeroPhotoBackdrop
            src={heroSrc}
            alt="Spectacular Indian peaks, valleys, and historic mountain heritage"
            overlayClass="bg-gradient-to-r from-forest-950/92 via-forest-950/65 to-forest-950/45"
          />

          {/* Ceremonial Tricolour Crest Edge */}
          <div className="h-1.5 w-full flex" aria-hidden="true">
            <span className="flex-1 bg-[#FF9933]" />
            <span className="flex-1 bg-white" />
            <span className="flex-1 bg-[#138808]" />
          </div>

          <Container className="relative pt-11 sm:pt-14 pb-28 sm:pb-36 lg:pb-44">
            <div className="grid lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-8">
                <div className="inline-flex items-center gap-2 rounded-full bg-white text-forest-900 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] shadow-sm">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#FF9933]" aria-hidden />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#15478F]" aria-hidden />
                  <span className="h-2.5 w-2.5 rounded-full bg-[#138808]" aria-hidden />
                  <span className="ml-1">{exp.heroEyebrow}</span>
                </div>
                <h1 id="hero-title" className="serif mt-4 text-[34px] sm:text-[50px] lg:text-[58px] font-semibold leading-[1.03] tracking-[-0.025em]">
                  {exp.heroHeadline}
                </h1>
                <p className="mt-4 max-w-2xl text-[15.5px] sm:text-[17px] text-white/85 leading-relaxed">
                  {exp.heroSubline}
                </p>
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <Link to="/explore" className="btn btn-on-dark h-11 px-6">
                    {exp.heroCtaPrimary || 'Explore India Trails'} <ArrowRight size={15} aria-hidden />
                  </Link>
                  <Link to="/tamil-nadu" className="btn btn-outline-on-dark h-11 px-4 text-[13px]">Tamil Nadu</Link>
                  <Link to="/kerala" className="btn btn-outline-on-dark h-11 px-4 text-[13px]">Kerala</Link>
                  <Link to="/maharashtra" className="btn btn-outline-on-dark h-11 px-4 text-[13px]">Maharashtra</Link>
                  <Link to="/andhra-pradesh" className="btn btn-outline-on-dark h-11 px-4 text-[13px]">Andhra Pradesh</Link>
                </div>
              </div>
              <div className="lg:col-span-4 flex justify-center">
                <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/25 p-6 text-center shadow-panel max-w-[260px]">
                  <div className="w-14 h-14 mx-auto rounded-2xl border border-white/25 bg-white/15 grid place-items-center text-white">
                    <Mountain size={26} aria-hidden />
                  </div>
                  <div className="mt-3.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white/95">
                    Explore Incredible India
                  </div>
                  <p className="mt-1 text-[12px] text-white/75 leading-relaxed">
                    Guided trails across Himalayan &amp; Western Ghats passes
                  </p>
                </div>
              </div>
            </div>
          </Container>
        </div>

        <Container className="-mt-20 sm:-mt-24 relative z-20 pb-8">
          <h2 className="sr-only">Search adventures</h2>
          <AdventureSearchPanel initialCategory={category} onCategoryChange={onCategoryChange} idPrefix="home" />
        </Container>
      </section>
    );
  }

  // ── 4. Alpine & Monsoon Expedition Banner (Monsoon / Himalayan Snow / Christmas Snowfall / Mtns) ──
  if (archetype === 'alpine_expedition_banner') {
    return (
      <section aria-labelledby="hero-title" data-hero-archetype={archetype} className="relative bg-mist-50 pt-header">
        <div className="relative isolate w-full overflow-hidden bg-forest-950 text-white min-h-[540px] sm:min-h-[600px] lg:min-h-[650px]">
          <HeroPhotoBackdrop
            src={heroSrc}
            alt={`${currentTheme?.name || 'Expedition'} mountain landscape`}
            overlayClass="bg-gradient-to-tr from-forest-950/95 via-forest-950/70 to-forest-950/35"
          />

          <Container className="relative pt-12 sm:pt-16 pb-28 sm:pb-36 lg:pb-44">
            <div className="grid lg:grid-cols-12 gap-8 items-end">
              <div className="lg:col-span-8">
                <div className="inline-flex items-center gap-2 rounded-lg bg-white/15 border border-white/25 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-sky-100">
                  <Mountain size={14} aria-hidden /> {exp.heroEyebrow}
                </div>
                <h1 id="hero-title" className="serif mt-4 text-[34px] sm:text-[48px] lg:text-[56px] font-semibold leading-[1.03] tracking-[-0.025em]">
                  {exp.heroHeadline}
                </h1>
                <p className="mt-4 max-w-xl text-[15.5px] sm:text-[17px] text-white/85 leading-relaxed">
                  {exp.heroSubline}
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link to="/explore" className="btn btn-on-dark h-12 px-7">
                    {exp.heroCtaPrimary || 'Explore Expeditions'} <ArrowRight size={16} aria-hidden />
                  </Link>
                  <Link to="/destinations" className="btn btn-outline-on-dark h-12 px-6">
                    {exp.heroCtaSecondary || 'Route Briefings'}
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-4">
                <div className="rounded-xl border border-white/25 bg-black/40 backdrop-blur-md p-5 space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 shrink-0 rounded-xl border border-white/20 bg-white/10 grid place-items-center text-sky-100">
                      <Mountain size={22} aria-hidden />
                    </div>
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-200">Season Advisory</div>
                      <div className="font-bold text-[15px]">{currentTheme?.name}</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/15 text-[12px]">
                    <div className="flex items-center gap-1.5 text-white/85"><ShieldCheck size={14} className="text-sky-200 shrink-0" /> Permit Checked</div>
                    <div className="flex items-center gap-1.5 text-white/85"><Compass size={14} className="text-sky-200 shrink-0" /> Sweep Leaders</div>
                  </div>
                </div>
              </div>
            </div>
          </Container>
        </div>

        <Container className="-mt-20 sm:-mt-24 relative z-20 pb-8">
          <h2 className="sr-only">Search adventures</h2>
          <AdventureSearchPanel initialCategory={category} onCategoryChange={onCategoryChange} idPrefix="home" />
        </Container>
      </section>
    );
  }

  // ── 5. Split Festive Stage (Christmas Wonderland / Holi / Women's Day / Anniversary / Tourism Day) ──
  return (
    <section aria-labelledby="hero-title" data-hero-archetype={archetype} className="relative bg-mist-50 pt-header">
      <div className="relative isolate w-full overflow-hidden bg-forest-950 text-white min-h-[540px] sm:min-h-[600px] lg:min-h-[650px]">
        <HeroPhotoBackdrop
          src={heroSrc}
          alt={`${currentTheme?.name || 'Festive'} mountain adventure stage`}
          overlayClass="bg-gradient-to-r from-forest-950/92 via-forest-950/68 to-forest-950/42"
        />

        <Container className="relative pt-12 sm:pt-16 pb-28 sm:pb-36 lg:pb-44">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/12 border border-white/25 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200">
                <CalendarDays size={13} aria-hidden /> {exp.heroEyebrow}
              </div>
              <h1 id="hero-title" className="serif mt-4 text-[34px] sm:text-[48px] lg:text-[56px] font-semibold leading-[1.04] tracking-[-0.02em]">
                {exp.heroHeadline}
              </h1>
              <p className="mt-4 max-w-xl text-[15.5px] sm:text-[17px] text-white/85 leading-relaxed">
                {exp.heroSubline}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/explore" className="btn btn-on-dark h-12 px-7">
                  {exp.heroCtaPrimary || 'Explore Festival Batches'} <ArrowRight size={16} aria-hidden />
                </Link>
                <Link to="/explore?category=homestays" className="btn btn-outline-on-dark h-12 px-6">
                  {exp.heroCtaSecondary || 'Browse Stays'}
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="rounded-3xl border border-white/25 bg-black/40 backdrop-blur-md p-6 sm:p-8 text-center max-w-[310px] shadow-panel">
                <div className="w-14 h-14 mx-auto rounded-2xl border border-white/20 bg-white/10 grid place-items-center text-sand-100">
                  <Compass size={26} aria-hidden />
                </div>
                <div className="mt-4 text-[14px] font-bold text-white">{currentTheme?.name}</div>
                <p className="mt-1.5 text-[12px] text-white/80 leading-relaxed">
                  {currentTheme?.description}
                </p>
              </div>
            </div>
          </div>
        </Container>
      </div>

      <Container className="-mt-20 sm:-mt-24 relative z-20 pb-8">
        <h2 className="sr-only">Search adventures</h2>
        <AdventureSearchPanel initialCategory={category} onCategoryChange={onCategoryChange} idPrefix="home" />
      </Container>
    </section>
  );
}
