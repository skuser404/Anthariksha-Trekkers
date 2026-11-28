import { useEffect, useState } from 'react';
import { platformClient } from '../services/platform/platformClient.js';

// Static price fallback. Used when Supabase is not configured OR
// a specific trek hasn't been overridden in the DB yet.
// Update prices through the admin panel (/control-room) once live.
export const TREK_PRICES = {
  kudremukh: 4499,
  netravati: 4499,
  bandaje: 4100,

  kodachadri: 4799,
  tadiandamol: 3699,
  'kumara-parvatha': 4999,
  skandagiri: 1899,
  'kunti-betta': 2199,
  'ettina-bhuja': 3799,
  mullayanagiri: 3499,
  'narasimha-parvatha': 4699,
  gokarna: 4899,
  kurinjal: 3899,
  'ballalarayana-durga': 4299,

  gangadikal: 3999,
  valikunja: 3999,
  seethabumi: 4199,
  'baba-budangiri': 3499,
  'kemmangundi-z-point': 3299,
  'deviramma-betta': 3399,
  kyatanamakki: 3299,

  'chikmagalur-backpacking': 6499,
  coorg: 6999,
  wayanad: 7299,
  manali: 18999
};

export const formatINR = (n) => {
  if (n == null || Number.isNaN(Number(n))) return '';
  return `₹${Number(n).toLocaleString('en-IN')}`;
};

let channelSeq = 0;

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
        const { data, error: queryErr } = await platformClient.repository.list('treks', { limit: 200 });
        if (cancelled) return;
        if (queryErr) {
          setError(queryErr);
          return;
        }
        if (!data) return;

        const map = {};
        for (const row of data) {
          if (row.is_active === false) continue;
          const o = {
            name: row.name,
            price: row.price,
            offerPrice: row.offer_price,
            difficulty: row.difficulty,
            altitude: row.altitude,
            duration: row.duration,
            distance: row.distance,
            bestSeason: row.best_season,
            fromBangalore: row.from_bangalore,
            tag: row.tag,
            badge: row.badge,
            rating: row.rating,
            image: row.image,
            gallery: Array.isArray(row.gallery) ? row.gallery.filter(Boolean) : null,
            highlights: Array.isArray(row.highlights) && row.highlights.length ? row.highlights : null,
            itinerary: Array.isArray(row.itinerary) && row.itinerary.length ? row.itinerary : null,
            slug: row.slug || row.id,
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
            seoTitle: row.seo_title || null,
            seoDescription: row.seo_description || null,
            isOpen: row.is_open !== false
          };
          map[row.id] = o;
        }
        setOverrides(map);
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

  const treks = defaults.map((t) => {
    const o = overrides[t.id];
    if (!o) return t;
    // Only override fields the DB actually has (non-null)
    const next = { ...t };
    for (const k of Object.keys(o)) {
      if (o[k] != null && o[k] !== '') next[k] = o[k];
    }
    return next;
  });

  return { treks, isLive: platformClient.isConfigured() && Object.keys(overrides).length > 0, error };
}
