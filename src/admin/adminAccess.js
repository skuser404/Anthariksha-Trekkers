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
      return { ok: false, reason: 'The administrator role table (Stage 6 RBAC) is not installed on this database, so admin access is disabled.' };
    }
    if (code === '42703' || code === 'PGRST204') {
      return { ok: false, reason: 'The admin IAM migration (step 15) is not installed on this database, so admin access is disabled.' };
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
