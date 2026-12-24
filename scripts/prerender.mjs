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
  ORGANIZATION_ID,
  WEBSITE_ID,
  STATE_GUIDES,
  GUIDE_PLACE_IDS,
  routeSeo
} from '../src/config/seoRoutes.js';
import { TREKS } from '../src/data/trekCatalog.js';
import { TREK_LOCATIONS } from '../src/data/trekLocations.js';
import { STATIC_PAGE_META, clampDescription, trekMeta, placeMeta, breadcrumbLd, stateDestinationSeo, stateItinerarySeo, stateLandingSeo, stateItinerariesSeo } from '../src/config/seoMeta.js';
import { DESTINATION_GUIDES, destinationGuide } from '../src/data/destinationGuides.js';
import { localVariants, wikimediaSrcSet, HERO_SIZES } from '../src/lib/media.js';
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
  if (!imgPath) return `${SITE_ORIGIN}/images/web/hero-sunrise-1600.webp`;
  return String(imgPath).startsWith('http') ? imgPath : `${SITE_ORIGIN}${imgPath.startsWith('/') ? '' : '/'}${imgPath}`;
}

function statePrimaryImage(state, candidateSlugs = []) {
  const bySlug = new Map(state.destinations.map((d) => [d.slug, d]));
  const pickFromDest = (dest) => {
    if (!dest) return null;
    const imgs = (state.images[dest.id] || []).filter((img) => img?.image_url);
    return (imgs.find((i) => i.is_primary) || imgs[0] || null)?.image_url || null;
  };
  for (const slug of candidateSlugs) {
    const found = pickFromDest(bySlug.get(slug));
    if (found) return found;
  }
  for (const dest of state.destinations) {
    const found = pickFromDest(dest);
    if (found) return found;
  }
  return null;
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

/**
 * Policy and contact links, as in the app footer (src/modules/design_team/footer/MainFooter.jsx).
 * Sprint A A7: before this, no static page linked the legal pages. Only indexable pages are listed
 * (not /account/privacy or /unsubscribe). React replaces the whole #root when it starts, so this
 * never appears next to the app's own footer.
 */
export const STATIC_FOOTER_LINKS = [
  ['/contact', 'Contact'],
  ['/privacy-policy', 'Privacy Policy'],
  ['/terms-and-conditions', 'Terms & Conditions'],
  ['/cancellation-refund-policy', 'Cancellation & Refund Policy'],
  ['/booking-policy', 'Booking Policy'],
  ['/cookie-policy', 'Cookie Policy'],
  ['/data-protection', 'Data Protection'],
  ['/subprocessors', 'Subprocessors']
];

export function footerLinksHtml() {
  return `<footer class="anth-prerender-footer"><nav aria-label="Policies and contact"><ul>${STATIC_FOOTER_LINKS
    .map(([href, label]) => `<li><a href="${href}">${htmlEscape(label)}</a></li>`)
    .join('')}</ul></nav></footer>`;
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

/**
 * Brand entity references (Sprint A A4). The brand's details live once, in the TravelAgency block
 * of index.html (@id ORGANIZATION_ID), which every page carries; blocks here only point at it.
 */
const BRAND_REF = Object.freeze({ '@type': 'TravelAgency', '@id': ORGANIZATION_ID, name: 'Anthariksha Trekkers' });

const WEBSITE_LD = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: 'Anthariksha Trekkers',
  url: `${SITE_ORIGIN}/`,
  inLanguage: 'en-IN',
  publisher: { '@id': ORGANIZATION_ID }
};

/** Preload tag for the page's own main picture, matching what the app requests; '' when unknown. */
function heroPreload(hero) {
  if (!hero) return '';
  const v = localVariants(hero);
  if (v) return `<link rel="preload" as="image" href="${v.src}" imagesrcset="${v.srcSet}" imagesizes="${HERO_SIZES}" fetchpriority="high" />`;
  const wiki = wikimediaSrcSet(hero);
  if (wiki) return `<link rel="preload" as="image" href="${htmlEscape(hero)}" imagesrcset="${htmlEscape(wiki)}" imagesizes="${HERO_SIZES}" fetchpriority="high" />`;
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

/**
 * Priority destinations of the digital-growth plan (docs/digital-growth/28 §5). Sprint B1: the
 * static "Featured Treks" list on fixed pages took the first 12 catalogue entries, so Kyatanamakki
 * (entry 21) had 4 static inbound links against 47 for Kudremukh and Netravati. These are added
 * after the first 12; no listed trek is displaced.
 */
export const PRIORITY_TREK_IDS = ['kudremukh', 'netravati', 'kyatanamakki'];
export function featuredTreks() {
  const first = TREKS.slice(0, 12);
  const extra = PRIORITY_TREK_IDS.map((id) => TREKS.find((t) => t.id === id)).filter((t) => t && !first.includes(t));
  return [...first, ...extra];
}

export function resolvePagePayload(pathname) {
  // 1. Fixed static pages (excluding '/')
  if (STATIC_PAGE_META[pathname]) {
    const m = STATIC_PAGE_META[pathname];
    // The listing page links every trek; other pages link a selection.
    const trekLinks = (pathname === '/experiences' ? TREKS : featuredTreks())
      .map((t) => `<li><a href="/experiences/${htmlEscape(t.slug || t.id)}">${htmlEscape(t.name)} (${htmlEscape(t.region)})</a></li>`)
      .join('');
    const guideLinks = GUIDE_PLACE_IDS.map(
      (id) => `<li><a href="/destinations/${id}">${htmlEscape(DESTINATION_GUIDES[id].h1)}</a></li>`
    ).join('');
    const stateLinks = STATE_GUIDES.map(
      (g) => `<li><a href="${g.prefix}">${htmlEscape(STATE_BY_PREFIX[g.prefix]?.name || g.code)} Tourism Guide</a></li>`
    ).join('');
    const extraLinksHtml = pathname === '/offers'
      ? `<section><h2>Active Seasonal Campaigns</h2><ul><li><a href="/new-year-gokarna-2027">Gokarna Beachside New Year 2027 — Coastal Celebration &amp; Trek</a></li></ul></section>`
      : (pathname === '/packages' || pathname === '/destinations')
        ? `<section><h2>Extended &amp; Outstation Getaways</h2><ul>${['wayanad', 'manali', 'coorg', 'chikmagalur-backpacking']
            .map((id) => TREKS.find((t) => t.id === id))
            .filter(Boolean)
            .map((t) => `<li><a href="/experiences/${htmlEscape(t.slug || t.id)}">${htmlEscape(t.name)} — ${htmlEscape(t.region)} (${htmlEscape(t.duration)})</a></li>`)
            .join('')}</ul></section>`
        : '';
    return {
      title: m.title,
      description: truncateDesc(m.description),
      image: `${SITE_ORIGIN}${m.hero || m.ogImage || '/images/web/hero-sunrise-1600.webp'}`,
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
        ${extraLinksHtml}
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
        provider: BRAND_REF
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
        chunk: 'TrekItineraryPage',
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
            ${guideIds.length ? `<h2>Plan Your Trip</h2><ul>${guideIds.map((id) => `<li><a href="/destinations/${id}">${htmlEscape(DESTINATION_GUIDES[id].h1)}</a></li>`).join('')}${trek.id === 'gokarna' ? '<li><a href="/new-year-gokarna-2027">Gokarna Beachside New Year 2027</a></li>' : ''}</ul>` : (trek.id === 'gokarna' ? '<h2>Seasonal Edition</h2><ul><li><a href="/new-year-gokarna-2027">Gokarna Beachside New Year 2027</a></li></ul>' : '')}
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
      const landingSeo = stateLandingSeo(state.name, state.destinations.length, state.itineraries.length);
      const desc = landingSeo.description;
      const destLinks = state.destinations
        .slice(0, 36)
        .map((d) => `<li><a href="${prefix}/destinations/${htmlEscape(d.slug)}">${htmlEscape(d.name)} (${htmlEscape(d.district)})</a> — ${htmlEscape(d.short_summary || '')}</li>`)
        .join('');
      const itnLinks = state.itineraries
        .map((i) => `<li><a href="${prefix}/itineraries/${htmlEscape(i.slug)}">${htmlEscape(i.title)} (${i.duration_days} Days)</a></li>`)
        .join('');
      return {
        title: landingSeo.title,
        description: desc,
        image: absImg(statePrimaryImage(state)),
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
      const indexSeo = stateItinerariesSeo(state.name);
      const desc = indexSeo.description;
      const firstItnSlugs = state.itineraries.flatMap((i) => [
        i.primary_destination_slug,
        ...(i.days || []).flatMap((d) => (d.stops || []).map((st) => st.destination_slug))
      ]).filter(Boolean);
      return {
        title: indexSeo.title,
        description: desc,
        image: absImg(statePrimaryImage(state, firstItnSlugs)),
        schemas: [],
        body: `<main>
          ${navLinksHtml()}
          <article>
            <h1>${htmlEscape(state.name)} Multi-Day Curated Itineraries</h1>
            <p>${htmlEscape(desc)}</p>
            <h2>All ${state.itineraries.length} ${htmlEscape(state.name)} itineraries</h2>
            <ul>${state.itineraries.map((i) => `<li><a href="${prefix}/itineraries/${htmlEscape(i.slug)}">${htmlEscape(i.title)} (${i.duration_days}D/${i.duration_nights}N)</a> — ${htmlEscape(i.subtitle || i.overview || '')}</li>`).join('')}</ul>
            <h2>Plan your ${htmlEscape(state.name)} trip</h2>
            <p><a href="${prefix}">${htmlEscape(state.name)} travel guide and destinations</a> · <a href="/contact">Ask us to plan a custom trip from Bangalore</a></p>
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
        const destSeo = stateDestinationSeo(dest, state.name);
        const desc = destSeo.description;
        // The same related links as the app's sidebar (src/lib/stateTourism.js), so each guide is
        // reachable from its neighbours, not only from the state landing page.
        const nearby = (dest.nearby_slugs || []).map((s) => state.destinations.find((d) => d.slug === s)).filter(Boolean);
        const covering = state.itineraries.filter(
          (itn) =>
            itn.primary_destination_slug === dest.slug ||
            (itn.days || []).some((d) => (d.stops || []).some((st) => st.destination_slug === dest.slug))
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
          title: destSeo.title,
          leafName: dest.name,
          hero: primaryImg?.image_url || null,
          chunk: 'StateDestinationDetailPage',
          description: desc,
          image: absImg(primaryImg?.image_url),
          schemas: [destSchema],
          body: `<main>
            ${navLinksHtml()}
            <article>
              <h1>${htmlEscape(destSeo.h1)}</h1>
              <p><strong>Location:</strong> ${htmlEscape(dest.district)}, ${htmlEscape(state.name)}</p>
              <p>${htmlEscape(dest.overview || dest.short_summary || desc)}</p>
              ${dest.best_season ? `<p><strong>Best Season:</strong> ${htmlEscape(dest.best_season)}</p>` : ''}
              ${dest.nearest_railhead ? `<p><strong>Nearest Railhead:</strong> ${htmlEscape(dest.nearest_railhead)}</p>` : ''}
              ${dest.nearest_airport ? `<p><strong>Nearest Airport:</strong> ${htmlEscape(dest.nearest_airport)}</p>` : ''}
              ${highlights.length ? `<h2>Key Highlights</h2><ul>${highlights.map((h) => `<li>${htmlEscape(h)}</li>`).join('')}</ul>` : ''}
              ${covering.length ? `<h2>Itineraries Covering This Place</h2><ul>${covering.map((i) => `<li><a href="${prefix}/itineraries/${htmlEscape(i.slug)}">${htmlEscape(i.title)}</a></li>`).join('')}</ul>` : ''}
              ${nearby.length ? `<h2>Nearby ${htmlEscape(state.name)} Stops</h2><ul>${nearby.map((n) => `<li><a href="${prefix}/destinations/${htmlEscape(n.slug)}">${htmlEscape(n.name)} (${htmlEscape(n.district)})</a></li>`).join('')}</ul>` : ''}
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
        const itnSeo = stateItinerarySeo(itn, state.name);
        const desc = itnSeo.description;
        const stopLink = (st) => {
          const label = htmlEscape(st.stop_name || st.destination_slug || '');
          const d = st.destination_slug && state.destinations.find((x) => x.slug === st.destination_slug);
          return d ? `<a href="${prefix}/destinations/${htmlEscape(d.slug)}">${label}</a>` : label;
        };
        const itnSlugs = [
          itn.primary_destination_slug,
          ...(itn.days || []).flatMap((d) => (d.stops || []).map((st) => st.destination_slug))
        ].filter(Boolean);
        const itnImg = statePrimaryImage(state, itnSlugs);
        const tripSchema = {
          '@context': 'https://schema.org',
          '@type': 'TouristTrip',
          name: itn.title,
          description: desc,
          url: `${SITE_ORIGIN}${pathname}`,
          image: absImg(itnImg),
          provider: BRAND_REF
        };
        const days = Array.isArray(itn.days) ? itn.days : [];
        return {
          title: itnSeo.title,
          leafName: itn.title,
          chunk: 'StateItineraryDetailPage',
          description: desc,
          image: absImg(itnImg),
          schemas: [tripSchema],
          body: `<main>
            ${navLinksHtml()}
            <article>
              <h1>${htmlEscape(itn.title)}</h1>
              <p><strong>Duration:</strong> ${itn.duration_days} Days / ${itn.duration_nights} Nights · <strong>Region:</strong> ${htmlEscape(state.name)}</p>
              <p>${htmlEscape(itn.overview || itn.subtitle || desc)}</p>
              ${days.length ? `<h2>Day-by-Day Route</h2>${days.map((d) => `<section><h3>Day ${d.day_number}: ${htmlEscape(d.title || '')}</h3>${Array.isArray(d.stops) ? `<ul>${d.stops.map((st) => `<li>${stopLink(st)}</li>`).join('')}</ul>` : ''}</section>`).join('')}` : ''}
              <p><a href="${prefix}/itineraries">All ${htmlEscape(state.name)} Itineraries</a> · <a href="${prefix}">Explore ${htmlEscape(state.name)}</a></p>
            </article>
          </main>`
        };
      }
    }
  }

  return null;
}

// The text under the loading screen uses device fonts: when the web fonts arrived it re-wrapped and
// moved the page (layout shift 0.34 on desktop). The app and the loading screen keep the brand fonts.
const PRERENDER_CRITICAL_CSS = `<style id="anth-prerender-style">
      html,body{margin:0;background:#FAF8F4;color:#14251E;font-family:Manrope,system-ui,-apple-system,sans-serif;}
      .anth-boot-splash{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#FAF8F4;color:#14251E;text-align:center;padding:24px;}
      .anth-boot-logo{width:64px;height:64px;border-radius:9999px;object-fit:cover;border:1px solid #E2DACB;box-shadow:0 8px 24px -10px rgba(20,37,30,0.18);}
      .anth-boot-name{margin:0;font-family:Fraunces,Georgia,serif;font-size:22px;font-weight:500;letter-spacing:-0.015em;color:#14251E;}
      .anth-boot-tagline{margin:0;font-family:Fraunces,Georgia,serif;font-style:italic;font-size:13px;letter-spacing:0.02em;color:#8B6420;}
      .anth-boot-track{width:132px;height:2px;margin-top:6px;border-radius:9999px;background:#E8E1D3;overflow:hidden;position:relative;}
      .anth-boot-bar{position:absolute;inset:0;width:45%;border-radius:9999px;background:linear-gradient(90deg,#14251E,#B88E38);animation:anthBootSlide 1.15s cubic-bezier(0.4,0,0.2,1) infinite;}
      @keyframes anthBootSlide{0%{transform:translateX(-110%);}100%{transform:translateX(240%);}}
      @keyframes anthSplashReveal{to{opacity:0;visibility:hidden;pointer-events:none;}}
      .anth-boot-splash{animation:anthSplashReveal 0.35s ease 5s forwards;}
      @media (scripting:none){.anth-boot-splash{display:none!important;}}
      @media (prefers-reduced-motion:reduce){.anth-boot-bar{animation:none;width:100%;opacity:0.65;}}
      .anth-prerender{max-width:72rem;margin:0 auto;padding:5.5rem 1.25rem 3.5rem;color:#14251E;background:#FAF8F4;font-family:system-ui,-apple-system,sans-serif;line-height:1.65;}
      .anth-prerender main{display:flex;flex-direction:column;gap:1.75rem;}
      .anth-prerender h1{margin:0;font-family:Georgia,serif;font-size:clamp(1.85rem,4vw,2.75rem);font-weight:500;line-height:1.12;letter-spacing:-0.02em;color:#14251E;}
      .anth-prerender h2{margin:1rem 0 0.5rem;font-family:Georgia,serif;font-size:1.35rem;font-weight:500;color:#14251E;}
      .anth-prerender p{margin:0.5rem 0 0;color:#4B5650;max-width:64ch;}
      .anth-prerender nav ul,.anth-prerender section ul{list-style:none;margin:0.5rem 0 0;padding:0;display:flex;flex-wrap:wrap;gap:0.5rem;}
      .anth-prerender nav a,.anth-prerender section li a{display:inline-block;padding:0.35rem 0.75rem;border:1px solid #E2DACB;border-radius:9999px;background:#FFFFFF;color:#14251E;text-decoration:none;font-size:0.875rem;}
      .anth-prerender nav a:hover,.anth-prerender section li a:hover{border-color:#B88E38;}
      .anth-prerender-footer{margin-top:2.5rem;padding-top:1.25rem;border-top:1px solid #E2DACB;}
      .anth-prerender-footer a{font-size:0.8125rem;}
    </style>`;

function bootSplashHtml() {
  return `<div class="anth-boot-splash" role="status" aria-label="Anthariksha Trekkers"><img src="/images/web/logo-192.png" alt="Anthariksha Trekkers" width="64" height="64" class="anth-boot-logo" /><p class="anth-boot-name">Anthariksha Trekkers</p><p class="anth-boot-tagline">Born to Trek, Built to Explore</p><div class="anth-boot-track" aria-hidden="true"><span class="anth-boot-bar"></span></div></div>`;
}

const FONTS_LINK = '<link href="https://fonts.googleapis.com/css2';

function injectHeadAndRoot(templateHtml, { pathname, payload, chunks = [] }) {
  let out = templateHtml;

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
  if (payload.title) {
    out = out.replace(
      /<meta property="og:image:alt" content="[^"]*"\s*\/?>/,
      `<meta property="og:image:alt" content="${htmlEscape(payload.title)}" />`
    );
    out = out.replace(
      /<meta name="twitter:image:alt" content="[^"]*"\s*\/?>/,
      `<meta name="twitter:image:alt" content="${htmlEscape(payload.title)}" />`
    );
  }

  const canonicalUrl = pathname === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${pathname}`;
  const headExtras = [];
  // The page's own main picture. Not on the homepage: its picture depends on the theme that is live
  // when the visitor arrives, so one chosen at build time would usually be downloaded for nothing.
  // It goes before the fonts and scripts: after them, phones showed it about half a second later.
  const preload = pathname !== '/' && heroPreload(payload.hero);
  if (preload) {
    if (!out.includes(FONTS_LINK)) throw new Error('prerender: index.html has no web font link to place the picture preload before');
    out = out.replace(FONTS_LINK, () => `${preload}\n    ${FONTS_LINK}`);
  }
  headExtras.push(PRERENDER_CRITICAL_CSS);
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

  // Keep full semantic HTML inside <div id="root"> for search crawlers and no-JS visitors,
  // paired with a branded warm-ivory loading shell while the JS bundle initializes.
  const semanticWrapper = `<div id="root">${bootSplashHtml()}<div class="anth-prerender" data-prerender="true">${pathname === '/' ? payload.body : arrangeBody(payload)}${footerLinksHtml()}</div></div>`;
  out = out.replace('<div id="root"></div>', semanticWrapper);

  return out;
}

/**
 * The build's own index.html. Once the homepage text is in it, it must not be used again as the
 * template: every page would also carry the homepage's text and canonical link.
 */
async function readTemplate(outDir) {
  const html = await readFile(resolve(outDir, 'index.html'), 'utf8');
  if (html.includes('data-prerender="true"')) {
    throw new Error(`prerender: ${outDir}/index.html is already prerendered. Run a full build instead.`);
  }
  return html;
}

/**
 * Writes the two pages that must never be indexed, from the untouched build template:
 *   404.html        served by Vercel with HTTP 404 for unknown addresses;
 *   app-shell.html  served by the rewrites in vercel.json for app routes with no HTML file of
 *                   their own (sign-in, account, staff portals, unlisted trips and places).
 * Both start the app. They carry no homepage text or canonical.
 */
export async function writeUtilityShells({ outDir }) {
  const template = await readTemplate(outDir);
  const make = (title, robots) => {
    const html = template
      .replace(/<title>[\s\S]*?<\/title>/, `<title>${htmlEscape(title)}</title>`)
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
  const baseTemplate = await readTemplate(outDir);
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
