/**
 * Shared Transport Package Option Model (`with_transport` | `without_transport`).
 *
 * Zero network / Supabase dependencies — reused identically across:
 *   - TrekItineraryPage.jsx (full-page trek package chooser)
 *   - BookingModal.jsx (live booking summary & payload)
 *   - PriceEditor.jsx (Admin configuration)
 *   - Automated unit/regression tests
 *
 * Financial & honesty rule:
 *   NEVER invent a transport deduction or price. When `without_transport` price
 *   has not yet been configured in Admin / DB, `pricePaise` is `null` and
 *   `priceConfigured` is `false` so UI displays an honest "Confirmed on enquiry"
 *   notice instead of fabricating a ₹ amount.
 */

export const TRANSPORT_VARIANT_KEYS = Object.freeze({
  WITH_TRANSPORT: 'with_transport',
  WITHOUT_TRANSPORT: 'without_transport'
});

/**
 * True ONLY for Step 90 campaign package treks explicitly backed by `public.campaign_trek_packages`.
 * Regular catalogue treks (and campaign treks without `campaign_trek_packages` rows, such as
 * Gokarna NY27) must NOT be routed into campaign-only `customer_submit_booking_enquiry_variant`
 * (which raises SQLSTATE 22023 when no campaign package row exists).
 *
 * Uses explicit authoritative package metadata only — NEVER trip-ID string matching.
 */
export function isCampaignVariantTrek(trek = null) {
  if (!trek) return false;
  if (trek.isCampaignVariant === true) return true;
  if (trek.variantPricing?.isCampaignPackage === true) return true;
  if (Array.isArray(trek.serverPackages) && trek.serverPackages.length > 0) return true;
  return false;
}

/** True only when a package option is enabled and has a verified positive price. */
export function isTransportOptionBookable(option = null) {
  if (!option || option.available === false) return false;
  const paise = Number(option.pricePaise);
  return option.priceConfigured === true && Number.isFinite(paise) && paise > 0;
}

function positivePaiseOrNull(val) {
  if (val == null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

function inrToPositivePaise(val) {
  if (val == null || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
}

/**
 * Resolves the two package options (`with_transport`, `without_transport`) for ANY active trek.
 * Supports:
 *   1. Campaign `variantPricing` objects (e.g., NY27 Gokarna/Kudremukh/Kyatanamakki)
 *   2. Step 111 `trek_pricing` columns (`with_transport_price_paise`, `without_transport_price_paise`, etc.)
 *   3. Standard published trek price (`pricing.sellingPaise` / `trek.priceInr`) for `with_transport`
 */
export function resolveTrekTransportOptions(trek = null, pricing = null) {
  const vp = trek?.variantPricing || null;
  const tier = trek?.pricingTier || pricing?.pricingTier || null;

  const fallbackWithPaise =
    positivePaiseOrNull(pricing?.sellingPaise) ??
    positivePaiseOrNull(pricing?.originalPaise) ??
    inrToPositivePaise(trek?.offerPriceInr ?? trek?.offerPrice ?? trek?.priceInr ?? trek?.price);

  const withVpPaise = vp?.with_transport
    ? inrToPositivePaise(vp.with_transport.offerInr ?? vp.with_transport.originalInr)
    : null;
  const withoutVpPaise = vp?.without_transport
    ? inrToPositivePaise(vp.without_transport.offerInr ?? vp.without_transport.originalInr)
    : null;

  const withPaise =
    withVpPaise ??
    positivePaiseOrNull(tier?.with_transport_price_paise) ??
    positivePaiseOrNull(trek?.withTransportPricePaise) ??
    fallbackWithPaise;

  const withoutPaise =
    withoutVpPaise ??
    positivePaiseOrNull(tier?.without_transport_price_paise) ??
    positivePaiseOrNull(trek?.withoutTransportPricePaise) ??
    null;

  const withOriginalPaise =
    (vp?.with_transport ? inrToPositivePaise(vp.with_transport.originalInr) : null) ??
    positivePaiseOrNull(pricing?.originalPaise) ??
    withPaise;

  const withoutOriginalPaise =
    (vp?.without_transport ? inrToPositivePaise(vp.without_transport.originalInr) : null) ??
    withoutPaise;

  const withAvailable =
    tier?.with_transport_available !== false &&
    trek?.withTransportAvailable !== false &&
    vp?.with_transport?.available !== false;

  const withoutAvailable =
    tier?.without_transport_available !== false &&
    trek?.withoutTransportAvailable !== false &&
    vp?.without_transport?.available !== false;

  const transportDetails =
    String(tier?.transport_details || trek?.transportDetails || '').trim() ||
    'Transport included for this package. Specific inclusions (meals, stay, permits, and pickup points) vary by trek — verify in the itinerary and inclusions sections below.';

  const reportingPoint =
    String(tier?.self_arrival_reporting_point || trek?.selfArrivalReportingPoint || '').trim() ||
    'Direct reporting at the designated base camp / trailhead (exact coordinates shared upon booking confirmation).';

  return {
    with_transport: {
      key: TRANSPORT_VARIANT_KEYS.WITH_TRANSPORT,
      label: 'With Transport',
      shortDesc: 'Transport included + full trek package',
      details: transportDetails,
      transportIncluded: true,
      transportPref: 'group_coach',
      available: withAvailable,
      pricePaise: withPaise,
      originalPaise: withOriginalPaise,
      priceConfigured: withPaise != null && withPaise > 0
    },
    without_transport: {
      key: TRANSPORT_VARIANT_KEYS.WITHOUT_TRANSPORT,
      label: 'Without Transport',
      shortDesc: 'Own travel to reporting point + trek package',
      details: reportingPoint,
      transportIncluded: false,
      transportPref: 'self_arrival',
      available: withoutAvailable,
      pricePaise: withoutPaise,
      originalPaise: withoutOriginalPaise,
      priceConfigured: withoutPaise != null && withoutPaise > 0
    }
  };
}

/**
 * Shared integer-paise quote calculator for both TrekItineraryPage and BookingModal.
 * Server-authoritative values from `couponResult` always take precedence when present.
 */
export function calculateTransportVariantQuote({
  option = null,
  travellerCount = 1,
  additionalPaise = 0,
  taxRateBps = 0,
  couponResult = null
} = {}) {
  const count = Math.max(1, Math.floor(Number(travellerCount) || 1));
  const unitPaise = positivePaiseOrNull(option?.pricePaise);
  const hasServerSubtotal = couponResult?.subtotal_paise != null;
  const subtotalPaise = hasServerSubtotal
    ? Math.max(0, Number(couponResult.subtotal_paise))
    : (unitPaise != null ? unitPaise * count : 0);

  if (subtotalPaise === 0 && !couponResult) {
    return {
      priceConfigured: false,
      unitPaise: null,
      subtotalPaise: 0,
      discountPaise: 0,
      additionalPaise: 0,
      taxPaise: 0,
      finalPaise: 0,
      source: 'unconfigured'
    };
  }

  const effAdditional = couponResult?.additional_charges_paise != null
    ? Math.max(0, Number(couponResult.additional_charges_paise))
    : Math.max(0, Number(additionalPaise) || 0);
  const rawDiscount = couponResult?.discount_paise != null
    ? Math.max(0, Number(couponResult.discount_paise))
    : 0;
  const discountPaise = Math.min(rawDiscount, subtotalPaise);
  const effTax = couponResult?.tax_paise != null
    ? Math.max(0, Number(couponResult.tax_paise))
    : (Number(taxRateBps) > 0
      ? Math.round((Math.max(0, subtotalPaise - discountPaise) + effAdditional) * Number(taxRateBps) / 10000)
      : 0);
  const computedFinal = Math.max(0, subtotalPaise - discountPaise + effAdditional + effTax);
  const finalPaise = couponResult?.final_amount_paise != null
    ? Math.max(0, Number(couponResult.final_amount_paise))
    : computedFinal;

  return {
    priceConfigured: true,
    unitPaise,
    subtotalPaise,
    discountPaise,
    additionalPaise: effAdditional,
    taxPaise: effTax,
    finalPaise,
    source: couponResult ? 'server_verified' : 'configured_rate'
  };
}
