/**
 * Unified State Tourism Data Engine (Tamil Nadu, Kerala, and future state modules).
 *
 * Keeps one clean data-merging pipeline, enquiry saver (`planning_requests`),
 * and ordered Google Maps directions helper so states never duplicate loader logic.
 */

import { supabase, supabaseEnabled } from './supabase.js';
import { LEAD_LIMITS, friendlyLeadFormError, isMissingColumnError, validLeadPhone } from './leadFormErrors.js';
import { TAMIL_NADU_CATEGORIES, TAMIL_NADU_CATEGORY_MAP, TAMIL_NADU_DESTINATIONS } from '../data/tamilNaduDestinations.js';
import { TAMIL_NADU_IMAGES, formatAttributionLine } from '../data/tamilNaduImages.js';
import { TAMIL_NADU_ITINERARIES, buildOrderedGoogleMapsRouteUrl } from '../data/tamilNaduItineraries.js';
import { KERALA_DESTINATIONS } from '../data/keralaDestinations.js';
import { KERALA_IMAGES } from '../data/keralaImages.js';
import { KERALA_ITINERARIES } from '../data/keralaItineraries.js';
import { MAHARASHTRA_DESTINATIONS } from '../data/maharashtraDestinations.js';
import { MAHARASHTRA_IMAGES } from '../data/maharashtraImages.js';
import { MAHARASHTRA_ITINERARIES } from '../data/maharashtraItineraries.js';
import { ANDHRA_PRADESH_DESTINATIONS } from '../data/andhraPradeshDestinations.js';
import { ANDHRA_PRADESH_IMAGES } from '../data/andhraPradeshImages.js';
import { ANDHRA_PRADESH_ITINERARIES } from '../data/andhraPradeshItineraries.js';

export const TOURISM_CATEGORIES = TAMIL_NADU_CATEGORIES;
export const TOURISM_CATEGORY_MAP = TAMIL_NADU_CATEGORY_MAP;

export const STATE_CONFIGS = {
  TN: {
    code: 'TN',
    slug: 'tamil-nadu',
    name: 'Tamil Nadu',
    routePrefix: '/tamil-nadu',
    heroEyebrow: 'Anthariksha India · Tamil Nadu State Edition',
    heroTitle: 'Hill stations, shola peaks, UNESCO Chola spires & Coromandel coasts.',
    heroIntro: 'Explore 36 fact-verified Tamil Nadu destinations across 26 districts alongside 10 geographically ordered road and trekking circuits. Every site includes official portal notes, access hubs, and transparent enquiry-based planning while package prices are being finalised.',
    heroFeaturedSlug: 'thanjavur-brihadeeswarar-temple',
    defaultEnquiryDestination: 'Tamil Nadu Multi-District Custom Route',
    enquiryPlaceholder: 'Share pick-up city (Chennai, Madurai, Coimbatore, Trichy...), number of days, or specific stops...',
    fallbackNotice: 'Online checkout and fixed package tariffs for Tamil Nadu are currently being finalised. Share your dates and group size below — our route planners will prepare a verified custom quotation.',
    destinations: TAMIL_NADU_DESTINATIONS,
    images: TAMIL_NADU_IMAGES,
    itineraries: TAMIL_NADU_ITINERARIES
  },
  KL: {
    code: 'KL',
    slug: 'kerala',
    name: 'Kerala',
    routePrefix: '/kerala',
    heroEyebrow: 'Anthariksha India · Kerala State Edition',
    heroTitle: 'Emerald backwaters, High Range tea ridges, Malabar forts & pristine rainforests.',
    heroIntro: 'Explore 28 fact-verified Kerala destinations across 12 districts paired with 6 geographically ordered circuits from Wayanad and Bekal down through Munnar, Alleppey, and Varkala. Official Forest Dept permits, calving closures, and dress codes are documented cleanly.',
    heroFeaturedSlug: 'alleppey-alappuzha-backwaters',
    defaultEnquiryDestination: 'Kerala Custom Route (Hills & Backwaters)',
    enquiryPlaceholder: 'Share pick-up city (Kochi, Kozhikode, Trivandrum, Kannur...), number of days, or forest permit requests...',
    fallbackNotice: 'Online checkout and fixed package tariffs for Kerala are currently being finalised. Share your dates and group size below — our route planners will prepare a verified custom quotation.',
    destinations: KERALA_DESTINATIONS,
    images: KERALA_IMAGES,
    itineraries: KERALA_ITINERARIES
  },
  MH: {
    code: 'MH',
    slug: 'maharashtra',
    name: 'Maharashtra',
    routePrefix: '/maharashtra',
    heroEyebrow: 'Anthariksha India · Maharashtra State Edition',
    heroTitle: 'Sahyadri cliff forts, UNESCO basalt caves, Konkan sea citadels & Tadoba wilderness.',
    heroIntro: 'Explore 30 fact-verified Maharashtra destinations across 15 districts alongside 7 geographically ordered circuits spanning Mumbai harbour, Pune Sahyadri ridges, Satara plateaus, Kalsubai–Nashik, Konkan–Sindhudurg, Ajanta–Ellora–Lonar, and Tadoba–Chikhaldara. Official ASI closures, Tadoba safari policies, and Matheran–Kaas rules are surfaced clearly.',
    heroFeaturedSlug: 'ellora-kailasa-sambhajinagar',
    defaultEnquiryDestination: 'Maharashtra Custom Route (Sahyadri, Heritage & Konkan)',
    enquiryPlaceholder: 'Share pick-up city (Mumbai, Pune, Nashik, Sambhajinagar, Nagpur...), number of days, or safari/trek requests...',
    fallbackNotice: 'Online checkout and fixed package tariffs for Maharashtra are currently being finalised. Share your dates and group size below — our route planners will prepare a verified custom quotation.',
    destinations: MAHARASHTRA_DESTINATIONS,
    images: MAHARASHTRA_IMAGES,
    itineraries: MAHARASHTRA_ITINERARIES
  },
  AP: {
    code: 'AP',
    slug: 'andhra-pradesh',
    name: 'Andhra Pradesh',
    routePrefix: '/andhra-pradesh',
    heroEyebrow: 'Anthariksha India · Andhra Pradesh State Edition',
    heroTitle: 'Eastern Ghats valleys, Godavari river gorges, karst caverns & sacred Seven Hills.',
    heroIntro: 'Explore 30 fact-verified Andhra Pradesh destinations across 14 districts paired with 6 geographically ordered circuits spanning Visakhapatnam–Araku–Lambasingi, Papikondalu–Maredumilli–Coringa, Amaravati–Ethipothala, Srisailam–Belum–Gandikota–Lepakshi, and Tirumala–Talakona–Pulicat. Official TTD dress rules, Nallamala night bans, and sanctuary weekly offs are clearly surfaced.',
    heroFeaturedSlug: 'gandikota-canyon-fort-kadapa',
    defaultEnquiryDestination: 'Andhra Pradesh Custom Route (Coast, Ghats & Heritage)',
    enquiryPlaceholder: 'Share pick-up city (Visakhapatnam, Vijayawada, Tirupati, Rajahmundry, Hyderabad...), number of days, or darshan/cruise notes...',
    fallbackNotice: 'Online checkout and fixed package tariffs for Andhra Pradesh are currently being finalised. Share your dates and group size below — our route planners will prepare a verified custom quotation.',
    destinations: ANDHRA_PRADESH_DESTINATIONS,
    images: ANDHRA_PRADESH_IMAGES,
    itineraries: ANDHRA_PRADESH_ITINERARIES
  }
};

export function getStateConfig(stateCode = 'TN') {
  return STATE_CONFIGS[String(stateCode || 'TN').toUpperCase()] || STATE_CONFIGS.TN;
}

const schemaUnavailableByState = {};

function mergeDestinationWithImages(dest, imagesByDestId, sourcesByDestId, fallbackImageMap) {
  const dbImages = (imagesByDestId[dest.id] || [])
    .filter((img) => img && img.image_url && img.is_verified_copyright_safe !== false)
    .sort((a, b) => (a.display_order || 99) - (b.display_order || 99));
  const localImages = (fallbackImageMap[dest.id] || [])
    .filter((img) => img && img.is_verified_copyright_safe && img.image_url)
    .sort((a, b) => (a.display_order || 99) - (b.display_order || 99));
  const images = dbImages.length > 0 ? dbImages : localImages;
  const primary = images.find((i) => i.is_primary) || images[0] || null;
  const dbSources = sourcesByDestId[dest.id] || [];
  return {
    ...dest,
    images,
    primary_image: primary,
    sources: dbSources.length > 0 ? dbSources : (dest.sources || [])
  };
}

function normalizeDbDestination(row, localFallback, stateCfg) {
  const base = localFallback || {};
  const cats = Array.isArray(row.categories) && row.categories.length > 0
    ? row.categories
    : base.categories || (row.primary_category ? [row.primary_category] : []);
  return {
    ...base,
    id: row.id,
    slug: row.slug,
    name: row.name,
    district: row.district || base.district || stateCfg.name,
    region_zone: row.region || base.region_zone || stateCfg.name,
    state_code: row.state_code || stateCfg.code,
    state_name: row.state_name || stateCfg.name,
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
    last_verified_at: row.last_verified_at || base.last_verified_at || '2026-12-02',
    pricing_status: row.pricing_status || base.pricing_status || 'coming_soon',
    booking_enabled: Boolean(row.booking_enabled),
    publication_status: row.publication_status || 'published',
    featured: Boolean(row.featured),
    display_order: Number.isFinite(Number(row.display_order)) ? Number(row.display_order) : (base.display_order || 999),
    latitude: row.latitude ?? base.latitude ?? null,
    longitude: row.longitude ?? base.longitude ?? null,
    map_query: row.map_query || base.map_query || `${row.name}, ${stateCfg.name}`,
    nearby_slugs: base.nearby_slugs || []
  };
}

function buildStaticStateCatalog(stateCode) {
  const cfg = getStateConfig(stateCode);
  const destinations = cfg.destinations
    .filter((d) => d.publication_status === 'published' && d.place_type !== 'region')
    .sort((a, b) => (a.display_order || 999) - (b.display_order || 999))
    .map((d) => mergeDestinationWithImages(d, {}, {}, cfg.images));
  const itineraries = cfg.itineraries
    .filter((i) => i.publication_status === 'published')
    .sort((a, b) => (a.display_order || 999) - (b.display_order || 999))
    .map((i) => ({
      ...i,
      // Research verification_status is NOT operational approval; static circuits default to 'tentative'.
      itinerary_status: i.itinerary_status || 'tentative',
      approved_by: i.approved_by || null,
      approved_at: i.approved_at || null
    }));
  return {
    state: cfg,
    destinations,
    itineraries,
    districts: [...new Set(destinations.map((d) => d.district))].sort(),
    sourceMode: 'verified_local'
  };
}

export function getLocalStateCatalogSync(stateCode = 'TN') {
  return buildStaticStateCatalog(stateCode);
}

export function getLocalStateDestinationSync(stateCode, slug) {
  const catalog = buildStaticStateCatalog(stateCode);
  const destination = catalog.destinations.find((d) => d.slug === slug) || null;
  if (!destination) {
    return { state: catalog.state, destination: null, relatedItineraries: [], nearbyDestinations: [], allDestinations: catalog.destinations };
  }
  const nearbyDestinations = (destination.nearby_slugs || [])
    .map((s) => catalog.destinations.find((d) => d.slug === s))
    .filter(Boolean);
  const relatedItineraries = catalog.itineraries.filter(
    (itn) =>
      itn.primary_destination_slug === destination.slug ||
      (itn.days || []).some((d) => (d.stops || []).some((s) => s.destination_slug === destination.slug))
  );
  return { state: catalog.state, destination, relatedItineraries, nearbyDestinations, allDestinations: catalog.destinations };
}

export function getLocalStateItinerarySync(stateCode, slug) {
  const catalog = buildStaticStateCatalog(stateCode);
  const itinerary = catalog.itineraries.find((i) => i.slug === slug) || null;
  if (!itinerary) return { state: catalog.state, itinerary: null, stopDestinations: {}, allItineraries: catalog.itineraries };
  const destMap = new Map(catalog.destinations.map((d) => [d.slug, d]));
  const stopDestinations = {};
  for (const d of itinerary.days || []) {
    for (const st of d.stops || []) {
      if (st.destination_slug && destMap.has(st.destination_slug)) {
        stopDestinations[st.destination_slug] = destMap.get(st.destination_slug);
      }
    }
  }
  return { state: catalog.state, itinerary, stopDestinations, allItineraries: catalog.itineraries };
}

// One catalog load per state per 5 minutes per browser tab, instead of 8 database queries on
// every page view (landing, destination and itinerary pages all call fetchStateCatalog).
const CATALOG_TTL_MS = 5 * 60 * 1000;
const catalogCache = new Map();

export function fetchStateCatalog(stateCode = 'TN') {
  const code = getStateConfig(stateCode).code;
  const hit = catalogCache.get(code);
  if (hit && Date.now() - hit.at < CATALOG_TTL_MS) return hit.promise;
  const promise = loadStateCatalog(code);
  catalogCache.set(code, { at: Date.now(), promise });
  return promise;
}

async function loadStateCatalog(stateCode) {
  const cfg = getStateConfig(stateCode);
  const staticCatalog = buildStaticStateCatalog(cfg.code);
  if (!supabaseEnabled || !supabase || schemaUnavailableByState[cfg.code]) return staticCatalog;

  try {
    const destRes = await supabase
      .from('destinations')
      .select('*')
      .eq('state_code', cfg.code)
      .eq('publication_status', 'published')
      .order('display_order', { ascending: true });

    if (destRes.error || !Array.isArray(destRes.data) || destRes.data.length === 0) {
      if (destRes.error) schemaUnavailableByState[cfg.code] = true;
      return staticCatalog;
    }

    const filteredRows = destRes.data.filter((r) => r.place_type !== 'region' && !String(r.id).startsWith('in-'));
    if (filteredRows.length === 0) return staticCatalog;

    const destIds = filteredRows.map((r) => r.id);
    const [imgRes, srcRes, itnRes, dayRes, stopRes, segRes, itnSrcRes] = await Promise.all([
      supabase.from('destination_images').select('*').in('destination_id', destIds).order('display_order', { ascending: true }),
      supabase.from('destination_sources').select('*').in('destination_id', destIds),
      supabase
        .from('itineraries')
        .select('*')
        .eq('state_code', cfg.code)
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

    const localBySlug = new Map(cfg.destinations.map((d) => [d.slug, d]));
    const dbDestSlugs = new Set(filteredRows.map((r) => r.slug));
    const mergedDestinations = filteredRows.map((row) =>
      mergeDestinationWithImages(
        normalizeDbDestination(row, localBySlug.get(row.slug), cfg),
        imagesByDestId,
        sourcesByDestId,
        cfg.images
      )
    );
    for (const localDest of staticCatalog.destinations) {
      if (!dbDestSlugs.has(localDest.slug)) mergedDestinations.push(localDest);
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
        const dayKey = st.itinerary_day_id || st.day_id;
        stopsByDay[dayKey] = stopsByDay[dayKey] || [];
        stopsByDay[dayKey].push(st);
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

      const localItnBySlug = new Map(cfg.itineraries.map((i) => [i.slug, i]));
      const dbItnSlugs = new Set();
      const hydrated = itnRes.data.map((row) => {
        dbItnSlugs.add(row.slug);
        const local = localItnBySlug.get(row.slug) || {};
        const dbDays = (daysByItn[row.id] || [])
          .sort((a, b) => a.day_number - b.day_number)
          .map((d) => {
            const stops = (stopsByDay[d.id] || []).sort((a, b) => a.stop_order - b.stop_order);
            return { ...d, stops, route_maps_url: buildOrderedGoogleMapsRouteUrl(stops) };
          });
        const finalDays = dbDays.length > 0 ? dbDays : (local.days || []);
        const allStops = finalDays.flatMap((d) => d.stops || []);
        return {
          ...local,
          ...row,
          // Explicit operational approval status (SQL 120); never inferred from research verification_status.
          itinerary_status: row.itinerary_status || 'tentative',
          approved_by: row.approved_by || null,
          approved_at: row.approved_at || null,
          days: finalDays,
          route_segments: (segsByItn[row.id] || []).length > 0 ? segsByItn[row.id] : (local.route_segments || []),
          sources: (srcsByItn[row.id] || []).length > 0 ? srcsByItn[row.id] : (local.sources || []),
          route_maps_url: row.route_maps_url || buildOrderedGoogleMapsRouteUrl(allStops)
        };
      });
      for (const localItn of staticCatalog.itineraries) {
        if (!dbItnSlugs.has(localItn.slug)) hydrated.push(localItn);
      }
      mergedItineraries = hydrated.sort((a, b) => (a.display_order || 999) - (b.display_order || 999));
    }

    return {
      state: cfg,
      destinations: mergedDestinations,
      itineraries: mergedItineraries,
      districts: [...new Set(mergedDestinations.map((d) => d.district))].sort(),
      sourceMode: 'supabase_merged'
    };
  } catch {
    return staticCatalog;
  }
}

export async function fetchStateDestination(stateCode, slug) {
  const catalog = await fetchStateCatalog(stateCode);
  const destination = catalog.destinations.find((d) => d.slug === slug) || null;
  if (!destination) return { state: catalog.state, destination: null, relatedItineraries: [], nearbyDestinations: [] };

  const nearbyDestinations = (destination.nearby_slugs || [])
    .map((s) => catalog.destinations.find((d) => d.slug === s))
    .filter(Boolean);

  const relatedItineraries = catalog.itineraries.filter(
    (itn) =>
      itn.primary_destination_slug === destination.slug ||
      (itn.days || []).some((d) => (d.stops || []).some((s) => s.destination_slug === destination.slug))
  );

  return { state: catalog.state, destination, relatedItineraries, nearbyDestinations, allDestinations: catalog.destinations };
}

export async function fetchStateItinerary(stateCode, slug) {
  const catalog = await fetchStateCatalog(stateCode);
  const itinerary = catalog.itineraries.find((i) => i.slug === slug) || null;
  if (!itinerary) return { state: catalog.state, itinerary: null, stopDestinations: {} };

  const destMap = new Map(catalog.destinations.map((d) => [d.slug, d]));
  const stopDestinations = {};
  for (const d of itinerary.days || []) {
    for (const st of d.stops || []) {
      if (st.destination_slug && destMap.has(st.destination_slug)) {
        stopDestinations[st.destination_slug] = destMap.get(st.destination_slug);
      }
    }
  }
  return { state: catalog.state, itinerary, stopDestinations, allItineraries: catalog.itineraries };
}

export async function submitStateEnquiry(stateCode, form) {
  const cfg = getStateConfig(stateCode);
  const fullName = String(form.full_name || '').trim();
  const phone = String(form.phone || '').trim();
  const destination = String(form.destination || cfg.name).trim();

  if (fullName.length < LEAD_LIMITS.nameMin || fullName.length > LEAD_LIMITS.nameMax) {
    return { error: `Please enter your name (${LEAD_LIMITS.nameMin}–${LEAD_LIMITS.nameMax} characters).` };
  }
  if (!validLeadPhone(phone)) {
    return { error: 'Please enter a valid phone / WhatsApp number so our team can reach you.' };
  }
  if (!supabaseEnabled || !supabase) {
    return {
      error: null,
      staticDemo: true,
      message: `Enquiry prepared in static mode (connect Supabase staging environment to persist live ${cfg.name} enquiries).`
    };
  }

  const row = {
    category: String(form.category || `${cfg.name} Custom Trip`).slice(0, 80),
    destination: destination.slice(0, 140),
    start_date: form.start_date || null,
    end_date: form.end_date || null,
    people: form.people ? Number(form.people) : null,
    budget: String(form.budget || 'Quote on enquiry (Price Coming Soon)').slice(0, 120),
    food_pref: String(form.food_pref || '').slice(0, 60) || null,
    stay_type: String(form.stay_type || '').slice(0, 80) || null,
    transport: String(form.transport || '').slice(0, 80) || null,
    activities: String(form.activities || '').slice(0, 220) || null,
    special_request: String(form.special_request || '').slice(0, LEAD_LIMITS.requestMax) || null,
    full_name: fullName,
    phone
  };
  const tourismColumns = {
    state_code: cfg.code,
    destination_slug: form.destination_slug ? String(form.destination_slug).slice(0, 160) : null,
    itinerary_slug: form.itinerary_slug ? String(form.itinerary_slug).slice(0, 160) : null,
    enquiry_source: String(form.enquiry_source || `${cfg.slug.replace('-', '_')}_page`).slice(0, 80)
  };

  let { error } = await supabase.from('planning_requests').insert({ ...row, ...tourismColumns });
  if (error && isMissingColumnError(error)) {
    // Database without the step 23 tourism columns: store the enquiry in the existing
    // columns instead of losing it, keeping the tourism context in the request text.
    const context = [`[${tourismColumns.enquiry_source}]`, tourismColumns.destination_slug && `destination=${tourismColumns.destination_slug}`,
      tourismColumns.itinerary_slug && `itinerary=${tourismColumns.itinerary_slug}`].filter(Boolean).join(' ');
    const request = [context, row.special_request].filter(Boolean).join('\n');
    ({ error } = await supabase.from('planning_requests').insert({ ...row, special_request: request.slice(0, 1500) }));
  }
  if (error) return { error: friendlyLeadFormError(error) };
  return { error: null, staticDemo: false };
}

export { buildOrderedGoogleMapsRouteUrl, formatAttributionLine };
