import { useEffect, useMemo, useState } from 'react';
import { KeyRound, ShieldCheck, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import { supabase } from '../lib/supabase.js';
import { completeAdminOnboarding } from '../lib/adminIam.js';
import { passwordProblems } from './iamPolicy.js';

/**
 * Reads a Supabase auth link from the current URL and turns it into a session.
 * Supported (all single-use and expiring, enforced by Supabase Auth):
 *   ?code=…                        PKCE (OAuth / client-initiated recovery)
 *   ?token_hash=…&type=invite|recovery|magiclink   custom email templates
 *   #access_token=…&refresh_token=…&type=invite|recovery   default templates
 * The URL is cleaned immediately so tokens never stay in history.
 */
export async function consumeAuthLinkFromUrl() {
  if (typeof window === 'undefined' || !supabase) return { handled: false };
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const clean = () => window.history.replaceState(null, '', url.pathname);
  const linkError = url.searchParams.get('error_description') || hash.get('error_description');
  if (linkError) {
    clean();
    return { handled: true, error: linkError.replace(/\+/g, ' ') };
  }
  try {
    const code = url.searchParams.get('code');
    if (code) {
      clean();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      return { handled: true, error: error?.message || null };
    }
    const tokenHash = url.searchParams.get('token_hash');
    const type = url.searchParams.get('type');
    if (tokenHash && ['invite', 'recovery', 'magiclink', 'email'].includes(type)) {
      clean();
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      return { handled: true, error: error?.message || null, type };
    }
    const accessToken = hash.get('access_token');
    const refreshToken = hash.get('refresh_token');
    if (accessToken && refreshToken) {
      clean();
      const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      return { handled: true, error: error?.message || null, type: hash.get('type') };
    }
  } catch (err) {
    clean();
    return { handled: true, error: err?.message || 'This link could not be used.' };
  }
  return { handled: false };
}

const REASONS = {
  expired: 'This invitation has expired. Ask a super administrator to resend it.',
  password_required: 'Set a new password first.',
  password_verification_unavailable:
    'Your password was saved, but this database cannot yet confirm password changes (a required security trigger is not installed). Onboarding is paused until the project owner resolves it. Contact the super administrator.'
};

/**
 * First-time administrator setup: verified email (via the link) → new strong
 * password (Supabase Auth) → server completes onboarding (invitation must be
 * pending, unexpired, email-matched). MFA enrollment follows in AdminRouter.
 *
 * mode="change": the account signed in with a temporary password (step 16
 * bootstrap marked it 'password_change_required'). The current password is
 * re-checked by Supabase Auth, a different strong password is set, and the
 * database trigger (not this screen) unlocks the account.
 */
export default function AdminSetup({ user, onCompleted, onSignOut, mode = 'setup' }) {
  const changeMode = mode === 'change';
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [done, setDone] = useState(false);

  const problems = useMemo(() => passwordProblems(password, { email: user?.email }), [password, user?.email]);
  const mismatch = confirm.length > 0 && confirm !== password;

  useEffect(() => () => { setCurrent(''); setPassword(''); setConfirm(''); }, []);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);
    if (problems.length) return setError(`Password needs ${problems.join(', ')}.`);
    if (password !== confirm) return setError('The two passwords do not match.');
    if (changeMode && !current) return setError('Enter your current temporary password.');
    if (changeMode && current === password) return setError('Choose a password different from the temporary one.');
    setBusy(true);
    try {
      if (changeMode) {
        // Re-verify the current password with Supabase Auth (no custom check).
        const { error: curErr } = await supabase.auth.signInWithPassword({ email: user?.email, password: current });
        if (curErr) throw new Error('Your current password is not correct.');
      }
      const { error: pwErr } = await supabase.auth.updateUser({ password });
      if (pwErr) throw new Error(pwErr.message);
      setCurrent('');
      setPassword('');
      setConfirm('');
      if (changeMode) {
        setNotice('Password changed. Continuing to authenticator setup… If this page stays, sign out and sign in again with the new password.');
        await onCompleted?.();
        return;
      }
      let res;
      try {
        res = await completeAdminOnboarding();
      } catch (err) {
        if (/No pending administrator invitation/i.test(err.message)) {
          setDone(true);
          setNotice('Password saved. If you are being set up as the primary administrator, the project owner completes the next step (bootstrap). Then sign in again.');
          return;
        }
        throw err;
      }
      if (!res?.ok) throw new Error(REASONS[res?.reason] || 'Onboarding could not be completed.');
      setDone(true);
      await onCompleted?.();
    } catch (err) {
      setError(err?.message || 'Setup failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-base text-cream grid place-items-center px-5 py-10">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded-full bg-ember/15 text-ember grid place-items-center">
            <ShieldCheck size={20} strokeWidth={1.6} aria-hidden />
          </div>
          <div>
            <div className="eyebrow text-ember">Administrator setup · step 1 of 3</div>
            <h1 className="serif text-3xl mt-1">{changeMode ? 'Change your temporary password' : 'Create your password'}</h1>
          </div>
        </div>

        <p className="text-sm text-cream/65 mb-6">
          Signed in as <span className="text-cream break-all">{user?.email}</span>
          {changeMode
            ? ' with a temporary password. The Control Room stays locked until you replace it; next you will set up an authenticator app.'
            : ' through your one-time invitation link. Choose a new password; next you will set up an authenticator app.'}
        </p>

        {done && notice ? (
          <div role="status" className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-5 text-sm text-emerald-100 space-y-3">
            <div className="flex items-center gap-2 font-semibold"><CheckCircle2 size={16} aria-hidden /> Password saved</div>
            <p>{notice}</p>
            <button type="button" onClick={onSignOut} className="mt-2 px-4 py-2 rounded-full bg-cream text-ink text-sm">Sign out</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-5">
            {changeMode && (
              <label className="block">
                <span className="eyebrow text-cream/60">Current (temporary) password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  className="mt-2 w-full bg-transparent border-b border-cream/20 focus:border-ember outline-none py-2 text-cream"
                />
              </label>
            )}
            <label className="block">
              <span className="eyebrow text-cream/60">New password</span>
              <div className="mt-2 flex items-center gap-3">
                <KeyRound size={16} className="text-ember shrink-0" aria-hidden />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby="pw-rules"
                  className="flex-1 bg-transparent border-b border-cream/20 focus:border-ember outline-none py-2 text-cream"
                />
              </div>
            </label>
            <ul id="pw-rules" className="text-[11.5px] space-y-0.5" aria-live="polite">
              {['at least 12 characters', 'a lowercase letter', 'an uppercase letter', 'a digit', 'a symbol'].map((rule) => (
                <li key={rule} className={password && !problems.includes(rule) ? 'text-emerald-300' : 'text-cream/45'}>
                  {password && !problems.includes(rule) ? '✓' : '•'} {rule}
                </li>
              ))}
            </ul>
            <label className="block">
              <span className="eyebrow text-cream/60">Confirm password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                aria-invalid={mismatch}
                className="mt-2 w-full bg-transparent border-b border-cream/20 focus:border-ember outline-none py-2 text-cream"
              />
              {mismatch && <span className="text-[11.5px] text-ember">Passwords do not match.</span>}
            </label>

            {error && (
              <div role="alert" className="text-sm text-ember flex gap-2"><AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden /> {error}</div>
            )}
            {notice && !done && (
              <div role="status" className="text-sm text-emerald-200 flex gap-2"><CheckCircle2 size={15} className="mt-0.5 shrink-0" aria-hidden /> {notice}</div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="submit"
                disabled={busy || problems.length > 0 || !confirm || mismatch || (changeMode && !current)}
                className="flex-1 min-w-[180px] inline-flex justify-center items-center gap-2 px-6 py-3 rounded-full bg-cream text-ink font-medium disabled:opacity-40 hover:bg-ember hover:text-cream transition-colors"
              >
                {busy && <Loader2 size={15} className="animate-spin" aria-hidden />} Save password & continue
              </button>
              <button type="button" onClick={onSignOut} className="text-sm text-cream/55 hover:text-cream px-3">Sign out</button>
            </div>
            <p className="text-[11px] text-cream/40">
              Supabase Auth may also reject passwords that appear in known data breaches.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
