/**
 * Reviews & ratings client.
 *
 * Every write goes through SECURITY DEFINER RPCs (migration 12) that check
 * booking ownership, eligibility, moderation rights and consent on the server.
 * Nothing here decides who may review or what is public — the UI only mirrors
 * server rules for friendly messages.
 */
import { useEffect, useState } from 'react';
import { platformClient } from '../services/platform/platformClient.js';
import { NOT_PUBLIC_REASONS, describeModerationResult } from './reviewModeration.js';

export { NOT_PUBLIC_REASONS, describeModerationResult };

export const REVIEW_MIN_CHARS = 10;
export const REVIEW_MAX_CHARS = 600;

export const MODERATION_LABELS = {
  pending: { label: 'Awaiting moderation', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'error' },
  changes_requested: { label: 'Changes requested', tone: 'sky' }
};

/** Client-side mirror of the server checks, for instant feedback only. */
export function validateReviewInput({ rating, body }) {
  const r = Number(rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) return 'Choose a rating from 1 to 5 stars.';
  const len = String(body || '').trim().length;
  if (len < REVIEW_MIN_CHARS) return `Write at least ${REVIEW_MIN_CHARS} characters.`;
  if (len > REVIEW_MAX_CHARS) return `Keep your review under ${REVIEW_MAX_CHARS} characters.`;
  return null;
}

function friendly(err, fallback) {
  const msg = String(err?.message || '').trim();
  if (!msg) return new Error(fallback);
  if (/function .* does not exist|PGRST202|Could not find the function/i.test(msg)) {
    return new Error('Reviews are not available yet on this environment (database migration pending).');
  }
  if (/JWT|not authenticated|sign in/i.test(msg) && !/review/i.test(msg)) return new Error('Please sign in again.');
  return new Error(msg);
}

async function rpc(name, params, fallback) {
  if (!platformClient.isConfigured()) throw new Error('Reviews are unavailable while the site is offline.');
  try {
    return await platformClient.repository.rpc(name, params);
  } catch (err) {
    throw friendly(err, fallback);
  }
}

// ── Public ───────────────────────────────────────────────────────────────────

/** { [trekId]: { average: number, count: number } } from approved + consented reviews only. */
export async function fetchRatingSummaries() {
  const rows = await rpc('get_trek_rating_summary', { p_trek_id: null }, 'Could not load ratings.');
  const map = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    const count = Number(row.review_count) || 0;
    const average = Number(row.average_rating);
    if (row.trek_id && count > 0 && Number.isFinite(average)) map[row.trek_id] = { average, count };
  }
  return map;
}

export async function fetchPublicReviews({ trekId = null, limit = 24, offset = 0 } = {}) {
  const rows = await rpc('get_public_trek_reviews', { p_trek_id: trekId, p_limit: limit, p_offset: offset }, 'Could not load reviews.');
  return Array.isArray(rows) ? rows : [];
}

// Shared, de-duplicated rating summary cache (one request per page load).
let summaryPromise = null;
let summaryCache = null;
const listeners = new Set();

export function invalidateRatingSummaries() {
  summaryPromise = null;
  summaryCache = null;
  loadSummaries();
}

function loadSummaries() {
  if (!summaryPromise) {
    summaryPromise = fetchRatingSummaries()
      .then((map) => { summaryCache = map; return map; })
      .catch(() => { summaryCache = {}; return {}; }) // ratings simply don't show; never invented
      .finally(() => { listeners.forEach((fn) => fn(summaryCache)); });
  }
  return summaryPromise;
}

/** Hook: rating summaries keyed by trek id ({} until loaded or when unavailable). */
export function useTrekRatingSummaries() {
  const [map, setMap] = useState(() => summaryCache || {});
  useEffect(() => {
    if (!platformClient.isConfigured()) return undefined;
    const onChange = (m) => setMap(m || {});
    listeners.add(onChange);
    if (summaryCache) setMap(summaryCache);
    else loadSummaries();
    return () => { listeners.delete(onChange); };
  }, []);
  return map;
}

// ── Customer ─────────────────────────────────────────────────────────────────

/** Eligible bookings (confirmed + past trek date) with any existing review status. */
export async function fetchMyReviewEligibility() {
  const rows = await rpc('get_my_review_eligibility', {}, 'Could not check which treks you can review.');
  return Array.isArray(rows) ? rows : [];
}

/** The signed-in user's own reviews (RLS: testimonials_self_read). */
export async function fetchMyReviews(userId) {
  if (!userId) return [];
  const { data, error } = await platformClient.repository.list('testimonials', {
    select: 'id, booking_id, trek_id, rating, body, moderation_status, moderation_reason, is_published, permission_granted, submitted_at, updated_at',
    eq: { user_id: userId },
    orderBy: 'created_at',
    ascending: false,
    limit: 100
  });
  if (error) throw friendly(error, 'Could not load your reviews.');
  return data || [];
}

export async function submitReview({ bookingId, rating, body, permissionGranted, displayName }) {
  const problem = validateReviewInput({ rating, body });
  if (problem) throw new Error(problem);
  const res = await rpc('submit_trek_review', {
    p_booking_id: bookingId,
    p_rating: Number(rating),
    p_body: String(body).trim(),
    p_permission_granted: Boolean(permissionGranted),
    p_display_name: displayName ? String(displayName).trim().slice(0, 60) : null
  }, 'Your review could not be submitted.');
  if (!res?.ok || !res?.review_id) throw new Error('The server did not confirm your review. Please try again.');
  return res;
}

export async function updateMyReview({ reviewId, rating, body }) {
  const problem = validateReviewInput({ rating, body });
  if (problem) throw new Error(problem);
  const res = await rpc('update_my_trek_review', {
    p_review_id: reviewId,
    p_rating: Number(rating),
    p_body: String(body).trim()
  }, 'Your review could not be updated.');
  if (!res?.ok) throw new Error('The server did not confirm the update.');
  return res;
}

export async function setMyReviewPermission(reviewId, granted) {
  const res = await rpc('set_my_review_permission', { p_review_id: reviewId, p_granted: Boolean(granted) }, 'Could not change publication permission.');
  if (!res?.ok) throw new Error('The server did not confirm the permission change.');
  return res;
}

export async function deleteMyReview(reviewId) {
  const res = await rpc('delete_my_trek_review', { p_review_id: reviewId }, 'Your review could not be deleted.');
  if (!res?.deleted) throw new Error('The server did not confirm deletion.');
  return res;
}

// ── Admin ────────────────────────────────────────────────────────────────────

export const MODERATION_DECISIONS = {
  approve: { label: 'Approve', needsReason: false },
  approve_with_offline_permission: { label: 'Approve & record written permission', needsReason: true },
  publish: { label: 'Publish', needsReason: false },
  unpublish: { label: 'Unpublish', needsReason: false },
  request_changes: { label: 'Request changes', needsReason: true },
  reject: { label: 'Reject', needsReason: true },
  revoke_permission: { label: 'Revoke publication permission', needsReason: true },
  record_offline_permission: { label: 'Record written permission', needsReason: true }
};

export async function moderateReview(reviewId, decision, reason) {
  const res = await rpc('moderate_trek_review', {
    p_review_id: reviewId,
    p_decision: decision,
    p_reason: reason ? String(reason).trim() : null
  }, 'Moderation failed.');
  if (!res?.ok) throw new Error('The server did not confirm the moderation decision.');
  invalidateRatingSummaries();
  return res;
}

/** Correct the trek of an editorial testimonial (booking-verified reviews stay on their booking's trek). */
export async function setReviewTrek(reviewId, trekId, reason) {
  const res = await rpc('admin_set_review_trek', {
    p_review_id: reviewId,
    p_trek_id: trekId || null,
    p_reason: String(reason || '').trim()
  }, 'Could not change the trek.');
  if (!res?.ok) throw new Error('The server did not confirm the trek change.');
  invalidateRatingSummaries();
  return res;
}

export async function adminDeleteReview(reviewId, reason) {
  const res = await rpc('admin_delete_trek_review', { p_review_id: reviewId, p_reason: String(reason || '').trim() }, 'Delete failed.');
  if (!res?.deleted) throw new Error('The server did not confirm deletion.');
  invalidateRatingSummaries();
  return res;
}
