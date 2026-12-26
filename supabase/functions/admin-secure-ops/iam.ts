/**
 * Admin IAM actions for `admin-secure-ops` (migrations 15–17).
 *
 * Authorization model: the DATABASE is the authority. Every action first calls
 * an audited SECURITY DEFINER RPC *with the caller's own JWT* (userClient), so
 * RLS, has_admin_permission(), AAL2, the session registry and the bound step-up
 * session are all enforced in Postgres. Only after the RPC succeeds does this
 * function perform the Supabase Auth admin operation that needs the service
 * role (invite email, ban/unban, factor deletion). Secrets never leave the
 * function, and responses never contain tokens, codes or other users' data.
 */

export const IAM_ACTIONS = new Set([
  'invite_member',
  'resend_invitation',
  'suspend_member',
  'reactivate_member',
  'revoke_member_sessions',
  'reset_member_mfa',
  'use_recovery_code'
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CTRL_RE = /[\r\n\0]/;
const BAN_FOREVER = '876000h';

/** Maps Postgres error codes from the RPCs to HTTP status + safe message. */
export function rpcFailure(error, fallback) {
  const code = String(error?.code || '');
  const message = String(error?.message || fallback || 'Request failed.').slice(0, 300);
  const status = code === '42501' ? 403
    : code === '22023' ? 400
    : code === '23505' ? 409
    : code === 'P0002' ? 404
    : code === 'PGRST202' ? 501
    : 500;
  return { status, message: status === 500 ? (fallback || 'Request failed.') : message };
}

/** Validates the site URL used for invitation / password-setup redirects. */
export function setupRedirectUrl(rawSiteUrl) {
  const raw = String(rawSiteUrl || '').trim().replace(/\/+$/, '');
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
    if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return null;
    if (u.username || u.password || u.search || u.hash) return null;
    return `${u.origin}${u.pathname.replace(/\/+$/, '')}/control-room/setup`;
  } catch {
    return null;
  }
}

async function durableLimit(adminClient, bucket, max, windowSeconds) {
  try {
    const { data, error } = await adminClient.rpc('consume_rate_limit', {
      p_bucket: bucket, p_max: max, p_window_seconds: windowSeconds
    });
    if (error) return false; // fail closed
    return data === true;
  } catch {
    return false;
  }
}

async function userEmail(adminClient, userId) {
  try {
    const { data } = await adminClient.auth.admin.getUserById(userId);
    return data?.user || null;
  } catch {
    return null;
  }
}

async function deleteAllFactors(adminClient, userId) {
  const { data, error } = await adminClient.auth.admin.mfa.listFactors({ userId });
  if (error) throw new Error('Could not list MFA factors.');
  const factors = Array.isArray(data?.factors) ? data.factors : [];
  let removed = 0;
  for (const f of factors) {
    const { error: delErr } = await adminClient.auth.admin.mfa.deleteFactor({ id: f.id, userId });
    if (delErr) throw new Error('Could not remove an MFA factor.');
    removed += 1;
  }
  return removed;
}

/** Sends the invite (new / unconfirmed account) or password-setup email (confirmed account). */
async function deliverInvitation({ adminClient, email, redirectTo, invitationId, existingUserId, existingConfirmed }) {
  if (existingUserId && existingConfirmed) {
    const { error } = await adminClient.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) throw new Error('Supabase Auth could not send the password-setup email.');
    return { userId: existingUserId, delivery: 'password_setup' };
  }
  const { data, error } = await adminClient.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { admin_invitation_id: invitationId }
  });
  if (error || !data?.user?.id) throw new Error('Supabase Auth could not send the invitation email.');
  return { userId: data.user.id, delivery: 'invite' };
}

export async function handleIamAction(ctx) {
  const { action, body, actorId, actorEmail, userClient, adminClient, deps, json, notify } = ctx;
  const reason = String(body.reason || '').trim();
  const targetId = String(body.user_id || '').trim();

  const needTarget = () => (UUID_RE.test(targetId) ? null : json({ ok: false, error: 'A valid user_id is required.' }, 400));
  const needReason = (min = 5) =>
    reason.length >= min && reason.length <= 500 && !CTRL_RE.test(reason)
      ? null
      : json({ ok: false, error: `A reason of ${min}–500 characters is required.` }, 400);

  async function callRpc(name, params, fallback) {
    const { data, error } = await userClient.rpc(name, params);
    if (error) {
      const f = rpcFailure(error, fallback);
      return { fail: json({ ok: false, error: f.message }, f.status) };
    }
    return { data };
  }

  if (action === 'invite_member' || action === 'resend_invitation') {
    const redirectTo = setupRedirectUrl(deps.getEnv('ADMIN_SITE_URL'));
    if (!redirectTo) {
      return json({ ok: false, error: 'ADMIN_SITE_URL is not configured as an https URL for this function.' }, 500);
    }
    if (!(await durableLimit(adminClient, `iam:invite:${actorId}`, 20, 3600))) {
      return json({ ok: false, error: 'Invitation rate limit reached. Try again later.' }, 429);
    }

    let prep;
    if (action === 'invite_member') {
      const email = String(body.email || '').trim().toLowerCase();
      const role = String(body.role || '').trim();
      const note = String(body.note || '').trim().slice(0, 300);
      if (!EMAIL_RE.test(email) || CTRL_RE.test(email) || email.length > 254) {
        return json({ ok: false, error: 'Enter a valid email address.' }, 400);
      }
      if (!/^[a-z_]{3,32}$/.test(role)) return json({ ok: false, error: 'A valid role is required.' }, 400);
      const r = await callRpc('admin_prepare_invitation', { p_email: email, p_role: role, p_note: note || null }, 'Could not create the invitation.');
      if (r.fail) return r.fail;
      prep = {
        invitationId: r.data.invitation_id,
        email: r.data.email,
        existingUserId: r.data.existing_user_id || null,
        existingConfirmed: Boolean(r.data.existing_email_confirmed),
        expiresAt: r.data.expires_at
      };
    } else {
      const invitationId = String(body.invitation_id || '').trim();
      if (!UUID_RE.test(invitationId)) return json({ ok: false, error: 'A valid invitation_id is required.' }, 400);
      // Authorise the resend FIRST so unauthorized callers cannot exhaust the target's rate limit.
      // Expiry, status, send_count and last_sent_at are written by admin_bind_invitation after delivery.
      const r = await callRpc('admin_refresh_invitation', { p_invitation_id: invitationId }, 'Could not resend the invitation.');
      if (r.fail) return r.fail;
      if (!(await durableLimit(adminClient, `iam:invite-target:${invitationId}`, 5, 3600))) {
        return json({ ok: false, error: 'This invitation was resent too often. Try again later.' }, 429);
      }
      const target = r.data.target_user_id ? await userEmail(adminClient, r.data.target_user_id) : null;
      prep = {
        invitationId,
        email: r.data.email,
        existingUserId: r.data.target_user_id || null,
        existingConfirmed: Boolean(target?.email_confirmed_at),
        expiresAt: r.data.current_expires_at
      };
    }
    const isResend = action === 'resend_invitation';

    let sent;
    try {
      sent = await deliverInvitation({ adminClient, redirectTo, ...prep });
    } catch (err) {
      if (isResend) {
        // The existing invitation is left exactly as it was (still valid until its old expiry).
        return json({ ok: false, error: `${err.message} The invitation was not changed; check Auth email (SMTP) settings and retry.` }, 502);
      }
      await userClient.rpc('admin_revoke_invitation', {
        p_invitation_id: prep.invitationId,
        p_reason: 'Email delivery failed — invitation withdrawn automatically'
      });
      return json({ ok: false, error: `${err.message} The invitation was withdrawn; check Auth email (SMTP) settings and retry.` }, 502);
    }

    const { data: bound, error: bindErr } = await adminClient.rpc('admin_bind_invitation', {
      p_invitation_id: prep.invitationId,
      p_user_id: sent.userId,
      p_is_resend: isResend,
      p_requested_by: actorId
    });
    if (bindErr) {
      if (isResend) {
        return json({ ok: false, error: 'The email was sent, but the invitation could not be refreshed; its previous expiry still applies.' }, 500);
      }
      await userClient.rpc('admin_revoke_invitation', { p_invitation_id: prep.invitationId, p_reason: 'Binding failed after delivery' });
      return json({ ok: false, error: 'The email was sent but the invitation could not be bound to the account; it was withdrawn.' }, 500);
    }
    return json({
      ok: true,
      invitation_id: prep.invitationId,
      expires_at: bound?.expires_at || prep.expiresAt,
      send_count: bound?.send_count ?? null,
      delivery: sent.delivery
    });
  }

  if (action === 'suspend_member' || action === 'reactivate_member') {
    const bad = needTarget() || needReason();
    if (bad) return bad;
    const rpcName = action === 'suspend_member' ? 'admin_suspend_member' : 'admin_reactivate_member';
    const r = await callRpc(rpcName, { p_user: targetId, p_reason: reason }, 'Member update failed.');
    if (r.fail) return r.fail;

    const { error: banErr } = await adminClient.auth.admin.updateUserById(targetId, {
      ban_duration: action === 'suspend_member' ? BAN_FOREVER : 'none'
    });
    const target = await userEmail(adminClient, targetId);
    const notified = target?.email
      ? await notify(target.email,
          action === 'suspend_member' ? 'Your Anthariksha administrator access was suspended' : 'Your Anthariksha administrator access was restored',
          action === 'suspend_member'
            ? 'A super administrator suspended your administrator access. If you did not expect this, contact the account owner.'
            : 'A super administrator restored your administrator access. You will need to sign in again with your authenticator app.')
      : { sent: false };
    return json({
      ok: true,
      auth_updated: !banErr,
      warning: banErr
        ? (action === 'suspend_member'
            ? 'Database access is revoked, but the Auth ban failed: existing sign-in tokens may refresh until they expire.'
            : 'Database access is restored, but the Auth unban failed: the member may be unable to sign in.')
        : null,
      notified: Boolean(notified.sent)
    });
  }

  if (action === 'revoke_member_sessions') {
    const bad = needTarget() || needReason();
    if (bad) return bad;
    const r = await callRpc('admin_revoke_member_sessions', { p_user: targetId, p_reason: reason }, 'Session revocation failed.');
    if (r.fail) return r.fail;
    return json({
      ok: true,
      sessions_revoked: r.data?.sessions_revoked ?? 0,
      note: 'Admin data access ends immediately. To also block normal sign-in, suspend the member.'
    });
  }

  if (action === 'reset_member_mfa') {
    const bad = needTarget() || needReason(10);
    if (bad) return bad;
    if (!(await durableLimit(adminClient, `iam:mfa-reset:${actorId}`, 10, 3600))) {
      return json({ ok: false, error: 'MFA reset rate limit reached.' }, 429);
    }
    const r = await callRpc('admin_authorize_mfa_reset', { p_user: targetId, p_reason: reason }, 'MFA reset was not authorized.');
    if (r.fail) return r.fail;
    let removed;
    try {
      removed = await deleteAllFactors(adminClient, targetId);
    } catch (err) {
      return json({ ok: false, error: `${err.message} Sessions were already revoked; retry the reset.` }, 502);
    }
    const target = await userEmail(adminClient, targetId);
    const notified = target?.email
      ? await notify(target.email, 'Your Anthariksha authenticator was reset',
          'A super administrator removed the authenticator from your administrator account after verifying your identity. Set up a new authenticator at your next sign-in. If you did not request this, contact the account owner immediately.')
      : { sent: false };
    return json({ ok: true, factors_removed: removed, notified: Boolean(notified.sent) });
  }

  if (action === 'use_recovery_code') {
    const code = String(body.code || '').trim();
    if (!code || code.length > 20 || CTRL_RE.test(code)) return json({ ok: false, error: 'Enter a recovery code.' }, 400);
    if (!(await durableLimit(adminClient, `iam:recovery:${actorId}`, 5, 900))) {
      return json({ ok: false, error: 'Too many recovery attempts. Try again in 15 minutes.' }, 429);
    }
    const [{ data: profile, error: profErr }, { data: assignment, error: assignErr }] = await Promise.all([
      adminClient.from('profiles').select('role, account_status').eq('id', actorId).maybeSingle(),
      adminClient.from('admin_role_assignments')
        .select('user_id, is_active, onboarding_status')
        .eq('user_id', actorId)
        .maybeSingle()
    ]);
    if (profErr || assignErr) return json({ ok: false, error: 'Recovery is temporarily unavailable.' }, 500);
    if (!profile || profile.role !== 'admin' || (profile.account_status || 'active') !== 'active') {
      return json({ ok: false, error: 'Recovery codes are available only to active administrators.' }, 403);
    }
    if (!assignment || assignment.onboarding_status !== 'active' || assignment.is_active !== true) {
      return json({ ok: false, error: 'Recovery codes are available only to active administrators.' }, 403);
    }
    const { data: matched, error: codeErr } = await adminClient.rpc('consume_admin_recovery_code', {
      p_user_id: actorId,
      p_code: code
    });
    if (codeErr) return json({ ok: false, error: 'Recovery is temporarily unavailable.' }, 500);
    if (matched !== true) return json({ ok: false, error: 'That recovery code is not valid.' }, 400);

    let removed = 0;
    let factorErr = null;
    try {
      removed = await deleteAllFactors(adminClient, actorId);
    } catch (err) {
      factorErr = err;
    }
    const nowIso = new Date().toISOString();
    const [sessRes, privRes, auditRes] = await Promise.all([
      adminClient.from('admin_sessions').update({ revoked_at: nowIso, revoked_reason: 'recovery_code_used' })
        .eq('user_id', actorId).is('revoked_at', null),
      adminClient.from('privileged_sessions').update({ revoked_at: nowIso })
        .eq('user_id', actorId).is('revoked_at', null),
      adminClient.from('audit_log').insert({
        actor: actorId,
        action: 'mfa_reset_via_recovery_code',
        entity: 'auth.mfa_factors',
        entity_id: actorId,
        result: factorErr ? 'partial' : 'success',
        meta: { factors_removed: removed, factor_error: Boolean(factorErr) }
      })
    ]);
    if (sessRes.error || privRes.error) {
      return json({ ok: false, error: 'Recovery code used, but revoking active sessions failed. Contact a super administrator immediately.' }, 500);
    }
    if (auditRes.error) {
      console.error('[iam] audit_log insert failed after recovery code use');
    }
    if (factorErr) {
      return json({ ok: false, error: `${factorErr.message} Active sessions were revoked; contact a super administrator.` }, 502);
    }
    const notified = actorEmail
      ? await notify(actorEmail, 'A recovery code was used on your Anthariksha admin account',
          'A recovery code was used to remove your authenticator. Set up a new authenticator now. If this was not you, contact the account owner immediately.')
      : { sent: false };
    return json({ ok: true, factors_removed: removed, must_reenroll: true, notified: Boolean(notified.sent) });
  }

  return json({ ok: false, error: `Unsupported action: ${action}` }, 400);
}
