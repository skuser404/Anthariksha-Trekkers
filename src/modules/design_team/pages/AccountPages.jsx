import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Heart, LogIn, UserPlus, Loader2, Eye, EyeOff, MailCheck, Info, Trash2, Compass, KeyRound, ShieldCheck } from 'lucide-react';
import { PageHero, Container, EmptyState, ButtonLink } from '../../../design/primitives.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import ExperienceCard from '../cards/ExperienceCard.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { useWishlist } from '../../../lib/wishlist.js';
import { passwordProblems } from '../../../admin/iamPolicy.js';
import { useSession, useAuthProviders, signIn, signInWithGoogle, signUp, signOut, resetPassword, updatePassword, displayName } from '../../../lib/auth.js';
import { triggerCustomerPasswordChangedNotification } from '../../../lib/bookingService.js';
import { supabase, supabaseEnabled } from '../../../lib/supabase.js';
import { queueRegistrationConsent } from '../../../lib/privacy.js';
import { usePageTitle } from '../../../app/usePageTitle.js';
import { safeInternalPath } from '../../../lib/safeRedirect.js';

// ── Wishlist ──────────────────────────────────────────────────────────────
export function WishlistPage() {
  const { items, toggle } = useWishlist();
  const { experiences } = useCatalog();
  usePageTitle('Wishlist');
  const saved = items.map((s) => experiences.find((x) => x.slug === s)).filter(Boolean);

  return (
    <>
      <PageHero eyebrow="Wishlist" title="Your saved adventures" image="/images/web/hero-sunrise-1600.webp" />
      <section className="bg-mist-50 py-10 lg:py-14 min-h-[40vh]">
        <Container>
          <p className="mb-6 flex items-start gap-2 text-[13.5px] text-muted">
            <Info size={15} className="mt-[2px] shrink-0 text-sky-700" aria-hidden />
            Saved on this device only. Syncing across devices arrives with customer accounts.
          </p>
          {saved.length ? (
            <>
              <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {saved.map((x, i) => <li key={x.slug}><ExperienceCard exp={x} index={i} /></li>)}
              </ul>
              <button type="button" onClick={() => saved.forEach((x) => toggle(x.slug))} className="mt-8 inline-flex items-center gap-2 h-10 px-4 rounded-full border border-line-field text-[13.5px] font-semibold text-charcoal hover:bg-white">
                <Trash2 size={15} aria-hidden /> Clear wishlist
              </button>
            </>
          ) : (
            <EmptyState icon={Heart} title="Nothing saved yet" actions={<ButtonLink to="/experiences" variant="dark"><Compass size={16} aria-hidden /> Browse experiences</ButtonLink>}>
              Tap the heart on any experience to keep it here.
            </EmptyState>
          )}
        </Container>
      </section>
    </>
  );
}

// ── Login / Register / Password Recovery ──────────────────────────────────
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Auth codes already exchanged in this page load (see the link effect below).
const consumedAuthCodes = new Set();

export function LoginPage({ initialMode = 'signin' }) {
  const { user, ready, recoveryMode, clearRecovery } = useSession();
  const { googleEnabled: googleOAuthConfigured } = useAuthProviders();
  const navigate = useNavigate();
  const location = useLocation();
  const nextQuery = new URLSearchParams(location.search).get('next');
  const rawFrom = nextQuery || location.state?.from;
  // Attacker-controllable: only same-site paths (no "//", "/\", tab or other control characters).
  const safeFrom = safeInternalPath(rawFrom, '/');
  const from = safeFrom !== '/login' && safeFrom !== '/register' ? safeFrom : '/';
  // Administrator reset links (sent from /control-room) return there afterwards
  // and must meet the administrator password policy.
  const adminReturn = from === '/control-room' || from.startsWith('/control-room/');
  const spModeRaw = new URLSearchParams(location.search).get('mode');
  const spMode = spModeRaw === 'forgot' || spModeRaw === 'signup' || spModeRaw === 'signin' ? spModeRaw : null;
  const resolvedInitialMode = spMode || initialMode;
  const [mode, setMode] = useState(resolvedInitialMode);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [ageStatus, setAgeStatus] = useState(''); // '' | 'adult' | 'minor'
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [marketingPrefs, setMarketingPrefs] = useState({
    promotional_emails: false,
    trekking_offers: false,
    travel_updates: false,
    newsletters: false
  });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ busy: false, message: null, error: null });
  const [resetCooldownUntil, setResetCooldownUntil] = useState(0);

  useEffect(() => {
    setMode(resolvedInitialMode);
    setAgeStatus('');
    setLegalAccepted(false);
    setMarketingPrefs({ promotional_emails: false, trekking_offers: false, travel_updates: false, newsletters: false });
    setErrors({});
    setStatus({ busy: false, message: null, error: null });
  }, [resolvedInitialMode]);

  usePageTitle(
    recoveryMode
      ? 'Set new password'
      : mode === 'signup'
        ? 'Create account'
        : mode === 'forgot'
          ? 'Reset password'
          : 'Sign in'
  );

  // E-mail confirmation, Google OAuth & password recovery links return here with ?code= (PKCE flow)
  useEffect(() => {
    const sp = new URLSearchParams(location.search);
    const hp = new URLSearchParams((location.hash || '').replace(/^#/, ''));
    const code = sp.get('code');
    const errCode = sp.get('error_code') || hp.get('error_code');
    const oauthErr = sp.get('error_description') || hp.get('error_description') || sp.get('error') || hp.get('error');
    if (oauthErr) {
      // Supabase reports expired / reused links as otp_expired; never echo tokens.
      setStatus({
        busy: false,
        message: null,
        error: errCode === 'otp_expired'
          ? 'That link has expired or was already used. Request a new one below.'
          : String(oauthErr).replace(/\+/g, ' ')
      });
      if (errCode === 'otp_expired' && sp.get('mode') === 'recovery') setMode('forgot');
      if (location.hash) window.history.replaceState(null, '', location.pathname + location.search.replace(/([?&])(error|error_code|error_description)=[^&]*/g, '$1').replace(/[?&]+$/, ''));
      return;
    }
    if (!code || !supabaseEnabled || !supabase) return;
    // A code is single-use. React (StrictMode, re-renders) can run this effect
    // twice; the second exchange would fail and wrongly report "link expired"
    // after a successful sign-in, reset or confirmation. Exchange each code once
    // and take it out of the address bar so a refresh does not reuse it.
    if (consumedAuthCodes.has(code)) return;
    consumedAuthCodes.add(code);
    const clean = new URLSearchParams(location.search);
    clean.delete('code');
    const qs = clean.toString();
    window.history.replaceState(window.history.state, '', location.pathname + (qs ? `?${qs}` : ''));
    supabase.auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) {
        setStatus({
          busy: false,
          message: null,
          error: 'That link has expired, was already used, or was opened in a different browser from the one that asked for it. Request a new link from this browser.'
        });
        if (sp.get('mode') === 'recovery') setMode('forgot');
      } else if (sp.get('mode') !== 'recovery') {
        navigate(from, { replace: true });
      }
    });
  }, [location.search, navigate, from]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  function check() {
    const e = {};
    if (recoveryMode) {
      if (adminReturn) {
        const problems = passwordProblems(form.password, { email: user?.email });
        if (problems.length) e.password = `Administrator passwords need ${problems.join(', ')}.`;
      } else if (form.password.length < 8) e.password = 'Use at least 8 characters.';
      setErrors(e);
      return !Object.keys(e).length;
    }
    if (mode === 'signup' && form.name.trim().length < 2) e.name = 'Please enter your name.';
    if (!EMAIL_RX.test(form.email.trim())) e.email = 'Enter a valid e-mail address.';
    if (mode === 'signup') {
      if (form.password.length < 8) e.password = 'Use at least 8 characters.';
      if (!ageStatus) e.age = 'Please select your age category.';
      else if (ageStatus === 'minor') e.age = 'Participants under 18 require verified parent/guardian authorization rather than online self-registration.';
      if (!legalAccepted) e.legal = 'Please read and accept the Terms & Conditions and Privacy Policy to continue.';
    } else if (mode === 'signin' && !form.password) {
      e.password = 'Enter your password.';
    }
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function submit(ev) {
    ev.preventDefault();
    if (!check()) return;
    setStatus({ busy: true, message: null, error: null });
    try {
      if (recoveryMode) {
        await updatePassword(form.password);
        if (user) triggerCustomerPasswordChangedNotification(user);
        clearRecovery();
        setForm({ name: '', email: '', password: '' });
        if (adminReturn) {
          setStatus({ busy: false, error: null, message: 'Your password has been updated. Returning to the Control Room…' });
          // The Control Room is a separate app shell: a full navigation loads it.
          window.setTimeout(() => window.location.assign('/control-room'), 1200);
          return;
        }
        setStatus({ busy: false, error: null, message: 'Your password has been updated and your security notification is queued.' });
        return;
      }
      if (mode === 'forgot') {
        if (Date.now() < resetCooldownUntil) {
          const secs = Math.ceil((resetCooldownUntil - Date.now()) / 1000);
          setStatus({ busy: false, message: null, error: `Please wait ${secs}s before requesting another reset email.` });
          return;
        }
        await resetPassword(form.email.trim());
        setResetCooldownUntil(Date.now() + 60_000);
        setStatus({
          busy: false,
          error: null,
          message: `If an account exists for ${form.email.trim()}, we've sent a password reset link.`
        });
        return;
      }
      if (mode === 'signin') {
        await signIn(form.email.trim(), form.password);
        navigate(from, { replace: true });
      } else {
        queueRegistrationConsent({
          termsAccepted: legalAccepted,
          privacyAccepted: legalAccepted,
          marketingPrefs,
          source: 'registration'
        });
        const data = await signUp(form.email.trim(), form.password, form.name.trim());
        if (data.session) {
          navigate(from, { replace: true });
        } else {
          // Supabase returns user with empty identities when e-mail is already registered & confirmation is on
          setStatus({
            busy: false,
            error: null,
            message: `If ${form.email.trim()} isn't registered yet, we've sent a confirmation link. If you already have an account, try signing in instead.`
          });
        }
      }
    } catch (err) {
      const msg = /invalid login/i.test(err.message)
        ? 'That e-mail and password don\'t match.'
        : err.message || 'Something went wrong. Please try again.';
      setStatus({ busy: false, message: null, error: msg });
    }
  }

  async function googleSignIn() {
    if (!googleOAuthConfigured || !supabaseEnabled || !supabase) return;
    if (mode === 'signup') {
      const e = {};
      if (!ageStatus) e.age = 'Please select your age category before registering with Google.';
      else if (ageStatus === 'minor') e.age = 'Participants under 18 require verified parent/guardian authorization rather than self-registration.';
      if (!legalAccepted) e.legal = 'Please accept the Terms & Conditions and Privacy Policy before registering with Google.';
      if (Object.keys(e).length) {
        setErrors(e);
        return;
      }
      queueRegistrationConsent({
        termsAccepted: legalAccepted,
        privacyAccepted: legalAccepted,
        marketingPrefs,
        source: 'google_signup'
      });
    }
    setStatus({ busy: true, message: null, error: null });
    try {
      await signInWithGoogle(from);
    } catch (err) {
      setStatus({ busy: false, message: null, error: err.message || 'Could not start Google sign-in.' });
    }
  }

  const input = (bad) =>
    `w-full h-11 rounded-xl border bg-white px-3.5 text-[14.5px] text-charcoal outline-none focus:ring-2 ${bad ? 'border-error focus:ring-red-600/20' : 'border-line focus:border-sky-500 focus:ring-sky-500/20'}`;

  const heading = recoveryMode
    ? 'Set a new password'
    : mode === 'signup'
      ? 'Join the trail'
      : mode === 'forgot'
        ? 'Reset password'
        : 'Welcome back';

  return (
    <section className="relative bg-mist-50 pt-header pb-12 sm:pb-16 min-h-[calc(100vh-4rem)] flex items-center">
      <Container className="max-w-[960px] py-8 sm:py-12">
        <div className="grid overflow-hidden rounded-[26px] border border-line bg-white shadow-panel lg:grid-cols-12">
          {/* Left editorial Western Ghats visual panel */}
          <div className="relative isolate flex flex-col justify-between overflow-hidden bg-forest-900 p-6 sm:p-8 text-white min-h-[210px] sm:min-h-[240px] lg:col-span-5 lg:min-h-[540px]">
            <DriveImage
              src="/images/mist-ridge.jpg"
              alt="Misty Western Ghats mountain ridge along Karnataka trekking routes"
              className="absolute inset-0 -z-20 h-full w-full object-cover"
              sizes="(max-width: 1024px) 100vw, 400px"
            />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-forest-950/90 via-forest-950/45 to-forest-950/35" aria-hidden="true" />

            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-forest-950/45 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-sand-100">
                Anthariksha Account
              </span>
            </div>

            <div className="relative mt-8 lg:mt-auto">
              <p className="serif text-[22px] sm:text-[26px] font-medium leading-tight text-white">
                Save trails, sync preferences &amp; plan weekend departures.
              </p>
              <ul className="mt-4 hidden lg:space-y-2 lg:block text-[13px] text-white/85">
                <li className="flex items-center gap-2"><Heart size={14} className="text-sand-100 shrink-0" aria-hidden /> Bookmark routes in your wishlist</li>
                <li className="flex items-center gap-2"><Compass size={14} className="text-sand-100 shrink-0" aria-hidden /> Guided treks across the Western Ghats</li>
                <li className="flex items-center gap-2"><ShieldCheck size={14} className="text-sand-100 shrink-0" aria-hidden /> Email-verified customer sign-in</li>
              </ul>
            </div>
          </div>

          {/* Right compact auth form panel */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
            <div className="mx-auto w-full max-w-[410px]">
              <div className="mb-5">
                <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-mountain-600">Account</p>
                <h1 className="serif mt-1 text-[28px] sm:text-[32px] font-medium leading-tight text-forest-900">
                  {heading}
                </h1>
              </div>

              {!supabaseEnabled ? (
                <EmptyState icon={Info} title="Accounts aren't available here yet" compact actions={<ButtonLink to="/experiences" variant="dark">Browse experiences</ButtonLink>}>
                  This deployment isn't connected to our account service. Your wishlist still works on this device.
                </EmptyState>
              ) : !ready ? (
                <div className="flex items-center justify-center gap-2 py-10 text-muted"><Loader2 className="animate-spin" size={18} aria-hidden /> Checking your session…</div>
              ) : recoveryMode ? (
                <form onSubmit={submit} noValidate className="space-y-3.5">
                  <p className="text-[13.5px] text-muted">
                    {adminReturn
                      ? 'Choose a new administrator password: at least 12 characters with upper- and lower-case letters, a digit and a symbol.'
                      : 'Choose a new password of at least 8 characters.'}
                  </p>
                  <Field id="acc-new-pass" label="New password" error={errors.password}>
                    <div className="relative">
                      <input id="acc-new-pass" type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete="new-password" aria-invalid={!!errors.password} className={`${input(errors.password)} pr-11`} />
                      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 grid place-items-center rounded-full text-muted hover:bg-surface-green">
                        {show ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </Field>
                  {status.error && <p role="alert" className="text-[13px] font-semibold text-error">{status.error}</p>}
                  <button type="submit" disabled={status.busy} className="btn btn-primary w-full h-11">
                    {status.busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
                    Update password
                  </button>
                </form>
              ) : user ? (
                <div className="py-2">
                  {status.message && (
                    <div role="status" className="mb-4 flex items-start gap-3 rounded-xl bg-mountain-100 p-4 text-left text-[14px] text-forest-900">
                      <MailCheck size={18} className="shrink-0 text-mountain-600" aria-hidden /> {status.message}
                    </div>
                  )}
                  <h2 className="serif text-[22px] text-forest-900">You're signed in</h2>
                  <p className="mt-1 text-[14px] text-muted">as {displayName(user)} ({user.email})</p>
                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <ButtonLink to="/profile" variant="dark">My Profile</ButtonLink>
                    <ButtonLink to="/my-bookings" variant="secondary">My Bookings</ButtonLink>
                    <ButtonLink to="/wishlist" variant="secondary"><Heart size={15} aria-hidden /> Wishlist</ButtonLink>
                    <button type="button" onClick={() => signOut()} className="h-11 px-5 rounded-full border border-line-field text-[13.5px] font-bold text-error hover:bg-surface-green">Sign out</button>
                  </div>
                </div>
              ) : (
                <>
                  <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-full bg-mist-50 border border-line p-1 mb-5">
                    {[['signin', 'Sign in', LogIn], ['signup', 'Register', UserPlus]].map(([k, label, Icon]) => (
                      <button
                        key={k}
                        role="tab"
                        type="button"
                        aria-selected={mode === k}
                        onClick={() => { setMode(k); setErrors({}); setStatus({ busy: false, message: null, error: null }); }}
                        className={`h-9 rounded-full text-[13.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors ${mode === k ? 'bg-white text-forest-900 shadow-card' : 'text-muted hover:text-charcoal'}`}
                      >
                        <Icon size={15} aria-hidden /> {label}
                      </button>
                    ))}
                  </div>

                  {status.message ? (
                    <div role="status" className="space-y-4">
                      <div className="flex items-start gap-3 rounded-xl bg-mountain-100 p-4 text-[14px] text-forest-900">
                        <MailCheck size={19} className="shrink-0 text-mountain-600" aria-hidden /> {status.message}
                      </div>
                      <button
                        type="button"
                        onClick={() => { setMode('signin'); setStatus({ busy: false, message: null, error: null }); }}
                        className="text-[13.5px] font-bold text-sky-700 hover:underline"
                      >
                        Back to sign in
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={submit} noValidate className="space-y-3.5">
                      {mode === 'signup' && (
                        <Field id="acc-name" label="Full name" error={errors.name}>
                          <input id="acc-name" value={form.name} onChange={set('name')} autoComplete="name" aria-invalid={!!errors.name} className={input(errors.name)} />
                        </Field>
                      )}
                      <Field id="acc-email" label="E-mail" error={errors.email}>
                        <input id="acc-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" aria-invalid={!!errors.email} className={input(errors.email)} />
                      </Field>
                      {mode !== 'forgot' && (
                        <Field id="acc-pass" label="Password" error={errors.password}>
                          <div className="relative">
                            <input id="acc-pass" type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} aria-invalid={!!errors.password} className={`${input(errors.password)} pr-11`} />
                            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 grid place-items-center rounded-full text-muted hover:bg-surface-green">
                              {show ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                        </Field>
                      )}
                      {mode === 'signin' && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => { setMode('forgot'); setErrors({}); setStatus({ busy: false, message: null, error: null }); }}
                            className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-sky-700 hover:underline"
                          >
                            <KeyRound size={13} aria-hidden /> Forgot password?
                          </button>
                        </div>
                      )}
                      {mode === 'forgot' && (
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() => { setMode('signin'); setErrors({}); setStatus({ busy: false, message: null, error: null }); }}
                            className="text-[12.5px] font-semibold text-sky-700 hover:underline"
                          >
                            Back to sign in
                          </button>
                        </div>
                      )}
                      {mode === 'signup' && (
                        <div className="space-y-3.5 pt-1">
                          {/* Age confirmation & under-18 guardian routing */}
                          <fieldset className="rounded-xl border border-line bg-mist-50 p-3.5 space-y-2">
                            <legend className="text-[12.5px] font-bold text-forest-900 px-1">Age Eligibility</legend>
                            <label className="flex items-start gap-2.5 text-[13px] text-charcoal cursor-pointer">
                              <input
                                type="radio"
                                name="age-gate"
                                value="adult"
                                checked={ageStatus === 'adult'}
                                onChange={() => { setAgeStatus('adult'); setErrors((er) => ({ ...er, age: undefined })); }}
                                className="mt-0.5 h-4 w-4 accent-forest-900 shrink-0"
                              />
                              <span>I confirm that I am 18 years of age or older.</span>
                            </label>
                            <label className="flex items-start gap-2.5 text-[13px] text-charcoal cursor-pointer">
                              <input
                                type="radio"
                                name="age-gate"
                                value="minor"
                                checked={ageStatus === 'minor'}
                                onChange={() => { setAgeStatus('minor'); setErrors((er) => ({ ...er, age: undefined })); }}
                                className="mt-0.5 h-4 w-4 accent-forest-900 shrink-0"
                              />
                              <span>I am under 18 years old</span>
                            </label>
                            {ageStatus === 'minor' && (
                              <div role="note" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[12.5px] leading-relaxed text-amber-950">
                                <strong>Parent / Guardian Consent Required:</strong> Self-service online registration is unavailable under 18. A parent or legal guardian should register under their adult account and complete verified guardian authorization in{' '}
                                <Link to="/privacy-policy#children" className="underline font-semibold">our Privacy Policy</Link> or contact us at +91 99027 04361. No ID scans are collected here.
                              </div>
                            )}
                            {errors.age && <p className="text-[12.5px] font-semibold text-error">{errors.age}</p>}
                          </fieldset>

                          {/* Required unchecked Terms + Privacy consent */}
                          <div>
                            <label className="flex items-start gap-2.5 text-[13px] leading-snug text-charcoal cursor-pointer">
                              <input
                                id="acc-legal-accept"
                                type="checkbox"
                                checked={legalAccepted}
                                onChange={(e) => { setLegalAccepted(e.target.checked); setErrors((er) => ({ ...er, legal: undefined })); }}
                                className="mt-0.5 h-4 w-4 rounded border-line-field accent-forest-900 shrink-0"
                              />
                              <span>
                                I have read and agree to the{' '}
                                <Link to="/terms-and-conditions" target="_blank" className="font-semibold text-sky-700 hover:underline">
                                  Terms &amp; Conditions
                                </Link>{' '}
                                and{' '}
                                <Link to="/privacy-policy" target="_blank" className="font-semibold text-sky-700 hover:underline">
                                  Privacy Policy
                                </Link>
                                . <span className="text-error">*</span>
                              </span>
                            </label>
                            {errors.legal && <p className="mt-1 text-[12.5px] font-semibold text-error">{errors.legal}</p>}
                          </div>

                          {/* Optional separate unchecked marketing permissions */}
                          <fieldset className="rounded-xl border border-line p-3.5 space-y-1.5">
                            <legend className="text-[11.5px] font-bold uppercase tracking-[0.12em] text-muted px-1">
                              Optional Communications
                            </legend>
                            {[
                              ['promotional_emails', 'Promotional emails'],
                              ['trekking_offers', 'Trekking offers & seasonal discounts'],
                              ['travel_updates', 'New route & weekend departure updates'],
                              ['newsletters', 'Anthariksha Trekkers newsletter']
                            ].map(([key, label]) => (
                              <label key={key} className="flex items-center gap-2.5 text-[12.5px] text-charcoal cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={marketingPrefs[key]}
                                  onChange={(e) => setMarketingPrefs((p) => ({ ...p, [key]: e.target.checked }))}
                                  className="h-4 w-4 rounded border-line-field accent-forest-900 shrink-0"
                                />
                                <span>{label}</span>
                              </label>
                            ))}
                          </fieldset>
                        </div>
                      )}

                      {status.error && <p role="alert" className="text-[13px] font-semibold text-error">{status.error}</p>}
                      <button type="submit" disabled={status.busy || (mode === 'signup' && ageStatus === 'minor')} className="btn btn-primary w-full h-11 disabled:opacity-60">
                        {status.busy && <Loader2 size={16} className="animate-spin" aria-hidden />}
                        {mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Send reset link'}
                      </button>

                      {mode !== 'forgot' && (
                        <div className="pt-2">
                          <div className="relative flex items-center py-2">
                            <span className="flex-1 border-t border-line" />
                            <span className="px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">Or</span>
                            <span className="flex-1 border-t border-line" />
                          </div>
                          {googleOAuthConfigured ? (
                            <button
                              type="button"
                              onClick={googleSignIn}
                              disabled={status.busy}
                              className="h-11 w-full inline-flex items-center justify-center gap-2.5 rounded-full border border-line-field bg-white px-4 text-[13.5px] font-bold text-forest-900 hover:bg-mist-50 transition-colors outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
                            >
                              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                                <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.99-3.14Z" />
                                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                              </svg>
                              {mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}
                            </button>
                          ) : (
                            <p className="rounded-xl border border-line bg-mist-50 px-3 py-2 text-center text-[12px] text-muted">
                              Google OAuth sign-in is not enabled on this Supabase project yet — use email &amp; password above.
                            </p>
                          )}
                        </div>
                      )}

                      <p className="pt-1 text-[12px] text-muted text-center">
                        Protected by our{' '}
                        <Link to="/privacy-policy" className="text-sky-700 hover:underline">Privacy Policy</Link> and{' '}
                        <Link to="/terms-and-conditions" className="text-sky-700 hover:underline">Terms &amp; Conditions</Link>.
                      </p>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

function Field({ id, label, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-semibold text-charcoal mb-1.5">{label}</label>
      {children}
      {error && <p className="mt-1.5 text-[12.5px] font-semibold text-error">{error}</p>}
    </div>
  );
}

// ── 404 ───────────────────────────────────────────────────────────────────
export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <>
      <PageHero eyebrow="404" title="This trail doesn't exist" intro="The page may have moved. Head back to base camp." />
      <section className="bg-mist-50 py-14">
        <Container className="flex flex-wrap gap-3">
          <ButtonLink to="/" variant="dark">Go home</ButtonLink>
          <ButtonLink to="/experiences" variant="outline">Browse experiences</ButtonLink>
          <Link to="/contact" className="h-11 inline-flex items-center px-3 text-[14px] font-bold text-sky-700 hover:underline">Contact us</Link>
        </Container>
      </section>
    </>
  );
}
