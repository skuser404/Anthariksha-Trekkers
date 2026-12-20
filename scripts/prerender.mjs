/**
 * Build-time SEO static HTML pre-renderer for Anthariksha Trekkers.
 *
 * Solves "Crawled - currently not indexed" for SPA routes by generating unique,
 * crawler-ready static HTML files for every URL in sitemap.xml inside `dist/`:
 *   - Unique <title>, <meta name="description"> (120-160 chars), og:*, twitter:*
 *   - Exact <link rel="canonical"> + <link rel="alternate" hreflang="en-IN"> (sub-routes)
 *   - Route-specific Schema.org JSON-LD (TouristTrip / TouristDestination / FAQPage / BreadcrumbList)
 *   - Non-empty semantic <main> body inside <div id="root"> with H1, verified overview,
 *     highlights/itineraries, and real internal <a href> navigation links across the site.
 *
 * Pure Node ESM imports only — never touches import.meta.env, React, or browser DOM APIs.
 */

import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import {
  SITE_ORIGIN,
  STATE_GUIDES,
  GUIDE_PLACE_IDS,
  routeSeo
} from '../src/config/seoRoutes.js';
import { TREKS } from '../src/data/trekCatalog.js';
import { TREK_LOCATIONS } from '../src/data/trekLocations.js';
import { STATIC_PAGE_META, brandTitle, clampDescription, trekMeta, placeMeta, breadcrumbLd } from '../src/config/seoMeta.js';
import { DESTINATION_GUIDES, destinationGuide } from '../src/data/destinationGuides.js';
import { localVariants, HERO_SIZES } from '../src/lib/media.js';
import { getPathSync, getPlaceSync, isWithin, listChildrenSync, LEVEL_LABEL } from '../src/lib/geography.js';
import { TAMIL_NADU_DESTINATIONS } from '../src/data/tamilNaduDestinations.js';
import { TAMIL_NADU_ITINERARIES } from '../src/data/tamilNaduItineraries.js';
import { TAMIL_NADU_IMAGES } from '../src/data/tamilNaduImages.js';
import { KERALA_DESTINATIONS } from '../src/data/keralaDestinations.js';
import { KERALA_ITINERARIES } from '../src/data/keralaItineraries.js';
import { KERALA_IMAGES } from '../src/data/keralaImages.js';
import { MAHARASHTRA_DESTINATIONS } from '../src/data/maharashtraDestinations.js';
import { MAHARASHTRA_ITINERARIES } from '../src/data/maharashtraItineraries.js';
import { MAHARASHTRA_IMAGES } from '../src/data/maharashtraImages.js';
import { ANDHRA_PRADESH_DESTINATIONS } from '../src/data/andhraPradeshDestinations.js';
import { ANDHRA_PRADESH_ITINERARIES } from '../src/data/andhraPradeshItineraries.js';
import { ANDHRA_PRADESH_IMAGES } from '../src/data/andhraPradeshImages.js';

const STATE_BY_PREFIX = {
  '/tamil-nadu': {
    code: 'TN',
    name: 'Tamil Nadu',
    prefix: '/tamil-nadu',
    destinations: TAMIL_NADU_DESTINATIONS.filter((d) => d.publication_status === 'published' && d.place_type !== 'region'),
    itineraries: TAMIL_NADU_ITINERARIES.filter((i) => i.publication_status === 'published'),
    images: TAMIL_NADU_IMAGES
  },
  '/kerala': {
    code: 'KL',
    name: 'Kerala',
    prefix: '/kerala',
    destinations: KERALA_DESTINATIONS.filter((d) => d.publication_status === 'published' && d.place_type !== 'region'),
    itineraries: KERALA_ITINERARIES.filter((i) => i.publication_status === 'published'),
    images: KERALA_IMAGES
  },
  '/maharashtra': {
    code: 'MH',
    name: 'Maharashtra',
    prefix: '/maharashtra',
    destinations: MAHARASHTRA_DESTINATIONS.filter((d) => d.publication_status === 'published' && d.place_type !== 'region'),
    itineraries: MAHARASHTRA_ITINERARIES.filter((i) => i.publication_status === 'published'),
    images: MAHARASHTRA_IMAGES
  },
  '/andhra-pradesh': {
    code: 'AP',
    name: 'Andhra Pradesh',
    prefix: '/andhra-pradesh',
    destinations: ANDHRA_PRADESH_DESTINATIONS.filter((d) => d.publication_status === 'published' && d.place_type !== 'region'),
    itineraries: ANDHRA_PRADESH_ITINERARIES.filter((i) => i.publication_status === 'published'),
    images: ANDHRA_PRADESH_IMAGES
  }
};

function htmlEscape(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const truncateDesc = clampDescription;

function absImg(imgPath) {
  if (!imgPath) return `${SITE_ORIGIN}/images/logo.png`;
  return String(imgPath).startsWith('http') ? imgPath : `${SITE_ORIGIN}${imgPath.startsWith('/') ? '' : '/'}${imgPath}`;
}

function navLinksHtml() {
  const hubs = [
    ['/', 'Home'],
    ['/experiences', 'All Treks & Experiences'],
    ['/destinations', 'India Destinations'],
    ['/explore', 'Explore Categories'],
    ['/homestays', 'Homestays'],
    ['/packages', 'Packages'],
    ['/pricing', 'Pricing'],
    ['/offers', 'Seasonal Offers'],
    ['/tamil-nadu', 'Tamil Nadu Guide'],
    ['/kerala', 'Kerala Guide'],
    ['/maharashtra', 'Maharashtra Guide'],
    ['/andhra-pradesh', 'Andhra Pradesh Guide'],
    ['/gallery', 'Photo Gallery'],
    ['/faq', 'FAQs'],
    ['/about', 'About Us'],
    ['/contact', 'Contact']
  ];
  return `<nav aria-label="Primary destinations and guides"><ul>${hubs
    .map(([href, label]) => `<li><a href="${href}">${htmlEscape(label)}</a></li>`)
    .join('')}</ul></nav>`;
}

/** Page module for each fixed page, so the browser can fetch it while it reads the HTML. */
const STATIC_CHUNKS = {
  '/experiences': 'ExperiencesPage',
  '/destinations': 'DestinationsRoutePage',
  '/explore': 'ExplorePage',
  '/homestays': 'HomestaysPage',
  '/packages': 'PublicCmsPages',
  '/pricing': 'PublicCmsPages',
  '/gallery': 'PublicCmsPages',
  '/faq': 'PublicCmsPages',
  '/offers': 'OffersPage',
  '/new-year-gokarna-2027': 'GokarnaNewYearPage',
  '/about': 'InfoPages',
  '/contact': 'InfoPages'
};

const WEBSITE_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: 'Anthariksha Trekkers',
  url: `${SITE_ORIGIN}/`,
  inLanguage: 'en-IN'
};

const HOME_PRELOAD = /\s*<link rel="preload" as="image" href="\/images\/web\/hero-sunrise-1600\.webp"[^>]*>/;

/** Preload tag for the page's own main picture, matching what the app requests; '' when unknown. */
function heroPreload(hero) {
  if (!hero) return '';
  const v = localVariants(hero);
  if (v) return `<link rel="preload" as="image" href="${v.src}" imagesrcset="${v.srcSet}" imagesizes="${HERO_SIZES}" fetchpriority="high" />`;
  return hero.startsWith('/') && !/\s/.test(hero) ? `<link rel="preload" as="image" href="${htmlEscape(hero)}" fetchpriority="high" />` : '';
}

/**
 * First view of the static page: heading, then the page's main picture, then the text, with the
 * site links last. The picture shows as soon as it arrives instead of after the app has loaded.
 * Its frame matches PageHero, so the page does not jump when React takes over.
 */
function arrangeBody(payload) {
  let body = payload.body;
  const nav = /<nav aria-label="Primary destinations and guides">[\s\S]*?<\/nav>/.exec(body)?.[0] || '';
  if (nav) body = body.replace(nav, '').replace(/<\/main>\s*$/, () => `${nav}</main>`);
  const v = payload.hero ? localVariants(payload.hero) : null;
  if (v) {
    const alt = /<h1>([^<]*)<\/h1>/.exec(body)?.[1] || '';
    body = body.replace('</h1>', () => `</h1><img src="${v.src}" srcset="${v.srcSet}" sizes="${HERO_SIZES}" alt="${alt}" width="800" height="450" fetchpriority="high" class="w-full aspect-[16/9] lg:aspect-[5/4] object-cover rounded-panel" style="max-width:520px" />`);
  }
  return body;
}

export function resolvePagePayload(pathname) {
  // 1. Fixed static pages (excluding '/')
  if (STATIC_PAGE_META[pathname]) {
    const m = STATIC_PAGE_META[pathname];
    // The listing page links every trek; other pages link a selection.
    const trekLinks = TREKS.slice(0, pathname === '/experiences' ? TREKS.length : 12)
      .map((t) => `<li><a href="/experiences/${htmlEscape(t.slug || t.id)}">${htmlEscape(t.name)} (${htmlEscape(t.region)})</a></li>`)
      .join('');
    const guideLinks = GUIDE_PLACE_IDS.map(
      (id) => `<li><a href="/destinations/${id}">${htmlEscape(DESTINATION_GUIDES[id].h1)}</a></li>`
    ).join('');
    const stateLinks = STATE_GUIDES.map(
      (g) => `<li><a href="${g.prefix}">${htmlEscape(STATE_BY_PREFIX[g.prefix]?.name || g.code)} Tourism Guide</a></li>`
    ).join('');
    return {
      title: m.title,
      description: truncateDesc(m.description),
      image: `${SITE_ORIGIN}${m.hero || '/images/web/hero-sunrise-1600.webp'}`,
      hero: m.hero || null,
      chunk: STATIC_CHUNKS[pathname] || null,
      schemas: pathname === '/' ? [WEBSITE_LD] : [],
      body: `<main>
        ${navLinksHtml()}
        <section>
          <h1>${htmlEscape(m.h1)}</h1>
          <p>${htmlEscape(m.description)}</p>
          ${m.intro ? `<p>${htmlEscape(m.intro)}</p>` : ''}
        </section>
        <section>
          <h2>Karnataka Trekking Guides</h2>
          <ul>${guideLinks}</ul>
        </section>
        <section>
          <h2>${pathname === '/experiences' ? 'All Listed Treks &amp; Trips' : 'Featured Treks &amp; Trips'}</h2>
          <ul>${trekLinks}</ul>
        </section>
        <section>
          <h2>State Travel Guides</h2>
          <ul>${stateLinks}</ul>
        </section>
      </main>`
    };
  }

  // 2. Experience / Trek detail pages (/experiences/:slug)
  if (pathname.startsWith('/experiences/')) {
    const slug = pathname.slice('/experiences/'.length);
    const trek = TREKS.find((t) => (t.slug || t.id) === slug || t.id === slug);
    if (trek) {
      const highlights = Array.isArray(trek.highlights) ? trek.highlights : [];
      const itinerary = Array.isArray(trek.itinerary) ? trek.itinerary : [];
      const meta = trekMeta(trek);
      const desc = meta.description;
      const tripSchema = {
        '@context': 'https://schema.org',
        '@type': 'TouristTrip',
        name: trek.name,
        description: desc,
        url: `${SITE_ORIGIN}${pathname}`,
        image: absImg(trek.image),
        provider: { '@type': 'TravelAgency', name: 'Anthariksha Trekkers', url: `${SITE_ORIGIN}/` }
      };
      // No Offer block: price and dates come from the database at view time, so a price or an
      // "in stock" claim frozen at build time could contradict the page.
      const placeId = TREK_LOCATIONS[trek.id]?.place;
      const story = Array.isArray(trek.story) ? trek.story : [];
      const guideIds = placeId ? getPathSync(placeId).map((p) => p.id).filter((id) => DESTINATION_GUIDES[id]).reverse() : [];
      // Treks in the same district come first.
      const district = placeId ? getPathSync(placeId).find((p) => p.type === 'district')?.id : null;
      const near = (t) => Boolean(district && TREK_LOCATIONS[t.id]?.place && isWithin(TREK_LOCATIONS[t.id].place, district));
      const relatedLinks = TREKS.filter((o) => o.id !== trek.id)
        .sort((a, b) => Number(near(b)) - Number(near(a)))
        .slice(0, 6)
        .map((o) => `<li><a href="/experiences/${htmlEscape(o.slug || o.id)}">${htmlEscape(o.name)} — ${htmlEscape(o.region)}</a></li>`)
        .join('');
      return {
        title: meta.title,
        description: desc,
        image: absImg(trek.image),
        hero: trek.image,
        chunk: 'ExperiencesPage',
        schemas: [tripSchema],
        body: `<main>
          ${navLinksHtml()}
          <article>
            <h1>${htmlEscape(trek.name)}</h1>
            ${trek.tag ? `<p>${htmlEscape(trek.tag)}</p>` : ''}
            <dl>${[['Region', trek.region], ['Duration', trek.duration], ['Grade', trek.difficulty], ['Distance', /\d/.test(trek.distance || '') ? trek.distance : ''], ['Highest point', trek.altitude], ['Listed season', trek.bestSeason], ['From Bengaluru', trek.fromBangalore]]
              .filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${htmlEscape(v)}</dd>`).join('')}</dl>
            ${(story.length ? story : [desc]).map((p) => `<p>${htmlEscape(p)}</p>`).join('')}
            ${highlights.length ? `<h2>Trek Highlights</h2><ul>${highlights.map((h) => `<li>${htmlEscape(h)}</li>`).join('')}</ul>` : ''}
            ${itinerary.length ? `<h2>Itinerary Overview</h2>${itinerary.map((d) => `<section><h3>${htmlEscape(d.title || 'Day Plan')}</h3>${Array.isArray(d.items) ? `<ul>${d.items.map((it) => `<li>${htmlEscape(it)}</li>`).join('')}</ul>` : ''}</section>`).join('')}` : ''}
            ${guideIds.length ? `<h2>Plan Your Trip</h2><ul>${guideIds.map((id) => `<li><a href="/destinations/${id}">${htmlEscape(DESTINATION_GUIDES[id].h1)}</a></li>`).join('')}</ul>` : ''}
            <p><a href="/contact">Ask about dates or a private group</a></p>
            <h2>More Guided Treks</h2>
            <ul>${relatedLinks}</ul>
          </article>
        </main>`
      };
    }
  }

  // 3. Explorer place pages (/destinations/:placeId)
  if (pathname.startsWith('/destinations/')) {
    const placeId = pathname.slice('/destinations/'.length);
    const place = getPlaceSync(placeId);
    if (place) {
      const pathChain = getPathSync(place.id);
      // Only link places that have an indexable page.
      const children = listChildrenSync(place.id).filter((c) => DESTINATION_GUIDES[c.id]);
      const treksHere = TREKS.filter((t) => {
        const p = TREK_LOCATIONS[t.id]?.place;
        return p && isWithin(p, place.id);
      });
      const typeLabel = LEVEL_LABEL[place.type] || 'Destination';
      const guide = destinationGuide(place.id);
      const meta = placeMeta(place, typeLabel, guide);
      const desc = meta.description;
      const placeImage = treksHere[0]?.image || null;
      const destSchema = {
        '@context': 'https://schema.org',
        '@type': 'TouristDestination',
        name: place.name,
        description: desc,
        url: `${SITE_ORIGIN}${pathname}`
      };
      return {
        title: meta.title,
        description: desc,
        image: absImg(treksHere[0]?.image || '/images/web/blue-sky-ridge-1600.webp'),
        // These two use a fixed picture in the app (DESTINATION_PHOTO_FALLBACK in destinationAdapter.js).
        hero: { 'in-ka': '/images/green-ridge.jpg', 'ka-chikkamagaluru': '/images/ridge-peak.jpg' }[place.id] || placeImage,
        chunk: 'DestinationsRoutePage',
        schemas: [destSchema],
        body: `<main>
          ${navLinksHtml()}
          <article>
            <h1>${htmlEscape(guide?.h1 || place.name)}</h1>
            <p>${htmlEscape(pathChain.map((n) => n.name).join(' › '))}</p>
            ${guide ? `${guide.intro.map((p) => `<p>${htmlEscape(p)}</p>`).join('')}
            <h2>Getting there</h2><p>${htmlEscape(guide.gettingThere)}</p>
            <h2>Best season and weather</h2><p>${htmlEscape(guide.season)}</p>
            <h2>Permits, safety and preparation</h2><p>${htmlEscape(guide.preparation)}</p>` : `<p>${htmlEscape(desc)}</p>`}
            ${treksHere.length ? `<h2>Treks & Experiences in ${htmlEscape(place.name)}</h2><ul>${treksHere.map((t) => `<li><a href="/experiences/${htmlEscape(t.slug || t.id)}">${htmlEscape(t.name)} </a> — ${htmlEscape([t.duration, t.difficulty, /\d/.test(t.distance || '') ? t.distance : '', t.bestSeason ? `listed season ${t.bestSeason}` : ''].filter(Boolean).join(', '))}</li>`).join('')}</ul>` : ''}
            ${guide ? `<h2>Common questions</h2>${guide.faqs.map((q) => `<h3>${htmlEscape(q.q)}</h3><p>${htmlEscape(q.a)}</p>`).join('')}
            <h2>Related guides</h2><ul>${guide.related.map((id) => `<li><a href="/destinations/${id}">${htmlEscape(DESTINATION_GUIDES[id].h1)}</a></li>`).join('')}${place.id === 'dst-gokarna' ? '<li><a href="/new-year-gokarna-2027">Gokarna New Year 2027</a></li>' : ''}</ul>
            <p><a href="/contact">Plan a trip with us</a></p>` : ''}
            ${children.length ? `<h2>Nearby & Sub-Locations</h2><ul>${children.slice(0, 12).map((c) => `<li><a href="/destinations/${htmlEscape(c.id)}">${htmlEscape(c.name)}</a></li>`).join('')}</ul>` : ''}
          </article>
        </main>`
      };
    }
  }

  // 4. State tourism guides & child routes (/tamil-nadu, /kerala, /maharashtra, /andhra-pradesh)
  for (const [prefix, state] of Object.entries(STATE_BY_PREFIX)) {
    if (pathname === prefix) {
      const desc = truncateDesc(
        `Explore ${state.destinations.length} curated ${state.name} destinations and ${state.itineraries.length} geographically ordered multi-day circuits with Anthariksha Trekkers.`
      );
      const destLinks = state.destinations
        .slice(0, 36)
        .map((d) => `<li><a href="${prefix}/destinations/${htmlEscape(d.slug)}">${htmlEscape(d.name)} (${htmlEscape(d.district)})</a> — ${htmlEscape(d.short_summary || '')}</li>`)
        .join('');
      const itnLinks = state.itineraries
        .map((i) => `<li><a href="${prefix}/itineraries/${htmlEscape(i.slug)}">${htmlEscape(i.title)} (${i.duration_days} Days)</a></li>`)
        .join('');
      return {
        title: brandTitle(`${state.name} Travel Guide & Itineraries`),
        description: desc,
        schemas: [],
        body: `<main>
          ${navLinksHtml()}
          <article>
            <h1>${htmlEscape(state.name)} Destinations, Trails & Curated Circuits</h1>
            <p>${htmlEscape(desc)}</p>
            <h2>Curated ${htmlEscape(state.name)} Itineraries</h2>
            <ul>${itnLinks}</ul>
            <h2>All Verified ${htmlEscape(state.name)} Destinations</h2>
            <ul>${destLinks}</ul>
          </article>
        </main>`
      };
    }

    if (pathname === `${prefix}/itineraries`) {
      const desc = truncateDesc(
        `Geographically ordered multi-day ${state.name} circuits spanning hills, heritage temples, coasts, and forest reserves by Anthariksha Trekkers.`
      );
      return {
        title: brandTitle(`${state.name} Itineraries`),
        description: desc,
        schemas: [],
        body: `<main>
          ${navLinksHtml()}
          <article>
            <h1>${htmlEscape(state.name)} Multi-Day Curated Itineraries</h1>
            <p>${htmlEscape(desc)}</p>
            <ul>${state.itineraries.map((i) => `<li><a href="${prefix}/itineraries/${htmlEscape(i.slug)}">${htmlEscape(i.title)} (${i.duration_days}D/${i.duration_nights}N)</a> — ${htmlEscape(i.subtitle || i.overview || '')}</li>`).join('')}</ul>
          </article>
        </main>`
      };
    }

    if (pathname.startsWith(`${prefix}/destinations/`)) {
      const slug = pathname.slice(`${prefix}/destinations/`.length);
      const dest = state.destinations.find((d) => d.slug === slug);
      if (dest) {
        const imgs = (state.images[dest.id] || []).filter((img) => img?.image_url);
        const primaryImg = imgs.find((i) => i.is_primary) || imgs[0] || null;
        const desc = truncateDesc(
          `${dest.name} in ${dest.district}, ${state.name}: ${dest.short_summary || 'Travel guide, highlights, nearest airport/railhead, best season & permits.'}`
        );
        const destSchema = {
          '@context': 'https://schema.org',
          '@type': 'TouristDestination',
          name: `${dest.name}, ${dest.district}`,
          description: desc,
          url: `${SITE_ORIGIN}${pathname}`,
          image: absImg(primaryImg?.image_url)
        };
        const highlights = Array.isArray(dest.highlights) ? dest.highlights : [];
        return {
          title: brandTitle(`${dest.name}, ${dest.district}`),
          leafName: dest.name,
          hero: primaryImg?.image_url || null,
          chunk: 'StateDestinationDetailPage',
          description: desc,
          image: absImg(primaryImg?.image_url),
          schemas: [destSchema],
          body: `<main>
            ${navLinksHtml()}
            <article>
              <h1>${htmlEscape(dest.name)} — ${htmlEscape(dest.district)}, ${htmlEscape(state.name)}</h1>
              <p>${htmlEscape(dest.overview || dest.short_summary || desc)}</p>
              ${dest.best_season ? `<p><strong>Best Season:</strong> ${htmlEscape(dest.best_season)}</p>` : ''}
              ${dest.nearest_railhead ? `<p><strong>Nearest Railhead:</strong> ${htmlEscape(dest.nearest_railhead)}</p>` : ''}
              ${dest.nearest_airport ? `<p><strong>Nearest Airport:</strong> ${htmlEscape(dest.nearest_airport)}</p>` : ''}
              ${highlights.length ? `<h2>Key Highlights</h2><ul>${highlights.map((h) => `<li>${htmlEscape(h)}</li>`).join('')}</ul>` : ''}
              <p><a href="${prefix}">All ${htmlEscape(state.name)} Destinations</a> · <a href="${prefix}/itineraries">Curated ${htmlEscape(state.name)} Circuits</a></p>
            </article>
          </main>`
        };
      }
    }

    if (pathname.startsWith(`${prefix}/itineraries/`)) {
      const slug = pathname.slice(`${prefix}/itineraries/`.length);
      const itn = state.itineraries.find((i) => i.slug === slug);
      if (itn) {
        const desc = truncateDesc(
          `${itn.title} (${itn.duration_days}D/${itn.duration_nights}N ${state.name} itinerary): ${itn.subtitle || itn.overview || 'Day-by-day route and travel planning.'}`
        );
        const tripSchema = {
          '@context': 'https://schema.org',
          '@type': 'TouristTrip',
          name: itn.title,
          description: desc,
          url: `${SITE_ORIGIN}${pathname}`,
          provider: { '@type': 'TravelAgency', name: 'Anthariksha Trekkers', url: `${SITE_ORIGIN}/` }
        };
        const days = Array.isArray(itn.days) ? itn.days : [];
        return {
          title: brandTitle(itn.title),
          leafName: itn.title,
          chunk: 'StateItineraryDetailPage',
          description: desc,
          schemas: [tripSchema],
          body: `<main>
            ${navLinksHtml()}
            <article>
              <h1>${htmlEscape(itn.title)}</h1>
              <p><strong>Duration:</strong> ${itn.duration_days} Days / ${itn.duration_nights} Nights · <strong>Region:</strong> ${htmlEscape(state.name)}</p>
              <p>${htmlEscape(itn.overview || itn.subtitle || desc)}</p>
              ${days.length ? `<h2>Day-by-Day Route</h2>${days.map((d) => `<section><h3>Day ${d.day_number}: ${htmlEscape(d.title || '')}</h3>${Array.isArray(d.stops) ? `<ul>${d.stops.map((s) => `<li>${htmlEscape(s.stop_name || s.destination_slug || '')}</li>`).join('')}</ul>` : ''}</section>`).join('')}` : ''}
              <p><a href="${prefix}/itineraries">All ${htmlEscape(state.name)} Itineraries</a> · <a href="${prefix}">Explore ${htmlEscape(state.name)}</a></p>
            </article>
          </main>`
        };
      }
    }
  }

  return null;
}

function injectHeadAndRoot(templateHtml, { pathname, payload, chunks = [] }) {
  let out = templateHtml;

  // Only the homepage shows the sunrise picture: other pages preload their own or nothing.
  if (pathname !== '/') out = out.replace(HOME_PRELOAD, () => (payload.hero ? `\n    ${heroPreload(payload.hero)}` : ''));

  // Replace <title>
  out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${htmlEscape(payload.title)}</title>`);

  // Replace primary description & social cards
  out = out.replace(
    /<meta name="description" content="[^"]*"\s*\/?>/,
    `<meta name="description" content="${htmlEscape(payload.description)}" />`
  );
  out = out.replace(
    /<meta property="og:title" content="[^"]*"\s*\/?>/,
    `<meta property="og:title" content="${htmlEscape(payload.title)}" />`
  );
  out = out.replace(
    /<meta property="og:description" content="[^"]*"\s*\/?>/,
    `<meta property="og:description" content="${htmlEscape(payload.description)}" />`
  );
  out = out.replace(
    /<meta name="twitter:title" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:title" content="${htmlEscape(payload.title)}" />`
  );
  out = out.replace(
    /<meta name="twitter:description" content="[^"]*"\s*\/?>/,
    `<meta name="twitter:description" content="${htmlEscape(payload.description)}" />`
  );

  if (payload.image) {
    out = out.replace(
      /<meta property="og:image" content="[^"]*"\s*\/?>/,
      `<meta property="og:image" content="${htmlEscape(payload.image)}" />`
    );
    out = out.replace(
      /<meta name="twitter:image" content="[^"]*"\s*\/?>/,
      `<meta name="twitter:image" content="${htmlEscape(payload.image)}" />`
    );
  }

  const canonicalUrl = pathname === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${pathname}`;
  const headExtras = [];
  headExtras.push(`<link rel="canonical" href="${htmlEscape(canonicalUrl)}" />`);
  headExtras.push(`<meta property="og:url" content="${htmlEscape(canonicalUrl)}" />`);
  headExtras.push(`<link rel="alternate" hreflang="en-IN" href="${htmlEscape(canonicalUrl)}" />`);
  const chunk = payload.chunk && chunks.find((c) => new RegExp(`^${payload.chunk}-[\\w-]+\\.js$`).test(c));
  if (chunk) headExtras.push(`<link rel="modulepreload" crossorigin href="/assets/${chunk}" />`);
  // data-seo-path lets src/app/SeoManager.jsx drop these blocks after in-site navigation.
  const ld = (schema, id = '') => `<script type="application/ld+json"${id ? ` id="${id}"` : ''} data-seo-path="${htmlEscape(pathname)}">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`;
  const crumbs = breadcrumbLd(pathname, payload.leafName);
  if (crumbs) headExtras.push(ld(crumbs, 'anth-breadcrumb-ld'));
  for (const schema of payload.schemas || []) headExtras.push(ld(schema));
  if (headExtras.length) {
    out = out.replace('</head>', `    ${headExtras.join('\n    ')}\n  </head>`);
  }

  // Put semantic HTML inside <div id="root"> (visually lightweight container replaced on React createRoot mount)
  const semanticWrapper = `<div id="root"><div class="anth-prerender" data-prerender="true" style="max-width:72rem;margin:0 auto;padding:6rem 1rem 3rem;color:#14251e;background:#f8faf9;font-family:Manrope,system-ui,sans-serif">${pathname === '/' ? payload.body : arrangeBody(payload)}</div></div>`;
  out = out.replace('<div id="root"></div>', semanticWrapper);

  return out;
}

/**
 * Writes the two pages that must never be indexed, from the untouched build template:
 *   404.html        served by Vercel with HTTP 404 for unknown addresses;
 *   app-shell.html  served by the rewrites in vercel.json for app routes with no HTML file of
 *                   their own (sign-in, account, staff portals, unlisted trips and places).
 * Both start the app. They carry no homepage text, canonical or homepage picture preload.
 */
export async function writeUtilityShells({ outDir }) {
  const template = await readFile(resolve(outDir, 'index.html'), 'utf8');
  const make = (title, robots) => {
    const html = template
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${htmlEscape(title)}</title>`)
      .replace(HOME_PRELOAD, '')
      .replace('</head>', `  <meta name="robots" content="${robots}" />\n  </head>`);
    if (!html.includes('name="robots"')) throw new Error('prerender: utility page template has no </head>');
    return html;
  };
  await writeFile(resolve(outDir, '404.html'), make('Page not found | Anthariksha Trekkers', 'noindex'), 'utf8');
  await writeFile(resolve(outDir, 'app-shell.html'), make('Anthariksha Trekkers', 'noindex, follow'), 'utf8');
}

/**
 * Generates pre-rendered static HTML files in `outDir` for all entries listed in sitemap.xml.
 * Returns { count, homeUpdated }.
 */
export async function prerenderSitemapRoutes({ outDir, entries = [] }) {
  const indexPath = resolve(outDir, 'index.html');
  const baseTemplate = await readFile(indexPath, 'utf8');
  let count = 0;
  const chunks = await readdir(join(outDir, 'assets')).catch(() => []);

  // 1. Enhance dist/index.html with the homepage body (404.html and app-shell.html are written from the clean template first)
  const homePayload = resolvePagePayload('/');
  if (homePayload) {
    const homeHtml = injectHeadAndRoot(baseTemplate, {
      pathname: '/',
      payload: homePayload,
      chunks
    });
    await writeFile(indexPath, homeHtml, 'utf8');
    count += 1;
  }

  // 2. Write static HTML files for every sub-route in sitemap.xml
  for (const entry of entries) {
    const loc = entry?.loc || '';
    if (!loc.startsWith(SITE_ORIGIN)) continue;
    const pathname = loc.slice(SITE_ORIGIN.length) || '/';
    if (pathname === '/') continue;
    const seo = routeSeo(pathname);
    if (!seo.index) continue;

    const payload = resolvePagePayload(pathname);
    if (!payload) continue;

    const html = injectHeadAndRoot(baseTemplate, {
      pathname,
      payload,
      chunks
    });
    const outFile = join(outDir, `${pathname.slice(1)}.html`);
    await mkdir(dirname(outFile), { recursive: true });
    await writeFile(outFile, html, 'utf8');
    count += 1;
  }

  return { count };
}
