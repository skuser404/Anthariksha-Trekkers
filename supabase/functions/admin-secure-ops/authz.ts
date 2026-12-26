/**
 * Fail-closed RBAC, MFA (`require_mfa` + AAL2), and Step-Up Privileged Session
 * authorization module for Edge Function `admin-secure-ops`.
 * Columns and role names strictly match Stage 6 schema (`profiles`, `admin_role_assignments`, `privileged_sessions`).
 */

export const VALID_ADMIN_ROLE_KEYS = new Set([
  'super_admin',
  'root_infra_admin',
  'security_admin',
  'content_admin',
  'booking_admin',
  'finance_admin',
  'support_admin',
  'read_only_auditor'
]);

export const ACTION_ALLOWED_ROLES = {
  health: ['super_admin', 'root_infra_admin', 'security_admin', 'read_only_auditor'],
  test_smtp: ['super_admin', 'root_infra_admin'],
  send_test_email: ['super_admin', 'root_infra_admin'],
  generate_encrypted_backup_manifest: ['super_admin', 'root_infra_admin'],
  send_booking_email: ['super_admin', 'root_infra_admin', 'booking_admin', 'finance_admin', 'support_admin'],
  retry_booking_email: ['super_admin', 'root_infra_admin', 'booking_admin', 'finance_admin', 'support_admin'],
  ops_save_sender_identity: ['super_admin', 'root_infra_admin'],
  ops_save_google_integration: ['super_admin', 'root_infra_admin'],
  ops_check_google_integration: ['super_admin', 'root_infra_admin', 'security_admin'],
  ops_send_test_campaign_email: ['super_admin', 'root_infra_admin', 'booking_admin', 'support_admin'],
  ops_process_campaign_batch: ['super_admin', 'root_infra_admin', 'booking_admin', 'support_admin'],
  ops_retry_failed_campaign_emails: ['super_admin', 'root_infra_admin', 'booking_admin', 'support_admin'],
  ops_send_certificate_batch_emails: ['super_admin', 'root_infra_admin', 'booking_admin'],
  ops_invite_trek_lead: ['super_admin', 'root_infra_admin', 'booking_admin'],
  ops_save_lead_assignment: ['super_admin', 'root_infra_admin', 'booking_admin'],
  ops_send_lead_plan_assignment: ['super_admin', 'root_infra_admin', 'booking_admin'],
  ops_process_lead_outbox: ['super_admin', 'root_infra_admin', 'booking_admin', 'support_admin'],
  ops_expire_lead_assignments: ['super_admin', 'root_infra_admin', 'booking_admin', 'security_admin'],
  ops_notify_lead_lifecycle: ['super_admin', 'root_infra_admin', 'booking_admin', 'support_admin'],
  ops_record_email_status_event: ['super_admin', 'root_infra_admin', 'security_admin', 'booking_admin', 'finance_admin', 'support_admin']
};

export const STEP_UP_REQUIRED_ACTIONS = new Set([
  'test_smtp',
  'send_test_email',
  'generate_encrypted_backup_manifest',
  'ops_save_sender_identity',
  'ops_send_test_campaign_email'
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value) {
  return UUID_RE.test(String(value || '').trim());
}

/**
 * Decodes (does NOT verify) a JWT payload. Call only AFTER the token has been
 * verified by the auth server (auth.getUser(token)); used to read the `aal`
 * and `session_id` claims of that verified token.
 */
export function decodeJwtPayload(token) {
  try {
    const part = String(token || '').split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    // atob is available in Deno and Node >= 16.
    const json = decodeURIComponent(
      Array.from(atob(b64), (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join('')
    );
    const payload = JSON.parse(json);
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}

export function authorizeEdgeAdminAction({
  actorId,
  profile,
  profileError,
  assignment,
  assignmentError,
  hasVerifiedMfa,
  currentAal,
  currentSessionId,
  action,
  privilegedSessionId,
  privilegedSession,
  privilegedSessionError,
  nowMs = Date.now()
}) {
  if (!actorId) {
    return { allowed: false, status: 401, error: 'Unauthorized: authenticated user required.' };
  }

  if (profileError || !profile) {
    return { allowed: false, status: 403, error: 'Forbidden: profile could not be verified.' };
  }

  const accountStatus = profile.account_status || 'active';
  if (profile.role !== 'admin' || accountStatus !== 'active') {
    return { allowed: false, status: 403, error: 'Forbidden: active administrator profile required.' };
  }

  // Fail closed when role assignment query fails, row is missing, or is_active is not strictly true
  if (assignmentError || !assignment || assignment.is_active !== true) {
    return {
      allowed: false,
      status: 403,
      error: 'Forbidden: active admin_role_assignments record required.'
    };
  }

  if (!VALID_ADMIN_ROLE_KEYS.has(assignment.role_key)) {
    return { allowed: false, status: 403, error: 'Forbidden: unrecognized administrator role.' };
  }

  if (!Object.prototype.hasOwnProperty.call(ACTION_ALLOWED_ROLES, action)) {
    return { allowed: false, status: 400, error: `Unsupported action: ${action}` };
  }

  const allowedRoles = ACTION_ALLOWED_ROLES[action];
  if (!allowedRoles.includes(assignment.role_key)) {
    return {
      allowed: false,
      status: 403,
      error: `Forbidden: role "${assignment.role_key}" is not permitted to run "${action}".`
    };
  }

  // Enforce MFA AAL2 whenever assignment.require_mfa is true OR verified MFA factors exist
  const requireMfa = assignment.require_mfa !== false || Boolean(hasVerifiedMfa);
  if (requireMfa && currentAal !== 'aal2') {
    return {
      allowed: false,
      status: 403,
      error: 'MFA verification (AAL2) required before privileged operations.'
    };
  }

  // Enforce non-revoked, non-expired, user-bound privileged_sessions record on sensitive operations
  if (STEP_UP_REQUIRED_ACTIONS.has(action)) {
    if (!isValidUuid(privilegedSessionId)) {
      return {
        allowed: false,
        status: 403,
        error: 'Forbidden: valid privileged_session_id (UUID) required for step-up operation.'
      };
    }
    if (privilegedSessionError || !privilegedSession) {
      return {
        allowed: false,
        status: 403,
        error: 'Forbidden: privileged step-up session not found or could not be verified.'
      };
    }
    if (privilegedSession.id !== String(privilegedSessionId).trim() || privilegedSession.user_id !== actorId) {
      return {
        allowed: false,
        status: 403,
        error: 'Forbidden: privileged step-up session does not match authenticated user.'
      };
    }
    // The step-up must have been opened in THIS Supabase Auth session.
    if (!isValidUuid(currentSessionId) || !privilegedSession.auth_session_id
        || String(privilegedSession.auth_session_id) !== String(currentSessionId)) {
      return {
        allowed: false,
        status: 403,
        error: 'Forbidden: privileged step-up session was not opened in this sign-in session.'
      };
    }
    if (requireMfa && privilegedSession.aal_level !== 'aal2') {
      return {
        allowed: false,
        status: 403,
        error: 'Forbidden: privileged step-up session was not MFA-verified (aal2).'
      };
    }
    if (privilegedSession.revoked_at !== null && privilegedSession.revoked_at !== undefined) {
      return {
        allowed: false,
        status: 403,
        error: 'Forbidden: privileged step-up session has been revoked.'
      };
    }
    const expiresMs = Date.parse(String(privilegedSession.expires_at || ''));
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      return {
        allowed: false,
        status: 403,
        error: 'Forbidden: privileged step-up session has expired.'
      };
    }
  }

  return { allowed: true, status: 200, roleKey: assignment.role_key };
}
