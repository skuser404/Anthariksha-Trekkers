/**
 * Control Room sign-in errors → accurate, non-enumerating messages (pure, unit-tested).
 *
 * Supabase Auth returns the same `invalid_credentials` error whether the
 * address has no account or the password is wrong, and this mapping keeps it
 * that way: it never says which one. Only real credential rejections count
 * toward the browser lockout; network, rate-limit and service errors don't.
 *
 * `signInDiagnostics()` is the only thing logged: error kind, code, HTTP status
 * and the connected project — never the email, password, tokens or codes.
 */

export const SEPARATE_ACCOUNTS_HINT =
  'The live site and the staging (test) site keep separate accounts, so a password set on one does not work on the other. ' +
  'Use “Forgot your password?” to set a password for this site.';

export function describeAdminSignInError(error) {
  const code = String(error?.code || '');
  const status = Number(error?.status || 0);
  const msg = String(error?.message || '');

  if (error?.name === 'AuthRetryableFetchError' || status === 0 || /failed to fetch|network|load failed/i.test(msg)) {
    return { kind: 'network', countsAsAttempt: false, message: 'Cannot reach the sign-in service. Check your connection and try again. If this continues, the Supabase project may be paused.' };
  }
  if (code === 'over_request_rate_limit' || status === 429) {
    return { kind: 'rate_limited', countsAsAttempt: false, message: 'Too many sign-in attempts were made from here. Wait a few minutes, then try again.' };
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(msg)) {
    return { kind: 'email_unconfirmed', countsAsAttempt: false, message: 'This email address has not been confirmed yet. Open the confirmation email first, then sign in.' };
  }
  if (code === 'user_banned') {
    return { kind: 'disabled', countsAsAttempt: false, message: 'This account is disabled. Contact the primary administrator.' };
  }
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) {
    return { kind: 'invalid_credentials', countsAsAttempt: true, message: 'Email or password not accepted.', hint: SEPARATE_ACCOUNTS_HINT };
  }
  if (status >= 500) {
    return { kind: 'service', countsAsAttempt: false, message: 'The sign-in service had a problem. Try again in a few minutes.' };
  }
  // Anything else still counts toward the lockout (fail closed).
  return { kind: 'unknown', countsAsAttempt: true, message: 'Sign-in failed. Try again, or use “Forgot your password?”.' };
}

export function signInDiagnostics(error, kind, supabaseUrl, appEnv) {
  let project = null;
  try { project = new URL(supabaseUrl).hostname.split('.')[0]; } catch { /* unknown */ }
  return {
    kind,
    code: error?.code ? String(error.code).slice(0, 60) : null,
    status: Number(error?.status || 0) || null,
    project,
    env: appEnv || null
  };
}
