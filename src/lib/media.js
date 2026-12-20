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
  '/KALASA FRONT VIEW.jpg': 'kalasa-front-view'
};

/**
 * `sizes` for the main picture of inner pages. Phones get the 800 px file (over 2x sharpness in
 * a 350 px frame) instead of the 1600 px one. The build preloads with the same value.
 */
export const HERO_SIZES = '(max-width: 640px) 260px, (max-width: 1024px) 92vw, 520px';

export const LOGO_SRC = '/images/web/logo-192.png';

function variantKey(src) {
  if (!src) return null;
  if (VARIANTS[src]) return VARIANTS[src];
  const webMatch = String(src).match(/^\/images\/web\/([a-z0-9-]+)-(?:800|1600)\.webp$/);
  return webMatch ? webMatch[1] : null;
}

/** Returns { src, srcSet } for known local photos, otherwise null. */
export function localVariants(src) {
  const key = variantKey(src);
  if (!key) return null;
  return {
    src: `/images/web/${key}-800.webp`,
    srcSet: `/images/web/${key}-800.webp 800w, /images/web/${key}-1600.webp 1600w`
  };
}

/** Best single URL for a local photo at roughly `width` px. */
export function optimizedSrc(src, width = 800) {
  const key = variantKey(src);
  if (!key) return src;
  return `/images/web/${key}-${width > 800 ? 1600 : 800}.webp`;
}
