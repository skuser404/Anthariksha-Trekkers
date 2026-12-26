/**
 * Shared Trip Pricing & Availability Rules (pure JS — zero network/Supabase dependencies).
 *
 * Used identically across:
 *   - Admin Trip Price Editor (`src/admin/editors/PriceEditor.jsx`)
 *   - Admin Trek Management & Itinerary Editor
 *   - Public pricing & display layer (`src/lib/pricing.js`)
 *   - Booking & enquiry guards (`BookingModal`, `TrekModal`)
 *   - Automated regression tests (`scripts/test_*.mjs`)
 *
 * Status model:
 *   - available   : Open for booking/enquiry; requires a valid positive starting price.
 *   - closed      : Bookings closed / unavailable; does NOT ask for or require a price; preserves history.
 *   - coming_soon : Upcoming launch; starting price is optional (never required); booking disabled.
 */

export const PRICING_STATUS = Object.freeze({
  AVAILABLE: 'available',
  CLOSED: 'closed',
  COMING_SOON: 'coming_soon'
});

export const PRICING_STATUS_OPTIONS = [
  { value: 'available', label: 'Available' },
  { value: 'closed', label: 'Closed' },
  { value: 'coming_soon', label: 'Coming Soon' }
];

export const CURRENCY_OPTIONS = [
  { value: 'INR', label: 'INR (₹)', locale: 'en-IN' },
  { value: 'USD', label: 'USD ($)', locale: 'en-US' },
  { value: 'EUR', label: 'EUR (€)', locale: 'en-IE' }
];

export const PRICE_UNIT_OPTIONS = [
  { value: 'per_person', label: 'Per Person' },
  { value: 'per_group', label: 'Per Group' }
];

export const LOCKED_COMING_SOON_IDS = Object.freeze(['skandagiri', 'skandagiri-trek-bangalore']);

export function isLockedComingSoonTrek(idOrSlug) {
  const norm = String(idOrSlug || '').trim().toLowerCase();
  return Boolean(norm) && LOCKED_COMING_SOON_IDS.includes(norm);
}

/**
 * Legacy published INR catalogue prices for static core treks.
 * Used strictly as fallback when database pricing rows have not yet overridden them.
 * Owner-locked Coming Soon treks (e.g. Skandagiri) are intentionally omitted.
 */
export const TREK_PRICES = {
  kudremukh: 4499,
  netravati: 4499,
  bandaje: 4100,
  kodachadri: 4799,
  tadiandamol: 3699,
  'kumara-parvatha': 4999,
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

export function normalizePricingStatus(raw, { isOpen = true, hasPrice = false } = {}) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'available' || s === 'open' || s === 'booking_open' || s === 'limited') {
    return PRICING_STATUS.AVAILABLE;
  }
  if (s === 'closed' || s === 'paused' || s === 'sold_out' || s === 'temporarily_unavailable' || s === 'unavailable') {
    return PRICING_STATUS.CLOSED;
  }
  if (s === 'coming_soon' || s === 'on_request' || s === 'enquiry_only') {
    return PRICING_STATUS.COMING_SOON;
  }
  if (isOpen === false) return PRICING_STATUS.CLOSED;
  return hasPrice ? PRICING_STATUS.AVAILABLE : PRICING_STATUS.COMING_SOON;
}

export function normalizeCurrency(raw) {
  const code = String(raw || 'INR').trim().toUpperCase();
  return CURRENCY_OPTIONS.some((c) => c.value === code) ? code : 'INR';
}

export function normalizePriceUnit(raw) {
  return String(raw || '').trim().toLowerCase() === 'per_group' ? 'per_group' : 'per_person';
}

export function pricingStatusLabel(status) {
  if (status === PRICING_STATUS.CLOSED) return 'Closed';
  if (status === PRICING_STATUS.COMING_SOON) return 'Coming Soon';
  return 'Available';
}

export function priceUnitLabel(unit) {
  return normalizePriceUnit(unit) === 'per_group' ? 'per group' : 'per person';
}

export function formatMoney(amount, currency = 'INR') {
  if (amount == null || Number.isNaN(Number(amount))) return '';
  const code = normalizeCurrency(currency);
  const meta = CURRENCY_OPTIONS.find((c) => c.value === code) || CURRENCY_OPTIONS[0];
  const n = Number(amount);
  const fractionDigits = Math.abs(n % 1) < 0.001 ? 0 : 2;
  return new Intl.NumberFormat(meta.locale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits
  }).format(n);
}

function parseOptionalPositiveNumber(val) {
  if (val == null || String(val).trim() === '') return { empty: true, valid: true, value: null };
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return { empty: false, valid: false, value: null };
  return { empty: false, valid: true, value: Math.round(n) };
}

/**
 * Validates and normalizes pricing form input according to the 3-status business rules.
 */
export function validatePricingInput({
  status,
  startingPrice,
  offerPrice,
  groupPrice,
  minGroupSize,
  currency = 'INR',
  priceUnit = 'per_person',
  effectiveDate = '',
  notes = ''
} = {}) {
  const normalizedStatus = normalizePricingStatus(status);
  const normalizedCurrency = normalizeCurrency(currency);
  const normalizedUnit = normalizePriceUnit(priceUnit);
  const errors = [];

  const cleanStarting = parseOptionalPositiveNumber(startingPrice);
  const cleanOffer = parseOptionalPositiveNumber(offerPrice);
  const cleanGroup = parseOptionalPositiveNumber(groupPrice);
  const cleanMinGroup = minGroupSize == null || String(minGroupSize).trim() === ''
    ? { empty: true, valid: true, value: null }
    : { empty: false, valid: Number.isInteger(Number(minGroupSize)) && Number(minGroupSize) >= 1, value: Number(minGroupSize) };

  if (normalizedStatus === PRICING_STATUS.AVAILABLE) {
    if (cleanStarting.empty || !cleanStarting.valid) {
      errors.push('Starting price must be a positive number when status is Available.');
    }
    if (!cleanOffer.empty && !cleanOffer.valid) {
      errors.push('Offer price must be a positive number.');
    }
    if (cleanStarting.valid && !cleanStarting.empty && !cleanOffer.empty && cleanOffer.valid && cleanOffer.value >= cleanStarting.value) {
      errors.push('Offer price must be strictly lower than the starting price.');
    }
  } else if (normalizedStatus === PRICING_STATUS.COMING_SOON) {
    if (!cleanStarting.empty && !cleanStarting.valid) {
      errors.push('Optional starting price must be greater than zero when provided.');
    }
    if (!cleanOffer.empty && !cleanOffer.valid) {
      errors.push('Optional offer price must be greater than zero when provided.');
    }
    if (!cleanStarting.empty && cleanStarting.valid && !cleanOffer.empty && cleanOffer.valid && cleanOffer.value >= cleanStarting.value) {
      errors.push('Optional offer price must be lower than the starting price.');
    }
  }
  // When CLOSED: price is never demanded or validated so historical price can be preserved untouched.

  if (!cleanGroup.empty && !cleanGroup.valid) {
    errors.push('Group price must be a positive number.');
  }
  if (!cleanMinGroup.empty && !cleanMinGroup.valid) {
    errors.push('Minimum group size must be a whole number of at least 1.');
  }
  const cleanDate = String(effectiveDate || '').trim();
  if (cleanDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
    errors.push('Effective date must be YYYY-MM-DD.');
  }
  const cleanNotes = String(notes || '').trim();
  if (cleanNotes.length > 500 || /[<>]/.test(cleanNotes)) {
    errors.push('Pricing notes must be 500 plain characters or fewer without < or >.');
  }

  return {
    ok: errors.length === 0,
    errors,
    normalized: {
      status: normalizedStatus,
      currency: normalizedCurrency,
      priceUnit: normalizedUnit,
      startingPrice: normalizedStatus === PRICING_STATUS.CLOSED ? null : cleanStarting.value,
      offerPrice: normalizedStatus === PRICING_STATUS.CLOSED ? null : cleanOffer.value,
      groupPrice: normalizedStatus === PRICING_STATUS.CLOSED ? null : cleanGroup.value,
      minGroupSize: cleanMinGroup.value,
      effectiveDate: cleanDate || null,
      notes: cleanNotes || null
    }
  };
}
