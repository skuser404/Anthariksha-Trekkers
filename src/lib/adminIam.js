/**
 * Admin IAM client (migrations 15–17 + admin-secure-ops IAM actions).
 * Every decision is made server-side; these helpers only call and surface
 * the server's real error messages. Nothing here stores secrets or tokens.
 */
import { supabase, supabaseEnabled } from './supabase.js';
import { platformClient } from '../services/platform/platformClient.js';

function friendly(err, fallback) {
  const msg = String(err?.message || '').trim();
  if (/Could not find the function|PGRST202|does not exist/i.test(msg)) {
    return new Error('This feature needs the admin IAM migrations (steps 15–17) on this database.');
  }
  return new Error(msg || fallback);
}

async function rpc(name, params = {}, fallback = 'Request failed.') {
  if (!platformClient.isConfigured()) throw new Error('Backend unavailable.');
  try {
    return await platformClient.repository.rpc(name, params);
  } catch (err) {
    throw friendly(err, fallback);
  }
}

/** Calls an admin-secure-ops action and returns its JSON, throwing the server's message on failure. */
export async function edgeAction(action, payload = {}) {
  if (!supabaseEnabled || !supabase) throw new Error('Backend unavailable.');
  const { data, error } = await supabase.functions.invoke('admin-secure-ops', { body: { action, ...payload } });
  if (error) {
    let message = error.message || 'The security service rejected the request.';
    try {
      const body = await error.context?.json?.();
      if (body?.error) message = body.error;
    } catch {
      /* keep generic message */
    }
    throw new Error(message);
  }
  if (data && data.ok === false) throw new Error(data.error || 'The security service rejected the request.');
  return data;
}

async function list(table, opts, fallback) {
  const { data, error } = await platformClient.repository.list(table, opts);
  if (error) throw friendly(error, fallback);
  return data || [];
}

// ── Own access & session ─────────────────────────────────────────────────────
export const getMyAdminAccess = () => rpc('get_my_admin_access', {}, 'Could not load your administrator access.');
export const touchAdminSession = (userAgent) =>
  rpc('touch_admin_session', { p_user_agent: userAgent ? String(userAgent).slice(0, 300) : null }, 'Could not refresh the admin session.');
export const endMyAdminSession = () => rpc('end_my_admin_session', {}, 'Could not end the admin session.');
export const completeAdminOnboarding = () => rpc('complete_admin_onboarding', {}, 'Could not complete onboarding.');
export const generateRecoveryCodes = () => rpc('generate_admin_recovery_codes', {}, 'Could not generate recovery codes.');
/** { remaining, ever_generated } for the signed-in admin only (never codes or hashes). */
export const getMyRecoveryCodeStatus = () => rpc('get_my_recovery_code_status', {}, 'Could not check your recovery codes.');

// ── Members & invitations ────────────────────────────────────────────────────
export const listMembers = () => rpc('admin_list_members', {}, 'Could not load members.');
export const getIamOverview = () => rpc('get_iam_overview', {}, 'Could not load the security overview.');
export const listInvitations = () =>
  list('admin_invitations', { select: '*', orderBy: 'created_at', ascending: false, limit: 200 }, 'Could not load invitations.');
export const revokeInvitation = (id, reason) =>
  rpc('admin_revoke_invitation', { p_invitation_id: id, p_reason: reason }, 'Could not revoke the invitation.');
export const setMemberRole = (userId, role, reason) =>
  rpc('admin_set_member_role', { p_user: userId, p_role: role, p_reason: reason }, 'Could not change the role.');
export const setMemberPermission = (userId, permissionKey, effect, expiresAt, reason) =>
  rpc('admin_set_member_permission', {
    p_user: userId, p_permission_key: permissionKey, p_effect: effect,
    p_expires_at: expiresAt || null, p_reason: reason
  }, 'Could not change the permission.');
export const removeMember = (userId, reason) =>
  rpc('admin_remove_member', { p_user: userId, p_reason: reason }, 'Could not remove the member.');

export const inviteMember = (email, role, note) => edgeAction('invite_member', { email, role, note });
export const resendInvitation = (invitationId) => edgeAction('resend_invitation', { invitation_id: invitationId });
export const suspendMember = (userId, reason) => edgeAction('suspend_member', { user_id: userId, reason });
export const reactivateMember = (userId, reason) => edgeAction('reactivate_member', { user_id: userId, reason });
export const revokeMemberSessions = (userId, reason) => edgeAction('revoke_member_sessions', { user_id: userId, reason });
export const resetMemberMfa = (userId, reason) => edgeAction('reset_member_mfa', { user_id: userId, reason });
export const redeemRecoveryCode = (code) => edgeAction('use_recovery_code', { code });

// ── Catalogue, settings, events ──────────────────────────────────────────────
export const listPermissionCatalogue = () =>
  list('admin_permissions', { select: '*', orderBy: 'permission_key', limit: 200 }, 'Could not load permissions.');
export const listRoleTemplates = () =>
  list('admin_role_permissions', { select: 'role_key, permission_key', limit: 1000 }, 'Could not load role templates.');
export const getSecuritySettings = async () => {
  const rows = await list('admin_security_settings', { select: '*', limit: 1 }, 'Could not load security policies.');
  return rows[0] || null;
};
export const updateSecuritySettings = (s, reason) =>
  rpc('admin_update_security_settings', {
    p_idle_timeout_minutes: Number(s.idle_timeout_minutes),
    p_max_session_hours: Number(s.max_session_hours),
    p_invitation_expiry_hours: Number(s.invitation_expiry_hours),
    p_step_up_minutes: Number(s.step_up_minutes),
    p_heartbeat_seconds: Number(s.heartbeat_seconds),
    p_reason: reason
  }, 'Could not update security policies.');
export const listAdminSessions = () =>
  list('admin_sessions', { select: '*', orderBy: 'last_seen_at', ascending: false, limit: 200 }, 'Could not load sessions.');
export const getAuthTriggerStatus = () => rpc('admin_auth_trigger_status', {}, 'Could not load Auth trigger status.');
export const getAuthAuditEvents = (limit = 50) => rpc('get_auth_audit_events', { p_limit: limit }, 'Could not load Auth events.');
export const getConsentStats = (days = 30) => rpc('get_consent_stats', { p_days: days }, 'Could not load consent statistics.');
export const updateConsentPolicy = (version, reason) =>
  rpc('admin_update_consent_policy', { p_version: version, p_reason: reason }, 'Could not update the consent policy.');

/** Paginated, filtered audit log (RLS: audit.view or legacy audit roles). */
export async function listAuditLog({ action = '', result = '', actor = '', page = 0, pageSize = 50 } = {}) {
  if (!supabaseEnabled || !supabase) return { rows: [], hasMore: false };
  let q = supabase.from('audit_log')
    .select('id, actor, action, entity, entity_id, result, auth_session_id, meta, created_at')
    .order('created_at', { ascending: false })
    .range(page * pageSize, page * pageSize + pageSize);
  if (action) {
    const cleanAction = String(action).replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 60);
    if (cleanAction) q = q.ilike('action', `%${cleanAction}%`);
  }
  if (result && ['success', 'failure', 'denied', 'error'].includes(result)) q = q.eq('result', result);
  if (actor && /^[0-9a-f-]{36}$/i.test(actor)) q = q.eq('actor', actor);
  const { data, error } = await q;
  if (error) throw friendly(error, 'Could not load the audit log.');
  const rows = data || [];
  return { rows: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
}

export const SECURITY_ACTION_PREFIXES = ['admin_', 'mfa_', 'privileged_', 'password_', 'identity_', 'primary_', 'security_', 'consent_policy'];
