/**
 * Admin RBAC context + privileged step-up controller.
 *
 * Trust model:
 *   - The role comes from the active admin_role_assignments row that
 *     AdminRouter already validated. This context only drives navigation and
 *     button states; every real permission is enforced server-side (RLS,
 *     has_admin_role(), SECURITY DEFINER RPCs, Edge Function authz).
 *   - A privileged session exists in the UI ONLY when the server's
 *     open_privileged_session() / validate_privileged_session() returned one.
 *     There is no local fallback session.
 *   - Step-up with an enrolled TOTP factor verifies a fresh TOTP code on the
 *     CURRENT session (stays/raises to AAL2). It never re-enters the password,
 *     because signInWithPassword() would replace an AAL2 session with AAL1.
 *     Password re-entry is used only when the account has no TOTP factor and
 *     its role does not require MFA.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { platformClient } from '../services/platform/platformClient.js';
import { toast } from './editors/_shared.jsx';
import { capabilityAllowed, roleGatedCapability, ROLE_TIERS } from './iamPolicy.js';
import { endMyAdminSession, touchAdminSession } from '../lib/adminIam.js';
import { acquireScrollLock, registerOverlayLayer, restoreFocusSafely } from '../design/scrollLock.js';

export { VALID_ADMIN_ROLES } from './adminAccess.js';

export const SIGNOUT_REASON_KEY = 'anth-admin-signout-reason';

/** Legacy role navigation (unchanged). New tiers derive navigation from permissions. */
const ROLE_CAPABILITIES = {
  super_admin: ['*'],
  root_infra_admin: ['overview', 'cloud', 'migration', 'database', 'backup', 'email', 'security', 'audit', 'roles', 'settings', 'iam'],
  security_admin: ['overview', 'security', 'audit', 'roles', 'privacy', 'migration', 'backup', 'iam'],
  content_admin: ['overview', 'cms', 'page_builder', 'destinations', 'treks', 'packages', 'pricing', 'itineraries', 'media', 'reviews', 'group_pictures', 'themes', 'revisions', 'settings', 'states', 'campaigns', 'homestays', 'trek_extras'],
  booking_admin: ['overview', 'bookings', 'customers', 'planning', 'messages', 'coupons'],
  finance_admin: ['overview', 'pricing', 'coupons', 'finance', 'bookings', 'revisions', 'campaigns'],
  support_admin: ['overview', 'customers', 'bookings', 'messages', 'planning', 'privacy'],
  read_only_auditor: ['overview', 'audit', 'security', 'revisions', 'privacy', 'cloud', 'backup', 'bookings', 'finance']
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DENY_ALL = {
  user: null,
  roleKey: 'unassigned',
  requireMfa: true,
  canAccess: () => false,
  canMutate: () => false,
  isRootPrivileged: false,
  privilegedSession: null,
  requestStepUp: () => Promise.reject(new Error('Administrator context unavailable.')),
  clearPrivilegedSession: async () => {},
  signOut: async () => {},
  permissions: [],
  can: () => false,
  isPrimary: false
};

const AdminContext = createContext(DENY_ALL);

/** Turns a server RPC payload into the UI session shape, or throws. */
function toPrivilegedSession(payload, fallbackScope) {
  const id = payload?.session_id;
  const expiresAt = payload?.expires_at;
  if (!id || !UUID_RE.test(String(id)) || !expiresAt || !Number.isFinite(Date.parse(expiresAt))) {
    throw new Error('The server did not return a valid privileged session.');
  }
  if (Date.parse(expiresAt) <= Date.now()) throw new Error('The server returned an already-expired privileged session.');
  return {
    sessionId: String(id),
    scope: payload.scope || fallbackScope,
    aal: payload.aal || 'aal1',
    expiresAt: new Date(expiresAt).toISOString()
  };
}

function describeError(err, fallback) {
  const msg = err?.message || err?.error_description || '';
  if (/aal2|mfa/i.test(msg)) return 'Your authenticator code must be verified in this session before privileged actions (AAL2).';
  return msg || fallback;
}

export function AdminControlProvider({ user, assignment, access, sessionInfo, children }) {
  const roleKey = assignment?.is_active === true && assignment.role_key ? assignment.role_key : 'unassigned';
  const requireMfa = assignment?.require_mfa !== false;
  const permissions = useMemo(() => (Array.isArray(access?.permissions) ? access.permissions : []), [access]);
  const isPrimary = Boolean(access?.is_primary);
  const isTier = ROLE_TIERS.includes(roleKey) && roleKey !== 'super_admin';

  const [privilegedSession, setPrivilegedSession] = useState(null);
  const [stepUpModal, setStepUpModal] = useState(null);
  const [, setTick] = useState(0);
  const pendingRef = useRef(null);

  // Rehydrate from the server: only a session bound to THIS auth session is valid.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    platformClient.repository
      .rpc('validate_privileged_session', {})
      .then((res) => {
        if (cancelled || !res?.valid) return;
        try {
          setPrivilegedSession(toPrivilegedSession(res, res.scope || 'root_ops'));
        } catch {
          /* invalid payload: stay locked */
        }
      })
      .catch(() => { /* stay locked; step-up will surface real errors */ });
    return () => { cancelled = true; };
  }, [user?.id]);

  // Expire locally at the server-issued expiry time.
  useEffect(() => {
    if (!privilegedSession) return;
    const ms = Date.parse(privilegedSession.expiresAt) - Date.now();
    if (ms <= 0) {
      setPrivilegedSession(null);
      return;
    }
    const id = setTimeout(() => setPrivilegedSession(null), ms);
    const tick = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => { clearTimeout(id); clearInterval(tick); };
  }, [privilegedSession]);

  // Any sign-out (idle timeout, other tab) drops local privileged state.
  useEffect(() => {
    if (!supabase) return;
    const { data: sub } = supabase.auth.onAuthStateChange((evt) => {
      if (evt === 'SIGNED_OUT') setPrivilegedSession(null);
    });
    return () => sub?.subscription?.unsubscribe();
  }, []);

  const can = useCallback((permissionKey) => roleKey === 'super_admin' || permissions.includes(permissionKey), [roleKey, permissions]);

  const canAccess = useCallback(
    (moduleKey) => {
      // Identity & Access is self-service for every admin (own MFA + recovery
      // codes); its other tabs are filtered by permission and enforced server-side.
      if (moduleKey === 'iam') return isTier || Boolean(ROLE_CAPABILITIES[roleKey]);
      if (isTier) return capabilityAllowed(moduleKey, permissions) || roleGatedCapability(moduleKey, roleKey);
      const caps = ROLE_CAPABILITIES[roleKey] || [];
      return caps.includes('*') || caps.includes(moduleKey);
    },
    [roleKey, isTier, permissions]
  );

  const canMutate = useCallback(
    (moduleKey = null, action = null) => {
      if (isTier) {
        if (moduleKey && action) return permissions.includes(`${moduleKey}.${action}`);
        if (moduleKey) return permissions.some((p) => p.startsWith(`${moduleKey}.`) && !p.endsWith('.view'));
        return roleKey !== 'viewer' || permissions.some((p) => !p.endsWith('.view'));
      }
      if (!ROLE_CAPABILITIES[roleKey] || roleKey === 'read_only_auditor') return false;
      if (moduleKey && !capabilityAllowed(moduleKey, []) && !ROLE_CAPABILITIES[roleKey].includes('*') && !ROLE_CAPABILITIES[roleKey].includes(moduleKey)) {
        return false;
      }
      return true;
    },
    [roleKey, isTier, permissions]
  );

  const isRootPrivileged = Boolean(privilegedSession && Date.parse(privilegedSession.expiresAt) > Date.now());

  const requestStepUp = useCallback(
    (scope = 'root_ops') => {
      const knownRole = Boolean(ROLE_CAPABILITIES[roleKey]) || isTier;
      // Viewers / auditors may step up only for their own recovery codes (server enforces the same rule).
      const restricted = roleKey === 'read_only_auditor' || roleKey === 'viewer';
      if (!knownRole || (restricted && scope !== 'mfa_recovery_codes')) {
        return Promise.reject(new Error('Your administrator role cannot open privileged sessions.'));
      }
      if (privilegedSession && Date.parse(privilegedSession.expiresAt) > Date.now()) {
        return Promise.resolve(privilegedSession);
      }
      if (pendingRef.current) return pendingRef.current;
      const p = new Promise((resolve, reject) => {
        setStepUpModal({ scope, resolve, reject });
      }).finally(() => { pendingRef.current = null; });
      pendingRef.current = p;
      return p;
    },
    [privilegedSession, roleKey, isTier]
  );

  const clearPrivilegedSession = useCallback(async () => {
    const id = privilegedSession?.sessionId;
    setPrivilegedSession(null);
    try {
      await platformClient.repository.rpc('revoke_privileged_session', { p_session_id: id || null });
      toast('Privileged session locked.');
    } catch (err) {
      // Local state is already locked (the safe direction); report the server failure honestly.
      toast(`Locked in this browser, but the server could not revoke the session: ${err?.message || 'unknown error'}. It still expires within 15 minutes.`, 'error');
    }
  }, [privilegedSession]);

  /** Secure logout: revoke the server admin session + step-ups, then end the Auth session. */
  const signOut = useCallback(async (reason = null) => {
    try {
      await endMyAdminSession();
    } catch {
      /* still sign out; server sessions are bound to this auth session */
    }
    if (reason) {
      try { sessionStorage.setItem(SIGNOUT_REASON_KEY, reason); } catch { /* storage unavailable */ }
    }
    setPrivilegedSession(null);
    await supabase?.auth.signOut();
  }, []);

  const value = useMemo(
    () => ({
      user,
      roleKey,
      requireMfa,
      canAccess,
      canMutate,
      isRootPrivileged,
      privilegedSession,
      requestStepUp,
      clearPrivilegedSession,
      signOut,
      permissions,
      can,
      isPrimary
    }),
    [user, roleKey, requireMfa, canAccess, canMutate, isRootPrivileged, privilegedSession, requestStepUp, clearPrivilegedSession, signOut, permissions, can, isPrimary]
  );

  return (
    <AdminContext.Provider value={value}>
      <SessionGuard initial={sessionInfo} onEnded={signOut} />
      {children}
      {stepUpModal && (
        <StepUpAuthDialog
          user={user}
          scope={stepUpModal.scope}
          requireMfa={requireMfa}
          onSuccess={(sess) => {
            setPrivilegedSession(sess);
            stepUpModal.resolve(sess);
            setStepUpModal(null);
          }}
          onCancel={() => {
            stepUpModal.reject(new Error('Privileged verification cancelled.'));
            setStepUpModal(null);
          }}
        />
      )}
    </AdminContext.Provider>
  );
}

export function useAdminControl() {
  return useContext(AdminContext);
}

const SESSION_END_MESSAGES = {
  expired_idle: 'You were signed out after a period of inactivity.',
  expired_max_lifetime: 'Your admin session reached its maximum length. Please sign in again.',
  member_suspended: 'Your administrator access was suspended.',
  member_removed: 'Your administrator access was removed.',
  password_changed: 'Your password changed, so admin sessions were ended. Please sign in again.',
  mfa_reset: 'Your authenticator was reset. Sign in again to set up a new one.',
  revoked_by_admin: 'A super administrator ended your admin session.',
  logout: 'You signed out.',
  access_ended: 'Your administrator access is no longer active.'
};
const ACCESS_ENDED_RE = /not an active administrator|aal2|MFA|Unauthorized|session id|revoked/i;

/**
 * Server-backed session guard. The server (touch_admin_session /
 * admin_session_valid in every RLS check) is the enforcement point; this
 * component keeps the registry fresh while the admin is active, warns before
 * idle or maximum-lifetime expiry, and signs out when the server says so.
 */
function SessionGuard({ initial, onEnded }) {
  const [info, setInfo] = useState(initial || null);
  const [warning, setWarning] = useState(null); // 'idle' | 'max' | null
  const lastActivity = useRef(Date.now());
  const lastTouch = useRef(Date.now());
  const ended = useRef(false);
  const touching = useRef(false);
  const maxDismissed = useRef(false);

  const end = useCallback((reasonKey) => {
    if (ended.current) return;
    ended.current = true;
    Promise.resolve(onEnded(SESSION_END_MESSAGES[reasonKey] || 'Your admin session ended. Please sign in again.')).catch(() => {
      ended.current = false;
    });
  }, [onEnded]);

  const touch = useCallback(async () => {
    if (touching.current || ended.current) return;
    touching.current = true;
    try {
      const res = await touchAdminSession(typeof navigator !== 'undefined' ? navigator.userAgent : null);
      if (!res?.ok) {
        end(res?.reason || 'access_ended');
        return;
      }
      lastTouch.current = Date.now();
      setInfo(res);
      setWarning(null);
    } catch (err) {
      // Access-ending errors sign out; transient network errors retry next heartbeat.
      if (ACCESS_ENDED_RE.test(String(err?.message || ''))) end('access_ended');
    } finally {
      touching.current = false;
    }
  }, [end]);

  useEffect(() => {
    if (!initial) touch();
    const mark = () => { lastActivity.current = Date.now(); };
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));
    return () => events.forEach((e) => window.removeEventListener(e, mark));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (ended.current) return;
      const now = Date.now();
      const idleMs = (Number(info?.idle_timeout_minutes) || 30) * 60_000;
      const heartbeatMs = (Number(info?.heartbeat_seconds) || 120) * 1000;
      const maxAt = Date.parse(info?.expires_at || '');

      if (Number.isFinite(maxAt) && now >= maxAt) return end('expired_max_lifetime');
      if (now - lastActivity.current >= idleMs) return end('expired_idle');

      if (now - lastActivity.current >= idleMs - 120_000) setWarning('idle');
      else if (Number.isFinite(maxAt) && maxAt - now <= 300_000 && !maxDismissed.current) setWarning('max');

      if (lastActivity.current > lastTouch.current && now - lastTouch.current >= heartbeatMs) touch();
    }, 15_000);
    return () => clearInterval(id);
  }, [info, end, touch]);

  const warnPanelRef = useRef(null);

  useEffect(() => {
    if (!warning) return undefined;
    const prev = document.activeElement;
    const releaseScroll = acquireScrollLock();
    const unregisterLayer = registerOverlayLayer({
      panelRef: warnPanelRef,
      dismissible: false,
      trapTab: true
    });
    return () => {
      unregisterLayer();
      releaseScroll();
      restoreFocusSafely(prev, warnPanelRef.current);
    };
  }, [warning]);

  if (!warning) return null;
  const maxAt = info?.expires_at ? new Date(info.expires_at) : null;
  return (
    <div className="fixed inset-0 z-[230] bg-black/70 flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="session-warn-title">
      <div ref={warnPanelRef} className="w-full max-w-sm rounded-2xl border border-cream/20 bg-base p-6 text-cream shadow-2xl space-y-3">
        <h2 id="session-warn-title" className="serif text-2xl">
          {warning === 'idle' ? 'Still there?' : 'Session ending soon'}
        </h2>
        <p className="text-sm text-cream/70">
          {warning === 'idle'
            ? 'You will be signed out in about two minutes because of inactivity.'
            : `For security, admin sessions end at ${maxAt ? maxAt.toLocaleTimeString() : 'the maximum session length'}. Save your work; you will need to sign in again.`}
        </p>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={() => end('logout')} className="px-4 py-2 rounded-full border border-cream/20 text-xs text-cream/80 hover:border-cream/50">
            Sign out now
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => {
              lastActivity.current = Date.now();
              if (warning === 'max') maxDismissed.current = true;
              setWarning(null);
              if (warning === 'idle') touch();
            }}
            className="px-5 py-2 rounded-full bg-ember text-xs font-semibold text-cream hover:bg-cream hover:text-ink"
          >
            {warning === 'idle' ? 'Stay signed in' : 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
}

function StepUpAuthDialog({ user, scope, requireMfa, onSuccess, onCancel }) {
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [factor, setFactor] = useState(null);
  const [checking, setChecking] = useState(true);
  const [statusError, setStatusError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const stepUpPanelRef = useRef(null);
  const stateRef = useRef({ busy, onCancel });
  stateRef.current = { busy, onCancel };

  useEffect(() => {
    const prev = document.activeElement;
    const releaseScroll = acquireScrollLock();
    const unregisterLayer = registerOverlayLayer({
      panelRef: stepUpPanelRef,
      dismissible: true,
      trapTab: true,
      onEscape: () => { if (!stateRef.current.busy) stateRef.current.onCancel?.(); }
    });
    return () => {
      unregisterLayer();
      releaseScroll();
      restoreFocusSafely(prev, stepUpPanelRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    platformClient.auth
      .listMfaFactors()
      .then((res) => {
        if (cancelled) return;
        setFactor((res?.totp || []).find((f) => f.status === 'verified') || null);
      })
      .catch((err) => {
        if (!cancelled) setStatusError(err?.message || 'Could not read your MFA factors.');
      })
      .finally(() => { if (!cancelled) setChecking(false); });
    return () => { cancelled = true; };
  }, []);

  const usesTotp = Boolean(factor);
  const blocked = !checking && !statusError && !usesTotp && requireMfa;

  async function onSubmit(e) {
    e.preventDefault();
    if (busy || checking || blocked || statusError) return;
    setError(null);

    const code = totpCode.replace(/\s+/g, '');
    if (usesTotp && !/^\d{6}$/.test(code)) return setError('Enter the 6-digit code from your authenticator app.');
    if (!usesTotp && !password) return setError('Re-enter your current administrator password.');

    setBusy(true);
    try {
      if (usesTotp) {
        // Fresh TOTP proof on the current session (keeps/raises AAL2, no password downgrade).
        await platformClient.auth.verifyTotpStepUp(factor.id, code);
      } else {
        await platformClient.auth.reauthenticatePassword(user.email, password);
      }

      let payload;
      try {
        payload = await platformClient.repository.rpc('open_privileged_session', { p_scope: scope });
      } catch (rpcErr) {
        throw new Error(describeError(rpcErr, 'The server refused to open a privileged session.'));
      }
      onSuccess(toPrivilegedSession(payload, scope));
    } catch (err) {
      setError(describeError(err, 'Verification failed. Check your code or password and try again.'));
      setTotpCode('');
    } finally {
      setBusy(false);
      setPassword('');
    }
  }

  return (
    <div
      className="fixed inset-0 z-[220] bg-black/75 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stepup-title"
      onClick={(e) => { if (e.target === e.currentTarget && !busy) onCancel?.(); }}
    >
      <div ref={stepUpPanelRef} className="w-full max-w-md rounded-2xl border border-cream/20 bg-base p-6 text-cream shadow-2xl space-y-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-ember">Privileged step-up</span>
          <h2 id="stepup-title" className="serif text-2xl mt-1">Confirm it's you</h2>
          <p className="text-xs text-cream/60 mt-1">
            Action scope: <code className="text-cream/80">{scope}</code>. The unlock lasts 15 minutes, applies only to this
            sign-in, and ends when you sign out.
          </p>
        </div>

        {checking && <p className="text-xs text-cream/60" role="status">Checking your sign-in factors…</p>}

        {statusError && (
          <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 p-2.5 text-[11.5px] text-red-200">
            {statusError}
          </p>
        )}

        {blocked && (
          <p role="alert" className="rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5 text-[11.5px] text-amber-100">
            Your role requires an authenticator app, but none is enrolled on this account. Sign out and sign in again to
            complete authenticator setup before using privileged actions.
          </p>
        )}

        {!checking && !statusError && !blocked && (
          <form onSubmit={onSubmit} className="space-y-3">
            {usesTotp ? (
              <label className="block text-xs">
                <span className="uppercase tracking-[0.14em] text-cream/60">6-digit authenticator code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  placeholder="000000"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="mt-1.5 w-full rounded-lg border border-cream/20 bg-cream/[0.05] px-3 py-2 text-sm font-mono tracking-[0.3em] text-cream outline-none focus:border-ember"
                />
              </label>
            ) : (
              <label className="block text-xs">
                <span className="uppercase tracking-[0.14em] text-cream/60">Current password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-cream/20 bg-cream/[0.05] px-3 py-2 text-sm text-cream outline-none focus:border-ember"
                />
              </label>
            )}

            {error && <p role="alert" className="text-xs font-semibold text-ember">{error}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={onCancel} disabled={busy} className="px-4 py-2 rounded-full border border-cream/20 text-xs text-cream/80 hover:border-cream/50">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="px-5 py-2 rounded-full bg-ember text-xs font-semibold text-cream hover:bg-cream hover:text-ink disabled:opacity-50">
                {busy ? 'Verifying…' : 'Unlock for 15 min'}
              </button>
            </div>
          </form>
        )}

        {(blocked || statusError) && (
          <div className="flex justify-end">
            <button type="button" onClick={onCancel} className="px-4 py-2 rounded-full border border-cream/20 text-xs text-cream/80 hover:border-cream/50">
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
