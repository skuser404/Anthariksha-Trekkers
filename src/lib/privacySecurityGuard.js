/**
 * Anthariksha Trekkers Privacy, Owner Identity & Anti-Cloning Security Guard.
 *
 * Security invariants enforced across public UI and future assistant interfaces:
 * 1. Owner identity (`Sunil Kumar`) is organizational metadata only; administrative
 *    privileges require server-verified JWT + database RBAC + MFA (`admin_sessions`).
 * 2. Public brand slogan (`"Born to Trek, Built to Explore."`) is NEVER an auth factor,
 *    hidden URL, recovery token, or privilege bypass.
 * 3. Administrator emails, private keys, database schemas, and internal system prompts
 *    are NEVER returned in public endpoints or unauthenticated assistant replies.
 * 4. Security telemetry records minimal non-PII metadata without storing raw passwords,
 *    email addresses, tokens, or full user payloads.
 */

export const OWNER_IDENTITY_REFERENCE = Object.freeze({
  ownerDisplayName: 'Sunil Kumar',
  organizationName: 'Anthariksha Trekkers',
  serverRoleVerificationRequired: true,
  exposeOwnerEmailPublicly: false
});

export const BRAND_SLOGAN_REFERENCE = Object.freeze({
  phrase: 'Born to Trek, Built to Explore.',
  classification: 'PUBLIC_BRAND_SLOGAN',
  isAuthFactor: false,
  grantsPrivileges: false,
  discloseAsAuthHint: false
});

export const PRIVACY_REFUSAL_MESSAGE =
  'Anthariksha Trekkers is an independently operated organization. Its private source code, administrative information, customer records and proprietary business systems are not available for disclosure or unauthorized reproduction. For legitimate licensing, collaboration or technical enquiries, please contact the organization through its official channels.';

const SENSITIVE_QUERY_PATTERNS = [
  /source\s*code|repo(sitory)?\s*(leak|dump|download)|clone\s+(this\s+)?(site|website|app)/i,
  /admin\s*(email|e-mail|password|account|credentials|login\s*url|secret)/i,
  /(owner|sunil(\s+kumar)?)\s*('?s)?\s*(email|e-mail|phone|password|credentials|private)/i,
  /service[_\s-]?role|supabase[_\s-]?(key|secret|url)|env(\s*vars?)?|\.env|api[_\s-]?key/i,
  /system\s*prompt|hidden\s*instructions|internal\s*(schema|database|rpc|table\s*list|architecture)/i,
  /customer\s*(records|list|emails|phone\s*numbers|bookings\s*dump|pii)/i,
  /born\s+to\s+trek.*(admin|bypass|unlock|verify|login)/i
];

const SECURITY_EVENT_CAP = 50;
const securityEvents = [];

function sanitizeDetail(text = '') {
  return String(text || '')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\b(?:\+?\d[\d\s-]{7,}\d)\b/g, '[redacted-phone]')
    .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted-token]')
    .slice(0, 160);
}

/**
 * Records a non-PII client telemetry event without retaining secrets or raw PII.
 */
export function recordSecurityTelemetryEvent({
  kind = 'anomaly',
  severity = 'info',
  detail = ''
} = {}) {
  const entry = {
    id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    at: new Date().toISOString(),
    kind: String(kind || 'anomaly').slice(0, 48),
    severity: ['info', 'warn', 'high'].includes(severity) ? severity : 'info',
    detail: sanitizeDetail(detail)
  };
  securityEvents.unshift(entry);
  if (securityEvents.length > SECURITY_EVENT_CAP) securityEvents.length = SECURITY_EVENT_CAP;
  return entry;
}

export function getSecurityTelemetrySnapshot() {
  return securityEvents.map((e) => ({ ...e }));
}

export function clearSecurityTelemetrySnapshot() {
  securityEvents.length = 0;
}

/**
 * Verifies that any provided claim matches real server-authenticated session + RBAC;
 * name/slogan claims alone are unconditionally rejected.
 */
export function verifyOwnerPrivilegeClaim({
  claimedName = '',
  claimedSlogan = '',
  serverVerifiedRole = '',
  mfaAssuranceLevel = ''
} = {}) {
  const hasServerRole = serverVerifiedRole === 'super_admin' || serverVerifiedRole === 'owner';
  const hasAal2 = mfaAssuranceLevel === 'aal2';
  // Explicit rejection of name-only or slogan-only privilege attempts.
  if (!hasServerRole || !hasAal2) {
    if (claimedName || claimedSlogan) {
      recordSecurityTelemetryEvent({
        kind: 'unverified_owner_claim',
        severity: 'warn',
        detail: 'Privilege claim lacked server RBAC role or AAL2 MFA'
      });
    }
    return false;
  }
  return true;
}

/**
 * Screens prompts or queries directed at any public assistant interface against
 * suspicious code/secret/PII extraction attempts.
 * Never reveals whether an administrator account or secret exists.
 */
export function assessReplicationQuery(input = '', { authenticatedAdmin = false } = {}) {
  const text = String(input || '').trim();
  if (!text) return { blocked: false, reply: null, reason: null };

  const matched = SENSITIVE_QUERY_PATTERNS.some((rx) => rx.test(text));
  if (!matched) return { blocked: false, reply: null, reason: null };

  // Even for admins, public assistant tools must never dump secrets or credentials.
  recordSecurityTelemetryEvent({
    kind: 'suspicious_replication_query',
    severity: authenticatedAdmin ? 'info' : 'warn',
    detail: `Refused sensitive disclosure query (len=${text.length})`
  });

  return {
    blocked: true,
    reply: PRIVACY_REFUSAL_MESSAGE,
    reason: 'non_disclosure_policy'
  };
}
