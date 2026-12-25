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
import {
  DEFAULT_TREK_LEADERS,
  normalizeCertificateName,
  normalizeStarOrNull,
  sanitizeReviewText,
  validateDetailedReviewPayload,
  validateOpenReviewPayload
} from './reviewCompliance.js';
import { validateImageFile, safePathSegment } from './imageValidation.js';

export { NOT_PUBLIC_REASONS, describeModerationResult, DEFAULT_TREK_LEADERS };

export const REVIEW_BUCKET = 'review-photos';
export const REVIEW_MIN_CHARS = 10;
export const REVIEW_MAX_CHARS = 1200;
export const MAX_REVIEW_PHOTOS = 5;

export function validateReviewPhotoCount(count) {
  const n = Number(count) || 0;
  if (n > MAX_REVIEW_PHOTOS) {
    return `A maximum of ${MAX_REVIEW_PHOTOS} photos may be attached to a review.`;
  }
  return null;
}

export const MODERATION_LABELS = {
  pending: { label: 'Pending', tone: 'warning' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'error' },
  needs_clarification: { label: 'Needs clarification', tone: 'sky' },
  changes_requested: { label: 'Needs clarification', tone: 'sky' },
  archived: { label: 'Archived', tone: 'neutral' },
  deleted: { label: 'Deleted', tone: 'error' }
};

/** Client-side mirror of the server checks, for instant feedback only. */
export function validateReviewInput({ rating, body, requireBody = true }) {
  const r = Number(rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) return 'Choose a rating from 1 to 5 stars.';
  const len = String(body || '').trim().length;
  if (requireBody && len < REVIEW_MIN_CHARS) return `Write at least ${REVIEW_MIN_CHARS} characters.`;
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
  const list = Array.isArray(rows) ? rows : [];
  // Sign any approved review photo paths safely in a single batch call.
  const allPaths = list.flatMap((r) => (Array.isArray(r.photo_paths) ? r.photo_paths : [])).filter(Boolean);
  if (!allPaths.length || !platformClient.storage?.createSignedUrls) return list;
  try {
    const urls = await platformClient.storage.createSignedUrls(REVIEW_BUCKET, allPaths, 3600);
    return list.map((r) => ({
      ...r,
      signed_photos: (Array.isArray(r.photo_paths) ? r.photo_paths : []).map((p) => urls?.[p]).filter(Boolean)
    }));
  } catch {
    return list;
  }
}

/** Fetches all approved + consented public reviews across pages (capped at 500 for safety). */
export async function fetchAllPublicReviews({ trekId = null, maxRows = 500 } = {}) {
  const pageSize = 100;
  const out = [];
  const seen = new Set();
  for (let offset = 0; offset < maxRows; offset += pageSize) {
    const batch = await fetchPublicReviews({ trekId, limit: pageSize, offset });
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const r of batch) {
      if (r?.id && seen.has(r.id)) continue;
      if (r?.id) seen.add(r.id);
      out.push(r);
    }
    if (batch.length < pageSize) break;
  }
  return out;
}

/** Public list of approved active trek leaders (no private employee fields). */
export async function fetchPublicTrekLeaders() {
  if (!platformClient.isConfigured()) return DEFAULT_TREK_LEADERS;
  try {
    const { data, error } = await platformClient.repository.list('trek_leaders', {
      select: 'id, slug, display_name, is_active, display_order',
      eq: { is_active: true },
      orderBy: 'display_order',
      ascending: true,
      limit: 50
    });
    if (error || !Array.isArray(data) || !data.length) return DEFAULT_TREK_LEADERS;
    return data;
  } catch {
    return DEFAULT_TREK_LEADERS;
  }
}

/** Validates a leader/campaign QR token on the server without exposing token tables. */
export async function resolveReviewQrToken(token) {
  const clean = String(token || '').trim();
  if (!clean || !platformClient.isConfigured()) return { valid: false };
  try {
    const res = await rpc('resolve_review_qr_token', { p_token: clean }, 'Could not validate QR code.');
    return res || { valid: false };
  } catch {
    return { valid: false };
  }
}

/** Subscribe once to testimonial/review updates via Realtime with automatic debounce & cleanup. */
export function subscribeReviewsRealtime(channelName, onChange) {
  if (!platformClient.isConfigured() || typeof onChange !== 'function') return () => {};
  let timer = null;
  const trigger = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      onChange();
    }, 350);
  };
  const unsub = platformClient.realtime.subscribeTable('testimonials', channelName, trigger);
  return () => {
    if (timer) clearTimeout(timer);
    unsub?.();
  };
}

// Shared, de-duplicated rating summary cache (one request per page load).
let summaryPromise = null;
let summaryCache = null;
const listeners = new Set();
const publicReviewInvalidationListeners = new Set();

const REVIEW_SYNC_CHANNEL = 'anth-reviews-sync';
const REVIEW_SYNC_STORAGE_KEY = 'anth:reviews:updated_at';
let reviewBroadcastChannel = null;
let crossTabListenerAttached = false;

function getReviewBroadcastChannel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!reviewBroadcastChannel) {
    try {
      reviewBroadcastChannel = new BroadcastChannel(REVIEW_SYNC_CHANNEL);
      if (typeof reviewBroadcastChannel.unref === 'function') {
        reviewBroadcastChannel.unref();
      }
    } catch {
      return null;
    }
  }
  return reviewBroadcastChannel;
}

function notifyLocalPublicReviewListeners() {
  publicReviewInvalidationListeners.forEach((fn) => {
    try { fn(); } catch { /* ignore listener errors */ }
  });
}

function ensureCrossTabReviewSync() {
  if (crossTabListenerAttached || typeof window === 'undefined') return;
  crossTabListenerAttached = true;
  const onExternalUpdate = () => {
    summaryPromise = null;
    summaryCache = null;
    loadSummaries();
    notifyLocalPublicReviewListeners();
  };
  const ch = getReviewBroadcastChannel();
  if (ch && typeof ch.addEventListener === 'function') {
    ch.addEventListener('message', (event) => {
      if (event?.data?.type === 'reviews_updated') onExternalUpdate();
    });
  }
  window.addEventListener('storage', (event) => {
    if (event.key === REVIEW_SYNC_STORAGE_KEY && event.newValue) onExternalUpdate();
  });
}

function broadcastPublicReviewInvalidation() {
  const stamp = String(Date.now());
  const ch = getReviewBroadcastChannel();
  if (ch) {
    try { ch.postMessage({ type: 'reviews_updated', at: stamp }); } catch { /* ignore broadcast failures */ }
  }
  if (typeof window !== 'undefined' && window.localStorage) {
    try { window.localStorage.setItem(REVIEW_SYNC_STORAGE_KEY, stamp); } catch { /* ignore quota/privacy errors */ }
  }
}

/** Notify mounted public review lists (homepage Testimonials & TrekReviews) in this tab and other open tabs. */
export function invalidatePublicReviews({ broadcast = true } = {}) {
  notifyLocalPublicReviewListeners();
  if (broadcast) broadcastPublicReviewInvalidation();
}

export function subscribePublicReviewInvalidation(onInvalidate) {
  if (typeof onInvalidate !== 'function') return () => {};
  ensureCrossTabReviewSync();
  publicReviewInvalidationListeners.add(onInvalidate);
  return () => { publicReviewInvalidationListeners.delete(onInvalidate); };
}

export const DELETE_REVIEW_REASONS = [
  'Test review',
  'Duplicate review',
  'Spam or misleading content',
  'Inappropriate content',
  'Customer-requested removal',
  'Other'
];

export function invalidateRatingSummaries() {
  summaryPromise = null;
  summaryCache = null;
  loadSummaries();
  invalidatePublicReviews();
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

/**
 * The signed-in user's own reviews.
 * Prefers SECURITY DEFINER RPC get_my_reviews() (01_PROD / Step 104) so direct
 * testimonials_self_read can be dropped without exposing internal_moderation_notes.
 * Falls back to explicit safe-column read ONLY when the RPC is not yet deployed.
 */
export async function fetchMyReviews(userId) {
  if (!userId) return [];
  if (!platformClient.isConfigured()) throw new Error('Reviews are unavailable while the site is offline.');
  try {
    const rows = await platformClient.repository.rpc('get_my_reviews', {});
    return Array.isArray(rows) ? rows : [];
  } catch (err) {
    const msg = String(err?.message || '');
    const isMissingRpc = /function .* does not exist|PGRST202|Could not find the function/i.test(msg);
    if (!isMissingRpc) throw friendly(err, 'Could not load your reviews.');
  }
  const { data, error } = await platformClient.repository.list('testimonials', {
    select: 'id, booking_id, trek_id, rating, body, moderation_status, moderation_reason, is_published, permission_granted, submitted_at, updated_at',
    eq: { user_id: userId },
    orderBy: 'created_at',
    ascending: false,
    limit: 100
  });
  if (error) throw friendly(error, 'Could not load your reviews.');
  return (Array.isArray(data) ? data : []).filter((r) => r && r.moderation_status !== 'deleted' && !r.deleted_at);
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
  invalidateRatingSummaries();
  return res;
}

export async function deleteMyReview(reviewId) {
  const res = await rpc('delete_my_trek_review', { p_review_id: reviewId }, 'Your review could not be deleted.');
  if (!res?.deleted) throw new Error('The server did not confirm deletion.');
  invalidateRatingSummaries();
  return res;
}

// ── Admin ────────────────────────────────────────────────────────────────────

export const MODERATION_DECISIONS = {
  approve: { label: 'Approve', needsReason: false },
  approve_with_offline_permission: { label: 'Approve & record written permission', needsReason: true },
  publish: { label: 'Publish', needsReason: false },
  unpublish: { label: 'Unpublish', needsReason: false },
  needs_clarification: { label: 'Needs clarification', needsReason: true },
  request_changes: { label: 'Request changes', needsReason: true },
  archive: { label: 'Archive', needsReason: false },
  reject: { label: 'Reject', needsReason: true },
  revoke_permission: { label: 'Revoke publication permission', needsReason: true },
  record_offline_permission: { label: 'Record written permission', needsReason: true }
};

export async function fetchReviewSubmissionPolicy() {
  if (!platformClient.isConfigured()) {
    return {
      require_customer_login_for_reviews: false,
      server_configured: false,
      unavailable_reason: 'offline'
    };
  }
  try {
    const res = await rpc('get_review_submission_policy', {}, 'Could not load review policy.');
    const submissionAvailable = res?.submission_available === undefined
      ? true
      : Boolean(res.submission_available);
    return {
      require_customer_login_for_reviews: Boolean(res?.require_customer_login_for_reviews),
      updated_at: res?.updated_at || null,
      schema_version: res?.schema_version || null,
      server_configured: submissionAvailable,
      unavailable_reason: submissionAvailable ? null : 'migration_pending'
    };
  } catch (err) {
    const msg = String(err?.message || '');
    const isMigrationPending = /database migration pending|does not exist|PGRST202|Could not find the function/i.test(msg);
    return {
      require_customer_login_for_reviews: false,
      server_configured: false,
      unavailable_reason: isMigrationPending ? 'migration_pending' : 'unreachable',
      error: msg || 'Could not reach the review service.'
    };
  }
}

export async function adminSetReviewLoginRequirement(required, reason) {
  const res = await rpc('admin_set_review_login_requirement', {
    p_required: Boolean(required),
    p_reason: String(reason || '').trim() || 'Admin updated review login requirement'
  }, 'Could not update review login policy (Step 98 SQL required).');
  if (!res?.ok) throw new Error('The server did not confirm the policy change.');
  return res;
}

export async function adminVerifyReviewStatus({ reviewId, identityVerified, participationVerified, internalNotes = '' }) {
  const res = await rpc('admin_verify_review_status', {
    p_review_id: reviewId,
    p_identity_verified: identityVerified,
    p_participation_verified: participationVerified,
    p_internal_notes: sanitizeReviewText(internalNotes, 500) || null
  }, 'Could not update verification status.');
  if (!res?.ok) throw new Error('The server did not confirm the verification update.');
  invalidatePublicReviews();
  return res;
}

export async function adminUpdateReviewCertificateDetails({ reviewId, certificateName, approvalStatus, reason }) {
  const res = await rpc('admin_update_review_certificate_details', {
    p_review_id: reviewId,
    p_certificate_name: normalizeCertificateName(certificateName) || null,
    p_approval_status: approvalStatus || 'pending',
    p_reason: sanitizeReviewText(reason, 300) || null
  }, 'Could not update certificate details.');
  if (!res?.ok) throw new Error('The server did not confirm certificate update.');
  return res;
}

export async function submitOpenReview(payload) {
  const problem = validateOpenReviewPayload(payload);
  if (problem) throw new Error(problem);
  if (Array.isArray(payload?.photo_paths)) {
    const photoErr = validateReviewPhotoCount(payload.photo_paths.length);
    if (photoErr) throw new Error(photoErr);
  }
  const idempotencyKey = payload.idempotency_key || (
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `rev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const cleanPayload = {
    ...payload,
    idempotency_key: idempotencyKey,
    customer_name: sanitizeReviewText(payload.customer_name, 120),
    email: String(payload.email ?? '').trim().toLowerCase(),
    trek_id: payload.trek_id || null,
    trek_name: sanitizeReviewText(payload.trek_name, 160),
    rating: Number(payload.rating),
    trek_experience_rating: normalizeStarOrNull(payload.trek_experience_rating),
    trek_leader_rating: normalizeStarOrNull(payload.trek_leader_rating),
    transportation_rating: normalizeStarOrNull(payload.transportation_rating),
    coordination_rating: normalizeStarOrNull(payload.coordination_rating),
    safety_rating: normalizeStarOrNull(payload.safety_rating),
    enjoyed_most: sanitizeReviewText(payload.enjoyed_most, 600),
    could_improve: sanitizeReviewText(payload.could_improve, 600),
    body: sanitizeReviewText(payload.body, REVIEW_MAX_CHARS),
    overall_review: sanitizeReviewText(payload.body, REVIEW_MAX_CHARS),
    certificate_full_name: normalizeCertificateName(payload.certificate_full_name) || null,
    certificate_email: String(payload.certificate_email ?? payload.email ?? '').trim().toLowerCase() || null,
    permission_granted: Boolean(payload.permission_granted),
    public_name_consent: Boolean(payload.public_name_consent),
    marketing_consent: Boolean(payload.marketing_consent),
    website_url: String(payload.website_url || '')
  };
  const res = await rpc('submit_open_trek_review', { p_payload: cleanPayload }, 'Your review could not be submitted.');
  if (!res?.ok || !res?.review_id) throw new Error('The server did not confirm your review.');
  return res;
}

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
  if (!reviewId) throw new Error('Missing review identifier — refresh the list and try again.');
  const cleanReason = String(reason || '').trim();
  if (cleanReason.length < 5 || cleanReason.length > 500) {
    throw new Error('A deletion reason of 5–500 characters is required.');
  }
  try {
    const res = await rpc('admin_delete_trek_review', { p_review_id: reviewId, p_reason: cleanReason }, 'Delete failed.');
    if (!res?.deleted) throw new Error('The server did not confirm deletion.');
    invalidateRatingSummaries();
    return res;
  } catch (err) {
    const msg = String(err?.message || '');
    if (/review not found|P0002|0 rows|unavailable/i.test(msg)) {
      const wrapped = new Error('This review is no longer available (it may have already been deleted or updated in another session). The list has been refreshed.');
      wrapped.code = 'REVIEW_NOT_FOUND';
      throw wrapped;
    }
    throw err;
  }
}

/**
 * Fetch deleted reviews audit history (authorized moderators only).
 * Prefers Step 110 RPC `admin_get_deleted_reviews()`; falls back cleanly to
 * `audit_log` rows (`entity='testimonials'`, `action='review_deleted'`) when
 * Step 110 soft-delete columns are not yet deployed.
 */
export async function fetchDeletedReviewsAudit() {
  if (!platformClient.isConfigured()) return [];
  try {
    const rows = await platformClient.repository.rpc('admin_get_deleted_reviews', {});
    return Array.isArray(rows) ? rows : [];
  } catch (err) {
    const msg = String(err?.message || '');
    const missing = /function .* does not exist|PGRST202|Could not find the function/i.test(msg);
    if (!missing) throw friendly(err, 'Could not load deleted reviews history.');
  }
  const { data, error } = await platformClient.repository.list('audit_log', {
    select: 'id, actor, action, entity, entity_id, meta, created_at',
    eq: { entity: 'testimonials', action: 'review_deleted' },
    orderBy: 'created_at',
    ascending: false,
    limit: 100
  });
  if (error) throw friendly(error, 'Could not load deletion audit log.');
  return (Array.isArray(data) ? data : []).map((row) => ({
    review_id: row.entity_id,
    deleted_at: row.created_at,
    deleted_by: row.actor,
    trek_id: row.meta?.trek_id || null,
    source: row.meta?.source || null,
    deletion_reason: row.meta?.reason || 'Recorded in audit log',
    deletion_comment: null,
    mode: 'hard_deleted_audit'
  }));
}

/** Add an editorial testimonial via audited, MFA-enforced RPC (no direct table INSERT). */
export async function adminAddEditorialTestimonial({ reviewerName, trekId = null, rating, body, reviewDate = null }) {
  const problem = validateReviewInput({ rating: Number(rating), body, requireBody: true });
  if (problem) throw new Error(problem);
  const cleanName = sanitizeReviewText(reviewerName, 60);
  if (cleanName.length < 2) throw new Error('Reviewer name is required.');
  const res = await rpc('admin_add_editorial_testimonial', {
    p_payload: {
      reviewer_name: cleanName,
      trek_id: trekId || null,
      rating: Number(rating),
      body: sanitizeReviewText(body, REVIEW_MAX_CHARS),
      review_date: reviewDate || null
    }
  }, 'Could not add editorial testimonial.');
  if (!res?.ok || !res?.review_id) throw new Error('The server did not confirm the editorial testimonial.');
  invalidateRatingSummaries();
  return res;
}

export async function uploadReviewPhoto({ userId, file }) {
  if (!userId) throw new Error('Sign in before uploading photos.');
  if (!platformClient.isConfigured()) throw new Error('Photo upload unavailable offline.');
  const { ext, mime } = await validateImageFile(file);
  const uidSeg = safePathSegment(String(userId), 'user');
  const fileId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `reviews/${uidSeg}/${fileId}.${ext}`;
  const res = typeof platformClient.storage.uploadToPath === 'function'
    ? await platformClient.storage.uploadToPath(REVIEW_BUCKET, path, file, mime)
    : await platformClient.storage.uploadImage(REVIEW_BUCKET, `reviews/${uidSeg}`, file);
  if (res?.error) throw new Error(res.error.message || 'Could not upload review photo.');
  return res?.path || path;
}

export async function submitDetailedReview(payload) {
  const err = validateDetailedReviewPayload(payload);
  if (err) throw new Error(err);
  if (Array.isArray(payload?.photo_paths)) {
    const photoErr = validateReviewPhotoCount(payload.photo_paths.length);
    if (photoErr) throw new Error(photoErr);
  }
  const idempotencyKey = payload.idempotency_key || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `rev-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const cleanPayload = {
    ...payload,
    idempotency_key: idempotencyKey,
    rating: Number(payload.rating),
    body: sanitizeReviewText(payload.body, REVIEW_MAX_CHARS),
    bus_rating: normalizeStarOrNull(payload.bus_rating),
    homestay_rating: normalizeStarOrNull(payload.homestay_rating),
    jeep_rating: normalizeStarOrNull(payload.jeep_rating),
    trek_leader_rating: normalizeStarOrNull(payload.trek_leader_rating),
    food_rating: normalizeStarOrNull(payload.food_rating),
    bus_feedback: sanitizeReviewText(payload.bus_feedback, 500),
    homestay_feedback: sanitizeReviewText(payload.homestay_feedback, 500),
    jeep_feedback: sanitizeReviewText(payload.jeep_feedback, 500),
    trek_leader_feedback: sanitizeReviewText(payload.trek_leader_feedback, 500),
    food_feedback: sanitizeReviewText(payload.food_feedback, 500),
    general_suggestion: sanitizeReviewText(payload.general_suggestion, 600)
  };
  const res = await rpc('submit_detailed_trek_review', { p_payload: cleanPayload }, 'Your review could not be submitted.');
  if (!res?.ok || !res?.review_id) throw new Error('The server did not confirm your review.');
  return res;
}

export async function fetchAdminReviewOverview() {
  return rpc('admin_get_review_overview', {}, 'Could not load review metrics.');
}

export async function moderateReviewPhotos(reviewId, photoStatus, reason) {
  const res = await rpc('admin_moderate_review_photos', {
    p_review_id: reviewId,
    p_photo_status: photoStatus,
    p_reason: reason ? String(reason).trim() : null
  }, 'Could not update photo moderation status.');
  if (!res?.ok) throw new Error('Photo moderation failed.');
  invalidatePublicReviews();
  return res;
}

export async function adminUpsertTrekLeader({ id = null, displayName, isActive = true, displayOrder = 100 }) {
  return rpc('admin_upsert_trek_leader', {
    p_id: id,
    p_display_name: displayName,
    p_is_active: isActive,
    p_display_order: displayOrder
  }, 'Could not save trek leader.');
}

export async function adminListReviewQrTokens() {
  const { data, error } = await platformClient.repository.list('review_qr_tokens', {
    select: 'id, token_prefix, token_type, trek_leader_id, campaign_slug, label, is_active, expires_at, revoked_at, created_at',
    orderBy: 'created_at',
    ascending: false,
    limit: 200
  });
  if (error) throw friendly(error, 'Could not load QR tokens.');
  return data || [];
}

export async function adminIssueReviewQrToken({ leaderId = null, tokenType = 'leader', campaignSlug = null, label = null, revokeExisting = false, expiresInDays = 365 }) {
  return rpc('admin_issue_review_qr_token', {
    p_leader_id: leaderId,
    p_token_type: tokenType,
    p_campaign_slug: campaignSlug,
    p_label: label,
    p_revoke_existing: revokeExisting,
    p_expires_in_days: expiresInDays
  }, 'Could not generate QR token.');
}

export async function adminRevokeReviewQrToken(tokenId, reason = 'Admin revoked') {
  return rpc('admin_revoke_review_qr_token', { p_token_id: tokenId, p_reason: reason }, 'Could not revoke QR token.');
}

export async function adminExportCertificateReviews(trekId = null) {
  const rows = await rpc('admin_export_certificate_reviews', { p_trek_id: trekId }, 'Could not export certificate data.');
  return Array.isArray(rows) ? rows : [];
}

export async function attachAdminReviewPhotoUrls(reviews = []) {
  const paths = reviews.flatMap((r) => (Array.isArray(r.photo_paths) ? r.photo_paths : [])).filter(Boolean);
  if (!paths.length || !platformClient.storage?.createSignedUrls) return reviews;
  try {
    const urls = await platformClient.storage.createSignedUrls(REVIEW_BUCKET, paths, 3600);
    return reviews.map((r) => ({
      ...r,
      signed_photos: (Array.isArray(r.photo_paths) ? r.photo_paths : []).map((p) => ({ path: p, url: urls?.[p] || null })).filter((x) => x.url)
    }));
  } catch {
    return reviews;
  }
}
