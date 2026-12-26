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
import { SEASONAL_EXPERIENCES } from '../data/seasonalCampaignCatalog.js';
import { useCatalogueStates, applyStateAvailability } from './catalogueStates.js';
import { TREK_LOCATIONS } from '../data/trekLocations.js';
import { TREK_PRICES, useLiveTreks } from './treks.js';
import { platformClient } from '../services/platform/platformClient.js';
import { useTrekRatingSummaries } from './reviews.js';
import { describePlace } from './geography.js';
import { useCms } from './cms.js';
import { computeDisplayPricing } from './pricing.js';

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

export function toExperience(t, departures = {}, cms = {}, ratings = {}) {
  const loc = TREK_LOCATIONS[t.id] || {};
  const days = durationDays(t.duration);
  const pricingTier = cms.pricingByTrekId?.[t.id] || null;
  const cmsImages = cms.imagesByTrekId?.[t.id] || null;
  const cmsItinerary = cms.itineraryByTrekId?.[t.id] || null;

  const basePrice = t.price !== undefined ? t.price : (TREK_PRICES[t.id] ?? null);
  const pricing = computeDisplayPricing({
    priceInr: basePrice,
    offerPriceInr: t.offerPrice,
    pricingTier,
    trekRow: t
  });
  const price = pricing.showPrice && pricing.originalPaise != null ? Math.round(pricing.originalPaise / 100) : null;
  const offer = pricing.hasDiscount ? Math.round(pricing.sellingPaise / 100) : null;

  const coverImg = cmsImages?.find((i) => i.is_cover)?.image_url || cmsImages?.[0]?.image_url || t.image;
  const galleryList = cmsImages?.length
    ? cmsImages.map((i) => i.image_url).filter(Boolean)
    : t.gallery;
  const itineraryList = cmsItinerary?.length ? cmsItinerary : (t.itinerary || []);

  const derivedCategories = new Set([...(loc.categories || []), 'explore']);
  const expCat = String(t.experienceCategory || t.experience_category || '').toLowerCase();
  if (expCat === 'international') derivedCategories.add('international');
  else if (expCat === 'homestays') derivedCategories.add('homestays');
  else if (expCat === 'adventure_activities' || expCat === 'camping') derivedCategories.add('activities');
  else if (expCat === 'state_tourism' || expCat === 'other') derivedCategories.add('sightseeing');
  else if (!loc.categories) derivedCategories.add('trekking');

  const mergedRaw = {
    ...t,
    image: coverImg,
    gallery: galleryList,
    itinerary: itineraryList,
    price,
    offerPrice: offer,
    pricing,
    pricingTier
  };

  const placeId = loc.place || t.destinationId || null;

  return {
    slug: t.slug || t.id,
    id: t.id,
    title: t.name,
    location: t.location || t.region || (placeId ? describePlace(placeId) : [t.district, t.state, t.country].filter(Boolean).join(' · ')),
    placeId,
    country: t.country || 'India',
    state: t.state || null,
    district: t.district || null,
    experienceCategory: expCat || null,
    image: coverImg,
    tagline: t.shortDescription || t.tag || '',
    difficulty: normalizeDifficulty(t.difficulty),
    difficultyLabel: t.difficulty || null,
    durationLabel: t.duration || null,
    durationDays: days,
    distance: cleanDistance(t.distance),
    price,
    offerPrice: offer,
    pricing,
    pricingTier,
    rating: ratings?.[t.id]?.count > 0 ? ratings[t.id].average : null,
    reviewCount: ratings?.[t.id]?.count || 0,
    nextDeparture: departures[t.id] || null,
    categories: Array.from(derivedCategories),
    activityTypes: Array.isArray(loc.activityTypes) ? loc.activityTypes : [],
    isWeekend: days != null && days <= 2,
    isOpen: pricing.bookingAllowed,
    availabilityStatus: pricing.availabilityStatus,
    bookingAllowed: pricing.bookingAllowed,
    bookable: t.bookable !== false,
    featured: Boolean(t.featured),
    text: textBlob(mergedRaw),
    summary: [t.name, t.shortDescription || t.tag, t.duration, ...(t.highlights || [])].join(' ').toLowerCase(),
    raw: mergedRaw
  };
}

/** Upcoming departures from the DB only: { [trek_id]: { start, end, label } } */
export function useUpcomingDepartures() {
  const [map, setMap] = useState({});
  useEffect(() => {
    if (!platformClient.isConfigured()) return;
    let cancelled = false;
    const today = new Date().toISOString().slice(0, 10);
    platformClient.repository
      .list('batches', {
        select: 'trek_id, start_date, end_date, date_label, is_active',
        eq: { is_active: true },
        orderBy: 'start_date',
        ascending: true,
        limit: 200
      })
      .then(({ data, error }) => {
        if (cancelled || error || !data) return;
        const next = {};
        for (const row of data) {
          if (!row.trek_id || next[row.trek_id] || (row.start_date && row.start_date < today)) continue;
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
  const cms = useCms();
  const ratings = useTrekRatingSummaries();
  // Admin-managed state visibility (step 50): trips in an "unavailable" state cannot be booked.
  const stateSettings = useCatalogueStates();
  const [loading, setLoading] = useState(() => platformClient.isConfigured());

  useEffect(() => {
    if (!platformClient.isConfigured()) return;
    const id = setTimeout(() => setLoading(false), 1200);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (isLive || error) setLoading(false);
  }, [isLive, error]);

  const experiences = useMemo(
    () => treks.map((t) => applyStateAvailability(toExperience(t, departures, cms, ratings), stateSettings)),
    [treks, departures, cms, ratings, stateSettings]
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
      experiences: [...TREKS, ...SEASONAL_EXPERIENCES].map((t) => toExperience(t, {})),
      loading: false,
      isLive: false,
      error: null
    }),
    []
  );
  return shared || staticFallback;
}

export function findExperience(experiences, slug) {
  return experiences.find((e) => e.slug === slug || e.id === slug) || null;
}
