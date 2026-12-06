import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ShieldCheck, Mail, Lock, ArrowRight, Sparkles, X } from 'lucide-react';
import Modal from '../design/Modal.jsx';
import {
  useAuthProviders,
  signIn,
  signInWithGoogle,
  signUp,
  resetPassword,
} from '../lib/auth.js';
import {
  savePendingBookingTrek,
  clearPendingBookingTrek,
} from '../lib/bookingService.js';

const EVENT_AUTH = 'anth:open-customer-auth';

export function openCustomerAuthModal(options = {}) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(EVENT_AUTH, { detail: options }));
}

export default function CustomerAuthModal() {
  const { googleEnabled, emailEnabled, enabled: supabaseReady } = useAuthProviders();
  const [open, setOpen] = useState(false);
  const [pendingTrek, setPendingTrek] = useState(null);
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup' | 'forgot'
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cooldownUntil, setCooldownUntil] = useState(0);

  useEffect(() => {
    function onOpen(e) {
      const detail = e.detail || {};
      const trek = detail.trek || null;
      if (trek) savePendingBookingTrek(trek);
      setPendingTrek(trek);
      setError('');
      setNotice('');
      setMode('signin');
      setOpen(true);
    }
    window.addEventListener(EVENT_AUTH, onOpen);
    return () => window.removeEventListener(EVENT_AUTH, onOpen);
  }, []);

  function closeModal(keepPending = false) {
    if (!keepPending) clearPendingBookingTrek();
    setOpen(false);
    setBusy(false);
  }

  async function handleGoogleAuth() {
    if (!googleEnabled || !supabaseReady) {
      setError('Google sign-in is not configured on this environment yet.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (pendingTrek) savePendingBookingTrek(pendingTrek);
      const returnPath = `${window.location.pathname}${window.location.search}`;
      await signInWithGoogle(returnPath);
    } catch (err) {
      setBusy(false);
      setError(err?.message || 'Could not start Google authentication.');
    }
  }

  async function handleEmailSubmit(ev) {
    ev.preventDefault();
    if (!emailEnabled) {
      setError('Email Registration Coming Soon on this environment. Use Google Sign-In above.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'forgot') {
        if (Date.now() < cooldownUntil) {
          throw new Error(`Please wait ${Math.ceil((cooldownUntil - Date.now()) / 1000)}s before requesting another reset link.`);
        }
        const email = form.email.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
          throw new Error('Enter a valid email address first.');
        }
        const returnPath = `${window.location.pathname}${window.location.search}`;
        await resetPassword(email, returnPath);
        setCooldownUntil(Date.now() + 60_000);
        setNotice(`If an account exists for ${email}, we sent a password reset email. Once reset, return here to continue.`);
        setBusy(false);
        return;
      }
      if (mode === 'signin') {
        await signIn(form.email.trim(), form.password);
        const resumeTrek = pendingTrek;
        closeModal(true);
        if (resumeTrek) {
          window.dispatchEvent(
            new CustomEvent('anth:open-booking', { detail: { ...resumeTrek, authenticatedJustNow: true } })
          );
        }
      } else {
        const res = await signUp(form.email.trim(), form.password, form.name.trim());
        if (res?.session) {
          const resumeTrek = pendingTrek;
          closeModal(true);
          if (resumeTrek) {
            window.dispatchEvent(
              new CustomEvent('anth:open-booking', { detail: { ...resumeTrek, authenticatedJustNow: true } })
            );
          }
        } else {
          // Honest status: never falsely claim account activation before email confirmation
          setNotice(
            `Please check ${form.email.trim()} for your verification email before signing in. Your selected trek will stay saved here.`
          );
          setBusy(false);
        }
      }
    } catch (err) {
      setBusy(false);
      setError(err?.message || 'Authentication failed. Please check your credentials.');
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <Modal onClose={() => closeModal(false)} labelledBy="cam-title" size="md">
          <div className="bg-white text-charcoal">
            <header className="px-5 sm:px-7 pt-6 pb-4 border-b border-line flex items-start justify-between gap-4">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-mountain-600">
                  Customer Authentication
                </div>
                <h2 id="cam-title" className="text-[20px] font-extrabold text-forest-900 mt-1">
                  Sign in to Continue Your Enquiry
                </h2>
                {pendingTrek && (
                  <p className="text-[13px] text-muted mt-1">
                    Selected trek: <strong className="text-forest-900">{pendingTrek.name || pendingTrek.title}</strong>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => closeModal(false)}
                aria-label="Close sign in dialog"
                className="h-9 w-9 grid place-items-center rounded-full text-muted hover:bg-mist-50 hover:text-charcoal"
              >
                <X size={18} aria-hidden />
              </button>
            </header>

            <div className="p-5 sm:px-7 sm:py-6 space-y-5">
              <div className="rounded-card border border-mountain-600/25 bg-surface-green/60 px-4 py-3 text-[12.5px] text-forest-900 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-mountain-700 shrink-0 mt-0.5" aria-hidden />
                <span>
                  Sign in once so your enquiry, confirmed Booking ID, verified payments, and private PDF invoices
                  are safely attached to <strong>My Bookings</strong>.
                </span>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  disabled={busy || !googleEnabled}
                  onClick={handleGoogleAuth}
                  className="w-full h-11 rounded-field border border-line-field bg-white text-forest-900 font-bold text-[14px] flex items-center justify-center gap-2.5 hover:bg-mist-50 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.47H12v4.68h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.59-5.15 3.59-8.83z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.09A11.99 11.99 0 0 0 12 24z" />
                    <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.28A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.09z" />
                    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A11.99 11.99 0 0 0 1.28 6.62l4 3.09c.95-2.85 3.6-4.96 6.72-4.96z" />
                  </svg>
                  <span>{busy ? 'Redirecting to Google…' : 'Continue with Google'}</span>
                </button>
                {!googleEnabled && (
                  <p className="text-[12px] text-amber-700 font-medium">
                    Google OAuth is not active on this environment yet.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.12em] text-muted">
                <span className="h-px flex-1 bg-line" />
                <span>Or Email Account</span>
                <span className="h-px flex-1 bg-line" />
              </div>

              {!emailEnabled ? (
                <div className="rounded-card border border-amber-500/35 bg-amber-50 p-4 text-[12.5px] text-amber-950 space-y-1">
                  <div className="flex items-center gap-2 font-bold text-amber-800">
                    <Sparkles className="w-4 h-4" aria-hidden />
                    <span>Email Registration Coming Soon</span>
                  </div>
                  <p className="text-amber-900/90 leading-relaxed">
                    Email/password account creation is currently disabled. Please use{' '}
                    <strong>Continue with Google</strong> above to proceed immediately.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  <div className="flex gap-1.5 rounded-field bg-mist-50 p-1 border border-line">
                    <button
                      type="button"
                      onClick={() => { setMode('signin'); setError(''); setNotice(''); }}
                      className={`flex-1 py-2 rounded text-[12.5px] font-bold transition-colors cursor-pointer ${
                        mode === 'signin' ? 'bg-forest-900 text-white' : 'text-muted hover:text-charcoal'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => { setMode('signup'); setError(''); setNotice(''); }}
                      className={`flex-1 py-2 rounded text-[12.5px] font-bold transition-colors cursor-pointer ${
                        mode === 'signup' ? 'bg-forest-900 text-white' : 'text-muted hover:text-charcoal'
                      }`}
                    >
                      Register
                    </button>
                    <button
                      type="button"
                      onClick={() => { setMode('forgot'); setError(''); setNotice(''); }}
                      className={`flex-1 py-2 rounded text-[12.5px] font-bold transition-colors cursor-pointer ${
                        mode === 'forgot' ? 'bg-forest-900 text-white' : 'text-muted hover:text-charcoal'
                      }`}
                    >
                      Reset Pass
                    </button>
                  </div>

                  {mode === 'signup' && (
                    <div>
                      <label htmlFor="cam-name" className="field-label">Full Name</label>
                      <input
                        id="cam-name"
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Aarav Sharma"
                        className="w-full h-11 px-3.5 rounded-field border border-line-field bg-white text-[14px] text-charcoal focus:border-mountain-600 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="cam-email" className="field-label">Email Address</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-muted absolute left-3.5 top-3.5" aria-hidden />
                      <input
                        id="cam-email"
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="you@example.com"
                        className="w-full h-11 pl-10 pr-3.5 rounded-field border border-line-field bg-white text-[14px] text-charcoal focus:border-mountain-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  {mode !== 'forgot' && (
                    <div>
                      <label htmlFor="cam-password" className="field-label">Password</label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-muted absolute left-3.5 top-3.5" aria-hidden />
                        <input
                          id="cam-password"
                          type="password"
                          required
                          minLength={8}
                          value={form.password}
                          onChange={(e) => setForm({ ...form, password: e.target.value })}
                          placeholder="At least 8 characters"
                          className="w-full h-11 pl-10 pr-3.5 rounded-field border border-line-field bg-white text-[14px] text-charcoal focus:border-mountain-600 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn btn-primary btn-lg w-full"
                  >
                    <span>
                      {busy
                        ? 'Please wait…'
                        : mode === 'forgot'
                        ? 'Send Reset Password Link'
                        : mode === 'signin'
                        ? 'Sign In & Open Enquiry Form'
                        : 'Submit Registration'}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden />
                  </button>
                </form>
              )}

              {error && (
                <p role="alert" className="rounded-field border border-error/30 bg-error-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-error">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="rounded-field border border-sky-500/30 bg-sky-50 px-3.5 py-2.5 text-[12.5px] font-medium text-sky-900">
                  {notice}
                </p>
              )}
            </div>
          </div>
        </Modal>
      )}
    </AnimatePresence>
  );
}
