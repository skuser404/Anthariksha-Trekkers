/**
 * Unified Experience & Trip Catalogue (pure JS — zero React / Supabase SDK dependency).
 *
 * Aggregates every public experience displayed anywhere on Anthariksha Trekkers under ONE
 * canonical trip identifier (`id`):
 *   1. Database `public.treks` merged with static `TREKS` (`src/data/trekCatalog.js`, 25 core + DB treks)
 *   2. State Tourism Curated Itineraries across TN (10), KL (6), MH (7), AP (6) + DB `itineraries`
 *   3. International & Domestic Destination Explorer trips (`geography.demo.js`)
 *   4. Nearby Explore Places & Heritage Sightseeing experiences (`explorePlaces.js`, `heritageMonuments.js`)
 *
 * Rules:
 *   - NEVER invents missing itinerary days, permits, inclusions, or prices.
 *   - Preserves all 28 existing `public.treks` IDs verbatim without creating duplicates.
 *   - Uses `analyzeCatalogCompleteness()` to surface missing fields honestly in Admin.
 */
import { TREKS } from '../data/trekCatalog.js';
import { SEASONAL_EXPERIENCES } from '../data/seasonalCampaignCatalog.js';
import { TREK_LOCATIONS } from '../data/trekLocations.js';
import { PLACES } from '../data/demo/geography.demo.js';
import { EXPLORE_PLACES } from './explorePlaces.js';
import { HERITAGE_MONUMENTS } from '../data/heritageMonuments.js';
import { TAMIL_NADU_ITINERARIES } from '../data/tamilNaduItineraries.js';
import { KERALA_ITINERARIES } from '../data/keralaItineraries.js';
import { MAHARASHTRA_ITINERARIES } from '../data/maharashtraItineraries.js';
import { ANDHRA_PRADESH_ITINERARIES } from '../data/andhraPradeshItineraries.js';
import { TAMIL_NADU_IMAGES } from '../data/tamilNaduImages.js';
import { KERALA_IMAGES } from '../data/keralaImages.js';
import { MAHARASHTRA_IMAGES } from '../data/maharashtraImages.js';
import { ANDHRA_PRADESH_IMAGES } from '../data/andhraPradeshImages.js';
import { TREK_PRICES, isLockedComingSoonTrek, normalizePricingStatus, normalizeCurrency, normalizePriceUnit } from './pricingRules.js';

export const EXPERIENCE_CATEGORIES = [
  { value: 'trekking', label: 'Indian Treks' },
  { value: 'domestic_trips', label: 'Domestic Trips' },
  { value: 'state_tourism', label: 'State Tourism' },
  { value: 'international', label: 'International Trips' },
  { value: 'homestays', label: 'Homestays' },
  { value: 'camping', label: 'Camping' },
  { value: 'adventure_activities', label: 'Adventure Activities' },
  { value: 'other', label: 'Sightseeing & Heritage' }
];

export const SOURCE_KIND_LABELS = {
  trek: 'Core Trek',
  state_itinerary: 'State Tourism Circuit',
  international_trip: 'International Explorer',
  domestic_destination: 'Domestic Destination',
  explore_spot: 'Sightseeing / Nearby',
  custom: 'Custom / Admin Trip'
};

const STATE_ITINERARY_GROUPS = [
  { code: 'TN', state: 'Tamil Nadu', items: TAMIL_NADU_ITINERARIES, images: TAMIL_NADU_IMAGES },
  { code: 'KL', state: 'Kerala', items: KERALA_ITINERARIES, images: KERALA_IMAGES },
  { code: 'MH', state: 'Maharashtra', items: MAHARASHTRA_ITINERARIES, images: MAHARASHTRA_IMAGES },
  { code: 'AP', state: 'Andhra Pradesh', items: ANDHRA_PRADESH_ITINERARIES, images: ANDHRA_PRADESH_IMAGES }
];

const EXTRA_TREK_GEO = {
  dudhsagar: { country: 'India', state: 'Goa', district: 'North Goa', destination: 'Dudhsagar Falls', category: 'trekking', placeId: 'dst-dudhsagar', publicRoute: '/experiences/dudhsagar', fallbackImage: '/images/treks/dudhsagar.jpg' },
  meghalaya: { country: 'India', state: 'Meghalaya', district: 'East Khasi Hills', destination: 'Shillong & Cherrapunji', category: 'domestic_trips', placeId: null, publicRoute: '/experiences/meghalaya', fallbackImage: '/images/destinations/meghalaya.jpg' },
  'himalayan-basecamp': { country: 'India', state: 'Uttarakhand', district: 'Garhwal', destination: 'Himalayan Basecamp', category: 'trekking', placeId: null, publicRoute: '/experiences/himalayan-basecamp', fallbackImage: '/images/treks/har-ki-dun.jpg' },
  'merthi-gudda': { country: 'India', state: 'Karnataka', district: 'Chikmagalur', destination: 'Kalasa', category: 'trekking', placeId: 'ka-kalasa', publicRoute: '/experiences/merthi-gudda', fallbackImage: '/images/web/green-ridge-1600.webp' }
};

const DESTINATION_IMAGES = {
  'dst-ebc': '/images/destinations/nepal.jpg',
  'dst-abc': '/images/destinations/nepal.jpg',
  'dst-kathmandu-valley': '/images/destinations/nepal.jpg',
  'dst-tigers-nest': '/images/destinations/bhutan.jpg',
  'dst-kandy': '/images/destinations/sri-lanka.jpg',
  'dst-ella-rock': '/images/destinations/sri-lanka.jpg',
  'dst-fansipan': '/images/destinations/explorer/vietnam-800.webp',
  'dst-batur': '/images/destinations/bali.jpg',
  'dst-doi-inthanon': '/images/destinations/thailand.jpg',
  'dst-munnar': '/images/destinations/kerala.jpg',
  'dst-ooty': '/images/destinations/tamil-nadu.jpg',
  'dst-rishikesh': '/images/destinations/uttarakhand.jpg',
  'dst-triund': '/images/destinations/himachal.jpg',
  'dst-kedarkantha': '/images/destinations/uttarakhand.jpg',
  'dst-bawali-betta': '/images/web/ridge-peak-1600.webp'
};

const PLACE_BY_ID = new Map(PLACES.map((p) => [p.id, p]));

function placeAncestors(placeId) {
  const out = [];
  let cur = placeId ? PLACE_BY_ID.get(placeId) : null;
  while (cur) {
    out.unshift(cur);
    cur = cur.parent ? PLACE_BY_ID.get(cur.parent) : null;
  }
  return out;
}

export function inferGeoFromPlaceId(placeId, fallbackRegion = '') {
  const chain = placeAncestors(placeId);
  const country = chain.find((p) => p.type === 'country')?.name || 'India';
  const state = chain.find((p) => p.type === 'region')?.name || null;
  const district = chain.find((p) => p.type === 'district')?.name || null;
  const dest = chain.find((p) => p.type === 'destination' || p.type === 'attraction')?.name || null;
  const parts = String(fallbackRegion || '').split('·').map((s) => s.trim()).filter(Boolean);
  return {
    country,
    state: state || (parts.length > 1 ? parts[parts.length - 1] : null),
    district: district || parts[0] || null,
    destination: dest || parts[0] || ''
  };
}

function normalizeStringArray(val) {
  if (Array.isArray(val)) return val.map((x) => String(x || '').trim()).filter(Boolean);
  return [];
}

function normalizeDaysArray(rawDays) {
  if (!Array.isArray(rawDays)) return [];
  return rawDays.map((d, idx) => ({
    day_number: Number.isFinite(Number(d.day_number)) ? Number(d.day_number) : idx + 1,
    day: d.day_label || d.day || `Day ${Number.isFinite(Number(d.day_number)) ? Number(d.day_number) : idx + 1}`,
    title: String(d.title || '').trim(),
    description: String(d.description || d.day_summary || '').trim(),
    start_location: d.start_location || d.startLocation || d.overnight_location || '',
    end_location: d.end_location || d.endLocation || '',
    reporting_time: d.reporting_time || d.reportingTime || '',
    travel_distance: d.travel_distance || d.travelDistance || (d.distance_km_estimate ? `${d.distance_km_estimate} km` : ''),
    estimated_duration: d.estimated_duration || d.estimatedDuration || d.drive_time_estimate || '',
    elevation_info: d.elevation_info || d.elevationInfo || '',
    meals: d.meals || '',
    accommodation: d.accommodation || d.overnight_location || '',
    transportation: d.transportation || '',
    optional_activities: d.optional_activities || d.optionalActivities || '',
    safety_notes: d.safety_notes || d.safetyNotes || '',
    important_notes: d.important_notes || d.importantNotes || '',
    images: normalizeStringArray(d.images),
    items: Array.isArray(d.items)
      ? d.items.map((x) => String(x || '').trim()).filter(Boolean)
      : Array.isArray(d.activities)
        ? d.activities.map((x) => String(x || '').trim()).filter(Boolean)
        : Array.isArray(d.stops)
          ? d.stops.map((s) => `${s.stop_name || s.name || ''}${s.activity_summary ? ` — ${s.activity_summary}` : ''}`.trim()).filter(Boolean)
          : []
  }));
}

function inferCategory(loc = {}, row = {}) {
  if (row.experience_category) return row.experience_category;
  const cats = loc.categories || [];
  const acts = loc.activityTypes || [];
  if (cats.includes('homestays')) return 'homestays';
  if (acts.includes('camping')) return 'camping';
  if (cats.includes('activities') && !cats.includes('trekking')) return 'adventure_activities';
  if (cats.includes('sightseeing') && !cats.includes('trekking')) return 'other';
  if (row.country && String(row.country).toLowerCase() !== 'india') return 'international';
  return 'trekking';
}

function mergePricingFields(tripId, dbRow, pricingTier, fallbackPrice) {
  const hasTier = Boolean(pricingTier);
  const rawPrice = hasTier
    ? (pricingTier.original_price_paise != null ? Math.round(Number(pricingTier.original_price_paise) / 100) : null)
    : (dbRow?.price ?? fallbackPrice ?? null);
  const rawOffer = hasTier
    ? (pricingTier.selling_price_paise != null && Number(pricingTier.selling_price_paise) < Number(pricingTier.original_price_paise || 0)
        ? Math.round(Number(pricingTier.selling_price_paise) / 100)
        : null)
    : (dbRow?.offer_price ?? null);

  const status = normalizePricingStatus(
    pricingTier?.availability_status ?? dbRow?.availability_status,
    { isOpen: dbRow?.is_open !== false, hasPrice: rawPrice != null && Number(rawPrice) > 0 }
  );

  return {
    price: rawPrice,
    offerPrice: rawOffer,
    groupPrice: pricingTier?.group_price_paise != null
      ? Math.round(Number(pricingTier.group_price_paise) / 100)
      : (dbRow?.group_price ?? null),
    minGroupSize: pricingTier?.min_group_size ?? null,
    currency: normalizeCurrency(pricingTier?.currency || dbRow?.currency || 'INR'),
    priceUnit: normalizePriceUnit(pricingTier?.price_unit || dbRow?.price_unit || 'per_person'),
    effectiveDate: pricingTier?.effective_date || (pricingTier?.valid_from ? String(pricingTier.valid_from).slice(0, 10) : null) || dbRow?.pricing_effective_date || null,
    pricingNotes: pricingTier?.notes ?? dbRow?.pricing_notes ?? '',
    availabilityStatus: status,
    pricingTierId: pricingTier?.id || null
  };
}

/**
 * Reports genuine missing fields without ever fabricating details.
 */
export function analyzeCatalogCompleteness(trip) {
  const missing = [];
  if (!trip.overview && !trip.description) missing.push('Overview');
  if (!Array.isArray(trip.itinerary) || trip.itinerary.length === 0) missing.push('Day-wise itinerary');
  if (!Array.isArray(trip.inclusions) || trip.inclusions.length === 0) missing.push('Inclusions');
  if (!Array.isArray(trip.thingsToCarry) || trip.thingsToCarry.length === 0) missing.push('Things to carry');
  if (!trip.safetyInfo) missing.push('Safety guidelines');
  if (!trip.image) missing.push('Cover image');
  if (trip.availabilityStatus === 'available' && !(Number(trip.price) > 0)) missing.push('Starting price');
  return {
    complete: missing.length === 0,
    missing
  };
}

/**
 * Builds the single unified public + admin trip catalogue from DB + verified static modules.
 */
export function buildUnifiedCatalogue({
  dbTreks = [],
  dbPricing = [],
  dbItineraryDays = [],
  dbImages = [],
  dbItineraries = [],
  includeStateLandmarks = false,
  stateDestinations = []
} = {}) {
  const dbTrekById = new Map((dbTreks || []).map((r) => [r.id, r]));
  const pricingByTrekId = new Map();
  const tierRank = (row) => (row?.tier_key === 'default' ? 2 : row?.tier_key === 'standard' ? 1 : 0);
  for (const p of dbPricing || []) {
    if (!p?.trek_id) continue;
    const cur = pricingByTrekId.get(p.trek_id);
    if (!cur || tierRank(p) > tierRank(cur) || (tierRank(p) === tierRank(cur) && String(p.updated_at || '') > String(cur.updated_at || ''))) {
      pricingByTrekId.set(p.trek_id, p);
    }
  }
  const daysByTrekId = {};
  for (const d of dbItineraryDays || []) {
    if (!d?.trek_id) continue;
    (daysByTrekId[d.trek_id] ||= []).push(d);
  }
  const imagesByTrekId = {};
  for (const img of dbImages || []) {
    if (!img?.trek_id) continue;
    (imagesByTrekId[img.trek_id] ||= []).push(img);
  }

  const byId = new Map();

  const register = (item) => {
    if (!item?.id || byId.has(item.id)) return;
    const completeness = analyzeCatalogCompleteness(item);
    byId.set(item.id, { ...item, completeness });
  };

  // 1. Core Static Treks + Seasonal Extensions merged with DB treks (preserves exact IDs of existing catalogue)
  const coreCatalog = [...TREKS, ...SEASONAL_EXPERIENCES];
  const staticTrekById = new Map(coreCatalog.map((t) => [t.id, t]));
  const orderedCoreIds = [...coreCatalog.map((t) => t.id)];
  for (const row of dbTreks || []) {
    if (!staticTrekById.has(row.id) && !String(row.id).match(/^(tn|kl|mh|ap)-itn-/)) {
      orderedCoreIds.push(row.id);
    }
  }

  for (const id of orderedCoreIds) {
    const base = staticTrekById.get(id) || {};
    const db = dbTrekById.get(id) || null;
    const loc = TREK_LOCATIONS[id] || {};
    const extraGeo = EXTRA_TREK_GEO[id] || {};
    const geo = inferGeoFromPlaceId(loc.place || extraGeo.placeId || db?.destination_id, db?.region || base.region);
    const dbDays = daysByTrekId[id]?.length ? normalizeDaysArray(daysByTrekId[id]) : null;
    const baseDays = normalizeDaysArray(db?.itinerary?.length ? db.itinerary : base.itinerary);
    const mergedDays = dbDays?.length ? dbDays : baseDays;
    const pricing = mergePricingFields(id, db, pricingByTrekId.get(id), TREK_PRICES[id] ?? base.price);
    const lockedComingSoon = isLockedComingSoonTrek(id) || isLockedComingSoonTrek(db?.slug);
    const imgs = imagesByTrekId[id] || [];
    const gallery = imgs.length ? imgs.map((x) => x.image_url) : (db?.gallery?.length ? db.gallery : base.gallery || []);
    const coverImg = imgs.find((i) => i.is_cover)?.image_url || imgs[0]?.image_url || db?.image || base.image || extraGeo.fallbackImage || null;

    register({
      id,
      slug: db?.slug || id,
      name: db?.name || base.name || id,
      sourceKind: db?.source_kind || (staticTrekById.has(id) || extraGeo.category ? 'trek' : 'custom'),
      hasDbRow: Boolean(db),
      persistedTable: 'treks',
      publicRoute: extraGeo.publicRoute || `/experiences/${db?.slug || id}`,
      country: db?.country || extraGeo.country || geo.country || 'India',
      state: db?.state || extraGeo.state || geo.state || '',
      district: db?.district || extraGeo.district || geo.district || '',
      destination: db?.destination_name || extraGeo.destination || geo.destination || db?.name || base.name || '',
      region: db?.region || base.region || '',
      placeId: loc.place || extraGeo.placeId || db?.destination_id || null,
      experienceCategory: inferCategory(loc, { ...extraGeo, ...(db || {}) }),
      categories: loc.categories || [db?.experience_category || extraGeo.category || 'trekking'],
      bookable: lockedComingSoon ? false : db?.bookable !== false,
      difficulty: db?.difficulty || base.difficulty || '',
      duration: db?.duration || base.duration || '',
      distance: db?.distance || base.distance || '',
      altitude: db?.altitude || base.altitude || '',
      bestSeason: lockedComingSoon ? 'Upcoming — Dates TBA' : (db?.best_season || base.bestSeason || ''),
      fromBangalore: db?.from_bangalore || base.fromBangalore || '',
      tag: db?.tag || base.tag || '',
      shortDescription: db?.short_description || base.tag || '',
      overview: db?.full_description || (Array.isArray(base.story) ? base.story.join('\n\n') : '') || db?.short_description || base.tag || '',
      highlights: normalizeStringArray(db?.highlights?.length ? db.highlights : base.highlights),
      itinerary: mergedDays,
      pickupPoints: normalizeStringArray(db?.pickup_points?.length ? db.pickup_points : base.pickupPoints),
      inclusions: normalizeStringArray(db?.inclusions?.length ? db.inclusions : (base.inclusions || base.included)),
      exclusions: normalizeStringArray(db?.exclusions?.length ? db.exclusions : base.exclusions),
      thingsToCarry: normalizeStringArray(db?.things_to_carry?.length ? db.things_to_carry : base.thingsToCarry),
      safetyInfo: db?.safety_info || (Array.isArray(base.policies) ? base.policies.join(' ') : ''),
      permitsAndRestrictions: db?.permits_and_restrictions || '',
      importantInfo: normalizeStringArray(db?.important_info?.length ? db.important_info : (base.importantInfo || base.knowBeforeYouGo)),
      cancellationPolicy: db?.cancellation_policy || '',
      image: coverImg,
      gallery: gallery.length ? gallery : (coverImg ? [coverImg] : []),
      imageLicenceNotes: Array.isArray(db?.image_licence_notes) ? db.image_licence_notes : [],
      badge: db?.badge || null,
      featured: Boolean(db?.featured),
      isActive: db ? db.is_active !== false : true,
      isOpen: lockedComingSoon ? false : (db ? db.is_open !== false : true),
      publicationStatus: db?.publication_status || 'published',
      displayOrder: db?.display_order ?? 100,
      ...pricing,
      ...(lockedComingSoon
        ? {
            availabilityStatus: 'coming_soon',
            bookable: false,
            isOpen: false,
            price: null,
            offerPrice: null,
            groupPrice: null,
            bestSeason: 'Upcoming — Dates TBA'
          }
        : {})
    });
  }

  // 2. State Tourism Curated Itineraries (TN 10 + KL 6 + MH 7 + AP 6 = 29 routes + any DB itineraries)
  const dbItnById = new Map((dbItineraries || []).map((r) => [r.id || r.slug, r]));
  for (const grp of STATE_ITINERARY_GROUPS) {
    const fallbackImgObj = Object.values(grp.images || {}).flat().find((x) => x?.image_url);
    for (const itn of grp.items || []) {
      const id = itn.id || itn.slug;
      const db = dbTrekById.get(id) || null;
      const dbItn = dbItnById.get(id) || null;
      const destImgs = grp.images?.[itn.primary_destination_slug] || [];
      const cover = db?.image || destImgs.find((x) => x.is_primary)?.image_url || destImgs[0]?.image_url || fallbackImgObj?.image_url || '/images/destinations/tamil-nadu.jpg';
      const stateSlug = grp.state.toLowerCase().replace(/\s+/g, '-');
      const pricing = mergePricingFields(
        id,
        db || { availability_status: itn.pricing_status || 'coming_soon', is_open: Boolean(itn.booking_enabled) },
        pricingByTrekId.get(id),
        null
      );
      register({
        id,
        slug: db?.slug || itn.slug || id,
        name: db?.name || dbItn?.title || itn.title,
        sourceKind: 'state_itinerary',
        hasDbRow: Boolean(db || dbItn),
        stateItineraryId: dbItn?.id || null,
        hasDbStateItinerary: Boolean(dbItn),
        itinerary_status: dbItn?.itinerary_status || db?.itinerary_status || 'tentative',
        approvedBy: dbItn?.approved_by || null,
        approvedAt: dbItn?.approved_at || null,
        persistedTable: 'treks',
        publicRoute: `/${stateSlug}/itineraries/${itn.slug}`,
        country: db?.country || 'India',
        state: db?.state || grp.state,
        district: db?.district || (itn.districts_covered || []).join(', '),
        destination: db?.destination_name || itn.starting_point || grp.state,
        region: db?.region || `${grp.state} · India`,
        experienceCategory: db?.experience_category || 'state_tourism',
        categories: ['state_tourism', 'sightseeing'],
        bookable: db ? db.bookable !== false : Boolean(itn.booking_enabled),
        difficulty: db?.difficulty || itn.difficulty || 'Easy',
        duration: db?.duration || itn.total_duration_estimate || (itn.duration_days ? `${itn.duration_days} Days` : ''),
        distance: db?.distance || (itn.total_distance_km_estimate ? `${itn.total_distance_km_estimate} km` : ''),
        altitude: db?.altitude || '',
        bestSeason: db?.best_season || itn.best_season || '',
        fromBangalore: db?.from_bangalore || itn.starting_point || '',
        tag: db?.tag || itn.subtitle || '',
        shortDescription: db?.short_description || itn.subtitle || '',
        overview: db?.full_description || dbItn?.overview || itn.overview || '',
        highlights: normalizeStringArray(db?.highlights?.length ? db.highlights : itn.highlights),
        itinerary: normalizeDaysArray(db?.itinerary?.length ? db.itinerary : itn.days),
        pickupPoints: normalizeStringArray(db?.pickup_points?.length ? db.pickup_points : [itn.starting_point, itn.ending_point].filter(Boolean)),
        inclusions: normalizeStringArray(db?.inclusions),
        exclusions: normalizeStringArray(db?.exclusions),
        thingsToCarry: normalizeStringArray(db?.things_to_carry),
        safetyInfo: db?.safety_info || '',
        permitsAndRestrictions: db?.permits_and_restrictions || '',
        importantInfo: normalizeStringArray(db?.important_info),
        cancellationPolicy: db?.cancellation_policy || '',
        image: cover,
        gallery: db?.gallery?.length ? db.gallery : destImgs.map((x) => x.image_url).filter(Boolean),
        imageLicenceNotes: destImgs.map((x) => ({
          url: x.image_url,
          photographer: x.photographer || '',
          licence: x.licence_name || '',
          sourceUrl: x.source_page_url || '',
          attribution: x.attribution_text || ''
        })),
        badge: db?.badge || grp.code,
        featured: Boolean(db?.featured ?? itn.featured),
        isActive: db ? db.is_active !== false : true,
        isOpen: db ? db.is_open !== false : Boolean(itn.booking_enabled),
        publicationStatus: db?.publication_status || itn.publication_status || 'published',
        displayOrder: db?.display_order ?? (400 + (itn.display_order || 1)),
        ...pricing
      });
    }
  }

  // 3. International & Domestic Destination Explorer Trips (geography.demo.js not already in treks)
  const existingPlaceIds = new Set([...byId.values()].map((t) => t.placeId).filter(Boolean));
  for (const place of PLACES) {
    if (place.type !== 'destination' && place.type !== 'attraction') continue;
    if (existingPlaceIds.has(place.id)) continue;
    // Skip raw attractions already covered below via EXPLORE_PLACES / HERITAGE_MONUMENTS if duplicate
    if (place.type === 'attraction') continue;
    const db = dbTrekById.get(place.id) || null;
    const chain = placeAncestors(place.id);
    const country = chain[0]?.name || 'India';
    const isIntl = chain[0]?.scope === 'international';
    const state = chain.find((p) => p.type === 'region')?.name || '';
    const district = chain.find((p) => p.type === 'district' || p.type === 'city')?.name || '';
    const pricing = mergePricingFields(place.id, db, pricingByTrekId.get(place.id), null);
    const exps = Array.isArray(place.experiences) ? place.experiences : [];
    const expCat = db?.experience_category
      || (isIntl ? 'international'
        : exps.includes('homestays') ? 'homestays'
        : exps.includes('activities') ? 'adventure_activities'
        : exps.includes('trekking') ? 'domestic_trips'
        : 'other');

    register({
      id: place.id,
      slug: db?.slug || place.id,
      name: db?.name || place.name,
      sourceKind: isIntl ? 'international_trip' : 'domestic_destination',
      hasDbRow: Boolean(db),
      persistedTable: 'treks',
      publicRoute: `/destinations?place=${place.id}`,
      country: db?.country || country,
      state: db?.state || state,
      district: db?.district || district,
      destination: db?.destination_name || place.name,
      region: db?.region || [district || state, country].filter(Boolean).join(' · '),
      placeId: place.id,
      experienceCategory: expCat,
      categories: exps,
      bookable: db ? db.bookable !== false : false,
      difficulty: db?.difficulty || '',
      duration: db?.duration || '',
      distance: db?.distance || '',
      altitude: db?.altitude || '',
      bestSeason: db?.best_season || '',
      fromBangalore: db?.from_bangalore || '',
      tag: db?.tag || (isIntl ? 'International custom expedition (planned on request)' : 'Domestic destination (customisable route)'),
      shortDescription: db?.short_description || '',
      overview: db?.full_description || '',
      highlights: normalizeStringArray(db?.highlights),
      itinerary: normalizeDaysArray(daysByTrekId[place.id] || db?.itinerary),
      pickupPoints: normalizeStringArray(db?.pickup_points),
      inclusions: normalizeStringArray(db?.inclusions),
      exclusions: normalizeStringArray(db?.exclusions),
      thingsToCarry: normalizeStringArray(db?.things_to_carry),
      safetyInfo: db?.safety_info || '',
      permitsAndRestrictions: db?.permits_and_restrictions || '',
      importantInfo: normalizeStringArray(db?.important_info),
      cancellationPolicy: db?.cancellation_policy || '',
      image: db?.image || DESTINATION_IMAGES[place.id] || '/images/web/ridge-peak-1600.webp',
      gallery: db?.gallery?.length ? db.gallery : [],
      imageLicenceNotes: Array.isArray(db?.image_licence_notes) ? db.image_licence_notes : [],
      badge: db?.badge || (isIntl ? 'International' : 'Destination'),
      featured: Boolean(db?.featured),
      isActive: db ? db.is_active !== false : true,
      isOpen: db ? db.is_open !== false : false,
      publicationStatus: db?.publication_status || 'published',
      displayOrder: db?.display_order ?? (isIntl ? 600 : 700),
      ...pricing
    });
  }

  // 4. Explore Around & Heritage Monuments (Sightseeing / Cultural)
  for (const spot of EXPLORE_PLACES) {
    const id = `explore-${spot.slug}`;
    const db = dbTrekById.get(id) || null;
    const pricing = mergePricingFields(id, db, pricingByTrekId.get(id), null);
    register({
      id,
      slug: db?.slug || id,
      name: db?.name || spot.name,
      sourceKind: 'explore_spot',
      hasDbRow: Boolean(db),
      persistedTable: 'treks',
      publicRoute: '/explore',
      country: db?.country || 'India',
      state: db?.state || 'Karnataka',
      district: db?.district || 'Chikkamagaluru',
      destination: db?.destination_name || spot.name,
      region: db?.region || spot.region,
      experienceCategory: db?.experience_category || 'other',
      categories: ['sightseeing', 'explore'],
      bookable: db ? db.bookable !== false : false,
      difficulty: db?.difficulty || 'Easy',
      duration: db?.duration || '',
      distance: db?.distance || '',
      bestSeason: db?.best_season || '',
      tag: db?.tag || spot.description,
      shortDescription: db?.short_description || spot.description,
      overview: db?.full_description || spot.description,
      highlights: normalizeStringArray(db?.highlights?.length ? db.highlights : spot.highlights),
      itinerary: normalizeDaysArray(daysByTrekId[id] || db?.itinerary),
      pickupPoints: normalizeStringArray(db?.pickup_points),
      inclusions: normalizeStringArray(db?.inclusions),
      exclusions: normalizeStringArray(db?.exclusions),
      thingsToCarry: normalizeStringArray(db?.things_to_carry),
      safetyInfo: db?.safety_info || '',
      permitsAndRestrictions: db?.permits_and_restrictions || '',
      image: db?.image || spot.image,
      gallery: db?.gallery?.length ? db.gallery : [spot.image].filter(Boolean),
      imageLicenceNotes: [],
      badge: db?.badge || spot.type,
      featured: Boolean(db?.featured),
      isActive: db ? db.is_active !== false : true,
      isOpen: db ? db.is_open !== false : false,
      publicationStatus: db?.publication_status || 'published',
      displayOrder: db?.display_order ?? 800,
      ...pricing
    });
  }

  for (const mon of HERITAGE_MONUMENTS) {
    const id = `heritage-${mon.slug}`;
    const db = dbTrekById.get(id) || null;
    const pricing = mergePricingFields(id, db, pricingByTrekId.get(id), null);
    register({
      id,
      slug: db?.slug || id,
      name: db?.name || mon.title || mon.name,
      sourceKind: 'explore_spot',
      hasDbRow: Boolean(db),
      persistedTable: 'treks',
      publicRoute: '/explore',
      country: db?.country || 'India',
      state: db?.state || 'Karnataka',
      district: db?.district || mon.region,
      destination: db?.destination_name || mon.title || mon.name,
      region: db?.region || mon.region,
      placeId: mon.placeId || null,
      experienceCategory: db?.experience_category || 'other',
      categories: ['sightseeing', 'explore'],
      bookable: db ? db.bookable !== false : false,
      difficulty: db?.difficulty || 'Easy',
      duration: db?.duration || '',
      distance: db?.distance || '',
      bestSeason: db?.best_season || '',
      tag: db?.tag || mon.era,
      shortDescription: db?.short_description || mon.description,
      overview: db?.full_description || mon.description,
      highlights: normalizeStringArray(db?.highlights),
      itinerary: normalizeDaysArray(daysByTrekId[id] || db?.itinerary),
      pickupPoints: normalizeStringArray(db?.pickup_points),
      inclusions: normalizeStringArray(db?.inclusions),
      exclusions: normalizeStringArray(db?.exclusions),
      thingsToCarry: normalizeStringArray(db?.things_to_carry),
      safetyInfo: db?.safety_info || '',
      permitsAndRestrictions: db?.permits_and_restrictions || '',
      image: db?.image || mon.image,
      gallery: db?.gallery?.length ? db.gallery : [mon.image].filter(Boolean),
      imageLicenceNotes: [],
      badge: db?.badge || 'Heritage',
      featured: Boolean(db?.featured),
      isActive: db ? db.is_active !== false : true,
      isOpen: db ? db.is_open !== false : false,
      publicationStatus: db?.publication_status || 'published',
      displayOrder: db?.display_order ?? 850,
      ...pricing
    });
  }

  // Optional: 124 State Landmark Destinations when admin requests complete POI inclusion
  if (includeStateLandmarks && Array.isArray(stateDestinations)) {
    for (const d of stateDestinations) {
      const id = d.id || d.slug;
      if (!id || byId.has(id) || ['in-tn', 'in-kl', 'in-mh', 'in-ap'].includes(id)) continue;
      const db = dbTrekById.get(id) || null;
      const pricing = mergePricingFields(id, db || { availability_status: d.pricing_status || 'coming_soon', is_open: false }, pricingByTrekId.get(id), null);
      register({
        id,
        slug: d.slug || id,
        name: d.name,
        sourceKind: 'state_itinerary',
        hasDbRow: Boolean(db),
        persistedTable: 'treks',
        publicRoute: `/${String(d.state_name || 'tamil-nadu').toLowerCase().replace(/\s+/g, '-')}/destinations/${d.slug}`,
        country: 'India',
        state: d.state_name || '',
        district: d.district || '',
        destination: d.name,
        region: `${d.district || ''} · ${d.state_name || ''}`,
        experienceCategory: 'state_tourism',
        categories: d.categories || ['state_tourism'],
        bookable: Boolean(d.booking_enabled),
        difficulty: d.trek_difficulty || '',
        duration: d.recommended_duration || '',
        bestSeason: d.best_season || '',
        tag: d.short_summary || '',
        shortDescription: d.short_summary || '',
        overview: d.overview || '',
        highlights: normalizeStringArray(d.highlights),
        itinerary: normalizeDaysArray(daysByTrekId[id] || db?.itinerary),
        pickupPoints: normalizeStringArray([d.nearest_railway_station, d.nearest_airport].filter(Boolean)),
        inclusions: normalizeStringArray(db?.inclusions),
        exclusions: normalizeStringArray(db?.exclusions),
        thingsToCarry: normalizeStringArray(db?.things_to_carry),
        safetyInfo: d.safety_advisory || '',
        permitsAndRestrictions: d.permit_requirements || '',
        image: db?.image || d.primary_image?.image_url || '/images/web/ridge-peak-1600.webp',
        gallery: db?.gallery || [],
        imageLicenceNotes: [],
        badge: d.state_code || 'State',
        featured: Boolean(d.featured),
        isActive: db ? db.is_active !== false : true,
        isOpen: db ? db.is_open !== false : false,
        publicationStatus: d.publication_status || 'published',
        displayOrder: 900 + (d.display_order || 99),
        ...pricing
      });
    }
  }

  return [...byId.values()].sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999) || String(a.name).localeCompare(String(b.name)));
}

const SLUG_ID_RE = /^[a-z0-9][a-z0-9-]{1,62}$/;

export function slugifyTripId(name) {
  const s = String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return s.length >= 2 ? s : `trip-${Date.now()}`;
}

/**
 * Validates and converts an editor form object into an authoritative `public.treks` upsert payload.
 */
export function buildTrekSavePayload(form, { existingIds = new Set(), isNew = false } = {}) {
  const name = String(form?.name || '').trim();
  const id = String(form?.id || slugifyTripId(name)).trim().toLowerCase();
  const slug = String(form?.slug || id).trim().toLowerCase();
  const errors = [];

  if (name.length < 2 || name.length > 120) errors.push('Trip name must be 2 to 120 characters.');
  if (!SLUG_ID_RE.test(id)) errors.push('Trip ID must use lowercase letters, numbers, and hyphens (2–63 chars).');
  if (isNew && existingIds.has(id)) errors.push(`Trip ID "${id}" already exists. Edit the existing record instead of duplicating it.`);

  const pub = ['draft', 'published', 'archived'].includes(form?.publicationStatus) ? form.publicationStatus : 'draft';
  const avail = normalizePricingStatus(form?.availabilityStatus, { isOpen: form?.isOpen !== false, hasPrice: Number(form?.price) > 0 });
  if (avail === 'available' && !(Number(form?.price) > 0)) {
    errors.push('Available trips must have a starting price greater than 0.');
  }

  const image = String(form?.image || '').trim();
  if (image && !(/^https:\/\/[^ "<>]+$/i.test(image) || /^\/images\/[A-Za-z0-9_.\-/]{1,240}$/.test(image))) {
    errors.push('Cover image must be a valid https:// URL or local /images/ path.');
  }

  const cleanedDays = (Array.isArray(form?.itinerary) ? form.itinerary : [])
    .map((d, i) => ({
      day: String(d.day || d.day_label || `Day ${i + 1}`).trim(),
      title: String(d.title || '').trim(),
      description: String(d.description || '').trim(),
      startLocation: String(d.start_location || d.startLocation || '').trim(),
      endLocation: String(d.end_location || d.endLocation || '').trim(),
      reportingTime: String(d.reporting_time || d.reportingTime || '').trim(),
      travelDistance: String(d.travel_distance || d.travelDistance || '').trim(),
      estimatedDuration: String(d.estimated_duration || d.estimatedDuration || '').trim(),
      elevationInfo: String(d.elevation_info || d.elevationInfo || '').trim(),
      meals: String(d.meals || '').trim(),
      accommodation: String(d.accommodation || '').trim(),
      transportation: String(d.transportation || '').trim(),
      optionalActivities: String(d.optional_activities || d.optionalActivities || '').trim(),
      safetyNotes: String(d.safety_notes || d.safetyNotes || '').trim(),
      importantNotes: String(d.important_notes || d.importantNotes || '').trim(),
      images: normalizeStringArray(d.images),
      items: (Array.isArray(d.items) ? d.items : []).map((it) => String(it || '').trim()).filter(Boolean)
    }))
    .filter((d) => d.title || d.description || d.items.length > 0);

  const gallery = (Array.isArray(form?.gallery) ? form.gallery : [])
    .map((u) => String(u || '').trim())
    .filter((u) => /^https:\/\/[^ "<>]+$/i.test(u) || /^\/images\/[A-Za-z0-9_.\-/]{1,240}$/.test(u));

  const corePayload = {
    id,
    slug,
    name,
    region: String(form?.region || [form?.district, form?.state || form?.country].filter(Boolean).join(' · ') || '').trim() || null,
    tag: String(form?.tag || '').trim() || null,
    image: image || null,
    difficulty: String(form?.difficulty || '').trim() || null,
    duration: String(form?.duration || '').trim() || null,
    altitude: String(form?.altitude || '').trim() || null,
    distance: String(form?.distance || '').trim() || null,
    best_season: String(form?.bestSeason || '').trim() || null,
    from_bangalore: String(form?.fromBangalore || '').trim() || null,
    price: avail === 'closed' ? (form?.preservePrice ?? null) : (form?.price !== '' && form?.price != null ? Math.round(Number(form.price)) : null),
    offer_price: avail === 'closed' ? null : (form?.offerPrice !== '' && form?.offerPrice != null ? Math.round(Number(form.offerPrice)) : null),
    highlights: normalizeStringArray(form?.highlights),
    itinerary: cleanedDays,
    gallery,
    is_active: pub !== 'archived',
    is_open: avail === 'available' && form?.bookable !== false,
    publication_status: pub,
    short_description: String(form?.shortDescription || form?.tag || '').trim() || null,
    full_description: String(form?.overview || '').trim() || null,
    location: String(form?.destination || form?.region || '').trim() || null,
    starting_point: String(form?.pickupPoints?.[0] || '').trim() || null,
    ending_point: String(form?.pickupPoints?.[1] || form?.pickupPoints?.[0] || '').trim() || null,
    inclusions: normalizeStringArray(form?.inclusions),
    exclusions: normalizeStringArray(form?.exclusions),
    important_info: normalizeStringArray(form?.importantInfo),
    cancellation_policy: String(form?.cancellationPolicy || '').trim() || null,
    safety_info: String(form?.safetyInfo || '').trim() || null,
    badge: String(form?.badge || '').trim() || null,
    featured: Boolean(form?.featured),
    display_order: Number.isFinite(Number(form?.displayOrder)) ? Number(form.displayOrder) : 500
  };

  const extendedPayload = {
    country: String(form?.country || 'India').trim() || 'India',
    state: String(form?.state || '').trim() || null,
    district: String(form?.district || '').trim() || null,
    destination_name: String(form?.destination || '').trim() || null,
    experience_category: String(form?.experienceCategory || 'trekking').trim() || 'trekking',
    source_kind: String(form?.sourceKind || 'custom').trim() || 'custom',
    bookable: form?.bookable !== false,
    availability_status: avail,
    price_unit: normalizePriceUnit(form?.priceUnit),
    currency: normalizeCurrency(form?.currency),
    group_price: form?.groupPrice !== '' && form?.groupPrice != null ? Math.round(Number(form.groupPrice)) : null,
    pricing_effective_date: form?.effectiveDate || null,
    pricing_notes: String(form?.pricingNotes || '').trim() || null,
    pickup_points: normalizeStringArray(form?.pickupPoints),
    things_to_carry: normalizeStringArray(form?.thingsToCarry),
    permits_and_restrictions: String(form?.permitsAndRestrictions || '').trim() || null,
    image_licence_notes: Array.isArray(form?.imageLicenceNotes) ? form.imageLicenceNotes : []
  };

  return { ok: errors.length === 0, errors, corePayload, extendedPayload, cleanedDays };
}
