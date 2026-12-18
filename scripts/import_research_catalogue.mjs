/**
 * P2 Research Data Validation & Compact Multi-Row Staging SQL Seed Generator.
 *
 * Reads all researched datasets from `E:\dats minig`, validates every row via
 * `src/lib/researchCatalogueValidator.js`, reconciles against existing static +
 * Staging core treks (never overwriting them), and writes chunked, idempotent
 * <= 42 KB Staging-only SQL files under `ANTHARIKSHA_STAGING_SQL/p2_research_seed/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { TREKS } from '../src/data/trekCatalog.js';
import {
  VALIDATION_STATUS,
  buildValidationErrorReportCsv,
  cleanResearchText,
  csvTextToObjects,
  parsePositiveNumber,
  slugifyClean,
  validateDestinationRows,
  validateFaqRows,
  validateItineraryRows,
  validatePricingRows,
  validateTrekPackageRow
} from '../src/lib/researchCatalogueValidator.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const RESEARCH_DIR = process.env.ANTHARIKSHA_RESEARCH_DIR || 'E:/dats minig';
const OUT_SQL_DIR = path.join(ROOT, 'ANTHARIKSHA_STAGING_SQL', 'p2_research_seed');
const OUT_SUMMARY_PATH = path.join(ROOT, 'docs', 'enterprise', 'p2_validation_summary.json');

const PROTECTED_CORE_IDS = new Set([
  ...TREKS.map((t) => t.id),
  'dudhsagar',
  'meghalaya',
  'himalayan-basecamp',
  'gadaikallu',
  'bandaje-ballalarayana-durga',
  'gokarna-beachside-new-year-2027'
]);

const sqlStr = (v) => (v == null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const sqlNum = (v) => (v == null || !Number.isFinite(Number(v)) ? 'NULL' : String(Math.round(Number(v))));
const sqlJsonb = (v) => `${sqlStr(JSON.stringify(v ?? []))}::jsonb`;
const sqlTextArray = (arr) =>
  !arr || !arr.length ? `'{}'::text[]` : `ARRAY[${arr.map((x) => sqlStr(x)).join(', ')}]::text[]`;

function readCsvFile(name) {
  const full = path.join(RESEARCH_DIR, name);
  if (!fs.existsSync(full)) return [];
  return csvTextToObjects(fs.readFileSync(full, 'utf8'));
}

function buildChecksum(rows) {
  const h = crypto.createHash('sha256');
  for (const r of rows) h.update(JSON.stringify(r));
  return `research_bundle:${h.digest('hex').slice(0, 16)}`;
}

function writeSizedSqlBatches(prefix, tableHeader, conflictClause, tupleStrings, maxBytes = 38000) {
  const files = [];
  let part = 1;
  let currentTuples = [];
  let currentLen = tableHeader.length + conflictClause.length + 40;

  const flush = () => {
    if (!currentTuples.length) return;
    const fname = `${prefix}_${String(part).padStart(2, '0')}.sql`;
    const body = `begin;\n${tableHeader}\n${currentTuples.join(',\n')}\n${conflictClause};\ncommit;\n`;
    fs.writeFileSync(path.join(OUT_SQL_DIR, fname), body);
    files.push(fname);
    part += 1;
    currentTuples = [];
    currentLen = tableHeader.length + conflictClause.length + 40;
  };

  for (const tup of tupleStrings) {
    if (currentTuples.length > 0 && currentLen + tup.length + 4 > maxBytes) {
      flush();
    }
    currentTuples.push(tup);
    currentLen += tup.length + 2;
  }
  flush();
  return files;
}

export function runValidationPipeline({ writeSql = true } = {}) {
  const pkgRowsRaw = readCsvFile('ALL_TREK_PACKAGES.csv');
  const itinRowsRaw = readCsvFile('COMPLETE_DAYWISE_ITINERARIES.csv');
  const destRowsRaw = readCsvFile('DESTINATION_DATABASE.csv');
  const trekDestRaw = readCsvFile('ALL_TREKKING_DESTINATIONS.csv');
  const pricingRowsRaw = readCsvFile('PACKAGE_PRICING.csv');
  const faqRowsRaw = readCsvFile('FAQ_DATABASE.csv');
  const actRowsRaw = readCsvFile('ADVENTURE_ACTIVITIES.csv');
  const catRowsRaw = readCsvFile('TOUR_CATEGORIES.csv');
  const accRowsRaw = readCsvFile('ACCOMMODATION_DATA.csv');
  const trpRowsRaw = readCsvFile('TRANSPORTATION_DATA.csv');
  const incRowsRaw = readCsvFile('INCLUSIONS_EXCLUSIONS.csv');

  const seenTrekSlugs = new Set();
  const validatedTreks = pkgRowsRaw.map((r) =>
    validateTrekPackageRow(r, { protectedIds: PROTECTED_CORE_IDS, seenSlugs: seenTrekSlugs })
  );
  const pkgIdToTrekId = new Map();
  const pkgNameToTrekId = new Map();
  for (const vt of validatedTreks) {
    if (vt.validationStatus !== VALIDATION_STATUS.REJECTED) {
      pkgIdToTrekId.set(vt.packageId, vt.normalized.id);
      pkgNameToTrekId.set(vt.normalized.name.toLowerCase(), vt.normalized.id);
    }
  }
  const newNonCoreTreks = validatedTreks.filter(
    (t) => t.validationStatus !== VALIDATION_STATUS.REJECTED && !t.isCoreConflict && !PROTECTED_CORE_IDS.has(t.normalized.id)
  );
  const newNonCorePkgIds = new Set(newNonCoreTreks.map((t) => t.packageId));

  const validPkgIds = new Set(pkgIdToTrekId.keys());
  const itinValidation = validateItineraryRows(itinRowsRaw, validPkgIds);
  const itinDaysForNewTreks = itinValidation.days.filter((d) => newNonCorePkgIds.has(d.packageId));
  const itinDaysNonTrekTours = itinValidation.days.filter((d) => !newNonCorePkgIds.has(d.packageId));

  const validatedPricing = validatePricingRows(pricingRowsRaw, validPkgIds);
  const pricingForNewTreks = validatedPricing.filter((p) => newNonCorePkgIds.has(p.packageId));

  const seenDestSlugs = new Set();
  const validatedDestinations = validateDestinationRows(destRowsRaw, seenDestSlugs);

  const seenFaqKeys = new Set();
  const validatedFaqs = validateFaqRows(faqRowsRaw, seenFaqKeys);
  const destNameToId = new Map(validatedDestinations.map((d) => [d.normalized.name.toLowerCase(), d.normalized.id]));
  for (const fq of validatedFaqs) {
    const eName = (fq.normalized.entity_name || '').toLowerCase();
    if (pkgNameToTrekId.has(eName)) fq.normalized.trek_id = pkgNameToTrekId.get(eName);
    if (destNameToId.has(eName)) fq.normalized.destination_id = destNameToId.get(eName);
  }

  const validatedActivities = [];
  const seenActSlugs = new Set();
  for (const a of actRowsRaw) {
    const name = cleanResearchText(a.activity_name);
    if (!name) continue;
    const slug = slugifyClean(a.activity_slug || name, 'act');
    if (seenActSlugs.has(slug)) continue;
    seenActSlugs.add(slug);
    validatedActivities.push({
      id: slug,
      slug,
      name: name.slice(0, 120),
      parent_category: cleanResearchText(a.parent_category) || 'adventure',
      safety_or_permit_notes: cleanResearchText(a.safety_or_permit_notes),
      source_url: cleanResearchText(a.source_url, { stripCompetitor: false })
    });
  }

  const summary = {
    generated_at: new Date().toISOString(),
    research_dir: RESEARCH_DIR,
    protected_core_treks: PROTECTED_CORE_IDS.size,
    datasets: {
      trek_packages_raw: pkgRowsRaw.length,
      trek_packages_new_validated: newNonCoreTreks.length,
      trek_packages_core_conflicts_preserved: validatedTreks.filter((t) => t.isCoreConflict).length,
      trek_packages_rejected: validatedTreks.filter((t) => t.validationStatus === VALIDATION_STATUS.REJECTED).length,
      trek_packages_missing_flag: validatedTreks.filter((t) => t.validationStatus === VALIDATION_STATUS.MISSING).length,
      trek_packages_by_phase: {
        phase_1_karnataka: newNonCoreTreks.filter((t) => t.normalized.expansion_phase === 1).length,
        phase_2_himalayas: newNonCoreTreks.filter((t) => t.normalized.expansion_phase === 2).length,
        phase_3_wg_south: newNonCoreTreks.filter((t) => t.normalized.expansion_phase === 3).length,
        phase_4_ne_intl: newNonCoreTreks.filter((t) => t.normalized.expansion_phase === 4).length
      },
      itinerary_rows_total: itinRowsRaw.length,
      itinerary_rows_linked_to_new_treks: itinDaysForNewTreks.length,
      itinerary_rows_non_trek_tours: itinDaysNonTrekTours.length,
      itinerary_sequence_issues: itinValidation.sequenceIssues.length,
      pricing_rows_total: pricingRowsRaw.length,
      pricing_rows_linked_to_new_treks: pricingForNewTreks.length,
      destinations_total: validatedDestinations.length,
      trekking_destinations_csv_count: trekDestRaw.length,
      faqs_total: faqRowsRaw.length,
      faqs_unique_valid: validatedFaqs.filter((f) => f.validationStatus !== VALIDATION_STATUS.REJECTED).length,
      faqs_duplicates_rejected: validatedFaqs.filter((f) => f.isDuplicate).length,
      activities_unique: validatedActivities.length,
      tour_categories_total: catRowsRaw.length,
      accommodations_rows_total: accRowsRaw.length,
      transportation_rows_total: trpRowsRaw.length,
      inclusions_exclusions_rows_total: incRowsRaw.length
    },
    generated_sql_files: [],
    sample_sequence_issues: itinValidation.sequenceIssues.slice(0, 15)
  };

  if (writeSql) {
    if (fs.existsSync(OUT_SQL_DIR)) {
      for (const old of fs.readdirSync(OUT_SQL_DIR)) fs.unlinkSync(path.join(OUT_SQL_DIR, old));
    }
    fs.mkdirSync(OUT_SQL_DIR, { recursive: true });
    fs.mkdirSync(path.dirname(OUT_SUMMARY_PATH), { recursive: true });

    const regionMap = new Map();
    for (const d of validatedDestinations) {
      const regName = d.normalized.geographic_region || d.normalized.state_name || d.normalized.country_code.toUpperCase();
      const regSlug = slugifyClean(`${d.normalized.country_code}-${regName}`, 'reg');
      if (!regionMap.has(regSlug)) {
        regionMap.set(regSlug, {
          id: regSlug,
          slug: regSlug,
          country_code: d.normalized.country_code,
          country_name: d.normalized.country_code === 'in' ? 'India' : d.normalized.country_code.toUpperCase(),
          state_name: d.normalized.state_name,
          name: regName.slice(0, 120)
        });
      }
      d.normalized.region_id = regSlug;
    }

    const genFiles = [];

    // 1. Regions + Activities + Destinations
    const regTuples = [...regionMap.values()].map(
      (reg) => `(${sqlStr(reg.id)}, ${sqlStr(reg.country_code)}, ${sqlStr(reg.country_name)}, ${sqlStr(reg.state_name)}, ${sqlStr(reg.slug)}, ${sqlStr(reg.name)})`
    );
    const actTuples = validatedActivities.map(
      (act) => `(${sqlStr(act.id)}, ${sqlStr(act.slug)}, ${sqlStr(act.name)}, ${sqlStr(act.parent_category)}, ${sqlStr(act.safety_or_permit_notes)}, ${sqlStr(act.source_url)}, 'needs_verification', 'draft')`
    );
    const setupSql = [
      'begin;',
      'insert into public.catalogue_regions (id, country_code, country_name, state_name, slug, name) values\n' + regTuples.join(',\n') + '\non conflict (id) do nothing;',
      'insert into public.adventure_activities (id, slug, name, parent_category, safety_or_permit_notes, source_url, verification_status, publication_status) values\n' + actTuples.join(',\n') + '\non conflict (id) do nothing;',
      'commit;'
    ].join('\n\n');
    fs.writeFileSync(path.join(OUT_SQL_DIR, '01_regions_activities.sql'), setupSql);
    genFiles.push('01_regions_activities.sql');

    const destTuples = validatedDestinations
      .filter((x) => x.validationStatus !== VALIDATION_STATUS.REJECTED && !x.isDuplicate && !/tour-packages$/i.test(x.normalized.id))
      .map((d) => {
        const n = d.normalized;
        return `(${sqlStr(n.id)}, ${sqlStr(n.slug)}, ${sqlStr(n.name)}, ${sqlStr(n.region)}, ${sqlStr(n.region_id)}, ${sqlStr(n.country_code)}, ${sqlStr(n.state_name)}, ${sqlStr(n.geographic_region)}, ${sqlStr(n.scope)}, ${sqlStr(n.place_type)}, ${sqlStr(n.best_season)}, ${sqlStr(n.weather_considerations)}, ${sqlStr(n.recommended_duration)}, ${sqlStr(n.road_connectivity)}, ${sqlStr(n.safety_advisory)}, ${sqlTextArray(n.popular_attractions)}, ${sqlTextArray(n.popular_treks)}, ${sqlTextArray(n.nearby_destinations)}, ${sqlStr(n.source_url)}, 'needs_verification', 'coming_soon', false, 'draft')`;
      });
    genFiles.push(
      ...writeSizedSqlBatches(
        '02_destinations',
        'insert into public.destinations (id, slug, name, region, region_id, country_code, state_name, geographic_region, scope, place_type, best_season, weather_considerations, recommended_duration, road_connectivity, safety_advisory, popular_attractions, popular_treks, nearby_destinations, source_url, verification_status, pricing_status, booking_enabled, publication_status) values',
        'on conflict (id) do nothing',
        destTuples
      )
    );

    // 2. Researched Treks (all draft / coming_soon / unbookable / null selling price)
    const trekTuples = newNonCoreTreks.map((vt) => {
      const n = vt.normalized;
      return `(${sqlStr(n.id)}, ${sqlStr(n.slug)}, ${sqlStr(n.name)}, ${sqlStr(n.region)}, ${sqlStr(n.country)}, ${sqlStr(n.state)}, ${sqlStr(n.destination_name)}, ${sqlStr(n.experience_category)}, 'research_import', ${sqlStr(n.difficulty)}, ${sqlStr(n.duration)}, ${sqlStr(n.distance)}, ${sqlStr(n.altitude)}, ${sqlStr(n.best_season)}, ${sqlStr(n.starting_point)}, ${sqlStr(n.ending_point)}, ${sqlStr(n.reporting_location)}, ${sqlStr(n.suitable_age_group)}, ${sqlStr(n.fitness_requirements)}, ${sqlNum(n.min_group_size)}, ${sqlStr(n.safety_info)}, ${sqlStr(n.permits_and_restrictions)}, ${sqlStr(n.cancellation_policy)}, ${sqlStr(n.refund_policy)}, ${sqlJsonb(n.inclusions)}, ${sqlJsonb(n.exclusions)}, ${sqlJsonb(n.things_to_carry)}, NULL, NULL, ${sqlStr(n.currency)}, 'coming_soon', 'draft', true, false, false, ${sqlStr(n.verification_status)}, ${sqlStr(n.research_package_id)}, ${sqlStr(n.source_url)}, ${sqlJsonb(n.missing_fields)}, ${sqlNum(n.expansion_phase)})`;
    });
    genFiles.push(
      ...writeSizedSqlBatches(
        '03_treks',
        'insert into public.treks (id, slug, name, region, country, state, destination_name, experience_category, source_kind, difficulty, duration, distance, altitude, best_season, starting_point, ending_point, reporting_location, suitable_age_group, fitness_requirements, min_group_size, safety_info, permits_and_restrictions, cancellation_policy, refund_policy, inclusions, exclusions, things_to_carry, price, offer_price, currency, availability_status, publication_status, is_active, is_open, bookable, verification_status, research_package_id, source_url, missing_fields, expansion_phase) values',
        'on conflict (id) do nothing',
        trekTuples
      )
    );

    // 3. Pricing Variants (reference_price_paise strictly separate from selling_price_paise)
    const pricingMap = new Map();
    for (const vt of newNonCoreTreks) {
      if (vt.normalized.reference_price_paise) {
        const k = `${vt.normalized.id}::research-ref`;
        pricingMap.set(
          k,
          `(${sqlStr(vt.normalized.id)}, 'research-ref', 'Researched Reference Tier', NULL, 'ADT', ${sqlStr(vt.normalized.currency)}, 'per_person', ${sqlNum(vt.normalized.reference_price_paise)}, NULL, NULL, NULL, NULL, 'coming_soon', 'needs_verification', ${sqlStr(vt.normalized.source_url)}, 'Reference market rate only — verify operator cost before publishing selling price.', true)`
        );
      }
    }
    for (const p of pricingForNewTreks) {
      const trekId = pkgIdToTrekId.get(p.packageId);
      if (!trekId) continue;
      const n = p.normalized;
      const k = `${trekId}::${n.tier_key}`;
      if (!pricingMap.has(k)) {
        pricingMap.set(
          k,
          `(${sqlStr(trekId)}, ${sqlStr(n.tier_key)}, ${sqlStr(n.tier_label)}, ${sqlStr(n.variant_code)}, ${sqlStr(n.inventory_type)}, ${sqlStr(n.currency)}, ${sqlStr(n.price_unit)}, ${sqlNum(n.reference_price_paise)}, NULL, NULL, NULL, ${sqlNum(n.min_group_size)}, 'coming_soon', 'needs_verification', ${sqlStr(n.source_url)}, ${sqlStr(n.notes)}, true)`
        );
      }
    }
    genFiles.push(
      ...writeSizedSqlBatches(
        '04_pricing',
        'insert into public.trek_pricing (trek_id, tier_key, tier_label, variant_code, inventory_type, currency, price_unit, reference_price_paise, operator_cost_paise, original_price_paise, selling_price_paise, min_group_size, availability_status, verification_status, source_url, notes, is_active) values',
        'on conflict (trek_id, tier_key) do nothing',
        [...pricingMap.values()]
      )
    );

    // 4. Day-Wise Itineraries
    const seenItinKey = new Set();
    const itinTuples = [];
    for (const d of itinDaysForNewTreks) {
      if (d.validationStatus === VALIDATION_STATUS.REJECTED) continue;
      const trekId = pkgIdToTrekId.get(d.packageId);
      if (!trekId) continue;
      const n = d.normalized;
      const k = `${trekId}::${n.day_number}`;
      if (seenItinKey.has(k)) continue;
      seenItinKey.add(k);
      itinTuples.push(
        `(${sqlStr(trekId)}, ${sqlNum(n.day_number)}, ${sqlStr(n.day_label)}, ${sqlStr(n.title)}, ${sqlStr(n.description)}, ${sqlJsonb(n.activities)}, ${sqlStr(n.start_location)}, ${sqlStr(n.end_location)}, ${sqlStr(n.reporting_time)}, ${sqlStr(n.travel_distance)}, ${sqlStr(n.estimated_duration)}, ${sqlStr(n.trekking_hours)}, ${sqlStr(n.elevation_info)}, ${sqlStr(n.meals)}, ${sqlStr(n.accommodation)}, ${sqlStr(n.overnight_location)}, ${sqlStr(n.transportation)}, ${sqlStr(n.safety_notes)}, ${sqlStr(n.important_notes)}, ${sqlStr(n.day_type)}, ${sqlStr(n.verification_status)}, ${sqlStr(n.source_url)}, ${sqlNum(n.day_number * 10)}, 'draft')`
      );
    }
    genFiles.push(
      ...writeSizedSqlBatches(
        '05_itineraries',
        'insert into public.trek_itinerary_days (trek_id, day_number, day_label, title, description, activities, start_location, end_location, reporting_time, travel_distance, estimated_duration, trekking_hours, elevation_info, meals, accommodation, overnight_location, transportation, safety_notes, important_notes, day_type, verification_status, source_url, display_order, publication_status) values',
        'on conflict (trek_id, day_number) do nothing',
        itinTuples
      )
    );

    // 5. Deduplicated FAQs
    const faqTuples = validatedFaqs
      .filter((f) => f.validationStatus !== VALIDATION_STATUS.REJECTED)
      .map((f) => {
        const n = f.normalized;
        return `(${sqlStr(n.slug)}, ${sqlStr(n.category)}, ${sqlStr(n.trek_id)}, ${sqlStr(n.destination_id)}, ${sqlStr(n.state_name)}, ${sqlStr(n.country_name)}, ${sqlStr(n.question)}, ${sqlStr(n.answer)}, ${sqlStr(n.verification_status)}, ${sqlStr(n.source_url)}, 'draft')`;
      });
    genFiles.push(
      ...writeSizedSqlBatches(
        '06_faqs',
        'insert into public.faqs (slug, category, trek_id, destination_id, state_name, country_name, question, answer, verification_status, source_url, publication_status) values',
        'on conflict do nothing',
        faqTuples
      )
    );

    // 6. Accommodations, Transport Options & Import Batch Audit Record
    const accTuples = [];
    const seenAccSlugs = new Set();
    for (const acc of accRowsRaw) {
      const pkgId = cleanResearchText(acc.package_id, { stripCompetitor: false });
      const trekId = pkgIdToTrekId.get(pkgId);
      if (!trekId) continue;
      const type = cleanResearchText(acc.accommodation_type);
      const details = cleanResearchText(acc.accommodation_details);
      if (!type && !details) continue;
      const slug = slugifyClean(`${trekId}-${type || 'stay'}`, 'stay');
      if (seenAccSlugs.has(slug)) continue;
      seenAccSlugs.add(slug);
      const title = `${cleanResearchText(acc.package_name) || trekId} — ${type || 'Accommodation'}`.slice(0, 150);
      accTuples.push(
        `(${sqlStr(slug)}, ${sqlStr(title)}, ${sqlStr((type || 'campsite').slice(0, 60))}, ${sqlStr(cleanResearchText(acc.sharing_basis))}, ${sqlStr(cleanResearchText(acc.state))}, ${sqlStr(cleanResearchText(acc.country) || 'India')}, ${sqlStr(details)}, ${sqlStr(cleanResearchText(acc.source_url, { stripCompetitor: false }))}, 'needs_verification')`
      );
    }
    genFiles.push(
      ...writeSizedSqlBatches(
        '07_accommodations',
        'insert into public.accommodations (slug, name, accommodation_type, sharing_basis, state, country, details, source_url, verification_status) values',
        'on conflict (slug) do nothing',
        accTuples
      )
    );

    const trpTuples = [];
    const seenTrp = new Set();
    for (const trp of trpRowsRaw) {
      const pkgId = cleanResearchText(trp.package_id, { stripCompetitor: false });
      const trekId = pkgIdToTrekId.get(pkgId);
      if (!trekId) continue;
      const mode = (cleanResearchText(trp.transport_modes) || 'Shared Surface Transport').slice(0, 120);
      const details = cleanResearchText(trp.transportation_details);
      const startPt = cleanResearchText(trp.starting_point);
      const reportPt = cleanResearchText(trp.reporting_location);
      const pickups = (cleanResearchText(trp.pickup_points) || '').split(/\s*[|;\n]\s*/).filter(Boolean);
      const drops = (cleanResearchText(trp.drop_points) || '').split(/\s*[|;\n]\s*/).filter(Boolean);
      if (!details && !startPt && !pickups.length) continue;
      const k = `${trekId}::${mode}`;
      if (seenTrp.has(k)) continue;
      seenTrp.add(k);
      trpTuples.push(
        `(${sqlStr(trekId)}, ${sqlStr(mode)}, ${sqlStr(startPt)}, ${sqlStr(reportPt)}, ${sqlJsonb(pickups)}, ${sqlJsonb(drops)}, ${sqlStr(details)}, false, 'needs_verification', ${sqlStr(cleanResearchText(trp.source_url, { stripCompetitor: false }))})`
      );
    }
    genFiles.push(
      ...writeSizedSqlBatches(
        '08_transport',
        'insert into public.trek_transport_options (trek_id, transport_mode, starting_point, reporting_location, pickup_points, drop_points, details, is_included, verification_status, source_url) values',
        'on conflict (trek_id, transport_mode) do nothing',
        trpTuples
      )
    );

    const totalBatchRows = newNonCoreTreks.length + seenItinKey.size + pricingMap.size + validatedDestinations.length + faqTuples.length;
    const auditSql = [
      'begin;',
      `update public.treks set short_description = 'Original Anthariksha Trekkers itinerary blueprint for ' || name || coalesce(' in ' || state, '') || '. Operational verification pending before booking opens.' where source_kind = 'research_import' and short_description is null;`,
      `insert into public.catalogue_import_batches (source_name, file_format, phase, stage, total_rows, valid_rows, needs_verification_rows, error_rows, duplicate_rows, checksum, summary, imported_at) values ('18-File Research Dataset (E:/dats minig)', 'research_bundle', 'phases_1_to_4', 'imported', ${totalBatchRows}, ${validatedDestinations.length}, ${totalBatchRows}, ${summary.datasets.trek_packages_rejected}, ${summary.datasets.faqs_duplicates_rejected}, ${sqlStr(buildChecksum(pkgRowsRaw))}, ${sqlJsonb(summary.datasets)}, now());`,
      'commit;'
    ].join('\n');
    fs.writeFileSync(path.join(OUT_SQL_DIR, '09_batch_audit.sql'), auditSql);
    genFiles.push('09_batch_audit.sql');

    summary.generated_sql_files = genFiles;
    fs.writeFileSync(OUT_SUMMARY_PATH, JSON.stringify(summary, null, 2));

    const allErrRows = [
      ...validatedTreks.filter((r) => r.errors.length || r.missingFields.length),
      ...itinValidation.days.filter((r) => r.errors.length),
      ...validatedFaqs.filter((r) => r.errors.length).slice(0, 200)
    ];
    fs.writeFileSync(
      path.join(OUT_SQL_DIR, 'P2_VALIDATION_ISSUES_REPORT.csv'),
      buildValidationErrorReportCsv(allErrRows)
    );
  }

  return summary;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const res = runValidationPipeline({ writeSql: true });
  console.log(JSON.stringify(res, null, 2));
}
