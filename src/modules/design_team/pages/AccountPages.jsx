import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Heart, Loader2, Eye, EyeOff, MailCheck, Info, Trash2, Compass, ShieldCheck } from 'lucide-react';
import { PageHero, Container, EmptyState, ButtonLink } from '../../../design/primitives.jsx';
import DriveImage from '../../../components/DriveImage.jsx';
import ExperienceCard from '../cards/ExperienceCard.jsx';
import CustomerAuthPanel from '../../../components/auth/CustomerAuthPanel.jsx';
import { useCatalog } from '../../../lib/catalog.js';
import { useWishlist } from '../../../lib/wishlist.js';
import { passwordProblems } from '../../../admin/iamPolicy.js';
import { useSession, signOut, updatePassword, displayName } from '../../../lib/auth.js';
import { customerPasswordProblems, describeAuthError, parseAuthCallback, passwordProblemMessage, resolveReturnPath, stripAuthParams } from '../../../lib/authFlow.js';
import { triggerCustomerPasswordChangedNotification } from '../../../lib/bookingService.js';
import { supabase, supabaseEnabled } from '../../../lib/supabase.js';
import { usePageTitle } from '../../../app/usePageTitle.js';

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
// Auth codes already exchanged in this page load (see the callback effect below).
const consumedAuthCodes = new Set();

/**
 * /login and /register. The sign-in, registration and reset forms are the shared
 * CustomerAuthPanel (the same component as the booking sign-in modal). This page also
 * finishes every round trip that returns here: Google, e-mail confirmation and
 * password reset links arrive as /login?code=… (PKCE) or with ?error=….
 */
export function LoginPage({ initialMode = 'signin' }) {
  const { user, ready, recoveryMode, clearRecovery } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const nextQuery = new URLSearchParams(location.search).get('next');
  // Attacker-controllable: only same-site paths, never back to the sign-in pages.
  const from = resolveReturnPath(nextQuery || location.state?.from, '/');
  // Administrator reset links (sent from /control-room) return there afterwards
  // and must meet the administrator password policy.
  const adminReturn = from === '/control-room' || from.startsWith('/control-room/');
  const spModeRaw = new URLSearchParams(location.search).get('mode');
  const resolvedInitialMode = spModeRaw === 'forgot' || spModeRaw === 'signup' || spModeRaw === 'signin' ? spModeRaw : initialMode;
  const [mode, setMode] = useState(resolvedInitialMode);
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState({ busy: false, message: null, error: null });
  const [callback, setCallback] = useState({ phase: 'idle', failure: null }); // idle | exchanging | failed

  useEffect(() => { setMode(resolvedInitialMode); }, [resolvedInitialMode]);

  usePageTitle(
    recoveryMode
      ? 'Set new password'
      : mode === 'signup'
        ? 'Create account'
        : mode === 'forgot'
          ? 'Reset password'
          : 'Sign in'
  );

  // Google, e-mail confirmation & password recovery links return here (PKCE ?code=).
  useEffect(() => {
    const parsed = parseAuthCallback(location.search, location.hash);
    if (!parsed.hasAuthParams) return;
    // Take the one-time parameters out of the address bar first, so a refresh or a
    // shared screenshot never reuses or leaks them.
    window.history.replaceState(window.history.state, '', location.pathname + stripAuthParams(location.search));
    if (parsed.failure) {
      setCallback({ phase: 'failed', failure: parsed.failure });
      if (parsed.failure.kind === 'expired' && parsed.recovery) setMode('forgot');
      return;
    }
    if (!parsed.code || !supabaseEnabled || !supabase) return;
    // A code is single-use. React (StrictMode, re-renders) can run this effect twice;
    // the second exchange would fail and wrongly report "link expired".
    if (consumedAuthCodes.has(parsed.code)) return;
    consumedAuthCodes.add(parsed.code);
    setCallback({ phase: 'exchanging', failure: null });
    supabase.auth.exchangeCodeForSession(parsed.code).then(({ data, error }) => {
      if (error || !data?.session) {
        setCallback({
          phase: 'failed',
          failure: {
            kind: 'expired',
            message: 'That link has expired, was already used, or was opened in a different browser from the one that asked for it. Please try again from this browser.'
          }
        });
        if (parsed.recovery) setMode('forgot');
        return;
      }
      setCallback({ phase: 'idle', failure: null });
      // A reset link is recognised by mode=recovery, or by auth-js itself when the
      // link reached this page another way (e.g. Supabase's home-page fallback).
      if (!parsed.recovery && data.redirectType !== 'recovery') navigate(from, { replace: true });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, location.hash]);

  async function submitNewPassword(ev) {
    ev.preventDefault();
    if (status.busy) return;
    const e = {};
    if (adminReturn) {
      const problems = passwordProblems(form.password, { email: user?.email });
      if (problems.length) e.password = `Administrator passwords need ${problems.join(', ')}.`;
    } else {
      const msg = passwordProblemMessage(customerPasswordProblems(form.password, { email: user?.email }));
      if (msg) e.password = msg;
    }
    if (!e.password && form.confirm !== form.password) e.confirm = 'The two passwords do not match.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setStatus({ busy: true, message: null, error: null });
    try {
      await updatePassword(form.password);
      if (user) triggerCustomerPasswordChangedNotification(user);
      clearRecovery();
      setForm({ password: '', confirm: '' });
      if (adminReturn) {
        setStatus({ busy: false, error: null, message: 'Your password has been updated. Returning to the Control Room…' });
        // The Control Room is a separate app shell: a full navigation loads it.
        window.setTimeout(() => window.location.assign('/control-room'), 1200);
        return;
      }
      setStatus({ busy: false, error: null, message: 'Your password has been updated. You are signed in.' });
    } catch (err) {
      setStatus({ busy: false, message: null, error: describeAuthError(err, 'update').message });
    }
  }

  const input = (bad) =>
    `w-full h-11 rounded-xl border bg-white px-3.5 text-[14.5px] text-charcoal outline-none focus:ring-2 ${bad ? 'border-error focus:ring-red-600/20' : 'border-line focus:border-sky-500 focus:ring-sky-500/20'}`;

  const heading = recoveryMode
    ? 'Set a new password'
    : user && ready
      ? 'Welcome back'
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

              {callback.phase === 'failed' && callback.failure && !user && (
                <div role="alert" className="mb-4 rounded-xl border border-error/30 bg-error-50 px-4 py-3 text-[13px] font-semibold text-error">
                  {callback.failure.message}
                  {from !== '/' && callback.failure.kind === 'cancelled' && (
                    <div className="mt-2">
                      <Link to={from} className="font-bold text-sky-700 hover:underline">Back to your enquiry</Link>
                    </div>
                  )}
                </div>
              )}

              {!supabaseEnabled ? (
                <EmptyState icon={Info} title="Accounts aren't available here yet" compact actions={<ButtonLink to="/experiences" variant="dark">Browse experiences</ButtonLink>}>
                  This deployment isn't connected to our account service. Your wishlist still works on this device.
                </EmptyState>
              ) : !ready || callback.phase === 'exchanging' ? (
                <div role="status" className="flex items-center justify-center gap-2 py-10 text-muted">
                  <Loader2 className="motion-safe:animate-spin" size={18} aria-hidden />
                  {callback.phase === 'exchanging' ? 'Finishing sign-in securely…' : 'Checking your session…'}
                </div>
              ) : recoveryMode ? (
                <form onSubmit={submitNewPassword} noValidate className="space-y-3.5">
                  <p className="text-[13.5px] text-muted">
                    {adminReturn
                      ? 'Choose a new administrator password: at least 12 characters with upper- and lower-case letters, a digit and a symbol.'
                      : 'Choose a new password: at least 8 characters with a letter and a number.'}
                  </p>
                  <Field id="acc-new-pass" label="New password" error={errors.password}>
                    <div className="relative">
                      <input id="acc-new-pass" type={show ? 'text' : 'password'} value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} autoComplete="new-password" maxLength={128} aria-invalid={!!errors.password} className={`${input(errors.password)} pr-11`} />
                      <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 grid place-items-center rounded-full text-muted hover:bg-surface-green">
                        {show ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </Field>
                  <Field id="acc-new-pass2" label="Confirm new password" error={errors.confirm}>
                    <input id="acc-new-pass2" type={show ? 'text' : 'password'} value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} autoComplete="new-password" maxLength={128} aria-invalid={!!errors.confirm} className={input(errors.confirm)} />
                  </Field>
                  {status.error && <p role="alert" className="text-[13px] font-semibold text-error">{status.error}</p>}
                  <button type="submit" disabled={status.busy} className="btn btn-primary w-full h-11 disabled:opacity-70">
                    {status.busy && <Loader2 size={16} className="motion-safe:animate-spin" aria-hidden />}
                    {status.busy ? 'Updating password…' : 'Update password'}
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
                    {from !== '/' && <ButtonLink to={from} variant="dark">Continue</ButtonLink>}
                    <ButtonLink to="/profile" variant={from !== '/' ? 'secondary' : 'dark'}>My Profile</ButtonLink>
                    <ButtonLink to="/my-bookings" variant="secondary">My Bookings</ButtonLink>
                    <ButtonLink to="/wishlist" variant="secondary"><Heart size={15} aria-hidden /> Wishlist</ButtonLink>
                    <button type="button" onClick={() => signOut()} className="h-11 px-5 rounded-full border border-line-field text-[13.5px] font-bold text-error hover:bg-surface-green">Sign out</button>
                  </div>
                </div>
              ) : (
                <>
                  <CustomerAuthPanel
                    context="page"
                    initialMode={mode}
                    returnPath={from}
                    onModeChange={setMode}
                    onAuthenticated={() => navigate(from, { replace: true })}
                  />
                  <p className="pt-4 text-[12px] text-muted text-center">
                    Protected by our{' '}
                    <Link to="/privacy-policy" className="text-sky-700 hover:underline">Privacy Policy</Link> and{' '}
                    <Link to="/terms-and-conditions" className="text-sky-700 hover:underline">Terms &amp; Conditions</Link>.
                  </p>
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
