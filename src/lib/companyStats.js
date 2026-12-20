/**
 * Authoritative Company Statistics & Live Catalogue Route Breakdown.
 *
 * Separates:
 *   1. CMS-configurable Company Milestones (`homepage_sections['company_stats']` —
 *      Founded Year, Happy Trekkers milestone, Batches Led milestone, optional Recognitions)
 *   2. Live, non-duplicate Route & Category Counts derived directly from the active catalogue
 *      (`useCatalog()` + `EXPLORE_PLACES` + `HERITAGE_MONUMENTS` + international directory).
 */
import { EXPLORE_PLACES } from './explorePlaces.js';
import { HERITAGE_MONUMENTS } from '../data/heritageMonuments.js';
import { listPlacesSync, scopeOf } from './geography.js';

export const COMPANY_STATS_SECTION_KEY = 'company_stats';

export const DEFAULT_COMPANY_STATS = [
  {
    key: 'founded_year',
    value: '2024',
    label: 'Founded in Bangalore',
    detail: 'Est. 2024 · Western Ghats & Beyond',
    enabled: true,
    kind: 'milestone'
  },
  {
    key: 'happy_trekkers',
    value: '10K+',
    label: 'Happy Trekkers',
    detail: 'Reported community milestone',
    enabled: true,
    kind: 'milestone'
  },
  {
    key: 'batches_led',
    value: '900+',
    label: 'Batches Led',
    detail: 'Reported organizational milestone',
    enabled: true,
    kind: 'milestone'
  },
  {
    key: 'recognitions',
    value: '',
    label: 'Recognitions & Awards',
    detail: 'Optional milestone (admin-configured)',
    enabled: false,
    kind: 'milestone'
  }
];

function cleanStatText(v, maxLen = 60) {
  return String(v || '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

/**
 * Normalizes CMS-stored company stat items while enforcing safe bounds.
 */
export function normalizeCompanyStatsItems(items) {
  if (!Array.isArray(items) || items.length === 0) return DEFAULT_COMPANY_STATS;
  const byKey = new Map();
  for (const row of items) {
    if (!row || !row.key) continue;
    const key = cleanStatText(row.key, 40);
    if (!key) continue;
    byKey.set(key, {
      key,
      value: cleanStatText(row.value, 24),
      label: cleanStatText(row.label, 60),
      detail: cleanStatText(row.detail, 80),
      enabled: row.enabled !== false,
      kind: 'milestone'
    });
  }
  const merged = DEFAULT_COMPANY_STATS.map((def) => {
    const ov = byKey.get(def.key);
    return ov ? { ...def, ...ov } : def;
  });
  for (const [k, v] of byKey.entries()) {
    if (!DEFAULT_COMPANY_STATS.some((d) => d.key === k)) merged.push(v);
  }
  return merged;
}

/**
 * Resolves active public milestone stats from `CmsProvider.sectionsByKey`.
 */
export function resolveCompanyStats(sectionsByKey) {
  const sec = sectionsByKey?.[COMPANY_STATS_SECTION_KEY];
  if (sec && sec.is_visible === false) return [];
  const normalized = normalizeCompanyStatsItems(sec?.items);
  return normalized.filter((item) => item.enabled !== false && item.value.length > 0 && item.label.length > 0);
}

/**
 * Computes deduplicated, accurate catalogue route & category metrics.
 */
export function computeCatalogueBreakdown(experiences = []) {
  const uniqueMap = new Map();
  for (const exp of Array.isArray(experiences) ? experiences : []) {
    const key = exp?.slug || exp?.id;
    if (!key || uniqueMap.has(key)) continue;
    uniqueMap.set(key, exp);
  }
  const unique = Array.from(uniqueMap.values());

  const trekking = unique.filter((x) => Array.isArray(x.categories) && x.categories.includes('trekking')).length;
  const sightseeing = unique.filter((x) => Array.isArray(x.categories) && x.categories.includes('sightseeing')).length;
  const beach = unique.filter(
    (x) => (Array.isArray(x.activityTypes) && x.activityTypes.includes('beach')) || /\bbeach\b/i.test(x.title || '')
  ).length;
  const listedIntl = unique.filter((x) => Array.isArray(x.categories) && x.categories.includes('international')).length;
  const intlDestinations = listPlacesSync((p) => p.type === 'destination' && scopeOf(p.id) === 'international').length;
  const heritageStops = EXPLORE_PLACES.length + HERITAGE_MONUMENTS.length;

  const difficulties = {
    easy: unique.filter((x) => x.difficulty === 'EASY').length,
    easyModerate: unique.filter((x) => x.difficulty === 'EASY_MODERATE').length,
    moderate: unique.filter((x) => x.difficulty === 'MODERATE').length,
    difficult: unique.filter((x) => x.difficulty === 'DIFFICULT').length
  };

  return {
    totalRoutes: unique.length,
    trekking,
    sightseeing,
    beach,
    internationalListed: listedIntl,
    internationalDestinations: intlDestinations,
    international: Math.max(listedIntl, intlDestinations),
    heritageStops,
    trailheadStops: EXPLORE_PLACES.length,
    heritageMonuments: HERITAGE_MONUMENTS.length,
    openForBooking: unique.filter((x) => x.bookingAllowed).length,
    difficulties
  };
}
