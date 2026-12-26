/**
 * Shared React hook & persistence pipeline for Admin Catalogue Modules:
 *   - Trek Management (`src/admin/modules/TrekManagementView.jsx`)
 *   - Itinerary Editor (`src/admin/editors/ItineraryEditor.jsx`)
 *   - Trip Price Editor (`src/admin/editors/PriceEditor.jsx`)
 *
 * Uses one authoritative trip identifier (`id`) and syncs changes cleanly
 * across `public.treks`, `public.trek_pricing`, `public.trek_itinerary_days`,
 * `public.trek_pricing_history`, and optional `public.itineraries`.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { platformClient } from '../../services/platform/platformClient.js';
import { buildUnifiedCatalogue, buildTrekSavePayload } from '../../lib/unifiedCatalog.js';
import { PRICING_STATUS, isLockedComingSoonTrek, validatePricingInput } from '../../lib/pricingRules.js';
import { inrToPaise } from '../../lib/pricing.js';

const isMissingSchema = (err) => /PGRST20[245]|42P01|42703|42883|schema cache|does not exist|column .* of relation/i.test(`${err?.code || ''} ${err?.message || err || ''}`);

export function useAdminCatalogue({ includeStateLandmarks = false } = {}) {
  const [raw, setRaw] = useState({
    treks: [],
    pricing: [],
    days: [],
    images: [],
    itineraries: [],
    destinations: [],
    history: []
  });
  const [loading, setLoading] = useState(true);
  const [step43Ready, setStep43Ready] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tr, pr, dy, im, itn, dst, hist] = await Promise.all([
        platformClient.repository.list('treks', { select: '*', orderBy: 'display_order', ascending: true, limit: 400 }),
        platformClient.repository.list('trek_pricing', { select: '*', orderBy: 'updated_at', ascending: false, limit: 500 }).catch((e) => ({ data: [], error: e })),
        platformClient.repository.list('trek_itinerary_days', { select: '*', orderBy: 'day_number', ascending: true, limit: 1500 }).catch((e) => ({ data: [], error: e })),
        platformClient.repository.list('trek_images', { select: '*', orderBy: 'display_order', ascending: true, limit: 1000 }).catch((e) => ({ data: [], error: e })),
        platformClient.repository.list('itineraries', { select: '*', orderBy: 'display_order', ascending: true, limit: 200 }).catch((e) => ({ data: [], error: e })),
        platformClient.repository.list('destinations', { select: '*', orderBy: 'display_order', ascending: true, limit: 300 }).catch((e) => ({ data: [], error: e })),
        platformClient.repository.list('trek_pricing_history', { select: '*', orderBy: 'changed_at', ascending: false, limit: 300 }).catch((e) => ({ data: [], error: e }))
      ]);
      if (tr.error) setError(tr.error.message);
      setStep43Ready(!hist.error || !isMissingSchema(hist.error));
      setRaw({
        treks: tr.data || [],
        pricing: pr.data || [],
        days: dy.data || [],
        images: im.data || [],
        itineraries: itn.error ? [] : (itn.data || []),
        destinations: dst.error ? [] : (dst.data || []),
        history: hist.error ? [] : (hist.data || [])
      });
    } catch (e) {
      setError(e?.message || 'Could not load catalogue.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const trips = useMemo(
    () =>
      buildUnifiedCatalogue({
        dbTreks: raw.treks,
        dbPricing: raw.pricing,
        dbItineraryDays: raw.days,
        dbImages: raw.images,
        dbItineraries: raw.itineraries,
        includeStateLandmarks,
        stateDestinations: raw.destinations
      }),
    [raw, includeStateLandmarks]
  );

  const dbTrekIds = useMemo(() => new Set((raw.treks || []).map((t) => t.id)), [raw.treks]);
  const allTripIds = useMemo(() => new Set(trips.map((t) => t.id)), [trips]);

  return {
    trips,
    raw,
    dbTrekIds,
    allTripIds,
    loading,
    step43Ready,
    error,
    reload
  };
}

/**
 * Persists a complete trip + day-wise itinerary using ONE canonical `treks.id`.
 * Never duplicates existing treks; preserves `price` if unchanged on closed trips.
 */
export async function saveUnifiedTripRecord(form, { existingIds = new Set(), isNew = false, user = null, skipItinerarySync = false } = {}) {
  const built = buildTrekSavePayload(form, { existingIds, isNew });
  if (!built.ok) {
    throw new Error(built.errors[0]);
  }
  const { corePayload, extendedPayload, cleanedDays } = built;
  if (
    (isLockedComingSoonTrek(corePayload.id) || isLockedComingSoonTrek(corePayload.slug)) &&
    (corePayload.is_open === true || extendedPayload.bookable === true || extendedPayload.availability_status === PRICING_STATUS.AVAILABLE)
  ) {
    throw new Error('Skandagiri is owner-locked to Coming Soon and cannot be marked open or bookable.');
  }

  // Prefer extended Step 43 columns; gracefully fall back to base `treks` columns if Step 43 is pending.
  let savedRow = null;
  let schemaPartial = false;
  try {
    const res = await platformClient.repository.upsert('treks', { ...corePayload, ...extendedPayload }, { onConflict: 'id' });
    savedRow = Array.isArray(res) ? res[0] : res;
  } catch (e) {
    if (!isMissingSchema(e)) throw e;
    schemaPartial = true;
    const res = await platformClient.repository.upsert('treks', corePayload, { onConflict: 'id' });
    savedRow = Array.isArray(res) ? res[0] : res;
  }

  // Sync structured itinerary days when provided (keeps public `trek_itinerary_days` aligned).
  let itineraryWarning = null;
  if (!skipItinerarySync && cleanedDays.length > 0) {
    try {
      const existingDays = await platformClient.repository.list('trek_itinerary_days', {
        select: 'id, day_number',
        eq: { trek_id: corePayload.id },
        limit: 60
      });
      if (existingDays?.error) {
        itineraryWarning = existingDays.error.message || 'Could not load existing itinerary days to sync.';
      } else {
        const oldIds = (existingDays.data || []).map((d) => d.id);
        const insertedIds = [];
        let insertFailed = false;
        // Insert new rows FIRST so a failed insert never destroys the previous published itinerary.
        for (let i = 0; i < cleanedDays.length; i += 1) {
          const d = cleanedDays[i];
          const baseDayRow = {
            trek_id: corePayload.id,
            day_number: i + 1,
            day_label: d.day || `Day ${i + 1}`,
            title: d.title || d.day || `Day ${i + 1}`,
            description: d.description || null,
            activities: d.items || [],
            start_location: d.startLocation || null,
            end_location: d.endLocation || null,
            travel_distance: d.travelDistance || null,
            estimated_duration: d.estimatedDuration || null,
            elevation_info: d.elevationInfo || null,
            meals: d.meals || null,
            accommodation: d.accommodation || null,
            important_notes: d.importantNotes || null,
            display_order: (i + 1) * 10,
            publication_status: corePayload.publication_status
          };
          const extDayRow = {
            ...baseDayRow,
            reporting_time: d.reportingTime || null,
            transportation: d.transportation || null,
            optional_activities: d.optionalActivities || null,
            safety_notes: d.safetyNotes || null,
            images: Array.isArray(d.images) ? d.images : []
          };
          try {
            const ins = await platformClient.repository.insert('trek_itinerary_days', extDayRow);
            if (ins?.error) throw ins.error;
            if (ins?.data?.id) insertedIds.push(ins.data.id);
          } catch (dayErr) {
            if (!isMissingSchema(dayErr)) {
              insertFailed = true;
              // Best-effort rollback of newly inserted partial rows so previous itinerary stays intact.
              for (const newId of insertedIds) {
                try { await platformClient.repository.remove('trek_itinerary_days', newId); } catch { /* ignore */ }
              }
              throw dayErr;
            }
            const insBase = await platformClient.repository.insert('trek_itinerary_days', baseDayRow);
            if (insBase?.error) {
              insertFailed = true;
              for (const newId of insertedIds) {
                try { await platformClient.repository.remove('trek_itinerary_days', newId); } catch { /* ignore */ }
              }
              throw insBase.error;
            }
            if (insBase?.data?.id) insertedIds.push(insBase.data.id);
          }
        }
        if (!insertFailed) {
          for (const oldId of oldIds) {
            const delRes = await platformClient.repository.remove('trek_itinerary_days', oldId);
            if (delRes?.error) {
              itineraryWarning = delRes.error.message || 'New itinerary days saved, but removing superseded day row failed.';
            }
          }
        }
      }
    } catch (daySyncErr) {
      itineraryWarning = daySyncErr?.message || 'Structured itinerary days sync failed; treks.itinerary JSONB was saved.';
    }
  }

  // Record audit revision (best effort).
  platformClient.repository.insert('content_revisions', {
    entity_type: 'trek',
    entity_id: corePayload.id,
    status: corePayload.publication_status === 'published' ? 'published' : 'draft',
    payload: { ...corePayload, ...extendedPayload },
    change_summary: `${isNew ? 'Created' : 'Updated'} trip "${corePayload.name}" (${corePayload.publication_status})`,
    risk_level: 'low',
    editor_id: user?.id || null,
    editor_email: user?.email || null
  }).catch(() => {});

  return { row: savedRow || corePayload, id: corePayload.id, schemaPartial, ...(itineraryWarning ? { warning: itineraryWarning } : {}) };
}

/**
 * Saves trip pricing, availability status (`available` | `closed` | `coming_soon`),
 * and Step 111 transport-variant fields ATOMICALLY via `admin_save_trek_pricing_with_variants`.
 *
 * Security & audit integrity rule:
 *   NEVER execute a second un-audited `trek_pricing` client upsert after `admin_save_trek_pricing`,
 *   because that would overwrite `original_price_paise` / `selling_price_paise` (including to 0),
 *   bypass closed-trip price preservation, and cause DB/audit divergence.
 */
export async function saveUnifiedPricingRecord(trip, form, { user = null, expectedUpdatedAt = null } = {}) {
  const check = validatePricingInput(form);
  if (!check.ok) {
    throw new Error(check.errors[0]);
  }
  const n = check.normalized;
  if (
    (isLockedComingSoonTrek(trip?.id) || isLockedComingSoonTrek(trip?.slug)) &&
    n.status === PRICING_STATUS.AVAILABLE
  ) {
    throw new Error('Skandagiri is owner-locked to Coming Soon. Pricing cannot be set to Available without explicit owner approval and code release.');
  }

  // Validate optional Step 111 transport-variant inputs strictly (never invent a fare when blank).
  const parseOptPaise = (v, label) => {
    if (v === '' || v == null) return null;
    const num = Number(v);
    if (!Number.isFinite(num) || num <= 0) {
      throw new Error(`${label} must be a positive amount or left blank.`);
    }
    return Math.round(num * 100);
  };
  const variantFields = {
    with_transport_price_paise: parseOptPaise(form.withTransportPrice, 'With Transport price'),
    without_transport_price_paise: parseOptPaise(form.withoutTransportPrice, 'Without Transport price'),
    with_transport_available: form.withTransportAvailable !== false,
    without_transport_available: form.withoutTransportAvailable !== false,
    transport_details: String(form.transportDetails || '').trim() || null,
    self_arrival_reporting_point: String(form.selfArrivalReportingPoint || '').trim() || null
  };
  const hasVariantChanges = Boolean(
    variantFields.with_transport_price_paise != null ||
    variantFields.without_transport_price_paise != null ||
    variantFields.with_transport_available === false ||
    variantFields.without_transport_available === false ||
    variantFields.transport_details ||
    variantFields.self_arrival_reporting_point
  );

  // 1. Preferred atomic RPC (Step 111): saves core pricing + transport variants + history + audit in ONE transaction.
  try {
    const atomicRes = await platformClient.repository.rpc('admin_save_trek_pricing_with_variants', {
      p_payload: {
        trek_id: trip.id,
        trip_name: trip.name,
        availability_status: n.status,
        starting_price: n.startingPrice,
        offer_price: n.offerPrice,
        group_price: n.groupPrice,
        min_group_size: n.minGroupSize,
        currency: n.currency,
        price_unit: n.priceUnit,
        effective_date: n.effectiveDate,
        notes: n.notes,
        expected_updated_at: expectedUpdatedAt || null,
        ...variantFields
      }
    });
    if (atomicRes?.ok) {
      return { ok: true, rpc: true, atomic: true, variantsSaved: true, updatedAt: atomicRes.updated_at || null, normalized: n };
    }
    throw new Error(atomicRes?.error || 'Atomic pricing save did not confirm success.');
  } catch (e) {
    if (!isMissingSchema(e)) throw e;
  }

  // 2. Fallback to audited Step 43 RPC (core pricing ONLY — zero subsequent client upsert overwrite!).
  try {
    const rpcRes = await platformClient.repository.rpc('admin_save_trek_pricing', {
      p_trek_id: trip.id,
      p_trip_name: trip.name,
      p_availability_status: n.status,
      p_starting_price: n.startingPrice,
      p_offer_price: n.offerPrice,
      p_group_price: n.groupPrice,
      p_min_group_size: n.minGroupSize,
      p_currency: n.currency,
      p_price_unit: n.priceUnit,
      p_effective_date: n.effectiveDate,
      p_notes: n.notes
    });
    if (rpcRes?.ok) {
      return {
        ok: true,
        rpc: true,
        atomic: false,
        variantsSaved: false,
        warning: hasVariantChanges
          ? 'Core pricing saved via Step 43, but transport-variant fields were NOT saved (migration 111 pending).'
          : null,
        normalized: n
      };
    }
    throw new Error(rpcRes?.error || 'Core pricing save did not confirm success.');
  } catch (e) {
    if (!isMissingSchema(e)) throw e;
  }

  // Legacy fallback: preserve historical `treks.price` on `closed`!
  const trekPatch = {
    is_open: n.status === PRICING_STATUS.AVAILABLE,
    ...(n.status === PRICING_STATUS.CLOSED
      ? {}
      : {
          price: n.startingPrice,
          offer_price: n.offerPrice
        })
  };

  // Ensure the record exists in `treks` if the trip came from a static/explorer source.
  if (!trip.hasDbRow) {
    await saveUnifiedTripRecord({
      ...trip,
      price: n.status === PRICING_STATUS.CLOSED ? null : n.startingPrice,
      offerPrice: n.status === PRICING_STATUS.CLOSED ? null : n.offerPrice,
      availabilityStatus: n.status,
      currency: n.currency,
      priceUnit: n.priceUnit,
      groupPrice: n.groupPrice,
      effectiveDate: n.effectiveDate,
      pricingNotes: n.notes,
      isOpen: n.status === PRICING_STATUS.AVAILABLE
    }, { user });
  } else {
    try {
      await platformClient.repository.update('treks', trip.id, {
        ...trekPatch,
        availability_status: n.status,
        currency: n.currency,
        price_unit: n.priceUnit,
        group_price: n.groupPrice,
        pricing_effective_date: n.effectiveDate,
        pricing_notes: n.notes
      });
    } catch (e) {
      if (!isMissingSchema(e)) throw e;
      await platformClient.repository.update('treks', trip.id, trekPatch);
    }
  }

  // Upsert `trek_pricing` record if constraints allow (or map `closed` -> `paused` / `coming_soon` -> `on_request` on pre-Step-43 DBs)
  const fallbackStatus = n.status === PRICING_STATUS.CLOSED ? 'paused' : n.status === PRICING_STATUS.COMING_SOON ? 'on_request' : 'available';
  const origPaise = n.status === PRICING_STATUS.CLOSED
    ? (trip.price != null ? inrToPaise(trip.price) : null)
    : (n.startingPrice != null ? inrToPaise(n.startingPrice) : (trip.price != null ? inrToPaise(trip.price) : null));
  const sellPaise = n.status === PRICING_STATUS.CLOSED
    ? (trip.offerPrice != null ? inrToPaise(trip.offerPrice) : origPaise)
    : (n.offerPrice != null ? inrToPaise(n.offerPrice) : origPaise);

  try {
    await platformClient.repository.upsert('trek_pricing', {
      ...(trip.pricingTierId ? { id: trip.pricingTierId } : {}),
      trek_id: trip.id,
      tier_key: 'default',
      tier_label: n.priceUnit === 'per_group' ? 'Group Package' : 'Per Person Standard',
      currency: n.currency,
      ...(origPaise != null ? { original_price_paise: origPaise } : {}),
      ...(sellPaise != null ? { selling_price_paise: sellPaise } : {}),
      group_price_paise: n.status === PRICING_STATUS.CLOSED ? undefined : (n.groupPrice != null ? inrToPaise(n.groupPrice) : null),
      min_group_size: n.minGroupSize || null,
      availability_status: n.status,
      valid_from: n.effectiveDate ? `${n.effectiveDate}T00:00:00+05:30` : null,
      notes: n.notes || null,
      is_active: true
    }, { onConflict: 'trek_id,tier_key' });
  } catch (e) {
    if (!/check constraint|violates check/i.test(String(e?.message || e?.code || ''))) {
      throw e;
    }
    // Retry pre-Step-43 check constraint status mapping; rethrow any real failure.
    await platformClient.repository.upsert('trek_pricing', {
      ...(trip.pricingTierId ? { id: trip.pricingTierId } : {}),
      trek_id: trip.id,
      tier_key: 'default',
      tier_label: n.priceUnit === 'per_group' ? 'Group Package' : 'Per Person Standard',
      currency: n.currency,
      ...(origPaise != null ? { original_price_paise: origPaise } : {}),
      ...(sellPaise != null ? { selling_price_paise: sellPaise } : {}),
      group_price_paise: n.status === PRICING_STATUS.CLOSED ? undefined : (n.groupPrice != null ? inrToPaise(n.groupPrice) : null),
      min_group_size: n.minGroupSize || null,
      availability_status: fallbackStatus,
      notes: n.notes || null,
      is_active: true
    }, { onConflict: 'trek_id,tier_key' });
  }

  // Record audit revision (surface errors instead of claiming silent audit success).
  try {
    await platformClient.repository.insert('content_revisions', {
      entity_type: 'trek_pricing',
      entity_id: trip.id,
      status: 'published',
      payload: n,
      change_summary: `Pricing status → ${n.status}${n.startingPrice != null ? ` (${n.currency} ${n.startingPrice})` : ''}`,
      risk_level: 'medium',
      editor_id: user?.id || null,
      editor_email: user?.email || null
    });
  } catch (auditErr) {
    console.warn('[useAdminCatalogue] content_revisions audit insert failed:', auditErr?.message || auditErr);
    return {
      ok: true,
      rpc: false,
      variantsSaved: false,
      warning: 'Pricing saved (legacy mode), but audit revision could not be recorded. Run migrations 43 & 111 for atomic audited saves.',
      normalized: n
    };
  }

  return {
    ok: true,
    rpc: false,
    variantsSaved: false,
    warning: hasVariantChanges ? 'Core pricing saved (legacy mode); run migration 111 to persist transport-variant fields.' : null,
    normalized: n
  };
}
