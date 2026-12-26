import { useEffect, useState } from 'react';
import { platformClient } from '../services/platform/platformClient.js';
import { TREK_PRICES, isLockedComingSoonTrek } from './pricingRules.js';
import { SEASONAL_EXPERIENCES } from '../data/seasonalCampaignCatalog.js';

export { TREK_PRICES };

export const formatINR = (n) => {
  if (n == null || Number.isNaN(Number(n))) return '';
  return `₹${Number(n).toLocaleString('en-IN')}`;
};

let channelSeq = 0;

const DB_EXTRA_DEFAULT_IMAGES = {
  dudhsagar: '/images/treks/dudhsagar.jpg',
  meghalaya: '/images/destinations/meghalaya.jpg',
  'himalayan-basecamp': '/images/treks/har-ki-dun.jpg',
  'merthi-gudda': '/images/web/green-ridge-1600.webp',
  manali: '/images/treks/manali.jpg'
};

/** True when a database trip row hides the built-in copy of the trip (switched off or not published). */
export function isTrekRowHidden(row) {
  return row.is_active === false || Boolean(row.publication_status && row.publication_status !== 'published');
}

/** Maps a public.treks row to the override merged onto the built-in catalogue entry. */
export function trekOverrideFromRow(row) {
  const lockedComingSoon = isLockedComingSoonTrek(row?.id) || isLockedComingSoonTrek(row?.slug);
  return {
    id: row.id,
    name: row.name,
    region: row.region || null,
    price: lockedComingSoon ? null : row.price,
    offerPrice: lockedComingSoon ? null : row.offer_price,
    difficulty: row.difficulty,
    altitude: row.altitude,
    duration: row.duration,
    distance: row.distance,
    bestSeason: lockedComingSoon ? 'Upcoming — Dates TBA' : row.best_season,
    fromBangalore: row.from_bangalore,
    tag: row.tag,
    badge: row.badge,
    rating: row.rating,
    image: row.image || DB_EXTRA_DEFAULT_IMAGES[row.id] || null,
    gallery: Array.isArray(row.gallery) ? row.gallery.filter(Boolean) : null,
    highlights: Array.isArray(row.highlights) && row.highlights.length ? row.highlights : [],
    itinerary: Array.isArray(row.itinerary) && row.itinerary.length ? row.itinerary : [],
    slug: row.slug || row.id,
    destinationId: row.destination_id || null,
    shortDescription: row.short_description || null,
    fullDescription: row.full_description || null,
    location: row.location || null,
    startingPoint: row.starting_point || null,
    endingPoint: row.ending_point || null,
    inclusions: Array.isArray(row.inclusions) && row.inclusions.length ? row.inclusions : null,
    exclusions: Array.isArray(row.exclusions) && row.exclusions.length ? row.exclusions : null,
    importantInfo: Array.isArray(row.important_info) && row.important_info.length ? row.important_info : null,
    cancellationPolicy: row.cancellation_policy || null,
    safetyInfo: row.safety_info || null,
    featured: row.featured != null ? Boolean(row.featured) : null,
    publicationStatus: row.publication_status || 'published',
    itinerary_status: row.itinerary_status || null,
    seoTitle: row.seo_title || null,
    seoDescription: row.seo_description || null,
    country: row.country || 'India',
    state: row.state || null,
    district: row.district || null,
    destinationName: row.destination_name || null,
    experienceCategory: row.experience_category || null,
    sourceKind: row.source_kind || null,
    bookable: lockedComingSoon ? false : row.bookable !== false,
    availabilityStatus: lockedComingSoon ? 'coming_soon' : (row.availability_status || null),
    priceUnit: row.price_unit || null,
    currency: row.currency || 'INR',
    groupPrice: lockedComingSoon ? null : (row.group_price ?? null),
    pricingEffectiveDate: row.pricing_effective_date || null,
    pricingNotes: row.pricing_notes || null,
    pickupPoints: Array.isArray(row.pickup_points) && row.pickup_points.length ? row.pickup_points : null,
    thingsToCarry: Array.isArray(row.things_to_carry) && row.things_to_carry.length ? row.things_to_carry : null,
    permitsAndRestrictions: row.permits_and_restrictions || null,
    isOpen: lockedComingSoon ? false : row.is_open !== false,
    displayOrder: row.display_order ?? 500
  };
}

/**
 * Database values win over the built-in entry. price, offerPrice, isOpen and bookable are always
 * taken from the database when present (so a built-in flag never overrides a database restriction);
 * empty database arrays and empty text fall back to the built-in text.
 * Owner-locked Coming Soon trips (e.g. Skandagiri) remain unbookable regardless of stale DB/cache rows.
 */
export function mergeTrekWithOverride(t, o) {
  if (!o) {
    if (isLockedComingSoonTrek(t?.id) || isLockedComingSoonTrek(t?.slug)) {
      return { ...t, availabilityStatus: 'coming_soon', isOpen: false, bookable: false, price: null, offerPrice: null, groupPrice: null, bestSeason: 'Upcoming — Dates TBA' };
    }
    return t;
  }
  const next = { ...t };
  for (const k of Object.keys(o)) {
    if (k === 'price' || k === 'offerPrice' || k === 'isOpen' || k === 'bookable') {
      if (o[k] !== undefined) next[k] = o[k];
    } else if (Array.isArray(o[k])) {
      if (o[k].length) next[k] = o[k];
    } else if (o[k] != null && o[k] !== '') {
      next[k] = o[k];
    }
  }
  const lockedComingSoon = isLockedComingSoonTrek(next.id) || isLockedComingSoonTrek(next.slug);
  return {
    ...next,
    ...(lockedComingSoon
      ? {
          availabilityStatus: 'coming_soon',
          isOpen: false,
          bookable: false,
          price: null,
          offerPrice: null,
          groupPrice: null,
          bestSeason: 'Upcoming — Dates TBA'
        }
      : {}),
    highlights: Array.isArray(next.highlights) ? next.highlights : [],
    itinerary: Array.isArray(next.itinerary) ? next.itinerary : [],
    gallery: Array.isArray(next.gallery) ? next.gallery.filter(Boolean) : next.gallery || null,
  };
}

/**
 * Pulls live trek overrides from Supabase if configured.
 * Merges them on top of the static `defaults` array, preserving
 * ordering and any local field (image, itinerary, etc.) the DB
 * doesn't override. If Supabase is disabled or fails, returns defaults
 * untouched so the marketing site keeps working safely.
 *
 * Uses a unique Realtime channel name per subscriber instance so multiple
 * mounts (e.g. React StrictMode or standalone consumers) never collide on
 * an already-subscribed channel topic.
 */
export function useLiveTreks(defaults) {
  const [overrides, setOverrides] = useState({});
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!platformClient.isConfigured()) return;
    let cancelled = false;

    async function fetchAll() {
      try {
        const { data, error: queryErr } = await platformClient.repository.list('treks', {
          orderBy: 'display_order',
          ascending: true,
          limit: 1000
        });
        if (cancelled) return;
        if (queryErr) {
          setError(queryErr);
          return;
        }
        if (!data) return;

        const map = {};
        const hiddenIds = new Set();
        const extraRows = [];
        const defaultIds = new Set((defaults || []).map((d) => d.id));

        // Staging step 50: ids of trips an admin unpublished or switched off. Visitors cannot read
        // those rows, so without this list a built-in copy of the trip would still be shown.
        try {
          const hidden = await platformClient.repository.rpc('get_hidden_trek_ids', {});
          if (Array.isArray(hidden)) hidden.forEach((id) => hiddenIds.add(String(id)));
        } catch {
          /* step 50 not installed yet: keep the previous behaviour */
        }
        if (cancelled) return;

        for (const row of data) {
          if (isTrekRowHidden(row)) {
            hiddenIds.add(row.id);
            continue;
          }
          const o = trekOverrideFromRow(row);
          map[row.id] = o;
          if (!defaultIds.has(row.id)) {
            extraRows.push(o);
          }
        }
        setOverrides({ map, hiddenIds, extraRows });
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err);
      }
    }

    fetchAll();

    const topic = `treks-live-${++channelSeq}`;
    const unsubscribe = platformClient.realtime.subscribeTable(
      'treks',
      topic,
      fetchAll,
      (err) => {
        if (!cancelled && err) setError(err);
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const overrideMap = overrides?.map || overrides || {};
  const hiddenIds = overrides?.hiddenIds instanceof Set ? overrides.hiddenIds : new Set();
  const extraRows = Array.isArray(overrides?.extraRows) ? overrides.extraRows : [];

  const defaultIds = new Set((defaults || []).map((d) => d.id));
  const extraIds = new Set(extraRows.map((d) => d.id));

  const mergeWithOverride = (t) => mergeTrekWithOverride(t, overrideMap[t.id]);

  const mergedDefaults = (defaults || [])
    .filter((t) => !hiddenIds.has(t.id))
    .map(mergeWithOverride);

  // Merge seasonal & curated trending extensions when not already in defaults/DB overrides,
  // while still hiding any record the admin marks inactive or non-published in Supabase.
  const mergedSeasonal = SEASONAL_EXPERIENCES
    .filter((s) => !defaultIds.has(s.id) && !hiddenIds.has(s.id))
    .map((s) => {
      if (extraIds.has(s.id)) {
        const dbExtra = extraRows.find((r) => r.id === s.id);
        return mergeTrekWithOverride(s, dbExtra);
      }
      return mergeWithOverride(s);
    });

  const nonSeasonalExtras = extraRows
    .filter((r) => !SEASONAL_EXPERIENCES.some((s) => s.id === r.id))
    .map((r) => (r.image ? r : { ...r, image: '/images/web/ridge-peak-1600.webp' }));

  const combined = [
    ...mergedDefaults,
    ...mergedSeasonal,
    ...nonSeasonalExtras.sort((a, b) => (a.displayOrder ?? 500) - (b.displayOrder ?? 500))
  ];
  const seenKeys = new Set();
  const treks = [];
  for (const item of combined) {
    const key = String(item?.slug || item?.id || '').toLowerCase();
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    treks.push(item);
  }

  return { treks, isLive: platformClient.isConfigured() && (Object.keys(overrideMap).length > 0 || hiddenIds.size > 0), error };
}
