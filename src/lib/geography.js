/**
 * Geography data access — the only module UI code uses for places.
 *
 * Today it reads the DEMO dataset (src/data/demo/geography.demo.js). When the
 * DATABASE sector ships the geography tables + `/api/v1/destinations`, swap
 * the body of `loadAll()` for the API call; every function keeps its async
 * signature so callers don't change.
 */
import { PLACES, DATASET_META } from '../data/demo/geography.demo.js';

export const GEO_SOURCE = DATASET_META; // { status: 'DEMO', ... }

export const LEVELS = ['country', 'region', 'district', 'city', 'destination', 'attraction'];

export const LEVEL_LABEL = {
  country: 'Country',
  region: 'State / Region',
  district: 'District',
  city: 'City',
  destination: 'Destination',
  attraction: 'Attraction'
};

let cache = null;
function loadAll() {
  if (!cache) {
    const byId = new Map(PLACES.map((p) => [p.id, p]));
    cache = Promise.resolve({ list: PLACES, byId });
  }
  return cache;
}

/** Synchronous lookup — safe once the dataset is bundled (demo) or warmed. */
const byIdSync = new Map(PLACES.map((p) => [p.id, p]));
export function getPlaceSync(id) {
  return id ? byIdSync.get(id) || null : null;
}

/** Direct children of a place (null = countries). */
export function listChildrenSync(parentId) {
  return PLACES.filter((p) => (p.parent || null) === (parentId || null)).sort((a, b) => a.name.localeCompare(b.name));
}

/** Every place matching a predicate. */
export function listPlacesSync(predicate = () => true) {
  return PLACES.filter(predicate);
}

/** Ancestors from the country down to (and including) the place. */
export function getPathSync(id) {
  const out = [];
  let cur = getPlaceSync(id);
  while (cur) {
    out.unshift(cur);
    cur = getPlaceSync(cur.parent);
  }
  return out;
}

/** True when `id` equals `ancestorId` or sits anywhere beneath it. */
export function isWithin(id, ancestorId) {
  if (!ancestorId) return true;
  return getPathSync(id).some((p) => p.id === ancestorId);
}

/** The country a place belongs to. */
export function countryOf(id) {
  return getPathSync(id)[0] || null;
}

export function scopeOf(id) {
  return countryOf(id)?.scope || null;
}

export async function listCountries({ scope } = {}) {
  const { list } = await loadAll();
  return list.filter((p) => p.type === 'country' && (!scope || p.scope === scope));
}

/**
 * All places of `type` that sit anywhere beneath `ancestorId`.
 * (Levels may be skipped, so we test ancestry instead of direct parent.)
 */
export async function listWithin(ancestorId, type, { experience } = {}) {
  const { list } = await loadAll();
  return list
    .filter((p) => p.type === type && p.id !== ancestorId && isWithin(p.id, ancestorId))
    .filter((p) => !experience || !p.experiences || p.experiences.includes(experience))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Autocomplete search.
 * @param {string} q
 * @param {{ types?: string[], within?: string, scope?: 'domestic'|'international', experience?: string, limit?: number }} opts
 */
export async function searchPlaces(q, { types, within, scope, experience, limit = 8 } = {}) {
  const { list } = await loadAll();
  const needle = norm(q.trim());
  const scored = [];
  for (const p of list) {
    if (types && !types.includes(p.type)) continue;
    if (within && !isWithin(p.id, within)) continue;
    if (scope && scopeOf(p.id) !== scope) continue;
    if (experience && p.experiences && !p.experiences.includes(experience)) continue;
    let score = needle ? -1 : 1;
    if (needle) {
      const names = [p.name, ...(p.aliases || [])].map(norm);
      for (const n of names) {
        if (n === needle) score = Math.max(score, 100);
        else if (n.startsWith(needle)) score = Math.max(score, 80);
        else if (n.split(/[\s(-]+/).some((w) => w.startsWith(needle))) score = Math.max(score, 60);
        else if (n.includes(needle)) score = Math.max(score, 40);
      }
      if (score < 0) {
        // Match on ancestors ("karnataka" finds every Karnataka place)
        const path = getPathSync(p.id).slice(0, -1).map((a) => norm(a.name));
        if (path.some((n) => n.startsWith(needle))) score = 10;
      }
    }
    if (score >= 0) scored.push({ p, score: score + LEVELS.indexOf(p.type) * 0.1 });
  }
  scored.sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name));
  return scored.slice(0, limit).map((s) => s.p);
}

/** "Mullayanagiri · Chikkamagaluru, Karnataka" */
export function describePlace(id) {
  const path = getPathSync(id);
  if (!path.length) return '';
  const self = path[path.length - 1];
  const context = path
    .slice(0, -1)
    .filter((p) => p.type !== 'country' || p.scope === 'international')
    .reverse()
    .slice(0, 2)
    .map((p) => p.name)
    .join(', ');
  return context ? `${self.name} · ${context}` : self.name;
}
