/**
 * Responsive variants for the large local photos in /public.
 * The originals (up to 12 MB) stay untouched; web-sized WebP copies live in
 * /public/images/web/<name>-<width>.webp (generated in Sector 01 with sharp).
 */
const VARIANTS = {
  '/images/blue-sky-ridge.jpg': 'blue-sky-ridge',
  '/images/cliff-summit.jpg': 'cliff-summit',
  '/images/cta-mist.jpg': 'cta-mist',
  '/images/forest-stream.jpg': 'forest-stream',
  '/images/green-ridge.jpg': 'green-ridge',
  '/images/hero-sunrise.jpg': 'hero-sunrise',
  '/images/misty-trees.jpg': 'misty-trees',
  '/images/ridge-peak.jpg': 'ridge-peak',
  '/images/waterfall.jpg': 'waterfall',
  '/images/sunset-trekker.jpg': 'sunset-trekker',
  '/images/kumara-valley.jpg': 'kumara-valley',
  '/images/twin-falls.jpg': 'twin-falls',
  '/images/river-crossing.jpg': 'river-crossing',
  '/images/mist-ridge.jpg': 'mist-ridge',
  '/images/mist-peak.jpg': 'mist-peak',
  '/images/cliff-mist.jpg': 'cliff-mist',
  '/images/shola-creek.jpg': 'shola-creek',
  '/images/trail-climb.jpg': 'trail-climb',
  '/images/monument-hampi.jpg': 'monument-hampi',
  '/images/monument-mysore.jpg': 'monument-mysore',
  '/images/monument-chitradurga.jpg': 'monument-chitradurga',
  '/images/monument-badami.jpg': 'monument-badami',
  '/images/monument-belur.jpg': 'monument-belur',
  '/images/monument-halebidu.jpg': 'monument-halebidu',
  '/images/monument-shravanabelagola.jpg': 'monument-shravanabelagola',
  '/images/activity-camping.jpg': 'activity-camping',
  '/images/activity-night-stars.jpg': 'activity-night-stars',
  '/images/activity-paragliding.jpg': 'activity-paragliding',
  '/images/activity-group-trek.jpg': 'activity-group-trek',
  '/Horanadu TEMPLE VIEW.webp': 'horanadu-temple-view',
  '/Kalasheshwaraswamy-Temple-Kalasa-Chikmagalur.jpg': 'kalasheshwaraswamy-temple-kalasa-chikmagalur',
  '/Hanging-Bridge-in-Kalasa 1.png': 'hanging-bridge-in-kalasa-1',
  '/KALASA FRONT VIEW.jpg': 'kalasa-front-view',
  '/images/treks/brahmatal.jpg': 'trek-brahmatal',
  '/images/treks/dayara-bugyal.jpg': 'trek-dayara-bugyal',
  '/images/treks/dudhsagar.jpg': 'trek-dudhsagar',
  '/images/treks/gadaikallu.jpg': 'trek-gadaikallu',
  '/images/treks/gokarna.jpg': 'trek-gokarna',
  '/images/treks/har-ki-dun.jpg': 'trek-har-ki-dun',
  '/images/treks/kuari-pass.jpg': 'trek-kuari-pass',
  '/images/treks/manali.jpg': 'trek-manali',
  '/images/treks/gadaikallu.webp': 'trek-gadaikallu',
  '/images/festivals/christmas-himalayan-hero.jpg': 'festival-christmas-himalayan-hero',
  '/images/festivals/diwali-festival-hero.jpg': 'festival-diwali-festival-hero',
  '/images/festivals/eid-lanterns-hero.jpg': 'festival-eid-lanterns-hero',
  '/images/festivals/holi-festival-hero.jpg': 'festival-holi-festival-hero',
  '/images/festivals/makar-sankranti-hero.jpg': 'festival-makar-sankranti-hero',
  '/images/festivals/navratri-dussehra-hero.jpg': 'festival-navratri-dussehra-hero',
  '/images/festivals/new-year-dawn-hero.jpg': 'festival-new-year-dawn-hero',
  '/images/festivals/onam-backwaters-hero.jpg': 'festival-onam-backwaters-hero',
  '/images/festivals/pongal-harvest-hero.jpg': 'festival-pongal-harvest-hero',
  '/images/festivals/republic-day-hero.jpg': 'festival-republic-day-hero',
  '/images/campaigns/gokarna-new-year-2027.jpg': 'campaign-gokarna-new-year-2027',
  '/images/campaigns/gokarna-new-year-2027.webp': 'campaign-gokarna-new-year-2027',
  '/images/destinations/arunachal.jpg': 'place-arunachal',
  '/images/destinations/bali.jpg': 'place-bali',
  '/images/destinations/bhutan.jpg': 'place-bhutan',
  '/images/destinations/himachal.jpg': 'place-himachal',
  '/images/destinations/kashmir.jpg': 'place-kashmir',
  '/images/destinations/ladakh.jpg': 'place-ladakh',
  '/images/destinations/maharashtra.jpg': 'place-maharashtra',
  '/images/destinations/meghalaya.jpg': 'place-meghalaya',
  '/images/destinations/nepal.jpg': 'place-nepal',
  '/images/destinations/rajasthan.jpg': 'place-rajasthan',
  '/images/destinations/sikkim.jpg': 'place-sikkim',
  '/images/destinations/sri-lanka.jpg': 'place-sri-lanka',
  '/images/destinations/tamil-nadu.jpg': 'place-tamil-nadu',
  '/images/destinations/thailand.jpg': 'place-thailand',
  '/images/destinations/uttarakhand.jpg': 'place-uttarakhand'
};

/** Width of the larger copy when the original is narrower than 1600 px. */
const LARGE_WIDTH = {
  'trek-brahmatal': 1280,
  'trek-dayara-bugyal': 1080,
  'trek-dudhsagar': 1280,
  'trek-gadaikallu': 1344,
  'trek-gokarna': 1280,
  'trek-har-ki-dun': 1280,
  'trek-kuari-pass': 1280,
  'trek-manali': 1280,
  'festival-christmas-himalayan-hero': 1376,
  'festival-diwali-festival-hero': 1376,
  'festival-eid-lanterns-hero': 1376,
  'festival-holi-festival-hero': 1376,
  'festival-makar-sankranti-hero': 1376,
  'festival-navratri-dussehra-hero': 1376,
  'festival-new-year-dawn-hero': 1376,
  'festival-onam-backwaters-hero': 1376,
  'festival-pongal-harvest-hero': 1376,
  'festival-republic-day-hero': 1376,
  'campaign-gokarna-new-year-2027': 1344,
  'place-arunachal': 1280,
  'place-bali': 1280,
  'place-bhutan': 1280,
  'place-himachal': 1280,
  'place-kashmir': 1280,
  'place-ladakh': 1280,
  'place-maharashtra': 1280,
  'place-meghalaya': 1280,
  'place-nepal': 1280,
  'place-rajasthan': 1280,
  'place-sikkim': 1280,
  'place-sri-lanka': 1080,
  'place-tamil-nadu': 1280,
  'place-thailand': 1280,
  'place-uttarakhand': 1280
};
const largeWidth = (key) => LARGE_WIDTH[key] || 1600;

/**
 * `sizes` for the main picture of inner pages. Phones get the 800 px file (over 2x sharpness in
 * a 350 px frame) instead of the 1600 px one. The build preloads with the same value.
 */
export const HERO_SIZES = '(max-width: 640px) 260px, (max-width: 1024px) 92vw, 520px';

/**
 * Same idea for cards: a full-width card on a phone asks for the 800 px file instead of the 1600 px
 * one, which is three to five times larger and looks the same at that size.
 */
export function capPhoneSizes(sizes) {
  return /^\(max-width: \d+px\) (?:8\d|9\d|100)vw/.test(sizes || '') ? `(max-width: 640px) 260px, ${sizes}` : sizes;
}

/** Width to request for a full-width photo that is set by script instead of srcset. */
export const screenPhotoWidth = () => (typeof window !== 'undefined' && window.innerWidth <= 640 ? 800 : 1600);

export const LOGO_SRC = '/images/web/logo-192.png';

function variantKey(src) {
  if (!src) return null;
  if (VARIANTS[src]) return VARIANTS[src];
  const webMatch = String(src).match(/^\/images\/web\/([a-z0-9-]+)-(?:800|1080|1280|1344|1376|1600)\.webp$/);
  return webMatch ? webMatch[1] : null;
}

/** Returns { src, srcSet } for known local photos, otherwise null. */
export function localVariants(src) {
  const key = variantKey(src);
  if (!key) return null;
  return {
    src: `/images/web/${key}-800.webp`,
    srcSet: `/images/web/${key}-800.webp 800w, /images/web/${key}-${largeWidth(key)}.webp ${largeWidth(key)}w`
  };
}

/**
 * srcset for a Wikimedia photo stored at 1280 px, otherwise undefined. Wikimedia only serves fixed
 * widths; 500, 960 and 1280 exist for every state-guide photo.
 */
export function wikimediaSrcSet(src) {
  if (!/^https:\/\/(?:thumb|upload)\.wikimedia\.org\/.+\/1280px-[^/]+$/.test(String(src || ''))) return undefined;
  return [500, 960, 1280].map((w) => `${src.replace('/1280px-', `/${w}px-`)} ${w}w`).join(', ');
}

/** Best single URL for a local photo at roughly `width` px. */
export function optimizedSrc(src, width = 800) {
  const key = variantKey(src);
  if (!key) return src;
  return `/images/web/${key}-${width > 800 ? largeWidth(key) : 800}.webp`;
}
