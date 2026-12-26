/**
 * Trip lifecycle (staging step 52).
 *
 * One status per trip, derived from the existing columns exactly as the server's
 * `trek_lifecycle(treks)` does, so the admin list works before step 52 is run.
 * Changes go only through `admin_set_trek_lifecycle` (catalogue editors +
 * authenticator step-up, audited). The server also refuses booking enquiries
 * for any trip that is not "Booking open", whatever path inserts them.
 */
import { platformClient } from '../services/platform/platformClient.js';
import { isLockedComingSoonTrek } from './pricingRules.js';

export const LIFECYCLE_STATES = [
  { value: 'draft', label: 'Draft', hint: 'Hidden from the website.' },
  { value: 'under_review', label: 'Under review', hint: 'Hidden while someone checks the content and price.' },
  { value: 'published', label: 'Published', hint: 'Listed on the website; booking is not open.' },
  { value: 'booking_open', label: 'Booking open', hint: 'Listed and bookable. Needs an approved price.' },
  { value: 'coming_soon', label: 'Coming soon', hint: 'Listed as Coming Soon; no booking button.' },
  { value: 'temporarily_unavailable', label: 'Temporarily unavailable', hint: 'Listed as closed; no booking.' },
  { value: 'archived', label: 'Archived', hint: 'Removed from the website; history is kept.' }
];

export const LIFECYCLE_LABELS = {
  ...Object.fromEntries(LIFECYCLE_STATES.map((s) => [s.value, s.label])),
  hidden: 'Hidden (switched off)'
};

/** Same rules as public.trek_lifecycle(treks). */
export function deriveTripLifecycle(row) {
  if (!row) return 'draft';
  const pub = row.publication_status || 'published';
  if (pub === 'archived') return 'archived';
  if (pub === 'draft') return 'draft';
  if (pub === 'under_review') return 'under_review';
  if (row.is_active !== true) return 'hidden';
  if (row.availability_status === 'coming_soon') return 'coming_soon';
  if (row.availability_status === 'closed' || row.is_open !== true) return 'temporarily_unavailable';
  if (row.bookable === true && Number(row.price) > 0) return 'booking_open';
  return 'published';
}

/** True when the state needs a price (the server refuses otherwise). */
export function lifecycleNeedsPrice(state) {
  return state === 'booking_open' || state === 'published';
}

export function isMissingLifecycleFunction(err) {
  const msg = String(err?.message || '');
  return err?.code === 'PGRST202' || err?.code === '42883' || /could not find the function|admin_set_trek_lifecycle.*does not exist/i.test(msg);
}

export function describeLifecycleError(err) {
  if (isMissingLifecycleFunction(err)) {
    return 'Changing trip status needs staging step 52. Ask the owner to run 52_TRIP_LIFECYCLE_AND_BOOKING_GUARD_MIGRATION.sql.';
  }
  const msg = String(err?.message || '').trim();
  if (/step-up|privileged/i.test(msg)) return 'Verify your authenticator code (step-up) and try again.';
  if (/mfa|aal2/i.test(msg)) return 'Your authenticator code must be verified in this session first.';
  if (/permission denied/i.test(msg)) return msg.replace(/^.*?permission denied:?\s*/i, 'Permission denied: ');
  return msg || 'The server did not accept this change.';
}

export function validateLifecycleChange({ trekId = null, slug = null, state, reason, price }) {
  if (!LIFECYCLE_STATES.some((s) => s.value === state)) return 'Choose a status.';
  if (
    (isLockedComingSoonTrek(trekId) || isLockedComingSoonTrek(slug)) &&
    (state === 'booking_open' || state === 'published')
  ) {
    return 'Skandagiri is owner-locked to Coming Soon. Bookings and published pricing cannot be enabled from Trip Status without explicit owner approval and code release.';
  }
  const r = String(reason || '').trim();
  if (r.length > 300) return 'The reason must be at most 300 characters.';
  if (/[<>]/.test(r)) return 'The reason must not contain < or >.';
  if (lifecycleNeedsPrice(state) && !(Number(price) > 0)) {
    return 'Set this trip\'s price first (Trip Price Editor). Use Coming soon until the price is approved.';
  }
  return null;
}

/** Calls the server; returns { ok, before, after, warnings }. */
export async function setTripLifecycle(trekId, state, reason) {
  return platformClient.repository.rpc('admin_set_trek_lifecycle', {
    p_trek_id: String(trekId || ''),
    p_state: String(state || ''),
    p_reason: String(reason || '').trim() || null
  });
}
