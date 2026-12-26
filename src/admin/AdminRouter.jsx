import { Component, useCallback, useEffect, useRef, useState } from 'react';
import { supabase, supabaseEnabled, environmentBlocked, runtimeEnvironment } from '../lib/supabase.js';
import { adminEnvironmentDiagnostic } from '../lib/environment.js';
import { EnvironmentDiagnosticPanel } from './EnvironmentNotice.jsx';
import AdminLogin from './Login.jsx';
import AdminDashboard from './Dashboard.jsx';
import MfaEnroll from './MfaEnroll.jsx';
import MfaChallenge from './MfaChallenge.jsx';
import AdminSetup, { consumeAuthLinkFromUrl } from './AdminSetup.jsx';
import { evaluateAdminAccess, evaluateMfaStep, sessionStartError } from './adminAccess.js';
import { SIGNOUT_REASON_KEY } from './adminSessionContext.jsx';
import { endMyAdminSession, getMyAdminAccess, touchAdminSession, redeemRecoveryCode } from '../lib/adminIam.js';
import { logError } from '../lib/logger.js';

const ROLE_QUERY_TIMEOUT_MS = 8000;
const SESSION_START_TIMEOUT_MS = 15000;
const SESSION_END_MESSAGES = {
  expired_idle: 'Your previous admin session expired after inactivity. Please sign in again.',
  expired_max_lifetime: 'Your admin session reached its maximum length. Please sign in again.',
  revoked: 'This admin session was revoked. Please sign in again.'
};

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, rej) => setTimeout(() => rej(new Error(`${label} timed out — check your connection to Supabase.`)), ms))
  ]);
}

/**
 * Admin gate, in order (each step fails closed):
 *   auth link in URL → session → access (assignment + profile) → onboarding
 *   (password setup) → MFA (enroll / AAL2 challenge) → server admin session
 *   registered (touch_admin_session) → dashboard.
 * The database enforces the same rules on every query (migration 15).
 */
export default function AdminRouter() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [access, setAccess] = useState({ ok: false, reason: null });
  const [assignment, setAssignment] = useState(null);
  const [mfa, setMfa] = useState({ aal: null, verifiedFactor: null, error: null });
  const [backendDown, setBackendDown] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [linkMessage, setLinkMessage] = useState(null);
  const [adminSession, setAdminSession] = useState({ state: 'idle', info: null, access: null, error: null });
  const bootSeq = useRef(0);
  const lastUserRef = useRef(undefined);
  const sessionAttempt = useRef(0);

  useEffect(() => {
    if (!supabaseEnabled) return;
    let cancelled = false;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 6000) : null;
    // The public anon key is sent with every Supabase request; without it the
    // health endpoint answers 401 and the browser logs an error on each visit.
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`, {
      method: 'GET',
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      ...(ctrl ? { signal: ctrl.signal } : {})
    })
      .then(() => { if (!cancelled) setBackendDown(false); })
      .catch(() => { if (!cancelled) setBackendDown(true); })
      .finally(() => { if (timer) clearTimeout(timer); });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      ctrl?.abort();
    };
  }, []);

  // No anonymous pre-sign-in query of administrator tables: it would tell any
  // visitor whether admin access exists and log a 401/404 on every visit. The
  // environment-specific diagnostic is shown after sign-in, at the role check.

  const refreshAccess = useCallback(async (userId) => {
    try {
      const [profileRes, assignRes] = await withTimeout(
        Promise.all([
          supabase.from('profiles').select('role, account_status').eq('id', userId).maybeSingle(),
          supabase.from('admin_role_assignments')
            .select('role_key, is_active, require_mfa, onboarding_status, is_primary')
            .eq('user_id', userId).maybeSingle()
        ]),
        ROLE_QUERY_TIMEOUT_MS,
        'Role check'
      );
      const decision = evaluateAdminAccess({
        profile: profileRes.data,
        profileError: profileRes.error,
        assignment: assignRes.data,
        assignmentError: assignRes.error
      });
      setAccess(decision);
      setAssignment(decision.ok || decision.onboarding || decision.passwordChange ? assignRes.data : null);
    } catch (e) {
      setAccess({ ok: false, reason: String(e?.message || e) });
      setAssignment(null);
    }
  }, []);

  const refreshMfa = useCallback(async () => {
    try {
      const [{ data: aalData, error: aalErr }, { data: factors, error: fErr }] = await withTimeout(
        Promise.all([supabase.auth.mfa.getAuthenticatorAssuranceLevel(), supabase.auth.mfa.listFactors()]),
        ROLE_QUERY_TIMEOUT_MS,
        'MFA status check'
      );
      if (aalErr || fErr) throw aalErr || fErr;
      const verifiedFactor = factors?.totp?.find((f) => f.status === 'verified') || null;
      setMfa({ aal: aalData, verifiedFactor, error: null });
    } catch (e) {
      setMfa({ aal: null, verifiedFactor: null, error: String(e?.message || e) });
    }
  }, []);

  // === auth bootstrap (consume invite / recovery / OAuth links first) ===
  useEffect(() => {
    if (!supabaseEnabled) { setLoading(false); return; }
    let cancelled = false;

    async function bootstrap(currentSession) {
      const seq = ++bootSeq.current;
      if (cancelled) return;
      setSession(currentSession);
      // Token refreshes keep the same user: keep the running admin session (no dashboard remount).
      const nextUser = currentSession?.user?.id || null;
      if (lastUserRef.current !== nextUser) {
        sessionAttempt.current += 1; // drop any in-flight start for the previous user
        setAdminSession({ state: 'idle', info: null, access: null, error: null });
      }
      lastUserRef.current = nextUser;
      if (!currentSession) {
        setAccess({ ok: false, reason: null });
        setAssignment(null);
        setMfa({ aal: null, verifiedFactor: null, error: null });
        setLoading(false);
        return;
      }
      await Promise.all([refreshAccess(currentSession.user.id), refreshMfa()]);
      if (!cancelled && seq === bootSeq.current) setLoading(false);
    }

    let sub = null;
    (async () => {
      const link = await consumeAuthLinkFromUrl();
      if (cancelled) return;
      if (link.error) setLinkMessage(`This link could not be used: ${link.error}. Links are single-use and expire — ask for a new one.`);
      try {
        const { data } = await supabase.auth.getSession();
        await bootstrap(data.session);
      } catch {
        if (!cancelled) setLoading(false);
      }
      const res = supabase.auth.onAuthStateChange((_event, s) => {
        setTimeout(() => bootstrap(s), 0); // never await Supabase calls inside the callback
      });
      sub = res.data.subscription;
    })();

    return () => {
      cancelled = true;
      sub?.unsubscribe();
    };
  }, [refreshAccess, refreshMfa]);

  const step = access.ok ? evaluateMfaStep({ assignment, verifiedFactor: mfa.verifiedFactor, aal: mfa.aal }) : null;

  // === register the server-side admin session once MFA is satisfied ===
  // An attempt counter (not effect cleanup) discards stale results. This effect
  // depends on adminSession.state and sets it to 'starting' itself, so a cleanup
  // flag would cancel its own request and leave "Starting secure admin session…"
  // on screen forever. That was the root cause of the stuck screen.
  useEffect(() => () => { sessionAttempt.current += 1; }, []);
  useEffect(() => {
    if (!session || !access.ok || mfa.error || step !== 'none' || adminSession.state !== 'idle') return;
    const attempt = ++sessionAttempt.current;
    const stale = () => attempt !== sessionAttempt.current;
    setAdminSession({ state: 'starting', info: null, access: null, error: null });
    (async () => {
      try {
        const me = await withTimeout(getMyAdminAccess(), SESSION_START_TIMEOUT_MS, 'Loading your administrator access');
        const info = await withTimeout(touchAdminSession(navigator.userAgent), SESSION_START_TIMEOUT_MS, 'Starting the admin session');
        if (stale()) return;
        if (!info?.ok) {
          try { sessionStorage.setItem(SIGNOUT_REASON_KEY, SESSION_END_MESSAGES[info?.reason] || SESSION_END_MESSAGES.revoked); } catch { /* ignore */ }
          await supabase.auth.signOut();
          return;
        }
        setAdminSession({ state: 'ok', info, access: me, error: null });
        // Onboarding finished on the setup URL: land on the Control Room without a manual step.
        if (/\/control-room\/setup\/?$/.test(window.location.pathname)) {
          window.history.replaceState(null, '', '/control-room');
        } else if (/\/antariksha-control-panel\/setup\/?$/.test(window.location.pathname)) {
          window.history.replaceState(null, '', '/antariksha-control-panel');
        }
      } catch (err) {
        if (!stale()) setAdminSession({ state: 'error', info: null, access: null, error: sessionStartError(err) });
      }
    })();
  }, [session, access.ok, mfa.error, step, adminSession.state]);

  async function hardSignOut() {
    try { await endMyAdminSession(); } catch { /* best effort */ }
    try { await supabase.auth.signOut({ scope: 'local' }); } catch { /* clear below */ }
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith('sb-') || k === 'anth-auth' || k.startsWith('anth-auth-')) localStorage.removeItem(k);
      });
    } catch { /* storage unavailable */ }
    window.location.replace('/control-room');
  }

  async function onRecoveryCode(code) {
    await redeemRecoveryCode(code); // throws the server's message on failure
    await supabase.auth.refreshSession();
    await refreshMfa(); // no verified factor now → mandatory re-enrollment
  }

  if (environmentBlocked) {
    // A staging build configured with the production project: no client exists at all.
    return (
      <SetupGate title="Environment mismatch">
        The Control Room will not connect from this deployment.
        <EnvironmentDiagnosticPanel diagnostic={adminEnvironmentDiagnostic(runtimeEnvironment)} />
      </SetupGate>
    );
  }

  if (!supabaseEnabled) {
    return (
      <SetupGate title="Setup required">
        Supabase isn't configured. Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> for this
        environment and rebuild.
      </SetupGate>
    );
  }

  if (backendDown) {
    return (
      <SetupGate title="Backend unreachable">
        The Supabase project behind this site can't be reached (paused, deleted, or blocked by the network). Restore it
        from the Supabase dashboard and retry.
        <button onClick={() => window.location.reload()} className="mt-6 mx-auto block px-4 py-2 rounded-full bg-white text-ink text-sm">Retry</button>
      </SetupGate>
    );
  }

  if (loading) return <FullScreen>Checking administrator access…</FullScreen>;

  if (!session) return <AdminLogin linkMessage={linkMessage} />;

  // Invited admins (onboarding) — and, on the setup URL only, a Dashboard-invited
  // account with no role yet (primary bootstrap, step 18) — set their password here.
  // This only changes the signed-in user's own password; it grants no access.
  const onSetupPath = typeof window !== 'undefined' && /\/(control-room|antariksha-control-panel)\/setup$/.test(window.location.pathname.replace(/\/+$/, ''));
  if (access.onboarding || access.passwordChange || (onSetupPath && !access.ok && !assignment && !access.reason)) {
    return (
      <AdminSetup
        mode={access.passwordChange ? 'change' : 'setup'}
        user={session.user}
        onSignOut={hardSignOut}
        onCompleted={async () => { await Promise.all([refreshAccess(session.user.id), refreshMfa()]); }}
      />
    );
  }

  if (!access.ok) {
    const diagnostic = adminEnvironmentDiagnostic(runtimeEnvironment, access);
    return (
      <SetupGate title="Access denied">
        This account can't open the control panel.
        {access.reason && <div className="mt-4 text-xs text-ember/90 break-words" role="alert">Reason: {access.reason}</div>}
        {diagnostic ? (
          <EnvironmentDiagnosticPanel diagnostic={diagnostic} accessCode={access.diagnostic || null} />
        ) : (
          access.diagnostic && <div className="mt-2 text-[11px] text-cream/40">Diagnostic code: {access.diagnostic}</div>
        )}
        <div className="mt-3 text-xs text-cream/50">
          Administrator access requires an invitation from a super administrator, a verified email, a password and an
          authenticator app. If access was just granted, re-check.
        </div>
        <button
          onClick={async () => {
            setRechecking(true);
            try { await refreshAccess(session.user.id); } finally { setRechecking(false); }
          }}
          disabled={rechecking}
          className="mt-6 mr-3 px-4 py-2 rounded-full bg-ember text-cream text-sm disabled:opacity-50"
        >{rechecking ? 'Checking…' : 'Re-check access'}</button>
        <button onClick={hardSignOut} className="mt-6 px-4 py-2 rounded-full bg-white text-ink text-sm">Sign out</button>
      </SetupGate>
    );
  }

  if (mfa.error) {
    return (
      <SetupGate title="Verification unavailable">
        Your two-factor status could not be confirmed, so the control panel stays locked.
        <div className="mt-4 text-xs text-ember/90 break-words" role="alert">Reason: {mfa.error}</div>
        <button onClick={refreshMfa} className="mt-6 mr-3 px-4 py-2 rounded-full bg-ember text-cream text-sm">Retry</button>
        <button onClick={hardSignOut} className="mt-6 px-4 py-2 rounded-full bg-white text-ink text-sm">Sign out</button>
      </SetupGate>
    );
  }

  if (step === 'enroll') {
    return <MfaEnroll userEmail={session.user.email} onSuccess={refreshMfa} onCancel={hardSignOut} />;
  }

  if (step === 'challenge') {
    return (
      <MfaChallenge
        factor={mfa.verifiedFactor}
        userId={session.user.id}
        onSuccess={refreshMfa}
        onCancel={hardSignOut}
        onUseRecoveryCode={onRecoveryCode}
      />
    );
  }

  if (adminSession.state === 'error') {
    return (
      <SetupGate title="Secure session unavailable">
        The server did not start an admin session, so the control panel stays locked.
        <div className="mt-4 text-xs text-ember/90 break-words" role="alert">Reason: {adminSession.error}</div>
        <button onClick={() => setAdminSession({ state: 'idle', info: null, access: null, error: null })} className="mt-6 mr-3 px-4 py-2 rounded-full bg-ember text-cream text-sm">Retry</button>
        <button onClick={hardSignOut} className="mt-6 px-4 py-2 rounded-full bg-white text-ink text-sm">Sign out</button>
      </SetupGate>
    );
  }

  if (adminSession.state !== 'ok') return <FullScreen>Starting secure admin session…</FullScreen>;

  return (
    <AdminErrorBoundary>
      <AdminDashboard user={session.user} assignment={assignment} access={adminSession.access} sessionInfo={adminSession.info} />
    </AdminErrorBoundary>
  );
}

// Catches render crashes inside the dashboard and shows the actual error
// with a reload button, instead of a blank screen.
class AdminErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null, correlationId: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    const rec = logError('admin-boundary', 'render_crash', error, {
      componentStackHead: String(info?.componentStack || '').slice(0, 200),
    });
    this.setState({ correlationId: rec.correlationId });
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen grid place-items-center bg-base text-cream px-6">
        <div className="max-w-xl text-center">
          <div className="eyebrow text-ember">Control Panel</div>
          <h1 className="serif text-4xl mt-3 mb-4">Something broke</h1>
          <p className="text-cream/70 text-sm leading-relaxed break-words">{String(this.state.error?.message || this.state.error)}</p>
          {this.state.correlationId && <p className="mt-2 text-xs text-cream/45 font-mono">Ref: {this.state.correlationId}</p>}
          <button onClick={() => window.location.reload()} className="mt-8 px-5 py-2.5 rounded-full bg-cream text-ink text-sm font-medium">Reload panel</button>
        </div>
      </div>
    );
  }
}

function FullScreen({ children }) {
  return <div className="min-h-screen grid place-items-center bg-base text-cream" role="status">{children}</div>;
}

function SetupGate({ title, children }) {
  return (
    <div className="min-h-screen grid place-items-center bg-base text-cream px-6">
      <div className="max-w-xl text-center">
        <div className="eyebrow text-ember">Control Panel</div>
        <h1 className="serif text-4xl mt-3 mb-6">{title}</h1>
        <div className="text-cream/80 text-sm leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
