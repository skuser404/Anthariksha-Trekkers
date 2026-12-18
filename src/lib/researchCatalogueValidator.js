/**
 * P2 Research Data Validation & Catalogue Normalization Engine.
 *
 * Transforms researched CSV/XLSX travel datasets into validated Anthariksha
 * Trekkers staging records while strictly enforcing:
 *   - Zero fabricated values (`NOT FOUND / NEEDS VERIFICATION` -> MISSING)
 *   - Reference prices NEVER become live commercial selling prices automatically
 *   - Core 25 static & 31 existing staging treks protected from silent overwrite
 *   - Duplicate slug, destination, itinerary day & FAQ question detection
 *   - Explicit status model: VERIFIED | NEEDS_VERIFICATION | MISSING | REJECTED | APPROVED_FOR_PUBLICATION
 */
import { buildSanitizedCsv, parseCsvText } from './spreadsheetImport.js';

export const VALIDATION_STATUS = {
  VERIFIED: 'VERIFIED',
  NEEDS_VERIFICATION: 'NEEDS_VERIFICATION',
  MISSING: 'MISSING',
  REJECTED: 'REJECTED',
  APPROVED_FOR_PUBLICATION: 'APPROVED_FOR_PUBLICATION'
};

const COUNTRY_ISO_MAP = {
  india: 'in',
  nepal: 'np',
  bhutan: 'bt',
  indonesia: 'id',
  vietnam: 'vn',
  'sri lanka': 'lk',
  thailand: 'th',
  tanzania: 'tz',
  peru: 'pe',
  morocco: 'ma',
  japan: 'jp'
};

const COMPETITOR_RE = /\bthrillophilia\b/i;

export function isNotFoundValue(val) {
  const s = String(val ?? '').trim();
  return !s || /^NOT FOUND(\s*\/\s*NEEDS VERIFICATION)?$/i.test(s) || /^N\/A$/i.test(s);
}

export function cleanResearchText(val, { stripCompetitor = true } = {}) {
  if (isNotFoundValue(val)) return null;
  let s = String(val).replace(/[<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (stripCompetitor && COMPETITOR_RE.test(s)) {
    s = s.replace(/\bthrillophilia(?:'s|s)?\b/gi, 'Anthariksha Trekkers').replace(/\s+/g, ' ').trim();
  }
  return s || null;
}

export function slugifyClean(val, fallbackPrefix = 'item') {
  const s = String(val || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 62);
  return s.length >= 2 ? s : `${fallbackPrefix}-${Math.random().toString(36).slice(2, 7)}`;
}

export function toCountryCode(countryName) {
  const c = String(countryName || '').trim().toLowerCase();
  if (!c) return null;
  if (COUNTRY_ISO_MAP[c]) return COUNTRY_ISO_MAP[c];
  return c.slice(0, 2).replace(/[^a-z]/g, '') || null;
}

export function normalizeDifficulty(raw) {
  const v = cleanResearchText(raw);
  if (!v) return null;
  const low = v.toLowerCase();
  if (low.includes('easy') && low.includes('mod')) return 'Easy-Moderate';
  if (low.includes('easy')) return 'Easy';
  if (low.includes('diff') || low.includes('challeng') || low.includes('stren')) return 'Difficult';
  if (low.includes('tough') || low.includes('extr') || low.includes('hard')) return 'Tough';
  if (low.includes('mod')) return 'Moderate';
  return null;
}

export function parsePositiveNumber(raw) {
  if (isNotFoundValue(raw)) return null;
  const cleaned = String(raw).replace(/[^\d.]/g, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseIntOrNull(raw) {
  if (isNotFoundValue(raw)) return null;
  const m = String(raw).match(/\d+/);
  if (!m) return null;
  const n = Number.parseInt(m[0], 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function classifyExpansionPhase({ country, state, trekName, slug }) {
  const c = String(country || '').toLowerCase().trim();
  const s = String(state || '').toLowerCase().trim();
  const n = `${trekName || ''} ${slug || ''}`.toLowerCase();

  if (c && c !== 'india') return 4;
  if (s === 'karnataka' || /kudremukh|kurinjal|gadaikallu|bandaje|valikunja|netravati|gokarna/.test(n)) return 1;
  if (['himachal pradesh', 'uttarakhand', 'jammu and kashmir', 'kashmir', 'ladakh'].includes(s)) return 2;
  if (['maharashtra', 'kerala', 'tamil nadu', 'goa'].includes(s)) return 3;
  if (['sikkim', 'west bengal', 'arunachal pradesh', 'meghalaya', 'nagaland', 'assam', 'manipur', 'mizoram', 'tripura'].includes(s)) return 4;
  return 3;
}

export function csvTextToObjects(csvText) {
  const rows = parseCsvText(csvText);
  if (!rows.length) return [];
  const headers = rows[0].map((h) => String(h || '').replace(/^\uFEFF/, '').trim());
  const out = [];
  for (let i = 1; i < rows.length; i += 1) {
    const r = rows[i];
    const obj = {};
    for (let c = 0; c < headers.length; c += 1) {
      obj[headers[c]] = r[c] ?? '';
    }
    obj.__rowNumber = i + 1;
    out.push(obj);
  }
  return out;
}

/**
 * Validates one researched trek package row (`ALL_TREK_PACKAGES.csv`).
 * Never overwrites protected static/core treks; never promotes reference price to selling price.
 */
export function validateTrekPackageRow(row, { protectedIds = new Set(), seenSlugs = new Set() } = {}) {
  const errors = [];
  const warnings = [];
  const missingFields = [];

  const packageId = cleanResearchText(row.package_id, { stripCompetitor: false }) || String(row.__rowNumber || '');
  const rawName = cleanResearchText(row.trek_name || row.package_name || row.name);
  if (!rawName || rawName.length < 2) {
    errors.push('Missing or invalid trek_name');
  }

  const baseSlug = slugifyClean(row.slug || rawName || packageId, 'trek');
  let targetSlug = baseSlug;
  let isCoreConflict = false;
  if (protectedIds.has(targetSlug)) {
    isCoreConflict = true;
    warnings.push(`Matches existing core trek ID "${targetSlug}" (core record preserved untouched).`);
  }

  if (seenSlugs.has(targetSlug)) {
    warnings.push(`Duplicate trek slug "${targetSlug}" detected in batch.`);
    targetSlug = `${baseSlug}-${slugifyClean(packageId, 'v')}`.slice(0, 62);
  }
  seenSlugs.add(targetSlug);

  const country = cleanResearchText(row.country) || null;
  const countryCode = toCountryCode(country);
  if (!country || !countryCode) missingFields.push('country');

  const state = cleanResearchText(row.state);
  if (!state) missingFields.push('state');

  const destination = cleanResearchText(row.destination);
  if (!destination) missingFields.push('destination');

  const days = parseIntOrNull(row.duration_days);
  const nights = parseIntOrNull(row.duration_nights);
  if (!days || days < 1) missingFields.push('duration_days');

  const distanceKm = parsePositiveNumber(row.trek_distance_km);
  if (!distanceKm) missingFields.push('trek_distance_km');

  const maxAltitude = cleanResearchText(row.max_altitude);
  if (!maxAltitude) missingFields.push('max_altitude');

  const difficulty = normalizeDifficulty(row.difficulty_level);
  if (!difficulty) missingFields.push('difficulty_level');

  const startingPriceRef = parsePositiveNumber(row.starting_price);
  const refPricePaise = startingPriceRef ? Math.round(startingPriceRef * 100) : null;
  if (!refPricePaise) missingFields.push('starting_price');

  const currency = cleanResearchText(row.currency) || 'INR';
  const sourceUrl = cleanResearchText(row.source_url, { stripCompetitor: false });
  if (!sourceUrl || !/^https?:\/\//i.test(sourceUrl)) {
    errors.push('Missing or invalid source_url');
  }

  const bestSeason = cleanResearchText(row.best_season);
  const startingPoint = cleanResearchText(row.starting_point);
  const endingPoint = cleanResearchText(row.ending_point);
  const reportingLocation = cleanResearchText(row.reporting_location);
  const accommodationDetails = cleanResearchText(row.accommodation_details);
  const transportationDetails = cleanResearchText(row.transportation_details);
  const safetyInstructions = cleanResearchText(row.safety_instructions);
  const permits = cleanResearchText(row.permits_and_permissions);
  const cancellationPolicy = cleanResearchText(row.cancellation_policy);
  const refundPolicy = cleanResearchText(row.refund_policy);
  const thingsToCarry = cleanResearchText(row.things_to_carry);
  const inclusionsText = cleanResearchText(row.inclusions);
  const exclusionsText = cleanResearchText(row.exclusions);

  if (!inclusionsText) missingFields.push('inclusions');
  if (!thingsToCarry) missingFields.push('things_to_carry');
  if (!cancellationPolicy) missingFields.push('cancellation_policy');

  const status = errors.length > 0
    ? VALIDATION_STATUS.REJECTED
    : missingFields.length >= 6
      ? VALIDATION_STATUS.MISSING
      : VALIDATION_STATUS.NEEDS_VERIFICATION;

  const durationText = days
    ? `${days} Day${days > 1 ? 's' : ''}${nights != null ? ` / ${nights} Night${nights !== 1 ? 's' : ''}` : ''}`
    : null;

  const phase = classifyExpansionPhase({ country, state, trekName: rawName, slug: targetSlug });

  return {
    rowIndex: row.__rowNumber || 0,
    entityType: 'trek',
    targetKey: targetSlug,
    packageId,
    isCoreConflict,
    isDuplicateSlug: warnings.some((w) => w.includes('Duplicate trek slug')),
    validationStatus: status,
    errors,
    warnings,
    missingFields,
    normalized: {
      id: targetSlug,
      slug: targetSlug,
      name: (rawName || targetSlug).slice(0, 120),
      research_package_id: packageId,
      country: country || 'India',
      country_code: countryCode || 'in',
      state: state && !/^all states/i.test(state) ? state : null,
      destination_name: destination,
      region: [destination, state && !/^all states/i.test(state) ? state : country].filter(Boolean).join(' · ') || null,
      experience_category: (country && country.toLowerCase() !== 'india') ? 'international' : 'trekking',
      source_kind: 'research_import',
      duration: durationText,
      distance: distanceKm ? `${distanceKm} km` : null,
      altitude: maxAltitude,
      difficulty,
      best_season: bestSeason,
      starting_point: startingPoint,
      ending_point: endingPoint,
      reporting_location: reportingLocation,
      suitable_age_group: cleanResearchText(row.suitable_age_group),
      fitness_requirements: cleanResearchText(row.fitness_requirements),
      min_group_size: parseIntOrNull(row.group_size),
      safety_info: safetyInstructions,
      permits_and_restrictions: permits,
      cancellation_policy: cancellationPolicy,
      refund_policy: refundPolicy,
      inclusions: inclusionsText ? inclusionsText.split(/\s*[|;\n]\s*/).filter(Boolean).slice(0, 30) : [],
      exclusions: exclusionsText ? exclusionsText.split(/\s*[|;\n]\s*/).filter(Boolean).slice(0, 30) : [],
      things_to_carry: thingsToCarry ? thingsToCarry.split(/\s*[|;\n]\s*/).filter(Boolean).slice(0, 40) : [],
      short_description: `Original Anthariksha Trekkers itinerary blueprint for ${rawName}${state ? ` in ${state}` : ''}. Operational verification pending before booking opens.`,
      // Strict commercialization guard: reference price stays in trek_pricing.reference_price_paise ONLY
      price: null,
      offer_price: null,
      currency,
      reference_price_paise: refPricePaise,
      availability_status: 'coming_soon',
      publication_status: 'draft',
      is_active: true,
      is_open: false,
      bookable: false,
      verification_status: status === VALIDATION_STATUS.REJECTED ? 'rejected' : 'needs_verification',
      expansion_phase: phase,
      missing_fields: missingFields,
      source_url: sourceUrl,
      source_verified_at: cleanResearchText(row.research_date, { stripCompetitor: false }) || null,
      accommodation_summary: accommodationDetails,
      transport_summary: transportationDetails
    }
  };
}

/**
 * Validates and groups day-wise itinerary rows (`COMPLETE_DAYWISE_ITINERARIES.csv`).
 * Checks sequential day numbers (`1..N`), duplicate days, and missing activity prose.
 */
export function validateItineraryRows(rows, validPackageIds = new Set()) {
  const byPkg = new Map();
  const validatedDays = [];
  const pkgIssues = [];

  for (let idx = 0; idx < rows.length; idx += 1) {
    const r = rows[idx];
    const pkgId = cleanResearchText(r.package_id, { stripCompetitor: false });
    const dayNum = parseIntOrNull(r.day_number);
    const title = cleanResearchText(r.day_title) || (dayNum ? `Day ${dayNum}` : null);
    const errors = [];
    const warnings = [];

    if (!pkgId) errors.push('Missing package_id');
    if (pkgId && validPackageIds.size > 0 && !validPackageIds.has(pkgId)) {
      warnings.push(`Package reference "${pkgId}" not present in current trek package upload.`);
    }
    if (!dayNum || dayNum < 1 || dayNum > 45) errors.push('Invalid day_number (must be 1–45)');

    const routeDetails = cleanResearchText(r.route_details);
    const activities = cleanResearchText(r.activities);
    const sightseeing = cleanResearchText(r.sightseeing);
    if (!routeDetails && !activities && !sightseeing) {
      warnings.push('Day summary and activities missing (marked NEEDS_VERIFICATION)');
    }

    const dayKey = `${pkgId}::${dayNum}`;
    if (!byPkg.has(pkgId)) byPkg.set(pkgId, new Map());
    const pkgMap = byPkg.get(pkgId);
    if (pkgMap.has(dayKey)) {
      errors.push(`Duplicate day_number ${dayNum} for package ${pkgId}`);
    } else if (dayNum) {
      pkgMap.set(dayKey, true);
    }

    const items = [activities, sightseeing]
      .filter(Boolean)
      .flatMap((txt) => txt.split(/\s*[|;\n]\s*/))
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);

    const restRaw = String(r.rest_or_acclimatisation_day || '').toLowerCase();
    const dayType = restRaw.includes('acclim')
      ? 'acclimatisation'
      : restRaw.includes('rest')
        ? 'rest'
        : restRaw.includes('camp')
          ? 'camp'
          : 'trek';

    const status = errors.length > 0
      ? VALIDATION_STATUS.REJECTED
      : warnings.length > 0
        ? VALIDATION_STATUS.NEEDS_VERIFICATION
        : VALIDATION_STATUS.VERIFIED;

    validatedDays.push({
      rowIndex: r.__rowNumber || idx + 2,
      entityType: 'itinerary_day',
      targetKey: `${pkgId || 'unknown'}:day-${dayNum || 0}`,
      packageId: pkgId,
      packageName: cleanResearchText(r.package_name),
      dayNumber: dayNum,
      validationStatus: status,
      errors,
      warnings,
      normalized: {
        day_number: dayNum || 1,
        day_label: `Day ${dayNum || 1}`,
        title: (title || `Day ${dayNum || 1}`).slice(0, 160),
        description: routeDetails,
        activities: items,
        start_location: cleanResearchText(r.starting_location),
        end_location: cleanResearchText(r.ending_location),
        reporting_time: cleanResearchText(r.reporting_time),
        travel_distance: cleanResearchText(r.travel_distance),
        estimated_duration: cleanResearchText(r.travel_duration),
        trekking_hours: cleanResearchText(r.trekking_hours_or_drive),
        elevation_info: cleanResearchText(r.altitude_gain_and_loss),
        meals: cleanResearchText(r.meals),
        accommodation: cleanResearchText(r.accommodation),
        overnight_location: cleanResearchText(r.overnight_location),
        transportation: cleanResearchText(r.local_transportation),
        safety_notes: cleanResearchText(r.emergency_arrangements),
        important_notes: [
          cleanResearchText(r.important_instructions),
          cleanResearchText(r.weather_considerations)
        ].filter(Boolean).join(' | ') || null,
        day_type: dayType,
        source_url: cleanResearchText(r.source_url, { stripCompetitor: false }),
        verification_status: status === VALIDATION_STATUS.VERIFIED ? 'verified' : 'needs_verification'
      }
    });
  }

  for (const [pkgId, dayMap] of byPkg.entries()) {
    const nums = [...dayMap.keys()].map((k) => Number(k.split('::')[1])).sort((a, b) => a - b);
    for (let i = 0; i < nums.length; i += 1) {
      if (nums[i] !== i + 1) {
        pkgIssues.push({ packageId: pkgId, issue: `Missing or non-sequential day_number near Day ${i + 1} (found ${nums.join(',')})` });
        break;
      }
    }
  }

  return { days: validatedDays, sequenceIssues: pkgIssues };
}

/**
 * Validates researched pricing records (`PACKAGE_PRICING.csv`).
 * Keeps reference prices strictly in `reference_price_paise` with NULL selling price until owner confirms.
 */
export function validatePricingRows(rows, validPackageIds = new Set()) {
  return rows.map((r, idx) => {
    const errors = [];
    const warnings = [];
    const pkgId = cleanResearchText(r.package_id, { stripCompetitor: false });
    if (!pkgId) errors.push('Missing package_id');
    if (pkgId && validPackageIds.size > 0 && !validPackageIds.has(pkgId)) {
      warnings.push(`Package reference "${pkgId}" not found in trek package dataset.`);
    }

    const refInr = parsePositiveNumber(r.selling_price);
    const refPaise = refInr ? Math.round(refInr * 100) : null;
    if (!refPaise) warnings.push('Missing reference selling_price');

    const currency = cleanResearchText(r.currency) || 'INR';
    const rawUnit = String(r.price_unit || '').toLowerCase();
    const priceUnit = rawUnit.includes('group') ? 'per_group' : 'per_person';
    const variantId = cleanResearchText(r.variant_id, { stripCompetitor: false }) || `v-${idx + 1}`;
    const variantName = cleanResearchText(r.variant_name) || 'Standard';

    warnings.push('Reference market price only — commercial selling price requires admin verification.');

    const status = errors.length > 0 ? VALIDATION_STATUS.REJECTED : VALIDATION_STATUS.NEEDS_VERIFICATION;

    return {
      rowIndex: r.__rowNumber || idx + 2,
      entityType: 'pricing',
      targetKey: `${pkgId || 'unknown'}:${slugifyClean(variantName, 'std')}-${variantId}`,
      packageId: pkgId,
      validationStatus: status,
      errors,
      warnings,
      normalized: {
        tier_key: slugifyClean(`${variantName}-${variantId}`, 'tier').slice(0, 50),
        tier_label: variantName.slice(0, 100),
        variant_code: variantId,
        inventory_type: cleanResearchText(r.inventory_code) || 'ADT',
        currency,
        price_unit: priceUnit,
        reference_price_paise: refPaise,
        operator_cost_paise: null,
        original_price_paise: null,
        selling_price_paise: null,
        min_group_size: parseIntOrNull(r.min_pax),
        availability_status: 'coming_soon',
        notes: cleanResearchText(r.seasonal_or_variant_notes) || cleanResearchText(r.payment_terms),
        source_url: cleanResearchText(r.source_url, { stripCompetitor: false }),
        verification_status: 'needs_verification'
      }
    };
  });
}

/**
 * Validates and deduplicates FAQ records (`FAQ_DATABASE.csv`).
 */
export function validateFaqRows(rows, seenFaqKeys = new Set()) {
  return rows.map((r, idx) => {
    const errors = [];
    const warnings = [];
    const q = cleanResearchText(r.question);
    const a = cleanResearchText(r.answer);
    const state = cleanResearchText(r.state);
    const country = cleanResearchText(r.country) || 'India';
    const entityName = cleanResearchText(r.entity_name);
    const entityType = cleanResearchText(r.entity_type) || 'general';
    const category = cleanResearchText(r.relevant_category) || entityType || 'general';

    if (!q || q.length < 6) errors.push('Invalid or empty question');
    if (!a || a.length < 6) errors.push('Invalid or empty answer');

    if (COMPETITOR_RE.test(String(r.question || '')) || COMPETITOR_RE.test(String(r.answer || ''))) {
      warnings.push('Competitor brand name sanitized to Anthariksha Trekkers; review copy before publishing.');
    }

    const dedupKey = `${(q || '').toLowerCase()}::${slugifyClean(entityName || 'general', 'gen')}`;
    let isDuplicate = false;
    if (seenFaqKeys.has(dedupKey)) {
      isDuplicate = true;
      errors.push('Duplicate FAQ question for this entity scope');
    } else if (q) {
      seenFaqKeys.add(dedupKey);
    }

    const status = errors.length > 0
      ? VALIDATION_STATUS.REJECTED
      : warnings.length > 0
        ? VALIDATION_STATUS.NEEDS_VERIFICATION
        : VALIDATION_STATUS.NEEDS_VERIFICATION;

    return {
      rowIndex: r.__rowNumber || idx + 2,
      entityType: 'faq',
      targetKey: slugifyClean(r.faq_id || `${entityName}-${idx + 1}`, 'faq'),
      isDuplicate,
      validationStatus: status,
      errors,
      warnings,
      normalized: {
        slug: slugifyClean(r.faq_id || `faq-${idx + 1}`, 'faq'),
        category: category.slice(0, 80),
        trek_id: null,
        entity_name: entityName,
        state_name: state && !/^all states/i.test(state) ? state : null,
        country_name: country,
        question: q || '',
        answer: a || '',
        publication_status: 'draft',
        verification_status: 'needs_verification',
        source_url: cleanResearchText(r.source_url, { stripCompetitor: false })
      }
    };
  });
}

/**
 * Validates hierarchical destinations (`DESTINATION_DATABASE.csv` / `ALL_TREKKING_DESTINATIONS.csv`).
 */
export function validateDestinationRows(rows, seenDestKeys = new Set()) {
  return rows.map((r, idx) => {
    const errors = [];
    const warnings = [];
    const name = cleanResearchText(r.destination_name || r.trek_destination || r.name);
    if (!name) errors.push('Missing destination_name');
    const country = cleanResearchText(r.country) || 'India';
    const countryCode = toCountryCode(country) || 'in';
    const state = cleanResearchText(r.state);
    const region = cleanResearchText(r.geographic_region || r.region_bucket);
    const slug = slugifyClean(`${countryCode}-${state && !/^all states/i.test(state) ? `${state}-` : ''}${name}`, 'dest');

    let isDuplicate = false;
    if (seenDestKeys.has(slug)) {
      isDuplicate = true;
      warnings.push(`Duplicate destination slug "${slug}" detected`);
    } else {
      seenDestKeys.add(slug);
    }

    const status = errors.length > 0
      ? VALIDATION_STATUS.REJECTED
      : isDuplicate
        ? VALIDATION_STATUS.NEEDS_VERIFICATION
        : VALIDATION_STATUS.NEEDS_VERIFICATION;

    return {
      rowIndex: r.__rowNumber || idx + 2,
      entityType: 'destination',
      targetKey: slug,
      isDuplicate,
      validationStatus: status,
      errors,
      warnings,
      normalized: {
        id: slug,
        slug,
        name: name || slug,
        country_code: countryCode,
        state_name: state && !/^all states/i.test(state) ? state : null,
        geographic_region: region,
        region: region || state || country,
        scope: countryCode === 'in' ? 'domestic' : 'international',
        place_type: 'destination',
        best_season: cleanResearchText(r.best_time_to_visit || r.best_season_observed),
        weather_considerations: cleanResearchText(r.weather_considerations),
        recommended_duration: cleanResearchText(r.ideal_duration),
        road_connectivity: cleanResearchText(r.how_to_reach),
        safety_advisory: cleanResearchText(r.safety_considerations),
    popular_attractions: cleanResearchText(r.popular_attractions)?.split(/\s*[|;]\s*/).filter(Boolean).slice(0, 20) || [],
    popular_treks: (cleanResearchText(r.popular_treks || r.sample_trek_names)?.split(/\s*[|;]\s*/) || [])
      .map((s) => s.trim())
      .filter((s) => s && !/^Book\b/i.test(s) && !/^Get Upto\b/i.test(s) && !/@\s*₹/i.test(s))
      .slice(0, 20),
    nearby_destinations: (cleanResearchText(r.nearby_destinations)?.split(/\s*[|;]\s*/) || [])
      .map((s) => s.trim())
      .filter((s) => s && !/Tour Packages$/i.test(s))
      .slice(0, 20),
        source_url: cleanResearchText(r.source_url, { stripCompetitor: false }),
        verification_status: 'needs_verification',
        pricing_status: 'coming_soon',
        booking_enabled: false,
        publication_status: 'draft'
      }
    };
  });
}

/**
 * Generates a formula-injection-safe validation report CSV (`sanitizeCsvCell` protected).
 */
export function buildValidationErrorReportCsv(validatedRows) {
  const headers = ['Row', 'Entity Type', 'Target Key', 'Status', 'Errors', 'Warnings', 'Missing Fields'];
  const rows = (validatedRows || []).map((r) => [
    r.rowIndex,
    r.entityType,
    r.targetKey,
    r.validationStatus,
    (r.errors || []).join('; '),
    (r.warnings || []).join('; '),
    (r.missingFields || []).join(', ')
  ]);
  return buildSanitizedCsv(headers, rows);
}
