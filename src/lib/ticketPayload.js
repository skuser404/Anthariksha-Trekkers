// Helpers for the admin ticket form (admin_create_ticket). Pure functions, unit-tested in
// scripts/test_ticket_payload.mjs.

/** Select value for "a trip that is not in the catalogue". Never sent to the server. */
export const CUSTOM_TRIP = '__custom_trip__';

/**
 * Trips the form may offer. bookings.trek_id references treks(id), so when the database list is
 * available it is the only source; the bundled list is a fallback for when it could not load.
 */
export function catalogueForTickets(staticTreks = [], dbTreks = []) {
  const db = (dbTreks || []).filter((t) => t && t.id);
  const source = db.length
    ? db.map((t) => ({ id: t.id, name: t.name || t.id, priceInr: t.price_inr ?? t.price ?? null }))
    : (staticTreks || []).filter((t) => t && t.id).map((t) => ({ id: t.id, name: t.name || t.id, priceInr: t.priceInr ?? null }));
  return { list: source.sort((a, b) => a.name.localeCompare(b.name)), fromDatabase: db.length > 0 };
}

/**
 * The trip part of the payload. A catalogue trip sends its trek_id; a custom trip sends no trek_id
 * and a trip name of 3 to 160 characters (the server checks the same rule).
 */
export function ticketTrip(form, list = []) {
  const name = String(form?.trek_name || '').trim();
  if (form?.trek_id === CUSTOM_TRIP) {
    if (name.length < 3 || name.length > 160) return { error: 'Enter the custom trip name (3 to 160 characters).' };
    return { trek_id: null, trek_name: name, custom: true };
  }
  const id = String(form?.trek_id || '').trim();
  if (!id) return { error: 'Choose a trip, or choose "Custom trip" and enter its name.' };
  if (list.length && !list.some((t) => t.id === id)) return { error: 'Choose a trip from the list.' };
  return { trek_id: id, trek_name: name || id, custom: false };
}

/** RFC 4122 version 4 id. admin_create_ticket casts client_request_id to uuid. */
export function newRequestId(cryptoImpl = globalThis.crypto) {
  if (cryptoImpl?.randomUUID) return cryptoImpl.randomUUID();
  const b = new Uint8Array(16);
  if (cryptoImpl?.getRandomValues) cryptoImpl.getRandomValues(b);
  else for (let i = 0; i < 16; i += 1) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Plain-language message for a failed admin_create_ticket call. */
export function explainTicketError(err, { custom = false } = {}) {
  const code = err?.code || '';
  const msg = String(err?.message || '');
  if (code === '23503' || /foreign key/i.test(msg)) {
    return custom
      ? 'Custom trips need database update 78, which is not installed here yet. Choose a listed trip for now.'
      : 'That trip is not in the database catalogue. Choose a listed trip.';
  }
  if (code === '23502' && /status/i.test(msg)) {
    return 'Ticket creation needs database update 70 (ticket retry fix), which is not installed here yet.';
  }
  if (code === '42501') return 'You do not have permission to create tickets (booking admin with MFA required).';
  return msg || 'Could not create the ticket.';
}
