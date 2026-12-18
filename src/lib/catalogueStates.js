/**
 * Admin-managed state visibility for the public site (staging step 50:
 * public.catalogue_states, readable by visitors).
 *
 *   auto        → unchanged (shown when the state has trips or a guide)
 *   enabled     → always listed
 *   unavailable → listed as "Currently Unavailable", with no booking or
 *                 planning actions; the server also refuses enquiries
 *   hidden      → not listed
 *
 * Before step 50 the table does not exist: the hook returns an empty map and
 * the site behaves exactly as before.
 */
import { useEffect, useState } from 'react';
import { platformClient } from '../services/platform/platformClient.js';

export const STATE_UNAVAILABLE_LABEL = 'Currently Unavailable';

const EMPTY = Object.freeze({ loaded: false, byCode: new Map(), byName: new Map() });
let cache = null;
let inflight = null;
const listeners = new Set();

function index(rows) {
  const byCode = new Map();
  const byName = new Map();
  for (const r of rows || []) {
    if (!r?.code) continue;
    byCode.set(r.code, r);
    if (r.name) byName.set(String(r.name).trim().toLowerCase(), r);
  }
  return { loaded: true, byCode, byName };
}

async function load() {
  if (!platformClient.isConfigured?.()) return { ...EMPTY, loaded: true };
  try {
    const { data, error } = await platformClient.repository.list('catalogue_states', {
      select: 'code, name, visibility, unavailable_message, description, hero_image_url, display_order',
      limit: 200
    });
    if (error) return { ...EMPTY, loaded: true };
    return index(data);
  } catch {
    return { ...EMPTY, loaded: true };
  }
}

/** Reloads the shared state list (e.g. after an admin change in the same tab). */
export function refreshCatalogueStates() {
  inflight = load().then((next) => {
    cache = next;
    inflight = null;
    listeners.forEach((fn) => fn(next));
    return next;
  });
  return inflight;
}

/** Shared, cached state settings: { loaded, byCode, byName }. */
export function useCatalogueStates() {
  const [value, setValue] = useState(cache || EMPTY);
  useEffect(() => {
    listeners.add(setValue);
    if (cache) setValue(cache);
    else if (!inflight) refreshCatalogueStates();
    return () => { listeners.delete(setValue); };
  }, []);
  return value;
}

/** The setting for a state name (or "Region · State" text), or null. */
export function stateSettingFor(states, stateOrRegion) {
  if (!states?.byName?.size || !stateOrRegion) return null;
  const raw = String(stateOrRegion);
  const direct = states.byName.get(raw.trim().toLowerCase());
  if (direct) return direct;
  const suffix = raw.includes('·') ? raw.split('·').pop() : '';
  return suffix ? states.byName.get(suffix.trim().toLowerCase()) || null : null;
}

export function isStateUnavailable(states, stateOrRegion) {
  return stateSettingFor(states, stateOrRegion)?.visibility === 'unavailable';
}

/**
 * Marks a catalogue experience as not bookable when its state is set to
 * "unavailable". Prices and content stay visible; booking actions do not.
 */
export function applyStateAvailability(exp, states) {
  if (!exp || !states?.byName?.size) return exp;
  const setting = stateSettingFor(states, exp.state) || stateSettingFor(states, exp.raw?.region) || stateSettingFor(states, exp.location);
  if (!setting || setting.visibility !== 'unavailable') return exp;
  const message = setting.unavailable_message || STATE_UNAVAILABLE_LABEL;
  const pricing = exp.pricing
    ? { ...exp.pricing, bookingAllowed: false, availabilityStatus: 'closed', statusLabel: STATE_UNAVAILABLE_LABEL }
    : exp.pricing;
  return {
    ...exp,
    isOpen: false,
    bookingAllowed: false,
    availabilityStatus: 'closed',
    stateUnavailable: true,
    stateUnavailableMessage: message,
    pricing,
    raw: exp.raw ? { ...exp.raw, pricing, isOpen: false } : exp.raw
  };
}
