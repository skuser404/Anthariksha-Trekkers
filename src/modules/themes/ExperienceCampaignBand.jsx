import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, Compass } from 'lucide-react';
import { Container, Reveal } from '../../design/primitives.jsx';
import { ThemeArtworkMotif } from './ThemeIllustrations.jsx';
import { useSiteTheme } from '../../lib/theme.js';

/**
 * Dynamic homepage Festival / Season Spotlight Band (`festival_campaign`).
 * Renders only when the active/previewed theme is a festive/seasonal/campaign
 * edition with campaign copy (invisible on the clean Forest Standard default).
 */
export default function ExperienceCampaignBand({ id }) {
  const { currentTheme } = useSiteTheme();
  const exp = currentTheme?.experience || {};
  if (!currentTheme || currentTheme.slug === 'forest-standard' || !exp.campaignTitle) {
    return null;
  }

  return (
    <section
      id={id}
      aria-labelledby="festival-campaign-title"
      data-testid="festival-campaign-band"
      className="bg-mist-50 py-10 lg:py-14"
    >
      <Container>
        <Reveal className="relative overflow-hidden rounded-panel bg-forest-900 text-white p-6 sm:p-10 lg:p-12 border border-white/10 shadow-panel">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-200">
                <Sparkles size={13} aria-hidden /> {exp.campaignEyebrow || currentTheme.name}
              </div>
              <h2 id="festival-campaign-title" className="serif mt-3 text-[28px] sm:text-[38px] font-semibold leading-tight">
                {exp.campaignTitle}
              </h2>
              <p className="mt-3 text-[15.5px] text-white/85 max-w-2xl leading-relaxed">
                {exp.campaignCopy}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link to={exp.campaignCtaTo || '/explore'} className="btn btn-on-dark h-11 px-6">
                  {exp.campaignCtaLabel || 'Explore Featured Trips'} <ArrowRight size={15} aria-hidden />
                </Link>
                {exp.spotlightRegion === 'india_heritage' && (
                  <>
                    <Link to="/tamil-nadu" className="btn btn-outline-on-dark h-10 px-4 text-[12.5px]">Tamil Nadu</Link>
                    <Link to="/kerala" className="btn btn-outline-on-dark h-10 px-4 text-[12.5px]">Kerala</Link>
                    <Link to="/maharashtra" className="btn btn-outline-on-dark h-10 px-4 text-[12.5px]">Maharashtra</Link>
                    <Link to="/andhra-pradesh" className="btn btn-outline-on-dark h-10 px-4 text-[12.5px]">Andhra Pradesh</Link>
                  </>
                )}
                {exp.spotlightRegion !== 'india_heritage' && (
                  <Link to="/destinations" className="btn btn-outline-on-dark h-11 px-5">
                    <Compass size={15} aria-hidden /> All Destinations
                  </Link>
                )}
              </div>
            </div>

            <div className="lg:col-span-4 flex justify-center lg:justify-end">
              <div className="rounded-3xl bg-white/10 border border-white/15 p-5">
                <ThemeArtworkMotif motif={exp.motif} className="w-36 h-36 sm:w-44 sm:h-44 text-sand-100" />
              </div>
            </div>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
