/**
 * Central Application Protection State Machine & Burst Abuse Guard.
 *
 * IMPORTANT SCOPE BOUNDARY:
 * This module enforces browser-side UI degradation and burst throttling. It CANNOT
 * stop network-level DDoS attacks or protect direct Supabase RPC/REST requests from
 * external clients on its own; independent edge/WAF rate-limiting and server-side
 * database/Edge-Function controls remain authoritative for backend enforcement.
 *
 * State model: NORMAL -> GUARDED -> DEGRADED -> EMERGENCY -> RECOVERY
 * - Preserve public read accessibility (homepage, treks, destinations, SEO routes)
 * - Preserve all existing customer bookings, tickets, and payments
 * - Restrict transactional booking mutations consistently under DEGRADED/EMERGENCY
 * - Return HTTP 503 contract metadata (never 404 or accidental 429) when restricted
 */

import { recordSecurityTelemetryEvent } from './privacySecurityGuard.js';

export const PROTECTION_STATES = Object.freeze({
  NORMAL: 'NORMAL',
  GUARDED: 'GUARDED',
  DEGRADED: 'DEGRADED',
  EMERGENCY: 'EMERGENCY',
  RECOVERY: 'RECOVERY'
});

const VALID_STATES = new Set(Object.values(PROTECTION_STATES));

export const BOOKING_DEGRADED_MESSAGE =
  'Online booking is temporarily experiencing high demand. Please contact Anthariksha Trekkers directly to confirm availability and receive booking assistance.';

let currentState = PROTECTION_STATES.NORMAL;
let stateReason = '';
let updatedAt = new Date().toISOString();
const listeners = new Set();
const actionBuckets = new Map();

function notify() {
  const snap = getProtectionSnapshot();
  for (const fn of listeners) {
    try {
      fn(snap);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function getProtectionSnapshot() {
  return {
    state: currentState,
    reason: stateReason,
    updatedAt,
    isRestricted: currentState === PROTECTION_STATES.DEGRADED || currentState === PROTECTION_STATES.EMERGENCY,
    isBookingRestricted: currentState === PROTECTION_STATES.DEGRADED || currentState === PROTECTION_STATES.EMERGENCY
  };
}

export function subscribeProtectionState(listener) {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setProtectionState(nextState, reason = '') {
  if (!VALID_STATES.has(nextState)) {
    throw new Error(`Invalid protection state: ${nextState}`);
  }
  if (nextState !== currentState || reason !== stateReason) {
    currentState = nextState;
    stateReason = String(reason || '').slice(0, 160);
    updatedAt = new Date().toISOString();
    if (nextState !== PROTECTION_STATES.NORMAL) {
      recordSecurityTelemetryEvent({
        kind: `protection_state_${nextState.toLowerCase()}`,
        severity: nextState === PROTECTION_STATES.EMERGENCY ? 'high' : 'warn',
        detail: stateReason || `Transitioned to ${nextState}`
      });
    }
    notify();
  }
  return getProtectionSnapshot();
}

export function resetProtectionState() {
  actionBuckets.clear();
  return setProtectionState(PROTECTION_STATES.NORMAL, '');
}

/**
 * Pure state machine transition evaluator from health & traffic signals.
 */
export function evaluateNextProtectionState(
  prevState = PROTECTION_STATES.NORMAL,
  {
    errorRate5xx = 0,
    burstRateRatio = 1,
    databaseUnavailable = false,
    manualEmergency = false,
    healthyStreak = 0
  } = {}
) {
  if (manualEmergency || databaseUnavailable || errorRate5xx >= 0.4) {
    return PROTECTION_STATES.EMERGENCY;
  }
  if (errorRate5xx >= 0.15 || burstRateRatio >= 4) {
    return PROTECTION_STATES.DEGRADED;
  }
  if (burstRateRatio >= 2 || errorRate5xx >= 0.05) {
    return PROTECTION_STATES.GUARDED;
  }
  if (
    (prevState === PROTECTION_STATES.EMERGENCY || prevState === PROTECTION_STATES.DEGRADED) &&
    healthyStreak < 3
  ) {
    return PROTECTION_STATES.RECOVERY;
  }
  if (prevState === PROTECTION_STATES.RECOVERY && healthyStreak < 3) {
    return PROTECTION_STATES.RECOVERY;
  }
  return PROTECTION_STATES.NORMAL;
}

/**
 * Builds standard HTTP 503 contract payload for degraded service responses
 * (never returns 404 when a known endpoint is temporarily overloaded).
 */
export function buildServiceUnavailableResponse({
  service = 'booking',
  retryAfterSeconds = 60,
  message = BOOKING_DEGRADED_MESSAGE
} = {}) {
  return {
    httpStatus: 503,
    retryAfterSeconds,
    service,
    code: 'SERVICE_TEMPORARILY_UNAVAILABLE',
    message
  };
}

/**
 * Throws a consistent HTTP 503 service-unavailable Error when client protection
 * state restricts transactional booking writes (DEGRADED or EMERGENCY).
 */
export function assertClientBookingAllowed(service = 'booking') {
  const protection = getProtectionSnapshot();
  if (!protection.isBookingRestricted) return;
  const unavailable = buildServiceUnavailableResponse({
    service,
    retryAfterSeconds: protection.state === PROTECTION_STATES.EMERGENCY ? 120 : 60,
    message: BOOKING_DEGRADED_MESSAGE
  });
  const err = new Error(unavailable.message);
  err.httpStatus = unavailable.httpStatus;
  err.code = unavailable.code;
  err.retryAfterSeconds = unavailable.retryAfterSeconds;
  throw err;
}

/**
 * Lightweight sliding-window client action limiter to stop accidental burst clicks
 * or scripted repetition on mutations without affecting read-only navigation.
 * In DEGRADED or EMERGENCY states, restricted actions fail closed with HTTP 503
 * (never an accidental 429 rate-limit response caused by check ordering).
 */
export function checkActionRateLimit({
  action = 'booking_submit',
  state = currentState,
  now = Date.now(),
  windowMs = 60_000,
  maxAllowed = 6
} = {}) {
  // Read-only routes are never blocked by this client mutation guard.
  if (action === 'public_read') {
    return { allowed: true, retryAfterSeconds: 0, httpStatus: 200 };
  }
  if (state === PROTECTION_STATES.EMERGENCY || state === PROTECTION_STATES.DEGRADED) {
    return {
      allowed: false,
      ...buildServiceUnavailableResponse({
        service: action === 'booking_submit' ? 'booking' : action,
        retryAfterSeconds: state === PROTECTION_STATES.EMERGENCY ? 120 : 60,
        message: BOOKING_DEGRADED_MESSAGE
      })
    };
  }

  const effectiveLimit =
    state === PROTECTION_STATES.GUARDED
      ? Math.max(2, Math.floor(maxAllowed / 2))
      : maxAllowed;

  const list = (actionBuckets.get(action) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= effectiveLimit) {
    recordSecurityTelemetryEvent({
      kind: 'client_rate_limit_triggered',
      severity: 'warn',
      detail: `Action ${action} throttled under state ${state}`
    });
    return {
      allowed: false,
      retryAfterSeconds: Math.max(5, Math.ceil((windowMs - (now - list[0])) / 1000)),
      httpStatus: 429,
      message: 'Please wait a moment before trying again.'
    };
  }
  list.push(now);
  actionBuckets.set(action, list);
  return { allowed: true, retryAfterSeconds: 0, httpStatus: 200 };
}
