/**
 * One source for page titles, descriptions and breadcrumbs, shared by:
 *   - scripts/prerender.mjs (static HTML written at build time),
 *   - src/lib/seo.js, src/app/usePageTitle.js and src/app/SeoManager.jsx (the running app).
 * Keeping both on the same text stops the app from replacing a good prerendered
 * title with a weaker one after it loads.
 *
 * Pure functions and plain data only: Node imports this file at build time.
 */
import { SITE_ORIGIN, STATE_GUIDES } from './seoRoutes.js';
import { TREKS } from '../data/trekCatalog.js';
import { getPathSync } from '../lib/geography.js';

export const BRAND = 'Anthariksha Trekkers';
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 158;

/** `hero` is the first large picture on the page; the build preloads it. */
export const STATIC_PAGE_META = {
  '/': {
    title: 'Anthariksha Trekkers: Western Ghats Treks from Bangalore',
    h1: 'Curated Treks Across the Western Ghats & Beyond',
    description: 'Guided weekend treks from Bangalore across Karnataka\'s Western Ghats: Kudremukh, Netravati, Bandaje, Kumara Parvatha and more, with day-wise itineraries.',
    intro: 'Guided mountain treks, waterfalls, sunrise ridges and custom trips from Bangalore across Karnataka and beyond.',
    hero: '/images/web/hero-sunrise-1600.webp'
  },
  '/experiences': {
    title: 'All Treks & Trips from Bangalore | Anthariksha Trekkers',
    h1: 'Every Trek & Outdoor Experience We Run',
    description: 'Compare our guided treks and trips by difficulty, length and style, from one-night sunrise climbs near Bangalore to multi-day Western Ghats routes.',
    intro: 'Filter by style or difficulty and open any trip for its day-wise itinerary.',
    hero: '/images/web/ridge-peak-1600.webp'
  },
  '/destinations': {
    title: 'Trekking Destinations in India | Anthariksha Trekkers',
    h1: 'Explore India by State, District & Trailhead',
    description: 'Find treks and travel guides by state and district, including Chikkamagaluru, Kodagu, Shivamogga, Tamil Nadu, Kerala, Maharashtra and Andhra Pradesh.',
    intro: 'Browse regional guides, Western Ghats trailheads and trekking districts.',
    ogImage: '/images/web/blue-sky-ridge-1600.webp'
  },
  '/explore': {
    title: 'Explore Trips by Category | Anthariksha Trekkers',
    h1: 'Explore Adventures by Category & Terrain',
    description: 'Browse treks, camping, waterfalls, sightseeing and homestay trips by category to find the right kind of outing for your group.',
    intro: 'Find the right outdoor format for solo trekkers, friends, families and corporate teams.',
    hero: '/images/web/forest-stream-1600.webp'
  },
  '/homestays': {
    title: 'Malnad & Coorg Homestays | Anthariksha Trekkers',
    h1: 'Malnad, Chikmagalur & Coorg Mountain Homestays',
    description: 'Hill-country homestays around Chikmagalur, Coorg and Kalasa that can be paired with a guided trek and home-cooked meals.',
    intro: 'Pair a Malnad or Kodagu homestay with a nearby guided trek.',
    hero: '/images/web/misty-trees-1600.webp'
  },
  '/packages': {
    title: 'Trek Packages & Private Group Trips | Anthariksha Trekkers',
    h1: 'Group Trek Packages & Custom Private Departures',
    description: 'Join a group departure from Bangalore or plan a private trek for your college, family or company, with transport and self-arrival options.',
    intro: 'Choose a group departure or ask us to plan a private trip around your dates.',
    hero: '/images/web/kumara-valley-1600.webp'
  },
  '/pricing': {
    title: 'Trek Prices & Inclusions | Anthariksha Trekkers',
    h1: 'Trek Pricing & Package Inclusions',
    description: 'See per-person prices for our listed treks and trips, what each one includes and which transport options are available.',
    intro: 'Per-person prices with inclusions and transport options for each listed trip.',
    hero: '/images/web/cliff-summit-1600.webp'
  },
  '/offers': {
    title: 'Trek Offers & Seasonal Deals | Anthariksha Trekkers',
    h1: 'Current Seasonal Offers & Festival Trek Specials',
    description: 'See current seasonal offers and coupon terms on our treks and trips. Every coupon is checked by our booking system before it is applied.',
    intro: 'Current campaign offers and their terms.',
    hero: '/images/web/cliff-summit-1600.webp'
  },
  '/new-year-gokarna-2027': {
    title: 'Gokarna Beach New Year 2027 Trip | Anthariksha Trekkers',
    h1: 'Gokarna Beachside New Year 2027',
    description: 'Two-day Gokarna New Year 2027 trip from Bangalore with a beachside celebration, bonfire and a Murudeshwara stop. See the plan and terms.',
    intro: 'A beachside New Year celebration at Gokarna with a Murudeshwara stop on the way home.',
    ogImage: '/images/web/campaign-gokarna-new-year-2027-1344.webp'
  },
  '/gallery': {
    title: 'Trek Photo Gallery | Anthariksha Trekkers',
    h1: 'Moments from the Western Ghats',
    description: 'Photographs of Western Ghats ridges, waterfalls, forest trails and group treks with Anthariksha Trekkers.',
    intro: 'Photographs from the ridges, forests and waterfalls where we trek.',
    hero: '/images/web/waterfall-1600.webp'
  },
  '/faq': {
    title: 'Trekking FAQs: Fitness, Pickup, Refunds | Anthariksha',
    h1: 'Frequently Asked Questions',
    description: 'Answers about Bangalore pickup points, trek difficulty, what to carry, booking requests, cancellations and refunds.',
    intro: 'Practical answers to read before you book.',
    hero: '/images/web/ridge-peak-1600.webp'
  },
  '/about': {
    title: 'About Anthariksha Trekkers, Bangalore',
    h1: 'About Anthariksha Trekkers',
    description: 'Meet Anthariksha Trekkers, a Bangalore trekking community started in 2024 that runs guided treks in the Western Ghats.',
    intro: 'Founded in Bangalore in 2024, Anthariksha Trekkers organises guided treks across the Western Ghats.',
    hero: '/images/web/misty-trees-1600.webp'
  },
  '/contact': {
    title: 'Contact & Plan a Custom Trek | Anthariksha Trekkers',
    h1: 'Contact & Plan Your Next Trek',
    description: 'Call, WhatsApp or write to Anthariksha Trekkers in Bangalore about dates, group bookings, corporate outings or a custom trek.',
    intro: 'Reach us by phone, WhatsApp or the trip planning form.',
    hero: '/images/web/waterfall-1600.webp'
  },
  '/privacy-policy': {
    title: 'Privacy Policy | Anthariksha Trekkers',
    h1: 'Privacy Policy',
    description: 'How Anthariksha Trekkers collects, uses, stores and protects customer, booking and consent information.'
  },
  '/terms-and-conditions': {
    title: 'Terms & Conditions | Anthariksha Trekkers',
    h1: 'Terms & Conditions',
    description: 'Participant eligibility, safety responsibilities, permit rules and booking terms for Anthariksha Trekkers trips.'
  },
  '/cancellation-refund-policy': {
    title: 'Cancellation & Refund Policy | Anthariksha Trekkers',
    h1: 'Cancellation & Refund Policy',
    description: 'Cancellation timelines, rescheduling terms, permit charges and how refunds are processed for Anthariksha Trekkers trips.'
  },
  '/booking-policy': {
    title: 'Booking Policy | Anthariksha Trekkers',
    h1: 'Booking & Seat Confirmation Policy',
    description: 'How a trek enquiry is reviewed, when a seat is confirmed and when you receive your ticket.'
  },
  '/cookie-policy': {
    title: 'Cookie Policy | Anthariksha Trekkers',
    h1: 'Cookie & Preference Policy',
    description: 'Which essential and optional cookies this site uses, and how to change your choices at any time.'
  },
  '/data-protection': {
    title: 'Data Protection & Retention | Anthariksha Trekkers',
    h1: 'Data Protection & Retention Practices',
    description: 'How long Anthariksha Trekkers keeps personal data, how it is protected and the rights you have over it.'
  },
  '/subprocessors': {
    title: 'Subprocessors | Anthariksha Trekkers',
    h1: 'Subprocessor Register',
    description: 'The hosting, database and other service providers that process data for Anthariksha Trekkers.'
  }
};

/** Adds the brand when it fits; a long descriptive title stands on its own. */
export function brandTitle(title) {
  const t = String(title || '').replace(/\s+/g, ' ').trim();
  if (!t) return BRAND;
  if (t.includes('Anthariksha')) return t;
  const full = `${t} | ${BRAND}`;
  return full.length <= TITLE_MAX ? full : t;
}

const ABBREVIATION_END = /\b(?:St|Dr|Mt|Ft|No|Sr|Jr|Rd|vs|c|ca|approx)\.$/;

/** Cuts at a word boundary so a search result never ends mid-word. */
export function clampDescription(text, max = DESCRIPTION_MAX) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  // Last full sentence that fits; "St." / "Dr." / "c." are abbreviations, not sentence ends.
  let sentence = '';
  for (const m of clean.slice(0, max + 1).matchAll(/[.!?](?=\s)/g)) {
    const s = clean.slice(0, m.index + 1);
    if (!ABBREVIATION_END.test(s)) sentence = s;
  }
  if (sentence.length >= 100) return sentence;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > 90 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–—]+$/, '')}…`;
}

const hasNumber = (v) => /\d/.test(String(v || ''));

/**
 * Title and description for a trek page. Uses only fields the listing has, and
 * leaves out the price because it can change without a new build.
 */
export function trekMeta(trek) {
  const road = /km$/.test(String(trek.fromBangalore || '').trim());
  const name = trek.name;
  const comingSoon = String(trek.availabilityStatus || '').toLowerCase() === 'coming_soon'
    || /\b(upcoming|tba|to be announced)\b/i.test(String(trek.bestSeason || ''));
  const label = comingSoon ? 'Coming Soon' : 'Itinerary & Price';
  const title = [
    road ? `${name} from Bangalore: ${label}` : null,
    `${name}: ${label}`
  ].find((t) => t && t.length <= TITLE_MAX) || name;
  const region = trek.region || trek.location || '';
  const where = region ? ` in ${String(region).replace(/\s*·\s*/g, ', ')}` : '';
  const facts = [
    trek.duration,
    trek.difficulty ? `${String(trek.difficulty).toLowerCase()} grade` : null,
    hasNumber(trek.distance) ? trek.distance : null,
    road ? `about ${trek.fromBangalore} from Bangalore` : null
  ].filter(Boolean).join(', ');
  const lead = `${name}${where}${facts ? `: ${facts}` : ''}`;
  const bestSeason = comingSoon ? '' : String(trek.bestSeason || '').trim();
  const options = comingSoon
    ? [`${lead}. Dates to be announced. See the planned day-wise route.`, `${lead}. Dates to be announced.`]
    : [
        bestSeason ? `${lead}. See the day-wise plan, best season (${bestSeason}) and booking options.` : null,
        bestSeason ? `${lead}. Best season: ${bestSeason}. See the day-wise plan.` : null,
        bestSeason ? `${lead}. Best season: ${bestSeason}.` : null,
        `${lead}. See the day-wise plan and booking options.`
      ].filter(Boolean);
  return {
    title: brandTitle(title),
    description: options.find((d) => d.length <= DESCRIPTION_MAX) || clampDescription(options[options.length - 1])
  };
}

/** Title and description for an explorer place. `guide` is its entry in destinationGuides.js. */
export function placeMeta(place, typeLabel, guide = null) {
  if (guide) return { title: brandTitle(guide.title), description: clampDescription(guide.description) };
  return {
    title: brandTitle(`${place.name}: Treks & Trips`),
    description: clampDescription(`${place.name} (${String(typeLabel || 'destination').toLowerCase()}): listed treks, nearby stops and custom trip planning with ${BRAND}.`)
  };
}

/*
 * State travel guides (/tamil-nadu, /kerala, /maharashtra, /andhra-pradesh and their pages).
 * Sprint B1: scripts/prerender.mjs and the state_tourism pages both call these builders, so the
 * static HTML and the running app show the same title and description (before this, the app
 * replaced each prerendered description with a different one after it loaded).
 */
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
/** What a state destination page is, by its primary category (used when the summary is too long). */
const GUIDE_KIND = {
  adventure_outdoor: 'outdoor guide', beaches_coastal: 'beach guide', family_sightseeing: 'sightseeing guide',
  heritage_forts: 'heritage guide', hill_stations: 'hill station guide', museums_culture: 'culture guide',
  temples_pilgrimage: 'temple visit guide', trekking: 'trek guide', waterfalls_rivers: 'river and waterfall guide',
  wildlife_nature: 'wildlife and nature guide'
};
/** "September to May (crisp winter views Dec–Feb)" -> "September to May"; "Year-round" -> "year-round". */
const shortSeason = (s) => { const t = norm(String(s || '').replace(/\(.*?\)/g, '').split(/[;,]/)[0]); return /^year-round$/i.test(t) ? 'year-round' : t; };
const mentions = (text, part) => Boolean(part) && norm(text).toLowerCase().includes(norm(part).toLowerCase());

/** The first candidate within TITLE_MAX (branded when the brand still fits), else the shortest one. */
function fitTitle(candidates) {
  const list = [...new Set(candidates.map(norm).filter(Boolean))];
  if (!list.length) return BRAND;
  const fits = list.find((c) => c.length <= TITLE_MAX);
  if (fits) return brandTitle(fits);
  return list.reduce((a, b) => (b.length < a.length ? b : a));
}

/**
 * A state destination page. The district is left out when the place name already contains it
 * ("Madurai Meenakshi Temple & Historic Core, Madurai" → "…, Tamil Nadu"). h1 is the place name,
 * as the app's page heading shows it.
 */
export function stateDestinationSeo(dest, stateName) {
  const name = norm(dest?.name);
  const district = norm(dest?.district);
  const where = district && !mentions(name, district) ? district : '';
  const title = fitTitle([
    where ? `${name}, ${where}` : null,
    stateName && !mentions(name, stateName) ? `${name}, ${stateName}` : null,
    name
  ]);
  const place = [where, stateName].filter(Boolean).join(', ');
  const summary = norm(dest?.short_summary) || 'Travel guide, highlights, nearest airport and railhead, best season and permits.';
  const lead = `${name}${place ? ` in ${place}` : ''}`;
  const full = `${lead}: ${summary}`;
  if (full.length <= DESCRIPTION_MAX) return { title, h1: name, description: full };
  const sentence = clampDescription(full);
  if (!sentence.endsWith('…')) return { title, h1: name, description: sentence };
  // The summary does not fit: describe what the page holds instead of cutting it mid-sentence.
  const kind = GUIDE_KIND[dest?.primary_category] || 'travel guide';
  const season = shortSeason(dest?.best_season);
  const air = dest?.nearest_airport ? ' and nearest airport' : '';
  const options = [
    season ? `${lead}: ${kind} with highlights, best season (${season})${air}.` : null,
    season ? `${lead}: ${kind}, best season (${season})${air}.` : null,
    season && stateName ? `${name} in ${stateName}: ${kind}, best season (${season})${air}.` : null,
    `${lead}: ${kind} with highlights${air}.`,
    `${name}: ${kind} with highlights${air}.`
  ].filter(Boolean);
  return { title, h1: name, description: options.find((d) => d.length <= DESCRIPTION_MAX) || clampDescription(full) };
}

/** A state itinerary page. */
export function stateItinerarySeo(itn, stateName) {
  const t = norm(itn?.title);
  const span = itn?.duration_days ? `${itn.duration_days}D/${itn.duration_nights ?? Math.max(0, itn.duration_days - 1)}N ` : '';
  const summary = norm(itn?.subtitle || itn?.overview) || 'Day-by-day route and travel planning.';
  const full = `${t} (${span}${stateName} itinerary): ${summary}`;
  if (full.length <= DESCRIPTION_MAX) return { title: fitTitle([t]), description: full };
  // Too long to show whole: state the trip length, grade and season instead of cutting the summary.
  const days = itn?.duration_days ? `${itn.duration_days}-day ` : '';
  const grade = itn?.difficulty ? `${String(itn.difficulty).toLowerCase()} ` : '';
  const season = shortSeason(itn?.best_season);
  const options = [
    season ? `${t}: ${days}${grade}${stateName} itinerary with day-by-day route and stops. Best season: ${season}.` : null,
    season ? `${t}: ${days}${stateName} itinerary, day-by-day route. Best season: ${season}.` : null,
    `${t}: ${days}${stateName} itinerary with day-by-day route and stops.`,
    `${t}: ${days}${stateName} itinerary.`
  ].filter(Boolean);
  return { title: fitTitle([t]), description: options.find((d) => d.length <= DESCRIPTION_MAX) || clampDescription(full) };
}

/** A state landing page. Counts come from the published static catalogue, as the sitemap does. */
export function stateLandingSeo(stateName, destinationCount, itineraryCount) {
  return {
    title: fitTitle([`${stateName} Travel Guide & Itineraries`]),
    description: clampDescription(
      `Explore ${destinationCount} ${stateName} destinations and ${itineraryCount} multi-day itineraries: how to get there, best season, permits and custom trip planning from Bangalore.`
    )
  };
}

/** A state itinerary index page. */
export function stateItinerariesSeo(stateName) {
  return {
    title: fitTitle([`${stateName} Itineraries`]),
    description: clampDescription(
      `Browse geographically ordered multi-day ${stateName} circuits, district stops and trek itineraries, with custom trip planning from Bangalore.`
    )
  };
}

const humanize = (seg) => decodeURIComponent(seg).replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const STATIC_NAMES = {
  '/experiences': 'Treks & Trips',
  '/destinations': 'Destinations',
  '/new-year-gokarna-2027': 'Gokarna New Year 2027',
  '/faq': 'FAQ'
};

/**
 * Breadcrumb trail with real names and only addresses that exist. `leafName` overrides the
 * last label when the caller knows it (state guide pages). The homepage has no trail.
 */
export function breadcrumbTrail(pathname, leafName = '') {
  const parts = String(pathname || '/').split('/').filter(Boolean);
  if (!parts.length) return [];
  const trail = [{ name: 'Home', path: '/' }];
  const [section, second, third] = parts;
  const self = `/${parts.join('/')}`;

  if (section === 'destinations' && second) {
    trail.push({ name: STATIC_NAMES['/destinations'], path: '/destinations' });
    const chain = getPathSync(second).filter((p) => p.type !== 'country');
    if (chain.length) chain.forEach((p) => trail.push({ name: p.name, path: `/destinations/${p.id}` }));
    else trail.push({ name: leafName || humanize(second), path: self });
    return trail;
  }
  if (section === 'experiences' && second) {
    const trek = TREKS.find((t) => (t.slug || t.id) === second || t.id === second);
    trail.push({ name: STATIC_NAMES['/experiences'], path: '/experiences' });
    trail.push({ name: leafName || trek?.name || humanize(second), path: self });
    return trail;
  }
  if (STATE_GUIDES.some((g) => g.prefix === `/${section}`)) {
    trail.push({ name: humanize(section), path: `/${section}` });
    // "/<state>/destinations" is not a page, so it never appears in the trail.
    if (second === 'itineraries') trail.push({ name: 'Itineraries', path: `/${section}/itineraries` });
    if (third) trail.push({ name: leafName || humanize(third), path: self });
    return trail;
  }
  trail.push({ name: STATIC_NAMES[self] || STATIC_PAGE_META[self]?.h1 || humanize(parts[parts.length - 1]), path: self });
  return trail;
}

export function breadcrumbLd(pathname, leafName = '') {
  const trail = breadcrumbTrail(pathname, leafName);
  if (trail.length < 2) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: c.name,
      item: c.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${c.path}`
    }))
  };
}
