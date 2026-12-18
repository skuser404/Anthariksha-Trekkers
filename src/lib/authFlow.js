/**
 * Customer sign-in rules that need no browser and no network, so Node can unit-test
 * them (scripts/test_customer_auth.mjs). Used by the shared CustomerAuthPanel (the
 * booking sign-in modal and the /login page) and by src/lib/auth.js.
 *
 * Nothing here logs, stores or echoes passwords, tokens or auth codes. Messages shown
 * to customers are fixed strings: text that arrives in the address bar
 * (?error_description=…) is never displayed, so a crafted link cannot put its own
 * wording on our sign-in page.
 */
import { safeInternalPath } from './safeRedirect.js';

export const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PASSWORD_MIN = 8;
/** Supabase Auth hashes passwords with bcrypt, which ignores everything after 72 bytes. */
export const PASSWORD_MAX_BYTES = 72;
export const AUTH_MODES = ['signin', 'signup', 'forgot'];

export function normaliseMode(mode, fallback = 'signin') {
  return AUTH_MODES.includes(mode) ? mode : fallback;
}

export function emailProblem(raw) {
  const email = String(raw || '').trim();
  if (!email) return 'Enter your e-mail address.';
  if (email.length > 254 || !EMAIL_RX.test(email)) return 'Enter a valid e-mail address.';
  return null;
}

/** Rules for a NEW customer password (registration and reset). Sign-in only checks "not empty". */
export function customerPasswordProblems(password, { email = '' } = {}) {
  const pw = String(password || '');
  const problems = [];
  if (pw.length < PASSWORD_MIN) problems.push(`at least ${PASSWORD_MIN} characters`);
  if (new TextEncoder().encode(pw).length > PASSWORD_MAX_BYTES) problems.push(`no more than ${PASSWORD_MAX_BYTES} characters`);
  if (!/[A-Za-z]/.test(pw)) problems.push('a letter');
  if (!/[0-9]/.test(pw)) problems.push('a number');
  const mail = String(email || '').trim().toLowerCase();
  if (mail && pw && (pw.toLowerCase() === mail || pw.toLowerCase() === mail.split('@')[0])) {
    problems.push('something other than your e-mail address');
  }
  return problems;
}

export function passwordProblemMessage(problems) {
  if (!problems?.length) return null;
  return `Use ${problems.join(', ')}.`;
}

/**
 * Where to go after signing in. `raw` comes from ?next= or router state, so it is
 * attacker-controlled: only same-site paths, and never back to the sign-in pages.
 */
export function resolveReturnPath(raw, fallback = '/') {
  const path = safeInternalPath(raw, fallback);
  if (path === fallback) return fallback;
  const bare = path.split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase() || '/';
  return bare === '/login' || bare === '/register' ? fallback : path;
}

/**
 * The URL Supabase sends the customer back to (Google, e-mail confirmation, password
 * reset). Always this site's own origin, so the PKCE verifier saved in this browser is
 * found again, and always the /login callback page. Supabase only honours it when it
 * matches the project's Redirect URLs allow-list; the path part is checked here.
 */
export function authCallbackUrl(origin, { next = null, recovery = false } = {}) {
  const o = String(origin || '');
  if (!/^https?:\/\/[a-z0-9.-]+(?::\d{1,5})?$/i.test(o)) throw new Error('Sign-in is not available on this address.');
  const params = new URLSearchParams();
  if (recovery) params.set('mode', 'recovery');
  const safe = next ? resolveReturnPath(next, null) : null;
  if (safe && safe !== '/') params.set('next', safe);
  const qs = params.toString();
  return `${o}/login${qs ? `?${qs}` : ''}`;
}

const CODE_RX = /^[A-Za-z0-9._~-]{8,512}$/;
const AUTH_PARAM_KEYS = ['code', 'error', 'error_code', 'error_description', 'state', 'sb'];

/**
 * Reads what Supabase put on the /login URL after Google, an e-mail confirmation or a
 * reset link. Returns the one-time code (if well-formed) or a classified failure.
 */
export function parseAuthCallback(search = '', hash = '') {
  const sp = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  const hp = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  const read = (k) => sp.get(k) ?? hp.get(k);
  const error = read('error');
  const errorCode = read('error_code');
  const description = read('error_description');
  const recovery = sp.get('mode') === 'recovery';
  const rawCode = sp.get('code');
  const failure = error || errorCode || description
    ? classifyCallbackError({ error, errorCode, description, recovery })
    : (rawCode && !CODE_RX.test(rawCode) ? { kind: 'invalid', message: 'That sign-in link is not valid. Please try again.' } : null);
  return {
    code: !failure && rawCode && CODE_RX.test(rawCode) ? rawCode : null,
    failure,
    recovery,
    hasAuthParams: AUTH_PARAM_KEYS.some((k) => sp.has(k) || hp.has(k)) || hp.has('access_token')
  };
}

/**
 * When Supabase cannot use the requested return address, it sends the customer to the
 * project's Site URL instead, which is this site's home page: /?code=… or /#error=….
 * Returns the /login address that finishes such a visit (sign-in completed, or the
 * failure explained), or null. Acts only on the home page and only on Supabase-shaped
 * parameters, so no other page's query string is touched.
 */
export function authReturnTarget(pathname, search = '', hash = '') {
  if (pathname !== '/') return null;
  const s = String(search || '');
  const h = String(hash || '');
  const sp = new URLSearchParams(s.replace(/^\?/, ''));
  const hp = new URLSearchParams(h.replace(/^#/, ''));
  const supabaseError = ['error_code', 'error_description'].some((k) => sp.has(k) || hp.has(k));
  const code = sp.get('code');
  if (!supabaseError && !(code && CODE_RX.test(code))) return null;
  return `/login${s && !s.startsWith('?') ? `?${s}` : s}${h && !h.startsWith('#') ? `#${h}` : h}`;
}

/** The same search string without the one-time auth parameters (keeps next=, mode=). */
export function stripAuthParams(search = '') {
  const sp = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  for (const k of AUTH_PARAM_KEYS) sp.delete(k);
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
}

function classifyCallbackError({ error, errorCode, description, recovery }) {
  const e = String(error || '').toLowerCase();
  const c = String(errorCode || '').toLowerCase();
  const d = String(description || '').toLowerCase();
  if (c === 'otp_expired' || c === 'flow_state_expired' || c === 'flow_state_not_found' || /expired|already been used|invalid flow state/.test(d)) {
    return {
      kind: 'expired',
      message: recovery
        ? 'This password reset link has expired or was already used. Request a new one below.'
        : 'That link has expired or was already used. Please try again.'
    };
  }
  if (c === 'bad_oauth_state' || c === 'bad_oauth_callback') {
    return { kind: 'expired', message: 'That sign-in attempt expired or was started in another browser. Please try again from this page.' };
  }
  if (c === 'provider_email_needs_verification') {
    return { kind: 'provider', message: 'Your Google account e-mail is not verified yet. Verify it with Google, then try again.' };
  }
  if (c === 'signup_disabled' || /signups? not allowed/.test(d)) {
    return { kind: 'provider', message: 'New accounts cannot be created right now. Please contact us to complete your enquiry.' };
  }
  if (e === 'access_denied' || c === 'access_denied' || /cancel|denied/.test(d)) {
    return { kind: 'cancelled', message: 'Google sign-in was cancelled. Nothing was changed: you can try again or use your e-mail address.' };
  }
  return { kind: 'other', message: 'Sign-in could not be completed. Please try again.' };
}

const RATE_CODES = new Set(['over_request_rate_limit', 'over_email_send_rate_limit', 'over_sms_send_rate_limit']);

/**
 * Turns a Supabase Auth error (or a network failure) into a fixed customer message.
 * `action` is one of: signin | signup | forgot | google | update.
 * Returns { kind, message }. kind 'neutral' means: show the same text as success
 * (used so registration never reveals whether an e-mail already has an account).
 */
export function describeAuthError(err, action = 'signin') {
  const code = String(err?.code || '').toLowerCase();
  const status = Number(err?.status || 0);
  const msg = String(err?.message || '');
  const name = String(err?.name || '');
  if (name === 'AuthRetryableFetchError' || name === 'AbortError' || (err instanceof TypeError && /fetch|network|load failed/i.test(msg)) || /failed to fetch|networkerror|load failed/i.test(msg)) {
    return { kind: 'network', message: 'We could not reach the sign-in service. Check your connection and try again.' };
  }
  if (RATE_CODES.has(code) || status === 429) {
    return {
      kind: 'rate',
      message: action === 'forgot' || action === 'signup'
        ? 'Too many e-mails were requested. Please wait a few minutes before trying again.'
        : 'Too many attempts. Please wait a few minutes and try again.'
    };
  }
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
    return { kind: 'credentials', message: 'That e-mail and password do not match. Check them, or reset your password.' };
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) {
    return { kind: 'unconfirmed', message: 'Please confirm your e-mail address first, using the link we sent you. Check your spam folder too.' };
  }
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(msg)) {
    return action === 'signup' ? { kind: 'neutral', message: null } : { kind: 'other', message: 'Please sign in instead.' };
  }
  if (code === 'weak_password' || /password should|weak password|pwned/i.test(msg)) {
    return { kind: 'password', message: 'That password is too weak or too common. Use at least 8 characters with letters and numbers, and avoid common words.' };
  }
  if (code === 'same_password') {
    return { kind: 'password', message: 'Choose a password that is different from your current one.' };
  }
  if (code === 'signup_disabled' || /signups not allowed/i.test(msg)) {
    return { kind: 'unavailable', message: 'New accounts cannot be created right now. Please contact us to complete your enquiry.' };
  }
  // Supabase's built-in mailer refuses addresses outside the project team unless custom
  // SMTP is configured. Registration says so honestly; a reset request stays neutral
  // so it never reveals which addresses have accounts.
  if (code === 'email_address_not_authorized' || /email address not authorized/i.test(msg)) {
    return action === 'forgot'
      ? { kind: 'neutral', message: null }
      : { kind: 'delivery', message: 'We could not send the confirmation e-mail just now. Please try again later, or contact us to complete your enquiry.' };
  }
  if (code === 'email_address_invalid' || (code === 'validation_failed' && /email/i.test(msg))) {
    return { kind: 'email', message: 'Enter a valid e-mail address that can receive mail.' };
  }
  if (code === 'provider_disabled' || /provider is not enabled|unsupported provider/i.test(msg)) {
    return { kind: 'unavailable', message: 'Google sign-in is not available right now. Please use your e-mail address instead.' };
  }
  if (code === 'session_not_found' || code === 'session_expired' || code === 'refresh_token_not_found' || code === 'refresh_token_already_used' || /auth session missing/i.test(msg)) {
    return {
      kind: 'session',
      message: action === 'update'
        ? 'This reset session has expired. Request a new password reset link.'
        : 'Your session has expired. Please sign in again.'
    };
  }
  if (code === 'captcha_failed') {
    return { kind: 'captcha', message: 'Please complete the security check and try again.' };
  }
  const ref = /^[a-z_]{3,40}$/.test(code) ? ` (reference: ${code})` : '';
  return { kind: 'other', message: `Something went wrong. Please try again${ref}.` };
}

/**
 * Client-side brake on repeated failed sign-ins from this page. It is friction only:
 * the real limit is Supabase Auth's per-IP rate limiting on the server.
 */
export function createAttemptGuard({ maxFailures = 5, windowMs = 10 * 60_000, lockMs = 60_000, now = () => Date.now() } = {}) {
  let failures = [];
  let lockedUntil = 0;
  return {
    check() {
      const t = now();
      return t < lockedUntil ? { allowed: false, retryInMs: lockedUntil - t } : { allowed: true, retryInMs: 0 };
    },
    fail() {
      const t = now();
      failures = failures.filter((x) => t - x < windowMs);
      failures.push(t);
      if (failures.length >= maxFailures) {
        lockedUntil = t + lockMs;
        failures = [];
      }
    },
    succeed() {
      failures = [];
      lockedUntil = 0;
    }
  };
}

/** Neutral wording shared by the modal and the page (no account enumeration). */
export const NEUTRAL_MESSAGES = {
  signup: (email) => `If ${email} can be registered, we have sent a confirmation link to it. Open it in this browser to finish. Already have an account? Sign in instead.`,
  forgot: (email) => `If an account exists for ${email}, we have sent a password reset link. Open it in this browser to choose a new password.`
};
