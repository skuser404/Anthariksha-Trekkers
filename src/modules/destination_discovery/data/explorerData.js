/**
 * Destination explorer data (India · International · Popular).
 *
 * Built only from the existing sources of truth — nothing here is a second
 * destination system:
 *   - indiaRegions.js      reference list of the 28 states and 8 union territories
 *   - lib/geography.js     destination directory (countries, regions, places)
 *   - lib/catalog.js       published trips (experiences carry a geography placeId)
 *   - lib/stateTourism.js  verified state guides (Supabase `destinations` merged
 *                          with the verified local datasets), loaded on demand
 *   - destinationPhotos.js photographs with licence and attribution
 *
 * Counts shown to visitors are limited to published catalogue trips and the
 * verified places/itineraries of the state guides. The geography directory is
 * demonstration data (GEO_SOURCE.status === 'DEMO'), so its place counts are
 * never shown as figures.
 */
import { getPathSync, isWithin, listPlacesSync, scopeOf, getPlaceSync } from '../../../lib/geography.js';
import { INDIA_REGIONS, INDIA_ZONES } from './indiaRegions.js';
import { destinationPhoto } from './destinationPhotos.js';

export { INDIA_ZONES };

export const EXPLORER_VIEWS = ['india', 'international', 'popular'];

export function normalizeSearch(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[’'`]/g, '')
    .replace(/&/g, ' and ')
    .replace(/\s+/g, ' ')
    .trim();
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Verified place and itinerary counts for every state guide. Loads
 * lib/stateTourism.js on demand so the explorer (and the homepage) do not
 * carry four state datasets in their first bundle. fetchStateCatalog caches
 * per state for five minutes and falls back to the verified local data.
 */
export async function loadStateGuideStats() {
  const mod = await import('../../../lib/stateTourism.js');
  const entries = await Promise.all(
    Object.values(mod.STATE_CONFIGS).map(async (cfg) => {
      const catalog = await mod.fetchStateCatalog(cfg.code);
      const verified = (catalog.destinations || []).filter((d) => (d.verification_status || 'verified') === 'verified');
      return [cfg.code, {
        code: cfg.code,
        slug: cfg.slug,
        route: cfg.routePrefix,
        places: verified.length,
        itineraries: (catalog.itineraries || []).length,
        districts: [...new Set(verified.map((d) => d.district).filter(Boolean))].length,
        placeNames: verified.map((d) => d.name).filter(Boolean),
        sourceMode: catalog.sourceMode || 'verified_local'
      }];
    })
  );
  return Object.fromEntries(entries);
}

function tripsWithin(placeId, experiences) {
  if (!placeId) return [];
  return experiences.filter((x) => x.placeId && isWithin(x.placeId, placeId));
}

/**
 * One record per state / union territory.
 * status: 'trips'   — published catalogue trips start here
 *         'guide'   — a verified state guide exists (no catalogue trips yet)
 *         'request' — nothing published yet; not shown (see availableIndiaRegions)
 */
export function buildIndiaExplorer(experiences = [], guideStats = null) {
  return INDIA_REGIONS.map((region) => {
    const trips = tripsWithin(region.geoId, experiences);
    const guide = region.guideCode && guideStats ? guideStats[region.guideCode] || null : null;
    const hasGuide = Boolean(region.guideCode);
    const directoryPlaces = region.geoId
      ? listPlacesSync((p) => (p.type === 'destination' || p.type === 'attraction') && isWithin(p.id, region.geoId))
      : [];

    const status = trips.length ? 'trips' : hasGuide ? 'guide' : 'request';
    const links = [];
    if (hasGuide) links.push({ kind: 'guide', to: `/${region.slug}`, label: 'Open state guide' });
    if (region.geoId) {
      links.push({
        kind: 'directory',
        to: `/destinations/${region.geoId}`,
        label: trips.length ? `View ${plural(trips.length, 'trip')}` : 'See places'
      });
    }

    const searchText = normalizeSearch([
      region.name,
      region.type === 'ut' ? 'union territory' : 'state',
      ...region.aliases,
      region.description,
      ...directoryPlaces.map((p) => [p.name, ...(p.aliases || [])].join(' ')),
      ...trips.map((x) => x.title),
      ...(guide?.placeNames || [])
    ].join(' '));

    return {
      ...region,
      typeLabel: region.type === 'ut' ? 'Union Territory' : 'State',
      photo: destinationPhoto(region.slug),
      tripCount: trips.length,
      trips,
      hasGuide,
      guide,
      status,
      links,
      primaryLink: links[0] || null,
      searchText
    };
  });
}

/**
 * The states and union territories the explorer shows: only those with
 * tourism content on this site, meaning published catalogue trips or a
 * verified state guide. Regions with neither (for example Haryana and
 * Jharkhand) are left out. They stay in indiaRegions.js as reference data
 * and appear automatically once a trip or a state guide is published there.
 */
export function availableIndiaRegions(records) {
  return records.filter((r) => r.status !== 'request');
}

/**
 * Applies the admin's state settings (public.catalogue_states, staging step 50)
 * to explorer records. `states` comes from useCatalogueStates(); without it the
 * records are returned unchanged.
 *   hidden      → removed
 *   unavailable → status 'unavailable': listed with its message, no links
 *   enabled     → listed even without trips or a guide
 * An admin description or hero image replaces the built-in one.
 */
export function applyStateSettings(records, states) {
  if (!states?.byCode?.size) return records;
  const out = [];
  for (const r of records) {
    const s = states.byCode.get(r.slug);
    if (!s) {
      out.push(r);
      continue;
    }
    if (s.visibility === 'hidden') continue;
    const next = { ...r };
    if (s.description) next.description = s.description;
    if (s.hero_image_url) {
      // Admin image: no responsive variants and no third-party credit line.
      next.photo = { key: `admin-${r.slug}`, src: s.hero_image_url, srcSet: undefined, alt: r.photo?.alt || r.name, width: r.photo?.width, height: r.photo?.height, credit: null };
    }
    if (s.visibility === 'unavailable') {
      next.status = 'unavailable';
      next.unavailableMessage = s.unavailable_message || 'Currently Unavailable';
      next.links = [];
      next.primaryLink = null;
    } else if (s.visibility === 'enabled' && r.status === 'request') {
      next.status = 'listed';
    }
    out.push(next);
  }
  return out;
}

/** Country descriptions written to match the photographs in destinationPhotos.js. */
const COUNTRY_COPY = {
  np: { photoKey: 'nepal', description: 'Khumbu and Annapurna base-camp trails, and the temple squares of the Kathmandu Valley.' },
  bt: { photoKey: 'bhutan', description: 'The Paro valley and the cliffside Taktsang monastery, Tiger’s Nest.' },
  lk: { photoKey: 'sri-lanka', description: 'Tea-country hikes around Ella and the old royal city of Kandy.' },
  vn: { photoKey: 'vietnam', description: 'Rice terraces around Sa Pa beneath Fansipan, the highest peak in Indochina.' },
  id: { photoKey: 'bali', label: 'Indonesia (Bali)', short: 'Bali', description: 'Bali’s volcanic highlands — the Mount Batur sunrise climb above Kintamani.' },
  th: { photoKey: 'thailand', description: 'Northern Thailand around Chiang Mai and Doi Inthanon, the country’s highest mountain.' }
};

/** Countries from the destination directory (scope: international). */
export function buildInternationalExplorer(experiences = []) {
  const countries = listPlacesSync((p) => p.type === 'country' && p.scope === 'international');
  return countries.map((country) => {
    const copy = COUNTRY_COPY[country.id] || {};
    const destinations = listPlacesSync((p) => p.type === 'destination' && isWithin(p.id, country.id)).map((p) => {
      const path = getPathSync(p.id);
      const city = path.find((x) => x.type === 'city');
      return { id: p.id, name: p.name, area: city?.name || '', to: `/destinations/${p.id}`, photo: destinationPhoto(p.id) };
    });
    const trips = tripsWithin(country.id, experiences);
    return {
      id: country.id,
      name: copy.label || country.name,
      countryName: country.name,
      description: copy.description || '',
      photo: destinationPhoto(copy.photoKey || country.id),
      destinations,
      tripCount: trips.length,
      to: `/destinations/${country.id}`,
      searchText: normalizeSearch([country.name, copy.label, copy.description, ...destinations.map((d) => `${d.name} ${d.area}`)].join(' '))
    };
  });
}

/** The international countries named on the homepage card, in directory order. */
export function internationalCountryNames() {
  return listPlacesSync((p) => p.type === 'country' && p.scope === 'international').map((c) => COUNTRY_COPY[c.id]?.short || c.name);
}

/**
 * Places with the most published trips: districts (grouped like the
 * homepage "Trending destinations") and the individual trailheads.
 */
export function buildPopularDestinations(experiences = []) {
  const byDistrict = new Map();
  const byPlace = new Map();
  for (const x of experiences) {
    if (!x.placeId) continue;
    const path = getPathSync(x.placeId);
    const district = path.find((p) => p.type === 'district') || path.find((p) => p.type === 'region');
    if (district) {
      const g = byDistrict.get(district.id) || { place: district, region: path.find((p) => p.type === 'region') || null, items: [] };
      g.items.push(x);
      byDistrict.set(district.id, g);
    }
    const place = getPlaceSync(x.placeId);
    if (place) {
      const g = byPlace.get(place.id) || { place, path, items: [] };
      g.items.push(x);
      byPlace.set(place.id, g);
    }
  }
  const regions = [...byDistrict.values()]
    .sort((a, b) => b.items.length - a.items.length || a.place.name.localeCompare(b.place.name))
    .map((g) => ({
      id: g.place.id,
      name: g.place.name,
      area: g.region && g.region.id !== g.place.id ? g.region.name : (scopeOf(g.place.id) === 'international' ? 'International' : 'India'),
      tripCount: g.items.length,
      image: g.items.find((x) => x.image)?.image || null,
      imageAlt: `${g.place.name} — ${g.items[0]?.title || 'trail'}`,
      to: `/destinations/${g.place.id}`
    }));
  const places = [...byPlace.values()]
    .sort((a, b) => b.items.length - a.items.length || a.place.name.localeCompare(b.place.name))
    .map((g) => ({
      id: g.place.id,
      name: g.place.name,
      area: [g.path.find((p) => p.type === 'district')?.name, g.path.find((p) => p.type === 'region')?.name].filter(Boolean).join(', '),
      tripCount: g.items.length,
      trips: g.items.map((x) => ({ slug: x.slug, title: x.title })),
      image: g.items.find((x) => x.image)?.image || null,
      imageAlt: g.items[0]?.title || g.place.name,
      to: `/destinations/${g.place.id}`
    }));
  return { regions, places };
}

export function filterIndiaRegions(records, { q = '', zone = '', status = '' } = {}) {
  const needle = normalizeSearch(q);
  return records.filter((r) => {
    if (zone && r.zone !== zone) return false;
    if (status && r.status !== status && !(status === 'guide' && r.hasGuide)) return false;
    if (needle && !r.searchText.includes(needle)) return false;
    return true;
  });
}

export function filterCountries(records, q = '') {
  const needle = normalizeSearch(q);
  return needle ? records.filter((c) => c.searchText.includes(needle)) : records;
}

export function summarizeIndia(records) {
  const states = records.filter((r) => r.type === 'state').length;
  const uts = records.filter((r) => r.type === 'ut').length;
  const withTrips = records.filter((r) => r.tripCount > 0).length;
  const withGuides = records.filter((r) => r.hasGuide).length;
  return { states, uts, withTrips, withGuides };
}
