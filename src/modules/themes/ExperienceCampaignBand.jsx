import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { experienceModalLinkState } from '../../app/experienceNav.js';
import { ArrowRight, Compass, Snowflake, Mountain } from 'lucide-react';
import { Container, Reveal } from '../../design/primitives.jsx';
import { useSiteTheme } from '../../lib/theme.js';
import { localVariants } from '../../lib/media.js';

const CAMPAIGN_PHOTOS = {
  winter: [
    {
      title: 'Manali & Dharamshala',
      src: '/images/treks/manali.jpg',
      alt: 'Snow-capped Himalayan peaks and cedar valleys around Manali and Dharamshala',
      caption: 'Himachal Snow Valleys · View Manali route (Dharamshala combo unpublished)',
      badge: 'Himachal Pradesh',
      to: '/experiences/manali'
    },
    {
      title: 'Kedarkantha',
      src: '/images/treks/brahmatal.jpg',
      alt: 'Snow-covered Himalayan ridge along classic Uttarakhand winter trekking routes toward Kedarkantha',
      caption: 'Uttarakhand Winter Summit · Destination guide (booking unpublished)',
      badge: 'Uttarakhand',
      to: '/destinations/dst-kedarkantha'
    }
  ],
  india_heritage: [
    {
      src: '/images/destinations/tamil-nadu.jpg',
      alt: 'Western Ghats & heritage landscapes across Tamil Nadu',
      caption: 'Heritage Trails & Hill Escapes',
      badge: 'Tamil Nadu'
    },
    {
      src: '/images/destinations/kerala.jpg',
      alt: 'Tea estates and forested hills across Kerala',
      caption: 'Plantation Ridges & Backwaters',
      badge: 'Kerala'
    }
  ],
  default: [
    {
      src: '/images/web/ridge-peak-800.webp',
      alt: 'Western Ghats mountain ridge at sunrise',
      caption: 'Guided Small-Group Departures',
      badge: 'Small Groups'
    },
    {
      src: '/images/web/forest-stream-800.webp',
      alt: 'Evergreen forest trail and stream in the Western Ghats',
      caption: 'Certified Leads & Verified Pickups',
      badge: 'Curated Trails'
    }
  ]
};

/**
 * Dynamic homepage Festival / Season Spotlight Band (`festival_campaign`).
 * Renders realistic expedition photography with clean editorial typography and
 * keeps festival campaign branding completely distinct from the company logo.
 */
export default function ExperienceCampaignBand({ id }) {
  const location = useLocation();
  const modalState = experienceModalLinkState(location);
  const { currentTheme } = useSiteTheme();
  const exp = currentTheme?.experience || {};
  if (!currentTheme || currentTheme.slug === 'forest-standard' || !exp.campaignTitle) {
    return null;
  }

  const isWinter = exp.spotlightRegion === 'winter' || exp.spotlightRegion === 'himalayas' || String(currentTheme.slug).includes('christmas') || String(currentTheme.slug).includes('winter') || String(currentTheme.slug).includes('new-year');
  const photos = isWinter
    ? CAMPAIGN_PHOTOS.winter
    : exp.spotlightRegion === 'india_heritage'
      ? CAMPAIGN_PHOTOS.india_heritage
      : CAMPAIGN_PHOTOS.default;

  return (
    <section
      id={id}
      aria-labelledby="festival-campaign-title"
      data-testid="festival-campaign-band"
      className="bg-mist-50 py-10 lg:py-14"
    >
      <Container>
        <Reveal className="relative overflow-hidden rounded-panel bg-forest-900 text-white p-6 sm:p-10 lg:p-12 border border-white/15 shadow-panel">
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-amber-300/10 blur-3xl" aria-hidden="true" />
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6">
              <div className="glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200">
                {isWinter ? <Snowflake size={13} aria-hidden /> : <Mountain size={13} aria-hidden />}
                <span>{exp.campaignEyebrow || currentTheme.name}</span>
              </div>
              <h2 id="festival-campaign-title" className="serif mt-4 text-[28px] sm:text-[38px] lg:text-[42px] font-semibold leading-[1.08] tracking-[-0.02em]">
                {exp.campaignTitle}
              </h2>
              <p className="mt-3.5 text-[15px] sm:text-[16px] text-white/85 max-w-xl leading-relaxed">
                {exp.campaignCopy}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link to={exp.campaignCtaTo || '/explore'} className="btn btn-on-dark h-11 px-6 shadow-lift">
                  {exp.campaignCtaLabel || 'Explore Featured Trips'} <ArrowRight size={15} aria-hidden />
                </Link>
                {exp.spotlightRegion === 'india_heritage' ? (
                  <>
                    <Link to="/tamil-nadu" className="btn btn-outline-on-dark h-10 px-4 text-[12.5px]">Tamil Nadu</Link>
                    <Link to="/kerala" className="btn btn-outline-on-dark h-10 px-4 text-[12.5px]">Kerala</Link>
                    <Link to="/maharashtra" className="btn btn-outline-on-dark h-10 px-4 text-[12.5px]">Maharashtra</Link>
                    <Link to="/andhra-pradesh" className="btn btn-outline-on-dark h-10 px-4 text-[12.5px]">Andhra Pradesh</Link>
                  </>
                ) : (
                  <Link to="/destinations" className="btn btn-outline-on-dark h-11 px-5">
                    <Compass size={15} aria-hidden /> All Destinations
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {photos.map((photo) => {
                const cardInner = (
                  <>
                    <img
                      src={localVariants(photo.src)?.src || photo.src}
                      alt={photo.alt}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" aria-hidden="true" />
                    <span className="glass-pill absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-amber-100">
                      <Mountain size={11} aria-hidden /> {photo.badge}
                    </span>
                    <figcaption className="absolute inset-x-0 bottom-0 p-4">
                      {photo.title && (
                        <h3 className="serif text-[20px] font-semibold leading-tight text-white">
                          {photo.title}
                        </h3>
                      )}
                      <p className={`${photo.title ? 'mt-1 text-[12.5px] text-white/85' : 'text-[13.5px] font-semibold text-white'} leading-snug`}>
                        {photo.caption}
                      </p>
                    </figcaption>
                  </>
                );
                return (
                  <figure
                    key={photo.title || photo.src}
                    data-testid={photo.title ? `winter-festival-card-${photo.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : undefined}
                    className="glass-card-dark group relative aspect-[4/3] sm:aspect-[4/5] overflow-hidden rounded-2xl"
                  >
                    {photo.to ? (
                      <Link
                        to={photo.to}
                        state={photo.to.startsWith('/experiences/') ? modalState : undefined}
                        className="block h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
                      >
                        {cardInner}
                      </Link>
                    ) : (
                      cardInner
                    )}
                  </figure>
                );
              })}
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
