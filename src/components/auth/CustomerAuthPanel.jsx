/**
 * The one customer sign-in form. Used by the booking sign-in modal
 * (CustomerAuthModal) and by the /login and /register pages, so both behave the same:
 * Google, e-mail sign-in, registration (age + Terms/Privacy consent) and password reset.
 *
 * States shown are real states: "busy" only while a request is in flight, "signed in"
 * only after Supabase has returned a session. Every submit is locked against repeats.
 * Messages come from src/lib/authFlow.js (fixed wording, no account enumeration).
 */
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Lock, LogIn, Mail, MailCheck, ShieldCheck, User, UserPlus } from 'lucide-react';
import LoginMascot from './LoginMascot.jsx';
import { getAuthProviders, resetPassword, signIn, signInWithGoogle, signUp, useAuthProviders } from '../../lib/auth.js';
import { useContactChannels } from '../../lib/cms.js';
import { queueRegistrationConsent } from '../../lib/privacy.js';
import {
  NEUTRAL_MESSAGES,
  createAttemptGuard,
  customerPasswordProblems,
  describeAuthError,
  emailProblem,
  normaliseMode,
  passwordProblemMessage
} from '../../lib/authFlow.js';

// Shared by every panel on the page, so closing and reopening the modal does not reset them.
const signInGuard = createAttemptGuard();
let resetCooldownUntil = 0;

const NO_MARKETING = { promotional_emails: false, trekking_offers: false, travel_updates: false, newsletters: false };
const MARKETING_OPTIONS = [
  ['promotional_emails', 'Promotional emails'],
  ['trekking_offers', 'Trekking offers & seasonal discounts'],
  ['travel_updates', 'New route & weekend departure updates'],
  ['newsletters', 'Anthariksha Trekkers newsletter']
];

const BUSY_TEXT = {
  signin: 'Signing you in…',
  signup: 'Creating your account…',
  forgot: 'Sending the reset link…',
  google: 'Opening Google…'
};
const STATUS_TEXT = {
  signin: 'Checking your details securely.',
  signup: 'Creating your account securely.',
  forgot: 'Requesting a password reset link.',
  google: 'Taking you to Google to sign in securely. You will come straight back here.'
};

const fade = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } }
};

function GoogleMark() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.47H12v4.68h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.59-5.15 3.59-8.83z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.28v3.09A11.99 11.99 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.62H1.28A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l4-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0A11.99 11.99 0 0 0 1.28 6.62l4 3.09c.95-2.85 3.6-4.96 6.72-4.96z" />
    </svg>
  );
}

function Spinner() {
  return <Loader2 size={16} className="shrink-0 motion-safe:animate-spin" aria-hidden />;
}

function Field({ id, label, icon: Icon, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="field-label">{label}</label>
      <div className="relative">
        {Icon && <Icon className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden />}
        {children}
      </div>
      {/* Entry fade only (see the note on the view switch below). */}
      {error && (
        <motion.p key={error} initial={fade.initial} animate={fade.animate} id={`${id}-error`} className="mt-1.5 text-[12.5px] font-semibold text-error">{error}</motion.p>
      )}
    </div>
  );
}

const inputClass = (bad, withIcon = true, extra = '') =>
  `w-full h-11 ${withIcon ? 'pl-10' : 'pl-3.5'} pr-3.5 rounded-field border bg-white text-[14px] text-charcoal outline-none transition-[border-color,box-shadow] duration-150 focus:ring-2 disabled:bg-mist-50 ${bad ? 'border-error focus:ring-red-600/20' : 'border-line-field focus:border-mountain-600 focus:ring-mountain-600/15'} ${extra}`;

/**
 * @param {object} props
 * @param {'signin'|'signup'|'forgot'} [props.initialMode]
 * @param {string} props.returnPath   same-site path to come back to after Google / e-mail links
 * @param {'modal'|'page'} [props.context]
 * @param {'account'|'booking'|'review'} [props.intent] clear goal cue shown to customer
 * @param {(info: { via: string }) => void} [props.onAuthenticated] called once Supabase returned a session
 * @param {(mode: string) => void} [props.onModeChange]
 * @param {string} [props.continueLabel] wording for the sign-in button
 */
export default function CustomerAuthPanel({
  initialMode = 'signin',
  returnPath = '/',
  context = 'page',
  intent = 'account',
  onAuthenticated,
  onModeChange,
  continueLabel
}) {
  const uid = useId();
  const providers = useAuthProviders();
  const { phoneDisplay, phoneHref } = useContactChannels();
  const [mode, setModeState] = useState(normaliseMode(initialMode));
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [show, setShow] = useState(false);
  const [ageStatus, setAgeStatus] = useState('');
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [marketingPrefs, setMarketingPrefs] = useState(NO_MARKETING);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(null); // null | 'signin' | 'signup' | 'forgot' | 'google'
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null); // { title, body }
  const [done, setDone] = useState(false);
  const [focusedField, setFocusedField] = useState('none'); // 'none' | 'email' | 'password'
  const lock = useRef(false);
  const mounted = useRef(true);
  const timers = useRef([]);

  useEffect(() => () => {
    mounted.current = false;
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }, []);
  useEffect(() => { setModeState(normaliseMode(initialMode)); }, [initialMode]);
  useEffect(() => { onModeChange?.(mode); }, [mode, onModeChange]);

  // Coming back from Google with the browser's Back button restores this page from the
  // back/forward cache with the "Opening Google…" state still set: clear it.
  useEffect(() => {
    const onShow = (e) => { if (e.persisted) { lock.current = false; setBusy(null); } };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  function setMode(next) {
    if (busy) return;
    setFocusedField('none');
    setModeState(next);
    setErrors({});
    setError('');
    setNotice(null);
  }

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  function begin(action) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(action);
    setError('');
    setNotice(null);
    return true;
  }
  function finish() {
    lock.current = false;
    if (mounted.current) setBusy(null);
  }
  function succeed(via) {
    lock.current = false;
    setBusy(null);
    setDone(true);
    // The session already exists; this short pause only lets the confirmation show.
    timers.current.push(window.setTimeout(() => {
      if (mounted.current) onAuthenticated?.({ via });
    }, 450));
  }

  function consentProblems() {
    const e = {};
    if (!ageStatus) e.age = 'Please confirm your age category.';
    else if (ageStatus === 'minor') e.age = 'Participants under 18 need verified parent/guardian authorisation instead of online self-registration.';
    if (!legalAccepted) e.legal = 'Please read and accept the Terms & Conditions and Privacy Policy to continue.';
    return e;
  }

  async function handleGoogle() {
    if (mode === 'signup') {
      const e = consentProblems();
      if (Object.keys(e).length) { setErrors(e); return; }
    }
    if (!begin('google')) return;
    try {
      const p = await getAuthProviders();
      if (p.status === 'offline') throw Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError' });
      if (!p.google) throw Object.assign(new Error('provider is not enabled'), { code: 'provider_disabled' });
      if (mode === 'signup') {
        queueRegistrationConsent({ termsAccepted: true, privacyAccepted: true, marketingPrefs, source: 'google_signup' });
      }
      await signInWithGoogle(returnPath);
      // The browser is now leaving for Google. If it has not left after a while
      // (blocked navigation), let the customer try again.
      timers.current.push(window.setTimeout(() => {
        if (!mounted.current || document.visibilityState === 'hidden') return;
        lock.current = false;
        setBusy((b) => (b === 'google' ? null : b));
      }, 15000));
    } catch (err) {
      finish();
      setError(describeAuthError(err, 'google').message);
    }
  }

  function validate() {
    const e = {};
    const emailErr = emailProblem(form.email);
    if (emailErr) e.email = emailErr;
    if (mode === 'signin' && !form.password) e.password = 'Enter your password.';
    if (mode === 'signup') {
      if (form.name.trim().length < 2) e.name = 'Please enter your full name.';
      const pw = passwordProblemMessage(customerPasswordProblems(form.password, { email: form.email }));
      if (pw) e.password = pw;
      Object.assign(e, consentProblems());
    }
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    if (lock.current || done) return;
    if (!validate()) return;
    const email = form.email.trim();

    if (mode === 'forgot') {
      if (Date.now() < resetCooldownUntil) {
        setError(`Please wait ${Math.ceil((resetCooldownUntil - Date.now()) / 1000)} seconds before requesting another reset link.`);
        return;
      }
      if (!begin('forgot')) return;
      try {
        await resetPassword(email, returnPath);
        resetCooldownUntil = Date.now() + 60_000;
        setNotice({ title: 'Check your inbox', body: NEUTRAL_MESSAGES.forgot(email) });
      } catch (err) {
        const d = describeAuthError(err, 'forgot');
        if (d.kind === 'rate') resetCooldownUntil = Date.now() + 60_000;
        if (d.kind === 'neutral') {
          resetCooldownUntil = Date.now() + 60_000;
          setNotice({ title: 'Check your inbox', body: NEUTRAL_MESSAGES.forgot(email) });
        } else {
          setError(d.message);
        }
      } finally {
        finish();
      }
      return;
    }

    if (mode === 'signin') {
      const gate = signInGuard.check();
      if (!gate.allowed) {
        setError(`Too many unsuccessful attempts. Please wait ${Math.ceil(gate.retryInMs / 1000)} seconds, or reset your password.`);
        return;
      }
      if (!begin('signin')) return;
      try {
        const data = await signIn(email, form.password);
        if (!data?.session) throw new Error('No session returned');
        signInGuard.succeed();
        setForm((f) => ({ ...f, password: '' }));
        succeed('password');
      } catch (err) {
        const d = describeAuthError(err, 'signin');
        if (d.kind === 'credentials') signInGuard.fail();
        finish();
        setError(d.message);
      }
      return;
    }

    // Registration
    if (!begin('signup')) return;
    queueRegistrationConsent({ termsAccepted: legalAccepted, privacyAccepted: legalAccepted, marketingPrefs, source: 'registration' });
    try {
      const data = await signUp(email, form.password, form.name.trim(), returnPath);
      setForm((f) => ({ ...f, password: '' }));
      if (data?.session) {
        succeed('signup');
        return;
      }
      setNotice({ title: 'Confirm your e-mail address', body: NEUTRAL_MESSAGES.signup(email) });
      finish();
    } catch (err) {
      const d = describeAuthError(err, 'signup');
      finish();
      if (d.kind === 'neutral') setNotice({ title: 'Confirm your e-mail address', body: NEUTRAL_MESSAGES.signup(email) });
      else setError(d.message);
    }
  }

  const locked = Boolean(busy) || done;
  const googleUnavailable = providers.status === 'ready' && !providers.googleEnabled;
  const signupClosed = providers.status === 'ready' && providers.signupEnabled === false;
  const tabs = [['signin', 'Sign in', LogIn], ['signup', 'Create account', UserPlus]];
  const submitLabel = mode === 'forgot'
    ? 'Send reset link'
    : mode === 'signin'
      ? (continueLabel || 'Sign in')
      : 'Create account';
  const effectiveIntent = returnPath.startsWith('/review') ? 'review' : intent;

  if (!providers.enabled) {
    return (
      <p className="rounded-card border border-line bg-mist-50 px-4 py-3 text-[13px] text-muted">
        Accounts are not available on this deployment. Please contact us to complete your enquiry.
      </p>
    );
  }

  return (
    <div className="space-y-4" aria-busy={locked || undefined}>
      {/* Real progress only: announced while a request is in flight. */}
      <p className="sr-only" role="status" aria-live="polite">{busy ? STATUS_TEXT[busy] : ''}</p>

      <LoginMascot
        mode={mode}
        focusedField={focusedField}
        busy={busy}
        done={done}
        emailLength={form.email.length}
      />

      {effectiveIntent === 'review' && !done && !notice && (
        <div
          data-testid="auth-intent-banner"
          className="flex items-start gap-2.5 rounded-xl border border-sky-300/70 bg-sky-50/90 px-3.5 py-2.5 text-[12.5px] text-forest-900"
        >
          <ShieldCheck size={16} className="mt-0.5 shrink-0 text-sky-700" aria-hidden />
          <div>
            <span className="font-bold">Submitting a trek review:</span> Sign in or create an account below — you will return straight to your review form with your details intact.
          </div>
        </div>
      )}

      {!done && !notice && mode !== 'forgot' && (
        <div role="tablist" aria-label="Sign in or create account" className="relative grid grid-cols-2 rounded-full bg-mist-50 border border-line p-1">
          {/* Sliding highlight: a plain transform, not a shared-layout layoutId (a
              layoutId element that unmounts inside a closing modal keeps the modal's
              exit from completing). */}
          <motion.span
            aria-hidden
            className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-white shadow-card"
            initial={false}
            animate={{ x: mode === 'signup' ? '100%' : '0%' }}
            transition={{ type: 'spring', stiffness: 500, damping: 40 }}
          />
          {tabs.map(([k, label, Icon]) => (
            <button
              key={k}
              role="tab"
              type="button"
              aria-selected={mode === k}
              disabled={locked}
              onClick={() => setMode(k)}
              className={`relative h-10 rounded-full text-[13.5px] font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:cursor-not-allowed ${mode === k ? 'text-forest-900' : 'text-muted hover:text-charcoal'}`}
            >
              <span className="relative inline-flex items-center gap-2"><Icon size={15} aria-hidden /> {label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Each view (form per mode / notice / signed in) fades in when it appears. No
          AnimatePresence in here: this panel sits inside the modal's own presence group,
          and a nested group stops the modal's close animation from ever finishing. */}
        {done ? (
          <motion.div key="done" initial={fade.initial} animate={fade.animate} className="flex flex-col items-center text-center gap-2 py-8" role="status">
            <motion.span
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1, transition: { type: 'spring', stiffness: 420, damping: 24 } }}
              className="grid place-items-center h-12 w-12 rounded-full bg-mountain-100 text-mountain-700"
            >
              <CheckCircle2 size={26} aria-hidden />
            </motion.span>
            <p className="text-[15px] font-bold text-forest-900">You're signed in</p>
            <p className="text-[13px] text-muted">
              {effectiveIntent === 'review'
                ? 'Opening your review form…'
                : context === 'modal'
                  ? 'Opening your enquiry form…'
                  : 'Taking you back…'}
            </p>
          </motion.div>
        ) : notice ? (
          <motion.div key="notice" initial={fade.initial} animate={fade.animate} role="status" className="space-y-4">
            <div className="flex items-start gap-3 rounded-card border border-mountain-600/25 bg-surface-green/60 p-4 text-[13.5px] text-forest-900">
              <MailCheck size={19} className="shrink-0 mt-0.5 text-mountain-700" aria-hidden />
              <div>
                <p className="font-bold">{notice.title}</p>
                <p className="mt-1 leading-relaxed">{notice.body}</p>
                <p className="mt-2 text-[12px] text-muted">
                  Didn&apos;t see it? Check Spam or Promotions folders before requesting a new message.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => setMode('signin')} className="text-[13.5px] font-bold text-sky-700 hover:underline">
                Back to sign in
              </button>
              <button type="button" onClick={() => setNotice(null)} className="text-[13px] font-semibold text-muted hover:text-charcoal hover:underline">
                Try a different e-mail
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div key={`form-${mode}`} initial={fade.initial} animate={fade.animate} className="space-y-4">
          {mode !== 'forgot' && (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={handleGoogle}
                disabled={locked || googleUnavailable}
                aria-describedby={googleUnavailable ? `${uid}-google-note` : undefined}
                data-testid="auth-google-btn"
                className="w-full h-11 rounded-full border border-line-field bg-white text-forest-900 font-bold text-[14px] shadow-sm inline-flex items-center justify-center gap-2.5 hover:bg-mist-50 hover:border-forest-700/40 disabled:opacity-60 disabled:cursor-not-allowed transition-colors outline-none focus-visible:ring-4 focus-visible:ring-sky-500/30"
              >
                {busy === 'google' ? <Spinner /> : <GoogleMark />}
                <span>{busy === 'google' ? BUSY_TEXT.google : mode === 'signup' ? 'Sign up with Google' : 'Continue with Google'}</span>
              </button>
              {!googleUnavailable && (
                <p className="text-[11.5px] text-muted text-center">
                  Quick one-tap sign-in using your Google account
                </p>
              )}
              {googleUnavailable && (
                <p id={`${uid}-google-note`} className="text-[12px] text-muted text-center">
                  Google sign-in is not available right now. Please use your e-mail address.
                </p>
              )}
              {providers.status === 'offline' && (
                <p className="text-[12px] text-muted text-center">
                  We could not check the sign-in options.{' '}
                  <button type="button" onClick={providers.retry} className="font-semibold text-sky-700 hover:underline">Try again</button>
                </p>
              )}
            </div>
          )}

          {mode !== 'forgot' && (
            <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.12em] text-muted">
              <span className="h-px flex-1 bg-line" />
              <span>or use your e-mail</span>
              <span className="h-px flex-1 bg-line" />
            </div>
          )}

          {mode === 'forgot' && (
            <p className="text-[13.5px] text-muted leading-relaxed">
              Enter the e-mail address you registered with. If it has an account, we will send a link to choose a new password.
            </p>
          )}

          {mode === 'signup' && signupClosed ? (
            <p className="rounded-card border border-amber-500/35 bg-amber-50 px-4 py-3 text-[13px] text-amber-950">
              New accounts cannot be created right now. Please sign in, or contact us to complete your enquiry.
            </p>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              {mode === 'signup' && (
                <Field id={`${uid}-name`} label="Full name" icon={User} error={errors.name}>
                  <input id={`${uid}-name`} value={form.name} onChange={set('name')} disabled={locked} autoComplete="name" maxLength={120} aria-invalid={!!errors.name} aria-describedby={errors.name ? `${uid}-name-error` : undefined} className={inputClass(errors.name)} />
                </Field>
              )}
              <Field id={`${uid}-email`} label="E-mail address" icon={Mail} error={errors.email}>
                <input
                  id={`${uid}-email`}
                  type="email"
                  inputMode="email"
                  value={form.email}
                  onChange={set('email')}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField((f) => (f === 'email' ? 'none' : f))}
                  disabled={locked}
                  autoComplete="email"
                  maxLength={254}
                  placeholder="you@example.com"
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? `${uid}-email-error` : undefined}
                  className={inputClass(errors.email)}
                />
              </Field>
              {mode !== 'forgot' && (
                <Field id={`${uid}-password`} label="Password" icon={Lock} error={errors.password}>
                  <input
                    id={`${uid}-password`}
                    type={show ? 'text' : 'password'}
                    value={form.password}
                    onChange={set('password')}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField((f) => (f === 'password' ? 'none' : f))}
                    disabled={locked}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    maxLength={128}
                    placeholder={mode === 'signup' ? '8+ characters with a letter and a number' : ''}
                    aria-invalid={!!errors.password}
                    aria-describedby={errors.password ? `${uid}-password-error` : undefined}
                    className={inputClass(errors.password, true, 'pr-12')}
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 cursor-pointer grid place-items-center rounded-full text-muted hover:bg-surface-green"
                  >
                    {show ? <EyeOff size={16} className="pointer-events-none" aria-hidden /> : <Eye size={16} className="pointer-events-none" aria-hidden />}
                  </button>
                </Field>
              )}

              {mode === 'signup' && (
                <p className="-mt-2 text-[11.5px] text-muted">
                  Use at least 8 characters with at least 1 letter and 1 number.
                </p>
              )}

              {mode === 'signin' && (
                <div className="flex justify-end -mt-1">
                  <button type="button" onClick={() => setMode('forgot')} disabled={locked} className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-sky-700 hover:underline disabled:opacity-60">
                    <KeyRound size={13} aria-hidden /> Forgot password?
                  </button>
                </div>
              )}

              {mode === 'signup' && (
                <div className="space-y-3 pt-1">
                  <fieldset className="rounded-xl border border-line bg-mist-50 p-3.5 space-y-2">
                    <legend className="text-[12.5px] font-bold text-forest-900 px-1">Age eligibility</legend>
                    {[['adult', 'I confirm that I am 18 years of age or older.'], ['minor', 'I am under 18 years old']].map(([v, label]) => (
                      <label key={v} className="flex items-start gap-2.5 text-[13px] text-charcoal cursor-pointer">
                        <input type="radio" name={`${uid}-age`} value={v} checked={ageStatus === v} disabled={locked} onChange={() => { setAgeStatus(v); setErrors((er) => ({ ...er, age: undefined })); }} className="mt-0.5 h-4 w-4 accent-forest-900 shrink-0" />
                        <span>{label}</span>
                      </label>
                    ))}
                    {ageStatus === 'minor' && (
                      <div role="note" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[12.5px] leading-relaxed text-amber-950">
                        <strong>Parent / guardian consent required:</strong> online self-registration is not available under 18. A parent or legal guardian should register with their own adult account. See{' '}
                        <Link to="/privacy-policy#children" className="underline font-semibold">our Privacy Policy</Link>
                        {phoneDisplay && phoneHref ? (
                          <> or call <a href={phoneHref} className="underline font-semibold">{phoneDisplay}</a></>
                        ) : null}
                        . No ID scans are collected here.
                      </div>
                    )}
                    {errors.age && <p className="text-[12.5px] font-semibold text-error">{errors.age}</p>}
                  </fieldset>
                  <div>
                    <label className="flex items-start gap-2.5 text-[13px] leading-snug text-charcoal cursor-pointer">
                      <input type="checkbox" checked={legalAccepted} disabled={locked} onChange={(e) => { setLegalAccepted(e.target.checked); setErrors((er) => ({ ...er, legal: undefined })); }} className="mt-0.5 h-4 w-4 rounded border-line-field accent-forest-900 shrink-0" />
                      <span>
                        I have read and agree to the{' '}
                        <Link to="/terms-and-conditions" target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-700 hover:underline">Terms &amp; Conditions</Link>{' '}and{' '}
                        <Link to="/privacy-policy" target="_blank" rel="noopener noreferrer" className="font-semibold text-sky-700 hover:underline">Privacy Policy</Link>. <span className="text-error">*</span>
                      </span>
                    </label>
                    {errors.legal && <p className="mt-1 text-[12.5px] font-semibold text-error">{errors.legal}</p>}
                  </div>
                  <details className="rounded-xl border border-line p-3.5 text-[12.5px] [&_summary::-webkit-details-marker]:hidden">
                    <summary className="cursor-pointer font-bold uppercase tracking-[0.12em] text-[11.5px] text-muted">Optional communications</summary>
                    <div className="mt-2 space-y-1.5">
                      {MARKETING_OPTIONS.map(([key, label]) => (
                        <label key={key} className="flex items-center gap-2.5 text-charcoal cursor-pointer">
                          <input type="checkbox" checked={marketingPrefs[key]} disabled={locked} onChange={(e) => setMarketingPrefs((p) => ({ ...p, [key]: e.target.checked }))} className="h-4 w-4 rounded border-line-field accent-forest-900 shrink-0" />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </details>
                </div>
              )}

              <button
                type="submit"
                disabled={locked || (mode === 'signup' && ageStatus === 'minor')}
                className="btn btn-primary w-full h-11 disabled:opacity-70 disabled:cursor-not-allowed"
              >
                <motion.span key={busy && busy !== 'google' ? 'busy' : 'idle'} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.12 }} className="inline-flex items-center gap-2">
                  {busy && busy !== 'google' ? (<><Spinner /> {BUSY_TEXT[busy]}</>) : (<>{submitLabel} <ArrowRight className="w-4 h-4" aria-hidden /></>)}
                </motion.span>
              </button>

              {mode !== 'signup' && (
                <p className="flex items-start gap-2 rounded-xl border border-line bg-mist-50 px-3 py-2 text-[11.5px] leading-snug text-muted">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-mountain-600" aria-hidden />
                  <span>
                    We protect your credentials server-side and use your account details only for bookings, invoices, reviews, and certificates.
                  </span>
                </p>
              )}

              {mode === 'forgot' && (
                <div className="text-center">
                  <button type="button" onClick={() => setMode('signin')} disabled={locked} className="text-[12.5px] font-semibold text-sky-700 hover:underline disabled:opacity-60">
                    Back to sign in
                  </button>
                </div>
              )}
            </form>
          )}
          </motion.div>
        )}

      {error && !done && (
        <motion.p key={error} initial={fade.initial} animate={fade.animate} role="alert" className="rounded-field border border-error/30 bg-error-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-error">
          {error}
        </motion.p>
      )}
    </div>
  );
}
