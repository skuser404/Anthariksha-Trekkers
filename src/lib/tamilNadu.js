/**
 * Tamil Nadu Tourism Data Loader, Supabase Hydration & Enquiry Integration.
 *
 * Strategy:
 * - Reads published Tamil Nadu rows from Supabase when `VITE_SUPABASE_URL` & anon
 *   key are present (`destinations` with state_code='TN', `destination_images`,
 *   `destination_sources`, `itineraries`, `itinerary_days`, `itinerary_stops`,
 *   `route_segments`, `itinerary_sources`).
 * - Falls back seamlessly to verified static Tamil Nadu data modules if tables
 *   haven't been seeded yet or offline / static dev mode is active.
 * - Strictly excludes Maharashtra/Kerala/Andhra data and leaves the 28 existing
 *   treks in `public.treks` / `src/data/trekCatalog.js` completely untouched.
 */

import { supabase, supabaseEnabled } from './supabase.js';
import { friendlyLeadFormError } from './leadFormErrors.js';
import {
  TAMIL_NADU_CATEGORIES,
  TAMIL_NADU_CATEGORY_MAP,
  TAMIL_NADU_DESTINATIONS,
  getTamilNaduDestinationBySlug,
  getTamilNaduDistricts
} from '../data/tamilNaduDestinations.js';
import {
  TAMIL_NADU_IMAGES,
  getImagesForDestination,
  getPrimaryImageForDestination,
  formatAttributionLine
} from '../data/tamilNaduImages.js';
import {
  TAMIL_NADU_ITINERARIES,
  buildOrderedGoogleMapsRouteUrl,
  getTamilNaduItineraryBySlug,
  getTamilNaduItinerariesForDestination
} from '../data/tamilNaduItineraries.js';

export {
  TAMIL_NADU_CATEGORIES,
  TAMIL_NADU_CATEGORY_MAP,
  buildOrderedGoogleMapsRouteUrl,
  formatAttributionLine
};

function mergeDestinationWithImages(dest, imagesByDestId, sourcesByDestId) {
  const dbImages = (imagesByDestId[dest.id] || [])
    .filter((img) => img && img.image_url && img.is_verified_copyright_safe !== false)
    .sort((a, b) => (a.display_order || 99) - (b.display_order || 99));
  const localImages = getImagesForDestination(dest.id);
  const images = dbImages.length > 0 ? dbImages : localImages;
  const primary = images.find((i) => i.is_primary) || images[0] || null;
  const dbSources = sourcesByDestId[dest.id] || [];
  const sources = dbSources.length > 0 ? dbSources : (dest.sources || []);

  return {
    ...dest,
    images,
    primary_image: primary,
    sources
  };
}

function normalizeDbDestination(row, localFallback) {
  const base = localFallback || {};
  const cats = Array.isArray(row.categories) && row.categories.length > 0
    ? row.categories
    : base.categories || (row.primary_category ? [row.primary_category] : []);
  return {
    ...base,
    id: row.id,
    slug: row.slug,
    name: row.name,
    district: row.district || base.district || 'Tamil Nadu',
    region_zone: row.region || base.region_zone || 'Tamil Nadu',
    state_code: row.state_code || 'TN',
    state_name: row.state_name || 'Tamil Nadu',
    primary_category: row.primary_category || cats[0] || base.primary_category || 'heritage_forts',
    categories: cats,
    short_summary: row.short_description || base.short_summary || '',
    overview: row.full_description || row.short_description || base.overview || '',
    highlights: Array.isArray(row.highlights) && row.highlights.length > 0 ? row.highlights : (base.highlights || []),
    things_to_do: Array.isArray(row.things_to_do) && row.things_to_do.length > 0 ? row.things_to_do : (base.things_to_do || []),
    best_season: row.best_season || base.best_season || '',
    recommended_duration: row.recommended_duration || base.recommended_duration || '',
    official_timings: row.official_timings || base.official_timings || '',
    entry_fee_notes: row.entry_fee_notes || base.entry_fee_notes || '',
    nearest_railway_station: row.nearest_railway_station || base.nearest_railway_station || '',
    nearest_airport: row.nearest_airport || base.nearest_airport || '',
    road_connectivity: row.road_connectivity || base.road_connectivity || '',
    trek_difficulty: row.trek_difficulty || base.trek_difficulty || null,
    permit_requirements: row.permit_requirements || base.permit_requirements || '',
    safety_advisory: row.safety_advisory || base.safety_advisory || '',
    local_etiquette: row.local_etiquette || base.local_etiquette || '',
    verification_status: row.verification_status || base.verification_status || 'verified',
    last_verified_at: row.last_verified_at || base.last_verified_at || '2026-11-30',
    pricing_status: row.pricing_status || base.pricing_status || 'coming_soon',
    booking_enabled: Boolean(row.booking_enabled),
    publication_status: row.publication_status || 'published',
    featured: Boolean(row.featured),
    display_order: Number.isFinite(Number(row.display_order)) ? Number(row.display_order) : (base.display_order || 999),
    latitude: row.latitude ?? base.latitude ?? null,
    longitude: row.longitude ?? base.longitude ?? null,
    map_query: row.map_query || base.map_query || `${row.name}, Tamil Nadu`,
    nearby_slugs: base.nearby_slugs || []
  };
}

function buildStaticCatalog() {
  const destinations = TAMIL_NADU_DESTINATIONS
    .filter((d) => d.publication_status === 'published')
    .sort((a, b) => (a.display_order || 999) - (b.display_order || 999))
    .map((d) => mergeDestinationWithImages(d, {}, {}));
  const itineraries = TAMIL_NADU_ITINERARIES
    .filter((i) => i.publication_status === 'published')
    .sort((a, b) => (a.display_order || 999) - (b.display_order || 999));
  return {
    destinations,
    itineraries,
    districts: [...new Set(destinations.map((d) => d.district))].sort(),
    sourceMode: 'verified_local'
  };
}

let tnSchemaUnavailable = false;

export async function fetchTamilNaduCatalog() {
  const staticCatalog = buildStaticCatalog();
  if (!supabaseEnabled || !supabase || tnSchemaUnavailable) return staticCatalog;

  try {
    // Probe extended destinations schema first before querying Step 23 child tables
    const destRes = await supabase
      .from('destinations')
      .select('*')
      .eq('state_code', 'TN')
      .eq('publication_status', 'published')
      .order('display_order', { ascending: true });

    if (destRes.error || !Array.isArray(destRes.data) || destRes.data.length === 0) {
      if (destRes.error) tnSchemaUnavailable = true;
      return staticCatalog;
    }

    const [imgRes, srcRes, itnRes, dayRes, stopRes, segRes, itnSrcRes] = await Promise.all([
      supabase.from('destination_images').select('*').order('display_order', { ascending: true }),
      supabase.from('destination_sources').select('*'),
      supabase
        .from('itineraries')
        .select('*')
        .eq('state_code', 'TN')
        .eq('publication_status', 'published')
        .order('display_order', { ascending: true }),
      supabase.from('itinerary_days').select('*').order('day_number', { ascending: true }),
      supabase.from('itinerary_stops').select('*').order('stop_order', { ascending: true }),
      supabase.from('route_segments').select('*').order('segment_order', { ascending: true }),
      supabase.from('itinerary_sources').select('*')
    ]);

    const imagesByDestId = {};
    for (const img of imgRes.data || []) {
      imagesByDestId[img.destination_id] = imagesByDestId[img.destination_id] || [];
      imagesByDestId[img.destination_id].push(img);
    }

    const sourcesByDestId = {};
    for (const src of srcRes.data || []) {
      sourcesByDestId[src.destination_id] = sourcesByDestId[src.destination_id] || [];
      sourcesByDestId[src.destination_id].push(src);
    }

    const dbDestMap = new Map(destRes.data.map((r) => [r.slug, r]));
    const mergedDestinations = destRes.data.map((row) => {
      const localMatch = getTamilNaduDestinationBySlug(row.slug);
      return mergeDestinationWithImages(normalizeDbDestination(row, localMatch), imagesByDestId, sourcesByDestId);
    });

    // Preserve verified local records not yet seeded into DB so pages stay complete on mixed/unseeded runs
    for (const localDest of staticCatalog.destinations) {
      if (!dbDestMap.has(localDest.slug)) {
        mergedDestinations.push(localDest);
      }
    }
    mergedDestinations.sort((a, b) => (a.display_order || 999) - (b.display_order || 999));

    let mergedItineraries = staticCatalog.itineraries;
    if (!itnRes.error && Array.isArray(itnRes.data) && itnRes.data.length > 0) {
      const daysByItn = {};
      for (const day of dayRes.data || []) {
        daysByItn[day.itinerary_id] = daysByItn[day.itinerary_id] || [];
        daysByItn[day.itinerary_id].push(day);
      }
      const stopsByDay = {};
      for (const st of stopRes.data || []) {
        stopsByDay[st.itinerary_day_id] = stopsByDay[st.itinerary_day_id] || [];
        stopsByDay[st.itinerary_day_id].push(st);
      }
      const segsByItn = {};
      for (const seg of segRes.data || []) {
        segsByItn[seg.itinerary_id] = segsByItn[seg.itinerary_id] || [];
        segsByItn[seg.itinerary_id].push(seg);
      }
      const srcsByItn = {};
      for (const s of itnSrcRes.data || []) {
        srcsByItn[s.itinerary_id] = srcsByItn[s.itinerary_id] || [];
        srcsByItn[s.itinerary_id].push(s);
      }

      const dbItnMap = new Map();
      const hydrated = itnRes.data.map((row) => {
        dbItnMap.set(row.slug, row);
        const local = getTamilNaduItineraryBySlug(row.slug) || {};
        const dbDays = (daysByItn[row.id] || [])
          .sort((a, b) => a.day_number - b.day_number)
          .map((d) => {
            const stops = (stopsByDay[d.id] || []).sort((a, b) => a.stop_order - b.stop_order);
            return {
              ...d,
              stops,
              route_maps_url: buildOrderedGoogleMapsRouteUrl(stops)
            };
          });
        const finalDays = dbDays.length > 0 ? dbDays : (local.days || []);
        const allStops = finalDays.flatMap((d) => d.stops || []);
        return {
          ...local,
          ...row,
          days: finalDays,
          route_segments: (segsByItn[row.id] || []).length > 0 ? segsByItn[row.id] : (local.route_segments || []),
          sources: (srcsByItn[row.id] || []).length > 0 ? srcsByItn[row.id] : (local.sources || []),
          route_maps_url: row.route_maps_url || buildOrderedGoogleMapsRouteUrl(allStops)
        };
      });

      for (const localItn of staticCatalog.itineraries) {
        if (!dbItnMap.has(localItn.slug)) hydrated.push(localItn);
      }
      mergedItineraries = hydrated.sort((a, b) => (a.display_order || 999) - (b.display_order || 999));
    }

    return {
      destinations: mergedDestinations,
      itineraries: mergedItineraries,
      districts: [...new Set(mergedDestinations.map((d) => d.district))].sort(),
      sourceMode: 'supabase_merged'
    };
  } catch {
    return staticCatalog;
  }
}

export async function fetchTamilNaduDestination(slug) {
  const catalog = await fetchTamilNaduCatalog();
  const destination = catalog.destinations.find((d) => d.slug === slug) || null;
  if (!destination) return { destination: null, relatedItineraries: [], nearbyDestinations: [] };

  const nearbyDestinations = (destination.nearby_slugs || [])
    .map((s) => catalog.destinations.find((d) => d.slug === s))
    .filter(Boolean);

  const relatedItineraries = catalog.itineraries.filter(
    (itn) =>
      itn.primary_destination_slug === destination.slug ||
      (itn.days || []).some((d) => (d.stops || []).some((s) => s.destination_slug === destination.slug))
  );

  return { destination, relatedItineraries, nearbyDestinations, allDestinations: catalog.destinations };
}

export async function fetchTamilNaduItinerary(slug) {
  const catalog = await fetchTamilNaduCatalog();
  const itinerary = catalog.itineraries.find((i) => i.slug === slug) || null;
  if (!itinerary) return { itinerary: null, stopDestinations: {} };

  const destMap = new Map(catalog.destinations.map((d) => [d.slug, d]));
  const stopDestinations = {};
  for (const d of itinerary.days || []) {
    for (const st of d.stops || []) {
      if (st.destination_slug && destMap.has(st.destination_slug)) {
        stopDestinations[st.destination_slug] = destMap.get(st.destination_slug);
      }
    }
  }
  return { itinerary, stopDestinations, allItineraries: catalog.itineraries };
}

/**
 * Submit a custom Tamil Nadu enquiry into public.planning_requests.
 * Note: Pricing & online checkout are explicitly coming soon; enquiries carry
 * zero fabricated tariffs and land cleanly in PlanningRequestsView.
 */
export async function submitTamilNaduEnquiry(form) {
  const fullName = String(form.full_name || '').trim();
  const phone = String(form.phone || '').trim();
  const destination = String(form.destination || 'Tamil Nadu').trim();

  if (!fullName || !phone) {
    return { error: 'Please share your name and contact number / email so our team can reach out.' };
  }

  if (!supabaseEnabled || !supabase) {
    return {
      error: null,
      staticDemo: true,
      message: 'Enquiry prepared in static mode (connect Supabase staging environment to persist live).'
    };
  }

  const row = {
    category: String(form.category || 'Tamil Nadu Custom Trip').slice(0, 80),
    destination: destination.slice(0, 140),
    start_date: form.start_date || null,
    end_date: form.end_date || null,
    people: form.people ? Number(form.people) : null,
    budget: String(form.budget || 'Quote on enquiry (pricing coming soon)').slice(0, 120),
    food_pref: String(form.food_pref || '').slice(0, 60) || null,
    stay_type: String(form.stay_type || '').slice(0, 80) || null,
    transport: String(form.transport || '').slice(0, 80) || null,
    activities: String(form.activities || '').slice(0, 220) || null,
    special_request: String(form.special_request || '').slice(0, 1200) || null,
    full_name: fullName.slice(0, 80),
    phone: phone.slice(0, 20),
    state_code: 'TN',
    destination_slug: form.destination_slug || null,
    itinerary_slug: form.itinerary_slug || null,
    enquiry_source: form.enquiry_source || 'tamil_nadu_page'
  };

  const { error } = await supabase.from('planning_requests').insert(row);
  if (error) {
    return { error: friendlyLeadFormError(error) };
  }
  return { error: null, staticDemo: false };
}

export { getTamilNaduDistricts, getPrimaryImageForDestination, TAMIL_NADU_IMAGES, getTamilNaduItinerariesForDestination };
