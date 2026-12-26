/**
 * Consent-Aware Analytics & Conversion Tracking Foundation.
 *
 * STRICT SAFETY RULES:
 * - NO live GA4, GTM, Meta Pixel, or Google Ads IDs are configured or loaded.
 * - Optional tracking runs ONLY when explicit analytics consent is granted
 *   via src/lib/consent.js (`hasConsent('analytics')`).
 * - Strict payload allowlist + PII scrubber rejects emails, phone numbers,
 *   PAN, Aadhaar, tokens, card details, and customer names.
 * - Built-in deduplication prevents double-firing of identical events.
 */
import { POLICY_VERSIONS } from '../config/complianceConfig.js';
import { normalizeConsent } from './consentCore.js';

function isAnalyticsConsentGranted() {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    const raw = window.localStorage.getItem('anth:consent:v1');
    if (!raw) return false;
    const expected = window.sessionStorage?.getItem('anth:consent:server-version') || POLICY_VERSIONS.cookies;
    return normalizeConsent(JSON.parse(raw), expected)?.analytics === true;
  } catch {
    return false;
  }
}

export const ANALYTICS_EVENTS = Object.freeze([
  'page_view',
  'trek_detail_view',
  'search_filter',
  'enquiry_initiated',
  'whatsapp_cta_click',
  'booking_initiated',
  'participant_details_completed',
  'payment_initiated',
  'payment_verified_success',
  'booking_confirmed',
  'booking_abandoned',
  'booking_cancelled',
  'refund_processed',
  'feedback_submitted',
]);

const ALLOWED_PROPS = new Set([
  'page_path',
  'trek_id',
  'trek_slug',
  'package_variant',
  'region',
  'filter_key',
  'result_count',
  'traveller_count',
  'currency',
  'amount_band',
  'step',
  'source_surface',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
]);

const PII_KEY_RE = /email|phone|mobile|name|pan|aadhaar|passport|card|cvv|otp|token|secret|password|address/i;
const PII_VALUE_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b|\b[A-Z]{5}\d{4}[A-Z]\b|\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b|(?<!\d)(?:\+91[\s-]?)?[6-9]\d{9}(?!\d)|\beyJ[A-Za-z0-9_-]{10,}/i;

const recentEvents = new Map();
const localBuffer = [];
const MAX_BUFFER = 100;
const DEFAULT_DEDUP_MS = 3000;

/** Extracts safe non-PII UTM parameters from a URL search string. */
export function extractUtmAttribution(search = '') {
  const sp = new URLSearchParams(String(search || ''));
  const out = {};
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
    const val = String(sp.get(key) || '').trim().slice(0, 80);
    if (val && !PII_VALUE_RE.test(val)) out[key] = val;
  }
  return out;
}

/** Validates & strips non-allowlisted or PII-bearing fields from event props. */
export function sanitizeAnalyticsPayload(eventName, props = {}) {
  if (!ANALYTICS_EVENTS.includes(eventName)) {
    return { ok: false, reason: 'unknown_event', props: {} };
  }
  const clean = {};
  const rejected = [];
  for (const [k, v] of Object.entries(props || {})) {
    if (PII_KEY_RE.test(k) || !ALLOWED_PROPS.has(k)) {
      rejected.push(k);
      continue;
    }
    if (v === null || v === undefined || v === '') continue;
    if (typeof v === 'number') {
      if (Number.isFinite(v)) clean[k] = v;
      continue;
    }
    if (typeof v === 'boolean') {
      clean[k] = v;
      continue;
    }
    const s = String(v).trim().slice(0, 120);
    if (PII_VALUE_RE.test(s)) {
      rejected.push(k);
      continue;
    }
    clean[k] = s;
  }
  return { ok: true, props: clean, rejected };
}

/**
 * Tracks one analytics event locally (no external network call).
 * Returns { tracked, reason, event? }.
 */
export function trackEvent(eventName, props = {}, {
  dedupKey = null,
  dedupWindowMs = DEFAULT_DEDUP_MS,
  consentGranted = null,
  debug = false,
  nowMs = Date.now(),
} = {}) {
  const allowed = consentGranted !== null ? Boolean(consentGranted) : isAnalyticsConsentGranted();
  if (!allowed) {
    return { tracked: false, reason: 'consent_not_granted' };
  }

  const sanitized = sanitizeAnalyticsPayload(eventName, props);
  if (!sanitized.ok) {
    return { tracked: false, reason: sanitized.reason };
  }

  const key = dedupKey || `${eventName}:${JSON.stringify(sanitized.props)}`;
  const lastAt = recentEvents.get(key);
  if (lastAt !== undefined && nowMs - lastAt < dedupWindowMs) {
    return { tracked: false, reason: 'duplicate_suppressed' };
  }
  recentEvents.set(key, nowMs);
  if (recentEvents.size > 500) {
    const cutoff = nowMs - Math.max(dedupWindowMs, 60000);
    for (const [k, ts] of recentEvents.entries()) {
      if (ts < cutoff) recentEvents.delete(k);
    }
  }

  const event = {
    event: eventName,
    ts: new Date(nowMs).toISOString(),
    props: sanitized.props,
    rejectedKeys: sanitized.rejected,
  };
  localBuffer.push(event);
  if (localBuffer.length > MAX_BUFFER) localBuffer.shift();

  const debugActive = debug || (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ANALYTICS_DEBUG === 'true');
  if (debugActive && typeof console !== 'undefined') {
    console.info('[analytics:debug]', JSON.stringify(event));
  }
  return { tracked: true, reason: 'recorded_local_only', event };
}

export function getAnalyticsDebugBuffer() {
  return [...localBuffer];
}

export function resetAnalyticsStateForTests() {
  recentEvents.clear();
  localBuffer.length = 0;
}
