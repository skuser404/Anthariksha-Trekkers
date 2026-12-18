/**
 * Admin-managed Indian state availability helpers (pure JS).
 *
 * Derives state status dynamically from live catalogue trips, admin CMS
 * `destinations` records, and `homepage_sections` overrides rather than
 * hardcoding static state availability.
 */
import { INDIA_STATES } from '../modules/destination_discovery/data/indiaRegions.js';

const STATE_UNAVAILABLE_LABEL = 'Currently Unavailable';

function readStateSetting(states, stateOrRegion) {
  if (!states?.byName?.size || !stateOrRegion) return null;
  const raw = String(stateOrRegion);
  const direct = states.byName.get(raw.trim().toLowerCase());
  if (direct) return direct;
  const suffix = raw.includes('·') ? raw.split('·').pop() : '';
  return suffix ? states.byName.get(suffix.trim().toLowerCase()) || null : null;
}

const STATE_GUIDE_ROUTES = {
  TN: '/tamil-nadu',
  KL: '/kerala',
  MH: '/maharashtra',
  AP: '/andhra-pradesh'
};

export const PRIORITY_FOOTER_STATE_SLUGS = [
  'karnataka',
  'kerala',
  'tamil-nadu',
  'maharashtra',
  'andhra-pradesh',
  'telangana',
  'goa',
  'himachal-pradesh',
  'uttarakhand',
  'rajasthan',
  'meghalaya',
  'sikkim'
];

const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

function destinationRouteForState(region) {
  if (region.guideCode && STATE_GUIDE_ROUTES[region.guideCode]) {
    return STATE_GUIDE_ROUTES[region.guideCode];
  }
  if (region.geoId) return `/destinations/${region.geoId}`;
  return `/destinations?state=${region.slug}`;
}

/**
 * Resolves the 12 core footer / discovery Indian states with real backend availability:
 * - Honours Step 50 `public.catalogue_states` (`hidden`, `unavailable`, `enabled`, `auto`) first
 * - Also honours admin CMS `destinations` record & `sectionsByKey.disabled_states`
 */
export function resolveAdminManagedStates({
  experiences = [],
  destinationsById = {},
  sectionsByKey = {},
  catalogueStates = null
} = {}) {
  const cmsRecords = Object.values(destinationsById || {});
  const disabledConfig = Array.isArray(sectionsByKey?.disabled_states?.items)
    ? new Set(sectionsByKey.disabled_states.items.map((x) => slugify(x)))
    : new Set();

  return PRIORITY_FOOTER_STATE_SLUGS.map((slug) => {
    const region = INDIA_STATES.find((s) => s.slug === slug);
    if (!region) return null;

    const step50 = readStateSetting(catalogueStates, region.name);
    if (step50?.visibility === 'hidden') return null;

    const matchingExps = (experiences || []).filter((x) => {
      const stSlug = slugify(x.state);
      const locSlug = slugify(x.location);
      return (
        stSlug === slug ||
        (region.geoId && x.placeId && String(x.placeId).startsWith(region.geoId.slice(0, 5))) ||
        locSlug.includes(slug)
      );
    });

    const cmsStateRow = cmsRecords.find(
      (d) =>
        slugify(d.slug) === slug ||
        slugify(d.name) === slug ||
        slugify(d.region) === slug
    );

    const isExplicitlyDisabled =
      step50?.visibility === 'unavailable' ||
      disabledConfig.has(slug) ||
      (cmsStateRow && cmsStateRow.publication_status && cmsStateRow.publication_status !== 'published');

    const hasVerifiedGuide = Boolean(region.guideCode && STATE_GUIDE_ROUTES[region.guideCode]);
    const hasPublishedTrips = matchingExps.length > 0;
    const hasPublishedCmsState = Boolean(cmsStateRow && cmsStateRow.publication_status === 'published');

    const available =
      !isExplicitlyDisabled &&
      (step50?.visibility === 'enabled' || hasPublishedTrips || hasVerifiedGuide || hasPublishedCmsState);

    let to = destinationRouteForState(region);
    if (!hasVerifiedGuide && hasPublishedTrips && matchingExps.length === 1 && !region.geoId) {
      to = `/experiences/${matchingExps[0].slug}`;
    }

    return {
      slug: region.slug,
      name: region.name,
      geoId: region.geoId || null,
      guideCode: region.guideCode || null,
      available,
      statusLabel: available ? `${matchingExps.length || 'Guide'} active` : (step50?.unavailable_message || STATE_UNAVAILABLE_LABEL),
      unavailableMessage: step50?.unavailable_message || STATE_UNAVAILABLE_LABEL,
      tripCount: matchingExps.length,
      to
    };
  }).filter(Boolean);
}
