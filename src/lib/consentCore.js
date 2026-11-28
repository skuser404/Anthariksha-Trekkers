/**
 * Pure cookie-consent rules (no browser APIs) so they can be unit-tested.
 * consent.js wires these to localStorage, events and the server log.
 */

export const CONSENT_ACTIONS = ['accept_all', 'reject_optional', 'custom', 'withdraw'];
export const OPTIONAL_CATEGORIES = ['functional', 'analytics', 'marketing'];
const VERSION_RE = /^[0-9A-Za-z._-]{3,64}$/;

export function isValidPolicyVersion(v) {
  return typeof v === 'string' && VERSION_RE.test(v);
}

/**
 * The version a stored choice must match. The server value (set by a super
 * administrator) wins when it is valid; otherwise the build-time default.
 */
export function effectivePolicyVersion(serverVersion, buildVersion) {
  return isValidPolicyVersion(serverVersion) ? serverVersion : buildVersion;
}

/**
 * Validates a stored record. Returns null (= ask again) when it is missing,
 * malformed, from another policy version, or carries an unknown action.
 * Only strict `true` enables an optional category (tampered strings stay off).
 */
export function normalizeConsent(parsed, expectedVersion) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  if (parsed.policyVersion !== expectedVersion) return null;
  const action = CONSENT_ACTIONS.includes(parsed.action) ? parsed.action : null;
  if (!action) return null;
  const out = {
    necessary: true,
    policyVersion: parsed.policyVersion,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    action
  };
  for (const c of OPTIONAL_CATEGORIES) out[c] = parsed[c] === true;
  if (action === 'withdraw' || action === 'reject_optional') {
    for (const c of OPTIONAL_CATEGORIES) out[c] = false;
  }
  return out;
}

/** Builds the record stored locally and logged server-side. */
export function buildConsentRecord(prefs, action, version, now = new Date()) {
  if (!CONSENT_ACTIONS.includes(action)) throw new Error(`Unknown consent action: ${action}`);
  const optional = {};
  for (const c of OPTIONAL_CATEGORIES) {
    optional[c] = action === 'accept_all' ? true
      : action === 'reject_optional' || action === 'withdraw' ? false
        : prefs?.[c] === true;
  }
  return { necessary: true, ...optional, policyVersion: version, updatedAt: now.toISOString(), action };
}

/** Row for cookie_consent_logs. created_at is assigned by the database, never by the client. */
export function consentLogRow(record, sessionId, userId) {
  return {
    session_id: String(sessionId || 'ephemeral').slice(0, 128),
    user_id: userId || null,
    policy_version: record.policyVersion,
    necessary: true,
    functional: record.functional === true,
    analytics: record.analytics === true,
    marketing: record.marketing === true,
    action: record.action
  };
}

export function categoryAllowed(consent, category) {
  if (category === 'necessary') return true;
  return Boolean(consent && OPTIONAL_CATEGORIES.includes(category) && consent[category] === true);
}
