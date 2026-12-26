/**
 * Integer-paise booking pricing, server-side coupon preview, and atomic
 * booking submission helpers.
 *
 * Financial rule: never trust frontend totals as final — authoritative subtotal,
 * discount, and final payable amount are recomputed inside Supabase RPCs.
 */
import { supabase, supabaseEnabled } from './supabase.js';
import { assertClientBookingAllowed } from './protectionState.js';
import {
  PRICING_STATUS,
  formatMoney,
  isLockedComingSoonTrek,
  normalizeCurrency,
  normalizePriceUnit,
  normalizePricingStatus,
  priceUnitLabel,
  pricingStatusLabel
} from './pricingRules.js';

export function inrToPaise(inr) {
  if (inr == null || Number.isNaN(Number(inr))) return null;
  return Math.round(Number(inr) * 100);
}

export function formatPaise(paise) {
  if (paise == null || Number.isNaN(Number(paise))) return '';
  const n = Number(paise);
  const rupees = n / 100;
  const fractionDigits = n % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits
  }).format(rupees);
}

/**
 * Single authoritative display-pricing calculator (integer paise).
 * Consumed by ExperienceCard, TrekModal, PricingPage, and BookingModal so
 * discounts, percentages, taxes, and additional fees never drift across UI views.
 */
export function computeDisplayPricing({
  priceInr = null,
  offerPriceInr = null,
  pricingTier = null,
  trekRow = null
} = {}) {
  const lockedComingSoon = isLockedComingSoonTrek(trekRow?.id) || isLockedComingSoonTrek(trekRow?.slug) || isLockedComingSoonTrek(pricingTier?.trek_id);
  const rawStatus = lockedComingSoon
    ? PRICING_STATUS.COMING_SOON
    : (pricingTier?.availability_status ?? trekRow?.availabilityStatus ?? trekRow?.availability_status);
  const originalPaise = lockedComingSoon
    ? null
    : (pricingTier?.original_price_paise != null
        ? Number(pricingTier.original_price_paise)
        : inrToPaise(priceInr));
  const currency = normalizeCurrency(pricingTier?.currency || trekRow?.currency || 'INR');
  const priceUnit = normalizePriceUnit(pricingTier?.price_unit || trekRow?.priceUnit || trekRow?.price_unit || 'per_person');
  const effectiveDate = pricingTier?.effective_date || trekRow?.effectiveDate || trekRow?.pricing_effective_date || null;
  const hasPrice = !lockedComingSoon && originalPaise != null && originalPaise > 0;
  const isOpen = !lockedComingSoon && trekRow?.isOpen !== false && trekRow?.is_open !== false;
  const bookable = !lockedComingSoon && trekRow?.bookable !== false;
  const availabilityStatus = lockedComingSoon ? PRICING_STATUS.COMING_SOON : normalizePricingStatus(rawStatus, { isOpen, hasPrice });
  const bookingAllowed = !lockedComingSoon && availabilityStatus === PRICING_STATUS.AVAILABLE && isOpen && bookable;
  const statusLabel = pricingStatusLabel(availabilityStatus);
  const unitLabel = priceUnitLabel(priceUnit);

  if (!hasPrice || availabilityStatus === PRICING_STATUS.CLOSED) {
    const showConfiguredPrice = availabilityStatus === PRICING_STATUS.COMING_SOON && hasPrice;
    return {
      hasPrice: showConfiguredPrice,
      showPrice: showConfiguredPrice,
      originalPaise: showConfiguredPrice ? originalPaise : null,
      sellingPaise: showConfiguredPrice ? originalPaise : null,
      discountPaise: 0,
      discountPercent: 0,
      hasDiscount: false,
      currency,
      priceUnit,
      unitLabel,
      effectiveDate,
      additionalChargesPaise: Number(pricingTier?.additional_charges_paise || 0),
      taxRateBps: Number(pricingTier?.tax_rate_bps || 0),
      weekendPaise: pricingTier?.weekend_price_paise != null ? Number(pricingTier.weekend_price_paise) : null,
      seasonalPaise: pricingTier?.seasonal_price_paise != null ? Number(pricingTier.seasonal_price_paise) : null,
      groupPaise: pricingTier?.group_price_paise != null ? Number(pricingTier.group_price_paise) : (trekRow?.groupPrice != null ? inrToPaise(trekRow.groupPrice) : null),
      minGroupSize: pricingTier?.min_group_size || null,
      availabilityStatus,
      statusLabel,
      bookingAllowed,
      couponCompatible: pricingTier ? Boolean(pricingTier.coupon_compatible) : true
    };
  }

  let sellingPaise =
    pricingTier?.selling_price_paise != null
      ? Number(pricingTier.selling_price_paise)
      : offerPriceInr != null && inrToPaise(offerPriceInr) < originalPaise
        ? inrToPaise(offerPriceInr)
        : originalPaise;

  sellingPaise = Math.max(0, Math.min(sellingPaise, originalPaise));
  const discountPaise = Math.max(0, originalPaise - sellingPaise);
  const discountPercent =
    originalPaise > 0 && discountPaise > 0
      ? Math.round((discountPaise * 100) / originalPaise)
      : 0;

  return {
    hasPrice: true,
    showPrice: true,
    originalPaise,
    sellingPaise,
    discountPaise,
    discountPercent,
    hasDiscount: discountPaise > 0,
    currency,
    priceUnit,
    unitLabel,
    effectiveDate,
    additionalChargesPaise: Number(pricingTier?.additional_charges_paise || 0),
    taxRateBps: Number(pricingTier?.tax_rate_bps || 0),
    weekendPaise: pricingTier?.weekend_price_paise != null ? Number(pricingTier.weekend_price_paise) : null,
    seasonalPaise: pricingTier?.seasonal_price_paise != null ? Number(pricingTier.seasonal_price_paise) : null,
    groupPaise: pricingTier?.group_price_paise != null ? Number(pricingTier.group_price_paise) : (trekRow?.groupPrice != null ? inrToPaise(trekRow.groupPrice) : null),
    minGroupSize: pricingTier?.min_group_size || null,
    availabilityStatus,
    statusLabel,
    bookingAllowed,
    couponCompatible: pricingTier ? Boolean(pricingTier.coupon_compatible) : true
  };
}

export { formatMoney };

function isRpcMissingError(err) {
  if (!err) return false;
  const msg = String(err.message || '');
  return (
    err.code === 'PGRST202' ||
    err.code === '42883' ||
    /could not find the function/i.test(msg) ||
    /function .* does not exist/i.test(msg)
  );
}

const COUPON_SYNTAX_RE = /^[A-Z0-9_-]{3,32}$/;

/**
 * Authoritative server-side coupon validation & price preview via `preview_booking_pricing_variant`
 * (or fallback to `preview_booking_pricing` before Step 84 is installed).
 */
export async function validateCouponServer({
  trekId,
  partySize,
  couponCode,
  category = 'trekking',
  variant = null,
  departureDate = null
}) {
  const code = String(couponCode || '').trim().toUpperCase();
  if (!code) {
    return { valid: false, reason: 'empty', message: 'Enter a coupon code first.' };
  }
  if (!COUPON_SYNTAX_RE.test(code)) {
    return {
      valid: false,
      reason: 'invalid_format',
      message: 'Coupon codes must be 3–32 letters, numbers, hyphens, or underscores with no spaces.'
    };
  }
  if (!supabaseEnabled || !supabase) {
    return {
      valid: false,
      reason: 'unavailable',
      message: 'Coupon validation requires a live backend connection.'
    };
  }

  const normVariant = String(variant || '').trim().toLowerCase() || null;

  let { data, error } = await supabase.rpc('preview_booking_pricing_variant', {
    p_trek_id: trekId,
    p_party_size: partySize,
    p_coupon_code: code,
    p_category: category || null,
    p_variant: normVariant,
    p_departure_date: departureDate || null
  });

  if (error && isRpcMissingError(error)) {
    if (normVariant === 'without_transport') {
      return {
        valid: false,
        reason: 'migration_pending',
        rpcMissing: true,
        message: 'Coupon preview for Without Transport requires database migration 111.'
      };
    }
    ({ data, error } = await supabase.rpc('preview_booking_pricing', {
      p_trek_id: trekId,
      p_party_size: partySize,
      p_coupon_code: code,
      p_category: category || null
    }));
  }

  if (error) {
    if (isRpcMissingError(error)) {
      return {
        valid: false,
        reason: 'migration_pending',
        rpcMissing: true,
        message: 'Coupon service requires running the Stage 3 SQL migration in Supabase.'
      };
    }
    return { valid: false, reason: 'rpc_error', message: error.message || 'Could not validate coupon.' };
  }

  if (!data || typeof data !== 'object') {
    return { valid: false, reason: 'invalid_coupon', message: 'Invalid coupon code.' };
  }

  // Fail closed if a pre-111 Step-90 database ignored `p_variant='without_transport'` and quoted With Transport.
  if (normVariant === 'without_transport' && data.valid && data.package_variant !== 'without_transport') {
    return {
      valid: false,
      reason: 'migration_pending',
      message: 'Without Transport coupon calculation requires database migration 111. Please verify your final quote with our team.'
    };
  }

  // Preserve explicit nulls (never coerce missing totals to 0)
  const numOrNull = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
  return {
    ...data,
    subtotal_paise: numOrNull(data.subtotal_paise),
    discount_paise: numOrNull(data.discount_paise),
    additional_charges_paise: numOrNull(data.additional_charges_paise),
    tax_paise: numOrNull(data.tax_paise),
    final_amount_paise: numOrNull(data.final_amount_paise)
  };
}

/**
 * Submit booking enquiry atomically with coupon verification & snapshot via RPC.
 * Falls back cleanly to base `bookings` enquiry insert ONLY when no coupon is active
 * and the Stage 3 migration RPC has not yet been applied.
 */
export async function submitBookingRequest({
  trekId,
  fullName,
  phone,
  trekDate,
  partySize,
  pickupLocation,
  notes,
  couponCode = null,
  category = 'trekking',
  clientRequestId
}) {
  assertClientBookingAllowed('booking');
  if (!supabaseEnabled || !supabase) {
    return { saved: false, offline: true };
  }

  const cleanCoupon = couponCode ? String(couponCode).trim().toUpperCase() : null;

  const { data, error } = await supabase.rpc('submit_booking_with_coupon', {
    p_trek_id: trekId,
    p_full_name: fullName,
    p_phone: phone,
    p_trek_date: trekDate || null,
    p_party_size: partySize,
    p_pickup_location: pickupLocation || null,
    p_notes: notes || null,
    p_coupon_code: cleanCoupon,
    p_category: category || null,
    p_client_request_id: clientRequestId || null
  });

  if (!error && data) {
    return { saved: true, rpc: true, ...data };
  }

  if (isRpcMissingError(error)) {
    if (cleanCoupon) {
      throw new Error('Cannot lock in coupon discount until the Stage 3 Supabase SQL migration is applied.');
    }
    const { data: ins, error: insErr } = await supabase
      .from('bookings')
      .insert({
        trek_id: trekId,
        full_name: fullName,
        phone,
        trek_date: trekDate || null,
        party_size: partySize,
        pickup_location: pickupLocation || null,
        notes: notes || null
      })
      .select('id')
      .maybeSingle();

    if (insErr) throw insErr;
    return { saved: true, rpc: false, booking_id: ins?.id || null };
  }

  throw error;
}
