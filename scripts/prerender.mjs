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

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import {
  SITE_ORIGIN,
  STATE_GUIDES,
  routeSeo
} from '../src/config/seoRoutes.js';
import { TREKS } from '../src/data/trekCatalog.js';
import { TREK_LOCATIONS } from '../src/data/trekLocations.js';
import { TREK_PRICES } from '../src/lib/pricingRules.js';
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

const STATIC_PAGE_META = {
  '/': {
    title: 'Anthariksha Trekkers — Western Ghats Adventures from Bangalore',
    h1: 'Curated Treks Across the Western Ghats & Beyond',
    description: 'Curated weekend treks across Karnataka\'s Western Ghats — Kudremukh, Netravati, Bandaje, Kumara Parvatha and more. Small batches, certified leads & real wilderness.',
    intro: 'Guided mountain treks, monsoon waterfalls, sunrise ridges, and custom expeditions departing from Bangalore across Karnataka, Tamil Nadu, Kerala, Maharashtra, Andhra Pradesh, and the Himalayas.'
  },
  '/experiences': {
    title: 'All Treks, Camps & Experiences · Anthariksha Trekkers',
    h1: 'Every Trek & Outdoor Experience We Run',
    description: 'Explore 25+ curated weekend treks, camping trails, waterfall hikes, and mountain expeditions across the Western Ghats and Himalayas from Bangalore.',
    intro: 'Filter guided treks by terrain, difficulty, duration, or homestay stays and inspect complete day-wise itineraries.'
  },
  '/destinations': {
    title: 'Trekking Destinations Across India · Anthariksha Trekkers',
    h1: 'Explore India by State, District & Trailhead',
    description: 'Discover curated mountain peaks, forest sanctuaries, heritage towns, and coastal destinations across Karnataka, Tamil Nadu, Kerala, Maharashtra, Andhra Pradesh & Himalaya.',
    intro: 'Browse verified regional guides, Western Ghats trailheads, and multi-day trekking districts across India.'
  },
  '/explore': {
    title: 'Explore Categories & Seasonal Adventures · Anthariksha Trekkers',
    h1: 'Explore Adventures by Category & Terrain',
    description: 'Compare weekend treks, winter peaks, monsoon waterfalls, sunrise summits, tented camping, and heritage circuits curated by Anthariksha Trekkers.',
    intro: 'Find the right outdoor format for solo trekkers, friends, families, and corporate teams.'
  },
  '/homestays': {
    title: 'Mountain Homestays & Estate Stays · Anthariksha Trekkers',
    h1: 'Malnad, Chikmagalur & Coorg Mountain Homestays',
    description: 'Verified estate homestays and eco-camps across Chikmagalur, Sakleshpur, Coorg, and Kalasa bundled with guided local peaks and home-cooked meals.',
    intro: 'Pair comfortable Malnad and Kodagu base camps with scenic ridge hikes and plantation mornings.'
  },
  '/packages': {
    title: 'Trek Packages & Custom Group Departures · Anthariksha Trekkers',
    h1: 'Group Trek Packages & Custom Private Departures',
    description: 'Book weekend fixed-departure batches from Bangalore or plan bespoke college, family, and corporate trekking itineraries with transport and certified leads.',
    intro: 'Flexible transport and self-arrival options backed by small-batch trek safety ratios and local coordinators.'
  },
  '/pricing': {
    title: 'Trek Pricing, Inclusions & Departures · Anthariksha Trekkers',
    h1: 'Transparent Trek Pricing & Package Inclusions',
    description: 'Review per-person pricing across Kudremukh, Netravati, Kumara Parvatha, Tadiandamol, Kedarkantha, and Gokarna seasonal departures.',
    intro: 'Clear per-person pricing with permit guidance, meals, transport variants, and GST-transparent invoices.'
  },
  '/offers': {
    title: 'Seasonal Trek Offers & Active Coupons · Anthariksha Trekkers',
    h1: 'Current Seasonal Offers & Festival Trek Specials',
    description: 'Unlock verified seasonal campaign rates and coupon benefits for upcoming New Year, winter snow, and weekend Western Ghats departures.',
    intro: 'Explore server-validated festival specials including Gokarna Beachside New Year 2027, Kudremukh, and Kyatanamakki Hill Trek.'
  },
  '/new-year-gokarna-2027': {
    title: 'Gokarna Beachside New Year 2027 · Anthariksha Trekkers',
    h1: 'Gokarna Beachside New Year 2027 Coastal Celebration',
    description: 'Join the 2D/1N Gokarna New Year 2027 beachside camp departing 30 December from Bangalore with beach trails, bonfire night, and Murudeshwara Darshan.',
    intro: 'Coastal camp stays, sunset beach exploration, bonfire music, Murudeshwara visit, and flexible Bangalore transport.'
  },
  '/gallery': {
    title: 'Trek Photography & Community Gallery · Anthariksha Trekkers',
    h1: 'Real Trail Moments from Anthariksha Trekkers Batches',
    description: 'View authentic mountain landscapes, misty ridgelines, waterfall crossings, and community batch photos captured across our completed treks.',
    intro: 'Visual field notes and group batch albums from the Western Ghats and northern alpine passes.'
  },
  '/faq': {
    title: 'Trekking FAQs — Permits, Fitness & Packing · Anthariksha Trekkers',
    h1: 'Frequently Asked Questions About Trekking With Us',
    description: 'Everything you need to know before your first Anthariksha Trek: physical fitness, forest permits, Bangalore pickup points, luggage, rain gear, and cancellations.',
    intro: 'Clear answers compiled by our senior trek leads to prepare beginners and seasoned hikers safely.'
  },
  '/about': {
    title: 'About Anthariksha Trekkers — Born to Trek, Built to Explore',
    h1: 'About Anthariksha Trekkers',
    description: 'Discover the story, certified trek leads, safety standards, and responsible wilderness philosophy behind Anthariksha Trekkers in Bangalore.',
    intro: 'Founded in Bangalore in 2024, Anthariksha Trekkers organizes small-batch guided treks with trained outdoor leaders and local eco-conscious partners.'
  },
  '/contact': {
    title: 'Contact Anthariksha Trekkers — Bangalore Custom Trek Desk',
    h1: 'Contact & Plan Your Next Trek',
    description: 'Connect with our Bangalore coordinators for seat availability, group bookings, corporate offsite planning, and customized multi-day itineraries.',
    intro: 'Reach out by phone, WhatsApp, or custom trip planning form for personalised departure advice.'
  },
  '/privacy-policy': {
    title: 'Privacy Policy · Anthariksha Trekkers',
    h1: 'Privacy Policy',
    description: 'How Anthariksha Trekkers collects, processes, protects, and respects customer booking, consent, and personal data.'
  },
  '/terms-and-conditions': {
    title: 'Terms & Conditions · Anthariksha Trekkers',
    h1: 'Terms & Conditions',
    description: 'Participant eligibility, wilderness safety compliance, permit rules, and booking terms for Anthariksha Trekkers departures.'
  },
  '/cancellation-refund-policy': {
    title: 'Cancellation & Refund Policy · Anthariksha Trekkers',
    h1: 'Cancellation & Refund Policy',
    description: 'Detailed trek cancellation timelines, rescheduling terms, permit non-refundability, and refund processing rules.'
  },
  '/booking-policy': {
    title: 'Booking Policy · Anthariksha Trekkers',
    h1: 'Booking & Seat Confirmation Policy',
    description: 'How trek enquiries transition from coordinator review and seat allocation to confirmed tickets and departure manifests.'
  },
  '/cookie-policy': {
    title: 'Cookie & Consent Policy · Anthariksha Trekkers',
    h1: 'Cookie & Preference Policy',
    description: 'Information on strictly necessary session cookies and optional preference controls on Anthariksha Trekkers.'
  },
  '/data-protection': {
    title: 'Data Protection & Retention Policy · Anthariksha Trekkers',
    h1: 'Data Protection & Retention Practices',
    description: 'Encryption, retention periods, access controls, and data subject rights maintained by Anthariksha Trekkers.'
  },
  '/subprocessors': {
    title: 'Subprocessor Register · Anthariksha Trekkers',
    h1: 'Verified Infrastructure Subprocessors',
    description: 'Public register of infrastructure, cloud database, and hosting subprocessors powering Anthariksha Trekkers.'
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

function truncateDesc(text, maxLen = 158) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${lastSpace > 90 ? sliced.slice(0, lastSpace) : sliced}…`;
}

function absImg(imgPath) {
  if (!imgPath) return `${SITE_ORIGIN}/images/logo.png`;
  return String(imgPath).startsWith('http') ? imgPath : `${SITE_ORIGIN}${imgPath.startsWith('/') ? '' : '/'}${imgPath}`;
}

function breadcrumbLd(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  const itemListElement = [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_ORIGIN}/` }];
  let acc = '';
  segments.forEach((seg, idx) => {
    acc += `/${seg}`;
    const label = decodeURIComponent(seg).replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    itemListElement.push({ '@type': 'ListItem', position: idx + 2, name: label, item: `${SITE_ORIGIN}${acc}` });
  });
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement };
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
    ['/faq', 'FAQs'],
    ['/about', 'About Us'],
    ['/contact', 'Contact']
  ];
  return `<nav aria-label="Primary destinations and guides"><ul>${hubs
    .map(([href, label]) => `<li><a href="${href}">${htmlEscape(label)}</a></li>`)
    .join('')}</ul></nav>`;
}

function resolvePagePayload(pathname) {
  // 1. Fixed static pages (excluding '/')
  if (STATIC_PAGE_META[pathname]) {
    const m = STATIC_PAGE_META[pathname];
    const trekLinks = TREKS.slice(0, 12)
      .map((t) => `<li><a href="/experiences/${htmlEscape(t.slug || t.id)}">${htmlEscape(t.name)} (${htmlEscape(t.region)})</a></li>`)
      .join('');
    const stateLinks = STATE_GUIDES.map(
      (g) => `<li><a href="${g.prefix}">${htmlEscape(STATE_BY_PREFIX[g.prefix]?.name || g.code)} Tourism Guide</a></li>`
    ).join('');
    return {
      title: m.title,
      description: truncateDesc(m.description),
      image: `${SITE_ORIGIN}/images/web/hero-sunrise-1600.webp`,
      schemas: [breadcrumbLd(pathname)],
      body: `<main>
        ${navLinksHtml()}
        <section>
          <h1>${htmlEscape(m.h1)}</h1>
          <p>${htmlEscape(m.description)}</p>
          ${m.intro ? `<p>${htmlEscape(m.intro)}</p>` : ''}
        </section>
        <section>
          <h2>Featured Western Ghats & Himalayan Treks</h2>
          <ul>${trekLinks}</ul>
        </section>
        <section>
          <h2>State Tourism Editions</h2>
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
      const priceInr = trek.price ?? TREK_PRICES[trek.id] ?? null;
      const highlights = Array.isArray(trek.highlights) ? trek.highlights : [];
      const itinerary = Array.isArray(trek.itinerary) ? trek.itinerary : [];
      const desc = truncateDesc(
        `${trek.name} in ${trek.region} (${trek.duration || 'Weekend'}, ${trek.difficulty || 'Guided'})${priceInr ? ` from Rs ${priceInr}` : ''}. ${highlights.slice(0, 2).join(', ')}. Book with Anthariksha Trekkers.`
      );
      const tripSchema = {
        '@context': 'https://schema.org',
        '@type': 'TouristTrip',
        name: trek.name,
        description: desc,
        url: `${SITE_ORIGIN}${pathname}`,
        image: absImg(trek.image),
        provider: { '@type': 'TravelAgency', name: 'Anthariksha Trekkers', url: `${SITE_ORIGIN}/` }
      };
      if (priceInr) {
        tripSchema.offers = {
          '@type': 'Offer',
          priceCurrency: 'INR',
          price: String(priceInr),
          availability: 'https://schema.org/InStock',
          url: `${SITE_ORIGIN}${pathname}`
        };
      }
      const placeId = TREK_LOCATIONS[trek.id]?.place;
      const relatedLinks = TREKS.filter((o) => o.id !== trek.id)
        .slice(0, 6)
        .map((o) => `<li><a href="/experiences/${htmlEscape(o.slug || o.id)}">${htmlEscape(o.name)} — ${htmlEscape(o.region)}</a></li>`)
        .join('');
      return {
        title: `${trek.name} (${trek.region}) · Anthariksha Trekkers`,
        description: desc,
        image: absImg(trek.image),
        schemas: [breadcrumbLd(pathname), tripSchema],
        body: `<main>
          ${navLinksHtml()}
          <article>
            <h1>${htmlEscape(trek.name)}</h1>
            <p><strong>Region:</strong> ${htmlEscape(trek.region)} · <strong>Duration:</strong> ${htmlEscape(trek.duration || 'Guided Trip')} · <strong>Difficulty:</strong> ${htmlEscape(trek.difficulty || 'Moderate')}${priceInr ? ` · <strong>Starting Price:</strong> INR ${priceInr} per person` : ''}</p>
            ${trek.overview ? `<p>${htmlEscape(trek.overview)}</p>` : `<p>${htmlEscape(desc)}</p>`}
            ${highlights.length ? `<h2>Trek Highlights</h2><ul>${highlights.map((h) => `<li>${htmlEscape(h)}</li>`).join('')}</ul>` : ''}
            ${itinerary.length ? `<h2>Itinerary Overview</h2>${itinerary.map((d) => `<section><h3>${htmlEscape(d.title || 'Day Plan')}</h3>${Array.isArray(d.items) ? `<ul>${d.items.map((it) => `<li>${htmlEscape(it)}</li>`).join('')}</ul>` : ''}</section>`).join('')}` : ''}
            ${placeId ? `<p><a href="/destinations/${htmlEscape(placeId)}">Explore ${htmlEscape(trek.region)} destination guide</a></p>` : ''}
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
      const children = listChildrenSync(place.id);
      const treksHere = TREKS.filter((t) => {
        const p = TREK_LOCATIONS[t.id]?.place;
        return p && isWithin(p, place.id);
      });
      const typeLabel = LEVEL_LABEL[place.type] || 'Destination';
      const trailNames = treksHere.map((t) => t.name).slice(0, 3).join(', ');
      const desc = truncateDesc(
        `Explore ${place.name} (${typeLabel}) with Anthariksha Trekkers${trailNames ? `: featuring ${trailNames}` : ''}. Guided trails, itineraries, and Bangalore departures.`
      );
      const destSchema = {
        '@context': 'https://schema.org',
        '@type': 'TouristDestination',
        name: place.name,
        description: desc,
        url: `${SITE_ORIGIN}${pathname}`
      };
      return {
        title: `${place.name} — ${typeLabel} Trekking Guide · Anthariksha Trekkers`,
        description: desc,
        image: absImg(treksHere[0]?.image || '/images/web/blue-sky-ridge-1600.webp'),
        schemas: [breadcrumbLd(pathname), destSchema],
        body: `<main>
          ${navLinksHtml()}
          <article>
            <h1>${htmlEscape(place.name)} — ${htmlEscape(typeLabel)}</h1>
            <p>${htmlEscape(pathChain.map((n) => n.name).join(' › '))}</p>
            <p>${htmlEscape(desc)}</p>
            ${treksHere.length ? `<h2>Treks & Experiences in ${htmlEscape(place.name)}</h2><ul>${treksHere.map((t) => `<li><a href="/experiences/${htmlEscape(t.slug || t.id)}">${htmlEscape(t.name)} (${htmlEscape(t.duration || '')} · ${htmlEscape(t.difficulty || '')})</a></li>`).join('')}</ul>` : ''}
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
        title: `${state.name} Tourism — Destinations & Curated Itineraries · Anthariksha Trekkers`,
        description: desc,
        schemas: [breadcrumbLd(pathname)],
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
        title: `Curated ${state.name} Itineraries · Anthariksha Trekkers`,
        description: desc,
        schemas: [breadcrumbLd(pathname)],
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
          title: `${dest.name}, ${dest.district} — ${state.name} · Anthariksha Trekkers`,
          description: desc,
          image: absImg(primaryImg?.image_url),
          schemas: [breadcrumbLd(pathname), destSchema],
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
          title: `${itn.title} — ${state.name} Itinerary · Anthariksha Trekkers`,
          description: desc,
          schemas: [breadcrumbLd(pathname), tripSchema],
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

function injectHeadAndRoot(templateHtml, { pathname, payload, includeCanonical = true }) {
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

  const canonicalUrl = pathname === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${pathname}`;
  const headExtras = [];
  if (includeCanonical) {
    headExtras.push(`<link rel="canonical" href="${htmlEscape(canonicalUrl)}" />`);
    headExtras.push(`<meta property="og:url" content="${htmlEscape(canonicalUrl)}" />`);
    headExtras.push(`<link rel="alternate" hreflang="en-IN" href="${htmlEscape(canonicalUrl)}" />`);
  }
  for (const schema of payload.schemas || []) {
    headExtras.push(`<script type="application/ld+json">${JSON.stringify(schema)}</script>`);
  }
  if (headExtras.length) {
    out = out.replace('</head>', `    ${headExtras.join('\n    ')}\n  </head>`);
  }

  // Put semantic HTML inside <div id="root"> (visually lightweight container replaced on React createRoot mount)
  const semanticWrapper = `<div id="root"><div class="anth-prerender" data-prerender="true" style="max-width:72rem;margin:0 auto;padding:6rem 1.5rem 3rem;color:#14251e;background:#f8faf9;font-family:Manrope,system-ui,sans-serif">${payload.body}</div></div>`;
  out = out.replace('<div id="root"></div>', semanticWrapper);

  return out;
}

/**
 * Generates pre-rendered static HTML files in `outDir` for all entries listed in sitemap.xml.
 * Returns { count, homeUpdated }.
 */
export async function prerenderSitemapRoutes({ outDir, entries = [] }) {
  const indexPath = resolve(outDir, 'index.html');
  const baseTemplate = await readFile(indexPath, 'utf8');
  let count = 0;

  // 1. Enhance dist/index.html with semantic homepage body (keeping canonical excluded so copied 404.html stays canonical-free)
  const homePayload = resolvePagePayload('/');
  if (homePayload) {
    const homeHtml = injectHeadAndRoot(baseTemplate, {
      pathname: '/',
      payload: homePayload,
      includeCanonical: false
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
      includeCanonical: true
    });
    const outFile = join(outDir, `${pathname.slice(1)}.html`);
    await mkdir(dirname(outFile), { recursive: true });
    await writeFile(outFile, html, 'utf8');
    count += 1;
  }

  return { count };
}
