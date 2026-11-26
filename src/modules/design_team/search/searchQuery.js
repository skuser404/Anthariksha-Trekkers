/**
 * Search state ⇄ URL, validation, cascade helpers and result matching.
 * Pure functions only — easy to unit-test once Vitest lands (Phase 3).
 */
import { getPathSync, getPlaceSync, isWithin, describePlace } from '../../../lib/geography.js';
import { TREK_NEARBY_MAP } from '../../../lib/explorePlaces.js';
import { CATEGORY_KEYS, BUDGET_OPTIONS, ACTIVITY_TYPES, DIFFICULTY_OPTIONS, getCategory } from './categoryConfig.js';

const ATTRACTION_SLUG_BY_ID = {
  'att-horanadu-temple': 'horanadu',
  'att-kalaseshwara': 'kalaseshwara',
  'att-hanging-bridge': 'hanging-bridge',
  'att-samse-tea': 'samse-tea',
  'att-somavathi': 'somavathi-falls'
};

// ── Field keys per category (also the URL parameter names) ────────────────
export const FIELDS = {
  trekking: ['country', 'region', 'district', 'destination', 'trek', 'difficulty', 'date', 'travellers'],
  activities: ['activity', 'destination', 'date', 'participants', 'budget'],
  sightseeing: ['country', 'region', 'city', 'attraction', 'date', 'visitors'],
  homestays: ['destination', 'checkin', 'checkout', 'guests', 'rooms'],
  explore: ['destination', 'experience', 'budget', 'date'],
  international: ['country', 'region', 'city', 'destination', 'from', 'to', 'travellers']
};

const COUNT_FIELDS = { travellers: [1, 30], participants: [1, 30], visitors: [1, 30], guests: [1, 20], rooms: [1, 10] };

export function defaultValues(category) {
  const v = {};
  for (const k of FIELDS[category]) v[k] = COUNT_FIELDS[k] ? (k === 'guests' ? 2 : 1) : '';
  if (category === 'international') v.travellers = 2;
  return v;
}

export function todayISO() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

// ── URL encoding ───────────────────────────────────────────────────────────
export function toSearchParams(category, values) {
  const p = new URLSearchParams();
  p.set('cat', category);
  for (const k of FIELDS[category]) {
    const v = values[k];
    if (v === '' || v == null) continue;
    p.set(k, String(v));
  }
  return p;
}

export function fromSearchParams(params) {
  const raw = params.get('cat');
  const category = CATEGORY_KEYS.includes(raw) ? raw : 'trekking';
  const values = defaultValues(category);
  for (const k of FIELDS[category]) {
    const v = params.get(k);
    if (v == null) continue;
    if (COUNT_FIELDS[k]) {
      const [min, max] = COUNT_FIELDS[k];
      const n = Math.round(Number(v));
      values[k] = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : values[k];
    } else {
      values[k] = v.slice(0, 80);
    }
  }
  return { category, values };
}

// ── Validation ─────────────────────────────────────────────────────────────
const LOCATION_KEYS = {
  trekking: ['destination', 'district', 'region', 'country', 'trek'],
  activities: ['activity', 'destination'],
  sightseeing: ['attraction', 'city', 'region', 'country'],
  homestays: ['destination'],
  explore: ['destination', 'experience'],
  international: ['country', 'region', 'city', 'destination']
};

const LOCATION_MESSAGE = {
  trekking: 'Choose a destination, region or trek to search.',
  activities: 'Choose an activity type or a destination.',
  sightseeing: 'Choose a country, state, city or attraction.',
  homestays: 'Tell us where you would like to stay.',
  explore: 'Choose a destination or an experience category.',
  international: 'Choose a country to begin.'
};

/** Returns { field: message }. Empty object = valid. */
export function validate(category, v) {
  const e = {};
  const today = todayISO();
  const anyLocation = LOCATION_KEYS[category].some((k) => v[k]);
  if (!anyLocation) e[LOCATION_KEYS[category][0]] = LOCATION_MESSAGE[category];
  if (category === 'international' && !v.country) e.country = LOCATION_MESSAGE.international;
  if (category === 'homestays' && !v.destination) e.destination = LOCATION_MESSAGE.homestays;

  for (const k of ['date', 'checkin', 'from']) {
    if (v[k] && v[k] < today) e[k] = 'Pick today or a future date.';
  }
  if (category === 'homestays') {
    if (!v.checkin) e.checkin = 'Add a check-in date.';
    if (!v.checkout) e.checkout = 'Add a check-out date.';
    else if (v.checkin && v.checkout <= v.checkin) e.checkout = 'Check-out must be after check-in.';
    if (v.rooms > v.guests) e.rooms = 'Rooms cannot exceed guests.';
  }
  if (category === 'international' && v.from && v.to && v.to < v.from) e.to = 'Return date must be after departure.';
  for (const [k, [min, max]] of Object.entries(COUNT_FIELDS)) {
    if (k in v && (v[k] < min || v[k] > max)) e[k] = `Choose between ${min} and ${max}.`;
  }
  return e;
}

// ── Cascading location helpers ─────────────────────────────────────────────
/** Location keys, outermost first, that a category exposes. */
export const CASCADE = {
  trekking: ['country', 'region', 'district', 'destination'],
  sightseeing: ['country', 'region', 'city', 'attraction'],
  international: ['country', 'region', 'city', 'destination'],
  activities: ['destination'],
  homestays: ['destination'],
  explore: ['destination']
};

/** Set one level; clear deeper levels that no longer sit inside it. */
export function setLevel(category, values, key, id) {
  const keys = CASCADE[category];
  const next = { ...values, [key]: id };
  for (const deeper of keys.slice(keys.indexOf(key) + 1)) {
    if (!id || (next[deeper] && !isWithin(next[deeper], id))) next[deeper] = '';
  }
  // A specific trek belongs to one place; any location change re-opens the choice.
  if (category === 'trekking') next.trek = '';
  return next;
}

/** Fill every cascade level from a picked place's ancestry. */
export function applyPlace(category, values, placeId) {
  const keys = CASCADE[category];
  const path = getPathSync(placeId);
  const next = { ...values };
  for (const k of keys) {
    const typeForKey = k === 'attraction' ? 'attraction' : k;
    const hit = path.find((p) => p.type === typeForKey);
    next[k] = hit ? hit.id : '';
  }
  // A picked district/city also counts as the "destination" choice in
  // single-field categories.
  if (keys.length === 1) next[keys[0]] = placeId;
  return next;
}

/** Deepest selected location id. */
export function deepestLocation(category, values) {
  const keys = CASCADE[category];
  for (let i = keys.length - 1; i >= 0; i--) if (values[keys[i]]) return values[keys[i]];
  return '';
}

// ── Human-readable summary chips ───────────────────────────────────────────
const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export function summarize(category, v, experiences = []) {
  const chips = [getCategory(category).title];
  const loc = deepestLocation(category, v);
  if (loc) chips.push(describePlace(loc));
  if (v.trek) chips.push(experiences.find((x) => x.slug === v.trek)?.title || v.trek);
  if (v.activity) chips.push(ACTIVITY_TYPES.find((a) => a.value === v.activity)?.label || v.activity);
  if (v.difficulty) chips.push(DIFFICULTY_OPTIONS.find((d) => d.value === v.difficulty)?.label);
  if (v.experience) chips.push(v.experience);
  if (v.budget) chips.push(BUDGET_OPTIONS.find((b) => b.value === v.budget)?.label);
  if (v.date) chips.push(fmtDate(v.date));
  if (v.checkin) chips.push(`${fmtDate(v.checkin)} → ${fmtDate(v.checkout)}`);
  if (v.from) chips.push(v.to ? `${fmtDate(v.from)} → ${fmtDate(v.to)}` : `From ${fmtDate(v.from)}`);
  const people = v.travellers || v.participants || v.visitors;
  if (people) chips.push(`${people} ${people === 1 ? 'person' : 'people'}`);
  if (v.guests) chips.push(`${v.guests} guests · ${v.rooms} room${v.rooms > 1 ? 's' : ''}`);
  return chips.filter(Boolean);
}

// ── Matching against real inventory ────────────────────────────────────────
function inBudget(exp, budget) {
  if (!budget) return true;
  const band = BUDGET_OPTIONS.find((b) => b.value === budget);
  const price = exp.offerPrice ?? exp.price;
  if (!band || price == null) return false;
  return price >= band.min && price <= band.max;
}

function withinLocation(exp, locId) {
  if (!locId) return true;
  return exp.placeId ? isWithin(exp.placeId, locId) : false;
}

/**
 * Returns the listings that genuinely match. Categories with no inventory
 * of their own (homestays, international) return related listings only, and
 * the page explains the gap.
 */
export function matchExperiences(category, v, experiences) {
  const loc = deepestLocation(category, v);
  switch (category) {
    case 'trekking':
      return experiences.filter((x) =>
        x.categories.includes('trekking') &&
        withinLocation(x, loc) &&
        (!v.trek || x.slug === v.trek) &&
        (!v.difficulty || x.difficulty === v.difficulty)
      );
    case 'activities':
      return experiences.filter((x) =>
        withinLocation(x, loc) &&
        inBudget(x, v.budget) &&
        (v.activity ? x.activityTypes?.includes(v.activity) : x.categories.includes('activities'))
      );
    case 'sightseeing': {
      const attSlug = v.attraction ? ATTRACTION_SLUG_BY_ID[v.attraction] : null;
      return experiences.filter((x) => {
        if (attSlug && (TREK_NEARBY_MAP[x.slug] || []).includes(attSlug)) return true;
        return x.categories.includes('sightseeing') && withinLocation(x, loc);
      });
    }
    case 'homestays':
      return experiences.filter((x) => /homestay/.test(x.text) && withinLocation(x, loc));
    case 'explore':
      return experiences.filter((x) =>
        withinLocation(x, loc) &&
        inBudget(x, v.budget) &&
        (!v.experience ||
          (v.experience === 'weekend' ? x.isWeekend : x.categories.includes(v.experience)))
      );
    case 'international':
      return experiences.filter((x) => withinLocation(x, loc) && x.placeId && getPathSync(x.placeId)[0]?.scope === 'international');
    default:
      return [];
  }
}

export function placeName(id) {
  return getPlaceSync(id)?.name || '';
}
