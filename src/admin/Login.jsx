import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { resetPassword, useAuthProviders } from '../lib/auth.js';
import { SIGNOUT_REASON_KEY } from './adminSessionContext.jsx';
import { describeAdminSignInError, signInDiagnostics } from './signInErrors.js';
import { EnvironmentBadge } from './EnvironmentNotice.jsx';

const RESET_KEY = 'anth-admin-reset-requested-at';
const MAX_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 10;
const STORE_KEY = 'anth-admin-lockout';

function readLockout() {
  try {
    return JSON.parse(sessionStorage.getItem(STORE_KEY) || '{}');
  } catch {
    return {};
  }
}

function writeLockout(data) {
  sessionStorage.setItem(STORE_KEY, JSON.stringify(data));
}

export default function AdminLogin({ linkMessage = null }) {
  const { googleEnabled } = useAuthProviders();
  const [notice] = useState(() => {
    try {
      const r = sessionStorage.getItem(SIGNOUT_REASON_KEY);
      sessionStorage.removeItem(SIGNOUT_REASON_KEY);
      return r;
    } catch {
      return null;
    }
  });
  const [googleBusy, setGoogleBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const [errHint, setErrHint] = useState(null);
  const [busy, setBusy] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetNotice, setResetNotice] = useState(null);

  useEffect(() => {
    const { lockedUntil = 0 } = readLockout();
    if (lockedUntil > Date.now()) setLockedUntil(lockedUntil);
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    setErr(null);
    setErrHint(null);

    const store = readLockout();
    if (store.lockedUntil && store.lockedUntil > Date.now()) {
      setErr(`Too many attempts. Try again in ${Math.ceil((store.lockedUntil - Date.now()) / 60000)} min.`);
      return;
    }

    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);

    if (error) {
      // Only real credential rejections count toward the lockout; network,
      // rate-limit and service errors get their own accurate message.
      const info = describeAdminSignInError(error);
      // Safe diagnostics only: kind, code, status, project — never email, password or tokens.
      console.warn('[control-room] sign-in rejected', signInDiagnostics(error, info.kind, import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_APP_ENV));
      if (!info.countsAsAttempt) {
        setErr(info.message);
        return;
      }
      const attempts = (store.attempts || 0) + 1;
      const next = { attempts };
      if (attempts >= MAX_ATTEMPTS) {
        next.lockedUntil = Date.now() + LOCKOUT_MINUTES * 60_000;
        setLockedUntil(next.lockedUntil);
        setErr(`Too many failed attempts. Locked for ${LOCKOUT_MINUTES} minutes.`);
      } else {
        setErr(`${info.message} (${MAX_ATTEMPTS - attempts} attempts left)`);
        setErrHint(info.hint || null);
      }
      writeLockout(next);
      return;
    }

    writeLockout({});
  }

  async function onGoogle() {
    setErr(null);
    setGoogleBusy(true);
    // Google sign-in is AAL1: the authenticator challenge still follows before any admin access.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/control-room`, queryParams: { prompt: 'select_account' } }
    });
    if (error) {
      setGoogleBusy(false);
      setErr(error.message || 'Google sign-in could not start.');
    }
  }

  // Same response whether or not the address has an account (no enumeration).
  async function onForgot() {
    setErr(null);
    setResetNotice(null);
    const addr = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
      setErr('Enter your email address above first, then choose "Forgot your password?".');
      return;
    }
    let last = 0;
    try { last = Number(sessionStorage.getItem(RESET_KEY) || 0); } catch { /* storage unavailable */ }
    if (Date.now() - last < 60_000) {
      setResetNotice('A reset link was requested a moment ago. Wait a minute before asking again.');
      return;
    }
    setResetBusy(true);
    try {
      await resetPassword(addr, '/control-room');
    } catch {
      /* deliberately ignored: the message below never reveals whether the account exists */
    }
    try { sessionStorage.setItem(RESET_KEY, String(Date.now())); } catch { /* storage unavailable */ }
    setResetBusy(false);
    setResetNotice('If that address belongs to an account, a password reset link is on its way. Set the new password from the link, then return here to sign in. Your authenticator is still required.');
  }

  const isLocked = lockedUntil > Date.now();

  return (
    <div className="min-h-screen bg-base text-cream grid place-items-center px-6">
      <form onSubmit={onSubmit} className="w-full max-w-md">
        <EnvironmentBadge className="mb-6" />
        <div className="eyebrow text-ember mb-3">Control Room</div>
        <h1 className="serif text-4xl mb-2">Restricted access</h1>
        <p className="text-cream/60 text-sm mb-8">Authenticated administrators only. An authenticator app is required after sign-in.</p>

        {(notice || linkMessage) && (
          <div role="status" className="mb-6 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
            {linkMessage || notice}
          </div>
        )}

        <label htmlFor="admin-login-email" className="block text-xs uppercase tracking-[0.2em] text-cream/60">Email</label>
        <input
          id="admin-login-email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isLocked || busy}
          className="mt-2 w-full bg-transparent border-b border-cream/20 focus:border-ember outline-none py-2 text-cream"
        />

        <label htmlFor="admin-login-password" className="block text-xs uppercase tracking-[0.2em] text-cream/60 mt-6">Password</label>
        <input
          id="admin-login-password"
          type="password"
          autoComplete="current-password"
          required
          minLength={8}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isLocked || busy}
          className="mt-2 w-full bg-transparent border-b border-cream/20 focus:border-ember outline-none py-2 text-cream"
        />

        {err && <div role="alert" data-testid="admin-login-error" className="mt-6 text-sm text-ember">{err}</div>}
        {err && errHint && <p data-testid="admin-login-hint" className="mt-2 text-xs text-cream/60">{errHint}</p>}

        <button
          type="submit"
          disabled={isLocked || busy}
          className="mt-10 w-full px-6 py-3 rounded-full bg-cream text-ink font-medium disabled:opacity-40 hover:bg-ember hover:text-cream transition-colors"
        >
          {busy ? 'Verifying…' : isLocked ? 'Locked' : 'Sign In'}
        </button>

        {googleEnabled && (
          <button
            type="button"
            onClick={onGoogle}
            disabled={googleBusy || busy}
            className="mt-4 w-full px-6 py-3 rounded-full border border-cream/25 text-cream text-sm font-medium disabled:opacity-40 hover:border-cream/60 transition-colors"
          >
            {googleBusy ? 'Redirecting to Google…' : 'Continue with Google'}
          </button>
        )}

        <div className="mt-6 text-xs text-cream/50">
          <button type="button" onClick={onForgot} disabled={resetBusy || busy} className="underline hover:text-cream disabled:opacity-40">
            {resetBusy ? 'Sending reset link…' : 'Forgot your password?'}
          </button>
          {resetNotice && <p role="status" className="mt-2 text-cream/70">{resetNotice}</p>}
        </div>
        <p className="mt-4 text-xs text-cream/40">
          Admin sessions end after inactivity and at a maximum length set by the super administrator. Repeated failed attempts lock sign-in temporarily.
        </p>
      </form>
    </div>
  );
}
