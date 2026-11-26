/**
 * Sector 02 — DESTINATION_DISCOVERY data adapter.
 *
 * Reads ONLY through the established public boundaries:
 *   - src/lib/geography.js (currently backed by DEMO hierarchy)
 *   - src/lib/catalog.js (published trek catalogue + live Supabase overrides)
 *   - src/lib/explorePlaces.js (curated nearby sightseeing stops)
 *   - src/lib/supabase.js (read-only capability check)
 *
 * Strict data-integrity rules:
 *   - Never invent altitude, distance, duration, ratings, prices, reviews,
 *     availability, permits, or safety statements.
 *   - Keep DEMO geography metadata clearly marked (`GEO_SOURCE.status === 'DEMO'`).
 */
import {
  GEO_SOURCE,
  LEVEL_LABEL,
  getPlaceSync,
  getPathSync,
  listChildrenSync,
  listPlacesSync,
  isWithin,
  countryOf,
  scopeOf,
  describePlace
} from '../../../lib/geography.js';
import { EXPLORE_PLACES, TREK_NEARBY_MAP } from '../../../lib/explorePlaces.js';
import { HERITAGE_MONUMENTS } from '../../../data/heritageMonuments.js';
import { supabaseEnabled } from '../../../lib/supabase.js';

export { GEO_SOURCE, LEVEL_LABEL, getPlaceSync, getPathSync, listChildrenSync, isWithin, describePlace };

/**
 * The seven destination discovery categories required by Sector 02.
 * Filters derive strictly from existing place metadata, geography scope,
 * and linked catalogue listings.
 */
export const DESTINATION_CATEGORIES = [
  { key: 'all', label: 'All destinations', description: 'Every listed region, trailhead and stop' },
  { key: 'trekking', label: 'Trekking destinations', description: 'Peaks and valleys with trekking routes' },
  { key: 'mountain', label: 'Mountain destinations', description: 'Highland ridges, hill towns and peaks' },
  { key: 'adventure', label: 'Adventure destinations', description: 'Night treks, waterfalls, camping and coasts' },
  { key: 'sightseeing', label: 'Sightseeing destinations', description: 'Temples, estates, waterfalls and heritage' },
  { key: 'nature', label: 'Nature and wildlife', description: 'Forest belts, shola ridges, falls and sanctuaries' },
  { key: 'weekend', label: 'Weekend getaways', description: 'Places with 1–2 day listed departures' },
  { key: 'international', label: 'International destinations', description: 'Himalayan and South-East Asian demo regions' }
];

const HERITAGE_IMAGE_MAP = Object.fromEntries(
  HERITAGE_MONUMENTS.map((m) => [
    m.placeId,
    { image: m.image, description: m.description, type: 'Monument', highlights: m.highlights }
  ])
);

const ATTRACTION_IMAGE_MAP = {
  'att-horanadu-temple': EXPLORE_PLACES.find((p) => p.slug === 'horanadu'),
  'att-kalaseshwara': EXPLORE_PLACES.find((p) => p.slug === 'kalaseshwara'),
  'att-hanging-bridge': EXPLORE_PLACES.find((p) => p.slug === 'hanging-bridge'),
  'att-samse-tea': EXPLORE_PLACES.find((p) => p.slug === 'samse-tea'),
  'att-somavathi': EXPLORE_PLACES.find((p) => p.slug === 'somavathi-falls'),
  ...HERITAGE_IMAGE_MAP
};

const DESTINATION_PHOTO_FALLBACK = {
  'in-ka': '/images/green-ridge.jpg',
  'ka-chikkamagaluru': '/images/ridge-peak.jpg',
  'ka-mandya': '/images/activity-night-stars.jpg',
  'ka-vijayanagara': '/images/monument-hampi.jpg',
  'ka-mysuru': '/images/monument-mysore.jpg',
  'ka-chitradurga': '/images/monument-chitradurga.jpg',
  'ka-bagalkot': '/images/monument-badami.jpg',
  'ka-hassan': '/images/monument-belur.jpg',
  'dst-bawali-betta': '/images/mist-peak.jpg'
};

const MOUNTAIN_HINT = /peak|betta|parvatha|giri|hill|kudremukh|kodachadri|tadiandamol|triund|kedarkantha|everest|annapurna|fansipan|batur|inthanon|munnar|ooty|manali|coorg|wayanad|kurinjal|gangadikal|valikunja|ettina|kyatanamakki|ballalarayana|kudremukh|karnataka|himachal|uttarakhand|nepal|bhutan/i;
const NATURE_HINT = /falls|waterfall|forest|national park|sanctuary|wildlife|shola|tea|estate|river|beach|valley|hills|stream|lake/i;

function norm(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Experiences whose `placeId` equals `placeId` or sits anywhere beneath it.
 */
export function experiencesForPlace(placeId, experiences = []) {
  if (!placeId) return [];
  return experiences.filter((exp) => exp.placeId && isWithin(exp.placeId, placeId));
}

/**
 * Returns the primary verified image for a place if one exists on its linked
 * experiences or curated nearby stops; otherwise null (renders contour art).
 */
export function resolvePlaceImage(place, linkedExperiences) {
  if (!place) return null;
  const attraction = ATTRACTION_IMAGE_MAP[place.id];
  if (attraction?.image) return attraction.image;
  if (DESTINATION_PHOTO_FALLBACK[place.id]) return DESTINATION_PHOTO_FALLBACK[place.id];
  const withImage = linkedExperiences.find((exp) => Boolean(exp.image));
  return withImage ? withImage.image : null;
}

/**
 * Computes which Sector 02 discovery categories apply to a place strictly
 * from its existing attributes, ancestry, and linked experiences.
 */
export function categoriesForPlace(place, linkedExperiences = []) {
  const cats = new Set();
  const tags = Array.isArray(place.experiences) ? place.experiences : [];
  const scope = scopeOf(place.id);
  const expText = linkedExperiences.map((x) => `${x.title} ${x.tagline} ${x.summary || ''}`).join(' ');
  const combinedText = `${place.name} ${expText}`;

  if (tags.includes('trekking') || linkedExperiences.some((x) => x.categories.includes('trekking'))) {
    cats.add('trekking');
  }
  if (
    MOUNTAIN_HINT.test(place.name) ||
    (place.type === 'destination' && cats.has('trekking') && !/beach|river/i.test(place.name))
  ) {
    cats.add('mountain');
  }
  if (
    tags.includes('activities') ||
    linkedExperiences.some((x) => x.categories.includes('activities'))
  ) {
    cats.add('adventure');
  }
  if (
    place.type === 'attraction' ||
    tags.includes('sightseeing') ||
    linkedExperiences.some((x) => x.categories.includes('sightseeing'))
  ) {
    cats.add('sightseeing');
  }
  if (
    NATURE_HINT.test(combinedText) ||
    Boolean(ATTRACTION_IMAGE_MAP[place.id] && ATTRACTION_IMAGE_MAP[place.id].type !== 'Temple')
  ) {
    cats.add('nature');
  }
  if (linkedExperiences.some((x) => x.isWeekend)) {
    cats.add('weekend');
  }
  if (scope === 'international' || tags.includes('international')) {
    cats.add('international');
  }

  return Array.from(cats);
}

/**
 * Builds enriched destination records for discovery browsing.
 * Excludes top-level `country` nodes from the main card grid so users see
 * actionable destinations, regions, districts, cities, and attractions
 * (countries remain selectable in the geographic filter bar).
 */
export function buildDestinationRecords(experiences = []) {
  const all = listPlacesSync((p) => p.type !== 'country');
  return all.map((place) => {
    const path = getPathSync(place.id);
    const country = path.find((p) => p.type === 'country') || null;
    const region = path.find((p) => p.type === 'region') || null;
    const district = path.find((p) => p.type === 'district') || null;
    const city = path.find((p) => p.type === 'city') || null;
    const linked = experiencesForPlace(place.id, experiences);
    const categories = categoriesForPlace(place, linked);
    const image = resolvePlaceImage(place, linked);
    const attraction = ATTRACTION_IMAGE_MAP[place.id] || null;
    const scope = country?.scope || 'domestic';

    // Short factual summary built solely from existing path/attraction/linked tagline
    let summary = '';
    if (attraction?.description) {
      summary = attraction.description;
    } else if (linked.length === 1 && linked[0].tagline) {
      summary = linked[0].tagline;
    } else if (linked.length > 1) {
      summary = `${linked.length} listed experiences across ${place.name}.`;
    } else {
      summary = `${LEVEL_LABEL[place.type]} in the ${scope} demonstration directory — experiences planned on request.`;
    }

    const searchHaystack = norm([
      place.name,
      ...(place.aliases || []),
      ...path.map((p) => p.name),
      ...linked.map((x) => x.title)
    ].join(' '));

    return {
      id: place.id,
      name: place.name,
      type: place.type,
      typeLabel: LEVEL_LABEL[place.type] || place.type,
      aliases: place.aliases || [],
      scope,
      path,
      countryId: country?.id || '',
      regionId: region?.id || '',
      districtId: district?.id || '',
      cityId: city?.id || '',
      subtitle: describePlace(place.id).split(' · ')[1] || country?.name || '',
      image,
      summary,
      categories,
      experiences: linked,
      experienceCount: linked.length,
      hasVerifiedInventory: linked.length > 0,
      isDemoGeography: GEO_SOURCE.status === 'DEMO',
      searchHaystack,
      place
    };
  });
}

/**
 * Applies search query, category filter, and geographic filters to destination records.
 */
export function filterDestinations(records, filters) {
  const q = norm(filters.q);
  const category = filters.category && filters.category !== 'all' ? filters.category : '';
  const deepestGeo =
    filters.destination ||
    filters.city ||
    filters.district ||
    filters.region ||
    filters.country ||
    '';

  return records
    .filter((rec) => {
      if (category && !rec.categories.includes(category)) return false;
      if (deepestGeo && !isWithin(rec.id, deepestGeo)) return false;
      if (q && !rec.searchHaystack.includes(q)) return false;
      return true;
    })
    .sort((a, b) => {
      // Prioritize destinations with real listed experiences, then destination/attraction level, then name
      if (b.experienceCount !== a.experienceCount) return b.experienceCount - a.experienceCount;
      const typeOrder = { destination: 0, attraction: 1, district: 2, city: 3, region: 4 };
      const ta = typeOrder[a.type] ?? 5;
      const tb = typeOrder[b.type] ?? 5;
      if (ta !== tb) return ta - tb;
      return a.name.localeCompare(b.name);
    });
}

/**
 * Lists valid options for each level of the geographic cascade filter.
 */
export function getGeoFilterOptions({ country, region, district, city }) {
  const all = listPlacesSync();
  const countries = all.filter((p) => p.type === 'country').sort((a, b) => a.name.localeCompare(b.name));
  const regions = all
    .filter((p) => p.type === 'region' && (!country || isWithin(p.id, country)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const regionOrCountry = region || country;
  const districts = all
    .filter((p) => p.type === 'district' && (!regionOrCountry || isWithin(p.id, regionOrCountry)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const distOrAbove = district || regionOrCountry;
  const cities = all
    .filter((p) => p.type === 'city' && (!distOrAbove || isWithin(p.id, distOrAbove)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const cityOrAbove = city || distOrAbove;
  const destinations = all
    .filter((p) => (p.type === 'destination' || p.type === 'attraction') && (!cityOrAbove || isWithin(p.id, cityOrAbove)))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { countries, regions, districts, cities, destinations };
}

/**
 * Resolves full detail view data for a single place id, without inventing facts.
 */
export function getDestinationDetail(placeId, experiences = []) {
  const place = getPlaceSync(placeId);
  if (!place) return null;

  const path = getPathSync(place.id);
  const country = countryOf(place.id);
  const scope = country?.scope || 'domestic';
  const linkedExperiences = experiencesForPlace(place.id, experiences);
  const childPlaces = listChildrenSync(place.id).map((child) => {
    const childExps = experiencesForPlace(child.id, experiences);
    return {
      ...child,
      typeLabel: LEVEL_LABEL[child.type] || child.type,
      image: resolvePlaceImage(child, childExps),
      experienceCount: childExps.length
    };
  });

  const categories = categoriesForPlace(place, linkedExperiences);
  const heroImage = resolvePlaceImage(place, linkedExperiences);
  const attraction = ATTRACTION_IMAGE_MAP[place.id] || null;

  // Gather nearby explore stops referenced by linked experiences (if any)
  const nearbySlugs = new Set();
  for (const exp of linkedExperiences) {
    const mapped = TREK_NEARBY_MAP[exp.slug] || [];
    for (const slug of mapped) nearbySlugs.add(slug);
  }
  const nearbyStops = EXPLORE_PLACES.filter((stop) => nearbySlugs.has(stop.slug));

  // Published catalogue travel notes (only fields actually present on linked experiences; never invented)
  const catalogNotes = linkedExperiences
    .map((exp) => ({
      slug: exp.slug,
      title: exp.title,
      bestSeason: exp.raw?.bestSeason || null,
      fromBangalore: exp.raw?.fromBangalore || null,
      durationLabel: exp.durationLabel || null
    }))
    .filter((n) => n.bestSeason || n.fromBangalore || n.durationLabel);

  // Missing backend fields explicitly documented for CONTENT_DESTINATIONS / DATABASE
  const missingFields = [
    'Verified GPS coordinates & route geometry (TRACKING_MAPS / DATABASE)',
    'Verified altitude, distance & duration records (CONTENT_DESTINATIONS)',
    'Forest permit & seasonal closure status (CONTENT_DESTINATIONS)',
    'Live departure capacity & pricing rules (BOOKING_PAYMENTS / DATABASE)'
  ];

  return {
    place,
    path,
    country,
    scope,
    typeLabel: LEVEL_LABEL[place.type] || place.type,
    subtitle: describePlace(place.id).split(' · ')[1] || country?.name || '',
    heroImage,
    attraction,
    categories,
    childPlaces,
    linkedExperiences,
    nearbyStops,
    catalogNotes,
    missingFields,
    dataStatus: {
      geographyStatus: GEO_SOURCE.status,
      geographyVerification: GEO_SOURCE.verification,
      supabaseConfigured: supabaseEnabled
    }
  };
}

/**
 * Recommends related destinations (siblings in same district/region/country,
 * or sharing a discovery category), never duplicating the active place.
 */
export function getRelatedDestinations(placeId, allRecords, limit = 4) {
  const current = getPlaceSync(placeId);
  if (!current) return [];
  const currentPath = getPathSync(placeId);
  const parentId = current.parent;
  const regionId = currentPath.find((p) => p.type === 'region')?.id;
  const currentScope = scopeOf(placeId);
  const currentRecord = allRecords.find((r) => r.id === placeId);
  const currentCats = new Set(currentRecord?.categories || []);

  const scored = allRecords
    .filter((r) => r.id !== placeId && !isWithin(r.id, placeId) && !isWithin(placeId, r.id))
    .map((r) => {
      let score = 0;
      if (parentId && r.place.parent === parentId) score += 40;
      if (regionId && r.regionId === regionId) score += 25;
      if (r.scope === currentScope) score += 10;
      for (const c of r.categories) {
        if (currentCats.has(c)) score += 6;
      }
      if (r.experienceCount > 0) score += 12;
      if (r.image) score += 5;
      return { record: r, score };
    })
    .sort((a, b) => b.score - a.score || b.record.experienceCount - a.record.experienceCount || a.record.name.localeCompare(b.record.name));

  return scored.slice(0, limit).map((s) => s.record);
}
