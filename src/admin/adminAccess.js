/**
 * Pure admin access + MFA decisions (no React, no network) so they can be
 * unit-tested and shared. They mirror the server rule in public.has_admin_role():
 *   profiles.role = 'admin' AND profiles.account_status = 'active'
 *   AND an admin_role_assignments row with is_active = true and a known role_key.
 * profiles.role alone never grants access. The UI gate is convenience only —
 * RLS, has_admin_role() and the SECURITY DEFINER RPCs enforce the same rule.
 */

import { ALL_ROLES } from './iamPolicy.js';

export const VALID_ADMIN_ROLES = ALL_ROLES;

export function evaluateAdminAccess({ profile, profileError, assignment, assignmentError }) {
  if (assignmentError) {
    const code = assignmentError.code || '';
    if (code === '42P01' || code === 'PGRST205') {
      return { ok: false, schemaMissing: true, reason: 'The administrator role table (Stage 6 RBAC) is not installed on this database, so admin access is disabled.' };
    }
    if (code === '42703' || code === 'PGRST204') {
      return { ok: false, schemaMissing: true, reason: 'The admin IAM migration (step 15) is not installed on this database, so admin access is disabled.' };
    }
    return { ok: false, reason: `Could not verify your administrator role: ${assignmentError.message || code || 'unknown error'}` };
  }
  if (profileError) {
    return { ok: false, reason: `Could not read your profile: ${profileError.message || profileError.code || 'unknown error'}` };
  }
  if (!profile) return { ok: false, reason: 'No profile exists for this account.' };
  // Allowlist: anything other than an explicitly active account (suspended, unknown) is refused.
  if ((profile.account_status || 'active') !== 'active') {
    return { ok: false, reason: 'This administrator account is suspended.' };
  }
  if (!assignment) return { ok: false, reason: 'No administrator role has been assigned to this account.' };
  // Invited but not yet onboarded: route to password setup, never to the dashboard.
  if (assignment.onboarding_status === 'invited') {
    return { ok: false, onboarding: true, reason: 'Finish setting up your administrator account.' };
  }
  // Signed in with a temporary password: the server grants nothing until Supabase
  // Auth records a new one (step 16 trigger). Route to the change screen.
  if (assignment.onboarding_status === 'password_change_required') {
    return { ok: false, passwordChange: true, reason: 'Change your temporary password to continue.' };
  }
  // Allowlist: only a strictly true is_active passes (false, null, missing are refused).
  if (assignment.is_active !== true) return { ok: false, reason: 'Your administrator role assignment is deactivated.' };
  if (!VALID_ADMIN_ROLES.includes(assignment.role_key)) {
    return { ok: false, reason: `Unrecognised administrator role "${assignment.role_key}".` };
  }
  if (profile.role !== 'admin') {
    return { ok: false, reason: 'Your profile is not marked as an administrator. Both the profile role and an active role assignment are required.' };
  }
  return { ok: true, reason: null };
}

/**
 * 'none' | 'enroll' | 'challenge'.
 * MFA is required when the assignment requires it (require_mfa defaults to
 * true) OR the account already has a verified TOTP factor.
 */
export function evaluateMfaStep({ assignment, verifiedFactor, aal }) {
  const requireMfa = assignment?.require_mfa !== false || Boolean(verifiedFactor);
  if (!requireMfa) return 'none';
  if (!verifiedFactor) return 'enroll';
  if (aal?.currentLevel !== 'aal2') return 'challenge';
  return 'none';
}

/** Plain-language reason for a failed session start. The server's own message is kept. */
export function sessionStartError(err) {
  const msg = String(err?.message || '').trim();
  if (/timed out/i.test(msg)) return `${msg} Press Retry, or sign out and sign in again.`;
  if (/aal2|MFA verification/i.test(msg)) return 'Two-factor verification is not complete for this sign-in. Sign out, sign in again and enter your authenticator code.';
  if (/Not an active administrator/i.test(msg)) return 'This account has no active administrator role (or the temporary password has not been changed yet).';
  if (/no auth session id|JWT|token/i.test(msg)) return 'Your sign-in token is invalid or expired. Sign out and sign in again.';
  if (/migrations|Could not find the function/i.test(msg)) return 'The admin session functions (steps 15–17) are not installed on this database.';
  if (/Failed to fetch|NetworkError|Load failed/i.test(msg)) return 'The database could not be reached. Check your connection and retry.';
  return msg || 'Could not start the admin session.';
}
