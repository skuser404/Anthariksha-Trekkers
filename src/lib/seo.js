import { routeSeo, SITE_ORIGIN } from '../config/seoRoutes.js';

function headElement(doc, selector, create) {
  let el = doc.head.querySelector(selector);
  if (!el && create) {
    el = create();
    doc.head.appendChild(el);
  }
  return el;
}

const DEFAULT_META_BY_PATH = {
  '/': {
    title: 'Anthariksha Trekkers — Western Ghats Adventures from Bangalore',
    description: 'Curated weekend treks across Karnataka\'s Western Ghats — Kudremukh, Netravati, Bandaje, Kumara Parvatha and more. Small batches, certified trek leads, and real wilderness.'
  },
  '/experiences': {
    title: 'All Treks, Camps & Experiences · Anthariksha Trekkers',
    description: 'Browse all curated treks, weekend getaways, homestays, waterfalls, and mountain expeditions across Karnataka, Kerala, the Himalayas, and beyond.'
  },
  '/destinations': {
    title: 'Trekking Destinations & Trailheads Across India · Anthariksha Trekkers',
    description: 'Explore Western Ghats peaks, Sahyadri forts, Himalayan passes, and coastal trails organized by state, district, and region.'
  },
  '/explore': {
    title: 'Explore Curated Categories & Seasonal Trails · Anthariksha Trekkers',
    description: 'Filter weekend treks, monsoon waterfalls, sunrise summits, camping batches, and custom itineraries by category and terrain.'
  },
  '/homestays': {
    title: 'Mountain Homestays & Nature Stays · Anthariksha Trekkers',
    description: 'Handpicked Malnad, Chikmagalur, Coorg, and hillside stays paired with guided local trails and bonfires.'
  },
  '/packages': {
    title: 'Trek Packages & Custom Group Trips · Anthariksha Trekkers',
    description: 'Group departures, corporate retreats, family getaways, and bespoke multi-day itineraries from Bangalore.'
  },
  '/pricing': {
    title: 'Transparent Trek Pricing & Departures · Anthariksha Trekkers',
    description: 'Compare per-person pricing, transport options, and inclusions across Western Ghats and Himalayan treks.'
  },
  '/offers': {
    title: 'Seasonal Trek Offers & Festival Campaigns · Anthariksha Trekkers',
    description: 'Active seasonal trek discounts, holiday packages, and coupon offers on upcoming Anthariksha Trekkers departures.'
  },
  '/new-year-gokarna-2027': {
    title: 'Gokarna Beachside New Year 2027 · Anthariksha Trekkers',
    description: '2D/1N Gokarna New Year 2027 beachside camp, bonfire, coastal trails, and Murudeshwara departure from Bangalore.'
  },
  '/gallery': {
    title: 'Trail Gallery & Batch Moments · Anthariksha Trekkers',
    description: 'Authentic trekker photography and group batch moments across Western Ghats ridges, waterfalls, and mountain camps.'
  },
  '/faq': {
    title: 'Frequently Asked Questions · Anthariksha Trekkers',
    description: 'Answers about trek difficulty, packing lists, transport pickups from Bangalore, safety gear, refunds, and group bookings.'
  },
  '/about': {
    title: 'About Anthariksha Trekkers — Bangalore Adventure Community',
    description: 'Born to Trek, Built to Explore. Learn about Anthariksha Trekkers, our safety-first trek leads, and curated outdoor experiences.'
  },
  '/contact': {
    title: 'Contact & Plan a Custom Trek · Anthariksha Trekkers',
    description: 'Reach Anthariksha Trekkers in Bangalore for weekend departures, private group treks, corporate outings, and travel planning.'
  }
};

function setMetaAttr(doc, attrKey, attrVal, content) {
  if (!content) return;
  const el = headElement(doc, `meta[${attrKey}="${attrVal}"]`, () => {
    const m = doc.createElement('meta');
    m.setAttribute(attrKey, attrVal);
    return m;
  });
  el.setAttribute('content', content);
}

/**
 * Keeps exactly one canonical link, one og:url and one robots meta in <head>
 * for the current route (see src/config/seoRoutes.js):
 *   public route -> canonical + og:url = production URL, no robots meta;
 *   anything else -> robots noindex, and no canonical link.
 * Also synchronises dynamic description, og:title, og:description, og:image,
 * twitter:title, and twitter:description when supplied or resolved for the route.
 */
export function applyRouteSeo(doc, pathname, search = '', metaOverride = null) {
  if (!doc?.head) return null;
  const seo = routeSeo(pathname, search);
  const pathKey = seo.canonical ? seo.canonical.slice(SITE_ORIGIN.length) || '/' : '/';
  const fallbackMeta = DEFAULT_META_BY_PATH[pathKey] || null;

  const resolvedTitle = metaOverride?.title || fallbackMeta?.title || '';
  const resolvedDesc = metaOverride?.description || fallbackMeta?.description || '';
  const resolvedImg = metaOverride?.image
    ? (String(metaOverride.image).startsWith('http') ? metaOverride.image : `${SITE_ORIGIN}${metaOverride.image}`)
    : null;

  if (resolvedTitle && typeof doc.title === 'string') {
    doc.title = resolvedTitle;
  }

  const canonicalNodes = doc.head.querySelectorAll('link[rel="canonical"]');
  if (seo.canonical) {
    const link = canonicalNodes[0] || headElement(doc, 'link[rel="canonical"]', () => {
      const el = doc.createElement('link');
      el.setAttribute('rel', 'canonical');
      return el;
    });
    link.setAttribute('href', seo.canonical);
    for (let i = 1; i < canonicalNodes.length; i += 1) canonicalNodes[i].remove();
    const ogUrl = headElement(doc, 'meta[property="og:url"]', () => {
      const el = doc.createElement('meta');
      el.setAttribute('property', 'og:url');
      return el;
    });
    ogUrl.setAttribute('content', seo.canonical);
  } else {
    canonicalNodes.forEach((node) => node.remove());
  }

  if (resolvedDesc) {
    setMetaAttr(doc, 'name', 'description', resolvedDesc);
    setMetaAttr(doc, 'property', 'og:description', resolvedDesc);
    setMetaAttr(doc, 'name', 'twitter:description', resolvedDesc);
  }
  if (resolvedTitle) {
    setMetaAttr(doc, 'property', 'og:title', resolvedTitle);
    setMetaAttr(doc, 'name', 'twitter:title', resolvedTitle);
  }
  if (resolvedImg) {
    setMetaAttr(doc, 'property', 'og:image', resolvedImg);
    setMetaAttr(doc, 'name', 'twitter:image', resolvedImg);
  }

  const robotsNodes = doc.head.querySelectorAll('meta[name="robots"]');
  if (seo.robots) {
    const meta = robotsNodes[0] || headElement(doc, 'meta[name="robots"]', () => {
      const el = doc.createElement('meta');
      el.setAttribute('name', 'robots');
      return el;
    });
    meta.setAttribute('content', seo.robots);
    for (let i = 1; i < robotsNodes.length; i += 1) robotsNodes[i].remove();
  } else {
    robotsNodes.forEach((node) => node.remove());
  }
  return seo;
}
