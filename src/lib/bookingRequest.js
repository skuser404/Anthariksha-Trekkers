// Booking form: structured contact choice and consent. Pure functions, unit-tested in
// scripts/test_consolidated_remediation.mjs.
//
// The follow-up channel, the WhatsApp number and the consents are separate fields sent to
// customer_submit_booking_request (staging steps 68 + 70). They are never written into the
// customer's special requests text.

import { POLICY_VERSIONS } from '../config/complianceConfig.js';

/**
 * Version of the WhatsApp consent wording shown in the booking form. Recorded with each consent
 * (step 68 whatsapp_consents.consent_version). Change it whenever that wording changes.
 */
export const WHATSAPP_CONSENT_VERSION = `booking-form-wa.${POLICY_VERSIONS.privacy}`;

/**
 * Phone number in E.164 form, with the same rules as the server (_e164, step 68):
 * Indian mobiles must be +91 followed by 10 digits starting 6–9; "98765 43210", "098765 43210",
 * "91 98765 43210" and "+91 98765 43210" all give +919876543210; other countries need their
 * country code. Returns { valid, e164, error }.
 */
export function toE164(raw, defaultCountryCode = '+91') {
  let v = String(raw || '').replace(/[\s().-]/g, '');
  if (!v) return { valid: false, e164: '', error: 'Enter a WhatsApp mobile number.' };
  if (/^00[1-9]\d{7,14}$/.test(v)) v = `+${v.slice(2)}`;
  else if (!v.startsWith('+')) {
    if (defaultCountryCode === '+91') {
      if (/^[6-9]\d{9}$/.test(v)) v = `+91${v}`;
      else if (/^0[6-9]\d{9}$/.test(v)) v = `+91${v.slice(1)}`;
      else if (/^91[6-9]\d{9}$/.test(v)) v = `+${v}`;
    } else {
      v = `${defaultCountryCode}${v.replace(/^0+/, '')}`;
    }
  }
  if (!/^\+[1-9]\d{7,14}$/.test(v)) {
    return { valid: false, e164: '', error: 'Enter a valid mobile number with its country code.' };
  }
  if (v.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(v)) {
    return { valid: false, e164: '', error: 'Indian mobile numbers have 10 digits and start with 6, 7, 8 or 9.' };
  }
  return { valid: true, e164: v, error: null };
}

/** Form-level checks for the contact choice. Returns an errors object (empty when valid). */
export function contactChoiceErrors(form, { serviceConsent = false } = {}) {
  const errors = {};
  if (form.preferredChannel !== 'whatsapp' && form.preferredChannel !== 'email') {
    errors.preferredChannel = 'Choose WhatsApp or email.';
    return errors;
  }
  if (form.preferredChannel === 'whatsapp') {
    const wa = toE164(String(form.whatsappNumber || '').trim() || String(form.contactPhone || '').trim(), form.whatsappCountryCode || '+91');
    if (!wa.valid) errors.whatsappNumber = wa.error;
    if (!serviceConsent) errors.whatsappServiceConsent = 'Tick the box to get messages about this booking on WhatsApp, or choose email.';
  }
  return errors;
}

/**
 * Body for customer_submit_booking_request(p_request jsonb). Essential booking messages
 * (service consent) and offers (marketing consent) are separate; marketing is only what the
 * customer ticked. Special requests carry the customer's own text only.
 */
export function buildBookingRequest({ trek, form, travellerDetails = [], clientRequestId, couponCode = null,
  serviceConsent = false, marketingConsent = false }) {
  const whatsapp = form.preferredChannel === 'whatsapp';
  const rawVariant = form.packageVariant == null || form.packageVariant === ''
    ? null
    : String(form.packageVariant).trim().toLowerCase();
  const packageVariant = rawVariant === 'with_transport' || rawVariant === 'without_transport' ? rawVariant : null;
  const transportPref = packageVariant === 'without_transport'
    ? 'self_arrival'
    : (form.transportPref || 'group_coach');
  const wa = whatsapp || marketingConsent
    ? toE164(String(form.whatsappNumber || '').trim() || String(form.contactPhone || '').trim(), form.whatsappCountryCode || '+91')
    : { valid: false, e164: '' };
  return {
    trek_id: trek?.id || null,
    trek_name: String(trek?.name || trek?.title || form.trekName || '').trim() || null,
    customer_name: String(form.customerName || '').trim(),
    customer_email: String(form.customerEmail || '').trim().toLowerCase(),
    contact_phone: String(form.contactPhone || '').trim(),
    departure_date: form.departureDate || null,
    traveller_count: Number(form.travellerCount || 1),
    traveller_details: travellerDetails,
    pickup_location: String(form.pickupLocation || '').trim() || null,
    accommodation_pref: form.accommodationPref || 'standard',
    transport_pref: transportPref,
    package_variant: packageVariant,
    emergency_contact: String(form.emergencyContact || '').trim() || null,
    special_requests: String(form.specialRequests || '').trim() || null,
    terms_version: POLICY_VERSIONS.terms,
    privacy_version: POLICY_VERSIONS.privacy,
    client_request_id: clientRequestId,
    coupon_code: String(couponCode || '').trim().toUpperCase() || null,
    contact_channel: whatsapp ? 'whatsapp' : 'email',
    whatsapp_number: wa.valid ? wa.e164 : null,
    whatsapp_service_consent: whatsapp && Boolean(serviceConsent),
    // Offers on WhatsApp only when the customer ticked the optional box and gave a valid number.
    whatsapp_marketing_consent: Boolean(marketingConsent) && wa.valid,
    consent_version: WHATSAPP_CONSENT_VERSION,
  };
}

/** True when the error means the server function is not installed in this database. */
export const isMissingRpc = (err) =>
  Boolean(err) && (err.code === 'PGRST202' || err.code === '42883' || /could not find the function/i.test(err.message || ''));
