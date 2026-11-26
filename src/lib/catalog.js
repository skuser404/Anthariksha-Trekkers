/**
 * Experience catalogue for public UI.
 *
 * Sources, in priority order:
 *   1. Supabase `treks` rows (admin overrides, realtime) via useLiveTreks
 *   2. The published static catalogue (src/data/trekCatalog.js)
 *   3. TREK_PRICES (the existing published price list)
 *
 * Loaded once via <CatalogProvider> in AppRouter so public pages share one
 * Supabase `treks` query, one Realtime subscription, and one `batches` query
 * instead of registering duplicate channels per component.
 */
import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react';
import { TREKS } from '../data/trekCatalog.js';
import { TREK_LOCATIONS } from '../data/trekLocations.js';
import { TREK_PRICES, useLiveTreks } from './treks.js';
import { supabase, supabaseEnabled } from './supabase.js';
import { describePlace } from './geography.js';

export const DIFFICULTY = {
  EASY: { label: 'Easy', tone: 'easy' },
  EASY_MODERATE: { label: 'Easy–Moderate', tone: 'easy' },
  MODERATE: { label: 'Moderate', tone: 'moderate' },
  DIFFICULT: { label: 'Difficult', tone: 'hard' }
};

export function normalizeDifficulty(raw) {
  const s = String(raw || '').toLowerCase();
  if (!s) return null;
  if (/easy/.test(s) && /moderate/.test(s)) return 'EASY_MODERATE';
  if (/easy/.test(s)) return 'EASY';
  if (/tough|hard|difficult|challeng/.test(s)) return 'DIFFICULT';
  if (/moderate/.test(s)) return 'MODERATE';
  return null;
}

/** "2 Days" → 2, "1 Night" → 1, "6 Days" → 6 */
export function durationDays(label) {
  const m = String(label || '').match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

/** Distances like "Flexible" / "Multi-stop" are not distances — hide them. */
function cleanDistance(d) {
  return /\d/.test(String(d || '')) ? d : null;
}

function textBlob(t) {
  const itin = Array.isArray(t.itinerary)
    ? t.itinerary.flatMap((d) => [d.title, ...(d.items || [])])
    : [];
  return [t.name, t.tag, t.duration, ...(t.highlights || []), ...itin].join(' ').toLowerCase();
}

export function toExperience(t, departures = {}) {
  const loc = TREK_LOCATIONS[t.id] || {};
  const days = durationDays(t.duration);
  const price = t.price ?? TREK_PRICES[t.id] ?? null;
  const offer = t.offerPrice != null && price != null && t.offerPrice < price ? t.offerPrice : null;
  return {
    slug: t.id,
    title: t.name,
    location: t.region || (loc.place ? describePlace(loc.place) : ''),
    placeId: loc.place || null,
    image: t.image,
    tagline: t.tag || '',
    difficulty: normalizeDifficulty(t.difficulty),
    difficultyLabel: t.difficulty || null,
    durationLabel: t.duration || null,
    durationDays: days,
    distance: cleanDistance(t.distance),
    price,
    offerPrice: offer,
    rating: typeof t.rating === 'number' && t.rating > 0 ? t.rating : null,
    nextDeparture: departures[t.id] || null,
    categories: Array.from(new Set([...(loc.categories || ['trekking']), 'explore'])),
    activityTypes: Array.isArray(loc.activityTypes) ? loc.activityTypes : [],
    isWeekend: days != null && days <= 2,
    isOpen: t.isOpen !== false,
    text: textBlob(t),
    // Headline facts only (no itinerary)
    summary: [t.name, t.tag, t.duration, ...(t.highlights || [])].join(' ').toLowerCase(),
    raw: t
  };
}

/** Upcoming departures from the DB only: { [trek_id]: { start, end, label } } */
export function useUpcomingDepartures() {
  const [map, setMap] = useState({});
  useEffect(() => {
    if (!supabaseEnabled || !supabase) return;
    let cancelled = false;
    const today = new Date().toISOString().slice(0, 10);
    supabase
      .from('batches')
      .select('trek_id, start_date, end_date, date_label, is_active')
      .eq('is_active', true)
      .gte('start_date', today)
      .order('start_date', { ascending: true })
      .limit(200)
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const next = {};
        for (const row of data) {
          if (!row.trek_id || next[row.trek_id]) continue;
          next[row.trek_id] = { start: row.start_date, end: row.end_date, label: row.date_label || null };
        }
        setMap(next);
      })
      .catch(() => { /* keep empty map on network failure */ });
    return () => { cancelled = true; };
  }, []);
  return map;
}

function useCatalogLoader() {
  const { treks, isLive, error } = useLiveTreks(TREKS);
  const departures = useUpcomingDepartures();
  const [loading, setLoading] = useState(supabaseEnabled);

  useEffect(() => {
    if (!supabaseEnabled) return;
    const id = setTimeout(() => setLoading(false), 1200);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (isLive || error) setLoading(false);
  }, [isLive, error]);

  const experiences = useMemo(
    () => treks.map((t) => toExperience(t, departures)),
    [treks, departures]
  );
  return useMemo(() => ({ experiences, loading, isLive, error }), [experiences, loading, isLive, error]);
}

const CatalogContext = createContext(null);

export function CatalogProvider({ children }) {
  const value = useCatalogLoader();
  return createElement(CatalogContext.Provider, { value }, children);
}

/**
 * Reads the shared catalogue from CatalogProvider when mounted inside the
 * app shell, or falls back to an isolated static/safe instance if used outside.
 */
export function useCatalog() {
  const shared = useContext(CatalogContext);
  const staticFallback = useMemo(
    () => ({
      experiences: TREKS.map((t) => toExperience(t, {})),
      loading: false,
      isLive: false,
      error: null
    }),
    []
  );
  return shared || staticFallback;
}

export function findExperience(experiences, slug) {
  return experiences.find((e) => e.slug === slug) || null;
}
