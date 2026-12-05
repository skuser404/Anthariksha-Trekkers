/**
 * Public lead forms (enquiries, contact, newsletter) must never show raw database or API
 * error text to visitors: it discloses schema details (table, column and constraint names)
 * and is not actionable. Map known cases to plain guidance; everything else is generic.
 * Pure function, unit-tested in scripts/test_security.mjs.
 */
export const LEAD_LIMITS = Object.freeze({ nameMin: 2, nameMax: 80, phoneMin: 7, phoneMax: 20, requestMax: 1200 });

// Digits with optional leading +, spaces, dashes, dots and brackets; 7–20 characters in total.
const PHONE_RX = /^\+?[0-9 ()./-]{7,20}$/;

export function validLeadPhone(raw) {
  const value = String(raw || '').trim();
  return PHONE_RX.test(value) && (value.match(/\d/g) || []).length >= 7;
}

/** True when PostgREST reports a column that this database does not have yet (schema not migrated). */
export function isMissingColumnError(error) {
  const code = String(error?.code || '');
  return code === 'PGRST204' || code === '42703';
}

export function friendlyLeadFormError(error) {
  if (!error) return null;
  const code = String(error.code || '');
  const message = String(error.message || '');
  if (code === 'ANTH429' || code === 'PGRST' || Number(error.status) === 429 || /too many requests/i.test(message)) {
    return 'Too many requests were sent from here. Please wait a few minutes and try again, or message us on WhatsApp.';
  }
  if (code === '23514' || code === '23502' || code === '22001' || code === '22P02') {
    return `Please check your details: name ${LEAD_LIMITS.nameMin}–${LEAD_LIMITS.nameMax} characters and a valid phone / WhatsApp number (${LEAD_LIMITS.phoneMin}–${LEAD_LIMITS.phoneMax} characters).`;
  }
  return 'We could not send your request right now. Please try again in a few minutes, or message us on WhatsApp.';
}
