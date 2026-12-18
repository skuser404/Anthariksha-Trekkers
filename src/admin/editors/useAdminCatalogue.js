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
import { PRICING_STATUS, validatePricingInput } from '../../lib/pricingRules.js';
import { inrToPaise } from '../../lib/pricing.js';

const isMissingSchema = (err) => /PGRST20[245]|42P01|42703|42883|schema cache|does not exist|column .* of relation/i.test(String(err?.message || err?.code || err || ''));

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
export async function saveUnifiedTripRecord(form, { existingIds = new Set(), isNew = false, user = null } = {}) {
  const built = buildTrekSavePayload(form, { existingIds, isNew });
  if (!built.ok) {
    throw new Error(built.errors[0]);
  }
  const { corePayload, extendedPayload, cleanedDays } = built;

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
  if (cleanedDays.length > 0) {
    try {
      const existingDays = await platformClient.repository.list('trek_itinerary_days', {
        select: 'id, day_number',
        eq: { trek_id: corePayload.id },
        limit: 60
      });
      const oldIds = (existingDays.data || []).map((d) => d.id);
      for (const oldId of oldIds) {
        await platformClient.repository.remove('trek_itinerary_days', oldId).catch(() => {});
      }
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
          await platformClient.repository.insert('trek_itinerary_days', extDayRow);
        } catch (dayErr) {
          if (!isMissingSchema(dayErr)) throw dayErr;
          await platformClient.repository.insert('trek_itinerary_days', baseDayRow);
        }
      }
    } catch {
      // Non-fatal if `trek_itinerary_days` schema differs; `treks.itinerary` JSONB holds authoritative plan.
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

  return { row: savedRow || corePayload, id: corePayload.id, schemaPartial };
}

/**
 * Saves trip pricing & availability status (`available` | `closed` | `coming_soon`)
 * via atomic Step 43 RPC when installed, else safe table updates + history fallback.
 */
export async function saveUnifiedPricingRecord(trip, form, { user = null } = {}) {
  const check = validatePricingInput(form);
  if (!check.ok) {
    throw new Error(check.errors[0]);
  }
  const n = check.normalized;

  // Try atomic Step 43 RPC first (authoritative DB constraints + history + audit).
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
    if (rpcRes?.ok) return { ok: true, rpc: true, normalized: n };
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
  const origPaise = n.startingPrice != null ? inrToPaise(n.startingPrice) : (trip.price != null ? inrToPaise(trip.price) : 0);
  const sellPaise = n.offerPrice != null ? inrToPaise(n.offerPrice) : origPaise;

  try {
    await platformClient.repository.upsert('trek_pricing', {
      ...(trip.pricingTierId ? { id: trip.pricingTierId } : {}),
      trek_id: trip.id,
      tier_key: 'default',
      tier_label: n.priceUnit === 'per_group' ? 'Group Package' : 'Per Person Standard',
      currency: n.currency,
      original_price_paise: origPaise,
      selling_price_paise: sellPaise,
      group_price_paise: n.groupPrice != null ? inrToPaise(n.groupPrice) : null,
      min_group_size: n.minGroupSize || null,
      availability_status: n.status,
      valid_from: n.effectiveDate ? `${n.effectiveDate}T00:00:00+05:30` : null,
      notes: n.notes || null,
      is_active: true
    }, { onConflict: 'trek_id,tier_key' });
  } catch (e) {
    // Retry pre-Step-43 check constraint status mapping without failing the save.
    await platformClient.repository.upsert('trek_pricing', {
      ...(trip.pricingTierId ? { id: trip.pricingTierId } : {}),
      trek_id: trip.id,
      tier_key: 'default',
      tier_label: n.priceUnit === 'per_group' ? 'Group Package' : 'Per Person Standard',
      currency: n.currency,
      original_price_paise: origPaise,
      selling_price_paise: sellPaise,
      group_price_paise: n.groupPrice != null ? inrToPaise(n.groupPrice) : null,
      min_group_size: n.minGroupSize || null,
      availability_status: fallbackStatus,
      notes: n.notes || null,
      is_active: true
    }, { onConflict: 'trek_id,tier_key' }).catch(() => {});
  }

  platformClient.repository.insert('content_revisions', {
    entity_type: 'trek_pricing',
    entity_id: trip.id,
    status: 'published',
    payload: n,
    change_summary: `Pricing status → ${n.status}${n.startingPrice != null ? ` (${n.currency} ${n.startingPrice})` : ''}`,
    risk_level: 'medium',
    editor_id: user?.id || null,
    editor_email: user?.email || null
  }).catch(() => {});

  return { ok: true, rpc: false, normalized: n };
}
