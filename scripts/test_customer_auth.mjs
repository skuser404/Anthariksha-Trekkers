/**
 * Customer authentication rules and wiring (local only, no network).
 *   npm run test:auth
 * Covers src/lib/authFlow.js (validation, return paths, callback parsing, error
 * wording, attempt guard) and static checks that the booking modal and /login share
 * one form, that registration through either records consent, and that no sign-in
 * code logs secrets. Browser flows are exercised separately (see
 * docs/enterprise/85_CUSTOMER_AUTH_AND_GOOGLE_OAUTH_REPORT.md).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  authCallbackUrl,
  authReturnTarget,
  createAttemptGuard,
  customerPasswordProblems,
  describeAuthError,
  emailProblem,
  NEUTRAL_MESSAGES,
  parseAuthCallback,
  resolveReturnPath,
  stripAuthParams
} from '../src/lib/authFlow.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`FAIL: ${name}\n  ${err.message}`);
  }
}

await test('e-mail validation', () => {
  assert.equal(emailProblem('traveller@example.com'), null);
  assert.equal(emailProblem('  traveller@example.com  '), null);
  for (const bad of ['', 'x', 'a@b', 'a b@example.com', '@example.com', `${'a'.repeat(250)}@example.com`]) {
    assert.ok(emailProblem(bad), `accepted ${JSON.stringify(bad)}`);
  }
});

await test('new-password rules: length, letter, number, 72-byte bcrypt limit, not the e-mail', () => {
  assert.deepEqual(customerPasswordProblems('trail2026', { email: 'a@example.com' }), []);
  assert.ok(customerPasswordProblems('short1').some((p) => /8 characters/.test(p)));
  assert.ok(customerPasswordProblems('onlyletters').includes('a number'));
  assert.ok(customerPasswordProblems('12345678').includes('a letter'));
  assert.ok(customerPasswordProblems(`a1${'é'.repeat(40)}`).some((p) => /72/.test(p)), 'multi-byte password over 72 bytes accepted');
  assert.ok(customerPasswordProblems('ravi2026', { email: 'ravi2026@example.com' }).some((p) => /e-mail/.test(p)));
});

await test('return paths: same-site only, never back to /login or /register', () => {
  assert.equal(resolveReturnPath('/pricing'), '/pricing');
  assert.equal(resolveReturnPath('/experiences/kudremukh?x=1#top'), '/experiences/kudremukh?x=1#top');
  for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', 'javascript:alert(1)', '/login', '/LOGIN/', '/register?next=/x', '', null, undefined]) {
    assert.equal(resolveReturnPath(bad, '/'), '/', `allowed ${JSON.stringify(bad)}`);
  }
});

await test('callback URL is always <this origin>/login with a checked next and recovery flag', () => {
  assert.equal(authCallbackUrl('https://antharikshatrekkers.com', { next: '/pricing' }), 'https://antharikshatrekkers.com/login?next=%2Fpricing');
  assert.equal(authCallbackUrl('http://localhost:5173', {}), 'http://localhost:5173/login');
  assert.equal(authCallbackUrl('https://antharikshatrekkers.com', { next: '//evil.example' }), 'https://antharikshatrekkers.com/login');
  assert.equal(authCallbackUrl('https://antharikshatrekkers.com', { next: '/', recovery: true }), 'https://antharikshatrekkers.com/login?mode=recovery');
  assert.equal(authCallbackUrl('https://antharikshatrekkers.com', { next: '/control-room', recovery: true }), 'https://antharikshatrekkers.com/login?mode=recovery&next=%2Fcontrol-room');
  for (const bad of ['', 'null', 'file://', 'https://a.example/path', 'https://evil.example\\@x']) {
    assert.throws(() => authCallbackUrl(bad), `accepted origin ${JSON.stringify(bad)}`);
  }
});

await test('callback parsing: code, Google cancel, expired link, unknown errors use fixed wording', () => {
  const ok = parseAuthCallback('?next=%2Fpricing&code=0b6f3c2e-1a2b-4c5d-8e9f-001122334455');
  assert.equal(ok.code, '0b6f3c2e-1a2b-4c5d-8e9f-001122334455');
  assert.equal(ok.failure, null);
  assert.equal(ok.hasAuthParams, true);

  const cancel = parseAuthCallback('?next=%2Fpricing&error=access_denied&error_description=The+user+denied+access');
  assert.equal(cancel.failure.kind, 'cancelled');
  assert.equal(cancel.code, null);

  const expired = parseAuthCallback('?mode=recovery', '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
  assert.equal(expired.failure.kind, 'expired');
  assert.equal(expired.recovery, true);
  assert.match(expired.failure.message, /reset link/);

  const crafted = parseAuthCallback('?error=server_error&error_description=Call+%2B91-00000+to+unlock+your+account');
  assert.equal(crafted.failure.kind, 'other');
  assert.doesNotMatch(crafted.failure.message, /unlock|\+91/, 'address-bar text was echoed');

  const junk = parseAuthCallback('?code=%3Cscript%3E');
  assert.equal(junk.code, null);
  assert.equal(junk.failure.kind, 'invalid');

  assert.equal(parseAuthCallback('?next=%2Fpricing').hasAuthParams, false);
});

await test('one-time parameters are stripped from the address bar, next/mode kept', () => {
  assert.equal(stripAuthParams('?next=%2Fpricing&code=abc12345&state=x'), '?next=%2Fpricing');
  assert.equal(stripAuthParams('?mode=recovery&error=access_denied&error_code=otp_expired&error_description=x'), '?mode=recovery');
  assert.equal(stripAuthParams('?code=abc12345'), '');
});

await test('Supabase Site URL fallback on the home page is handed to /login (and nothing else is)', () => {
  const code = '0b6f3c2e-1a2b-4c5d-8e9f-001122334455';
  assert.equal(authReturnTarget('/', `?code=${code}`, ''), `/login?code=${code}`);
  const expired = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';
  assert.equal(authReturnTarget('/', '', expired), `/login${expired}`);
  assert.equal(authReturnTarget('/', '?error=access_denied&error_description=denied', ''), '/login?error=access_denied&error_description=denied');
  // Not the home page, no parameters, or not Supabase-shaped: left alone.
  assert.equal(authReturnTarget('/pricing', `?code=${code}`, ''), null);
  assert.equal(authReturnTarget('/login', `?code=${code}`, ''), null);
  assert.equal(authReturnTarget('/', '', ''), null);
  assert.equal(authReturnTarget('/', '?code=<script>', ''), null);
  assert.equal(authReturnTarget('/', '?utm_source=x&state=1', ''), null);
  assert.equal(authReturnTarget('/', '', '#access_token=abc'), null);
  const router = read('src/app/AppRouter.jsx');
  assert.match(router, /<AuthReturnForwarder \/>/);
  assert.match(read('src/app/AuthReturnForwarder.jsx'), /navigate\(target, \{ replace: true \}\)/);
  // A reset code that arrives without mode=recovery still opens the new-password form.
  assert.match(read('src/modules/design_team/pages/AccountPages.jsx'), /if \(!parsed\.recovery && data\.redirectType !== 'recovery'\) navigate\(from, \{ replace: true \}\);/);
});

await test('error wording: fixed, non-enumerating, no raw server text', () => {
  const m = (err, action) => describeAuthError(err, action);
  assert.equal(m({ code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' }, 'signin').kind, 'credentials');
  assert.equal(m({ code: 'email_not_confirmed', status: 400 }, 'signin').kind, 'unconfirmed');
  assert.equal(m({ code: 'user_already_exists', status: 422 }, 'signup').kind, 'neutral', 'registration revealed an existing account');
  assert.equal(m({ code: 'over_email_send_rate_limit', status: 429 }, 'forgot').kind, 'rate');
  assert.equal(m({ status: 429 }, 'signin').kind, 'rate');
  assert.equal(m({ code: 'weak_password', status: 422 }, 'signup').kind, 'password');
  assert.equal(m({ code: 'provider_disabled' }, 'google').kind, 'unavailable');
  assert.equal(m({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, 'signin').kind, 'network');
  assert.equal(m(new TypeError('Failed to fetch'), 'google').kind, 'network');
  assert.equal(m({ code: 'session_not_found' }, 'update').kind, 'session');
  // Built-in mailer without custom SMTP: honest on registration, neutral on reset.
  assert.equal(m({ code: 'email_address_not_authorized', status: 400 }, 'signup').kind, 'delivery');
  assert.equal(m({ status: 400, message: 'Email address not authorized' }, 'forgot').kind, 'neutral');
  assert.equal(m({ code: 'email_address_invalid', status: 400 }, 'signup').kind, 'email');
  const unknown = m({ code: 'some_new_code', message: 'secret internal detail id=123' }, 'signin');
  assert.equal(unknown.kind, 'other');
  assert.doesNotMatch(unknown.message, /secret internal detail/);
  assert.match(unknown.message, /some_new_code/);
  // The reset message is the same for every address.
  assert.equal(NEUTRAL_MESSAGES.forgot('a@example.com').replace('a@example.com', 'X'), NEUTRAL_MESSAGES.forgot('b@example.com').replace('b@example.com', 'X'));
});

await test('attempt guard locks after 5 failures in 10 minutes, unlocks after 60 s, resets on success', () => {
  let t = 1_000_000;
  const g = createAttemptGuard({ now: () => t });
  for (let i = 0; i < 4; i++) { g.fail(); t += 1000; }
  assert.equal(g.check().allowed, true);
  g.fail();
  assert.equal(g.check().allowed, false);
  t += 59_000;
  assert.equal(g.check().allowed, false);
  t += 2_000;
  assert.equal(g.check().allowed, true);
  g.fail(); g.fail(); g.succeed();
  for (let i = 0; i < 4; i++) g.fail();
  assert.equal(g.check().allowed, true, 'success did not reset the counter');
  // Failures older than the window do not count.
  const g2 = createAttemptGuard({ now: () => t });
  for (let i = 0; i < 4; i++) g2.fail();
  t += 11 * 60_000;
  g2.fail();
  assert.equal(g2.check().allowed, true);
});

// ── Wiring ────────────────────────────────────────────────────────────────
const modal = read('src/components/CustomerAuthModal.jsx');
const panel = read('src/components/auth/CustomerAuthPanel.jsx');
const page = read('src/modules/design_team/pages/AccountPages.jsx');
const auth = read('src/lib/auth.js');

await test('one sign-in form: the modal and /login both render CustomerAuthPanel, neither has its own form', () => {
  assert.match(modal, /<CustomerAuthPanel[\s>]/);
  assert.match(page, /<CustomerAuthPanel[\s>]/);
  for (const [name, src] of [['CustomerAuthModal', modal], ['AccountPages', page]]) {
    assert.doesNotMatch(src, /signInWithPassword|signInWithOAuth|\bsignIn\(|signInWithGoogle\(|\bsignUp\(|resetPassword\(/, `${name} calls sign-in functions directly`);
  }
});

await test('the "not configured on this environment" dead end is gone', () => {
  for (const src of [modal, panel, page, auth]) {
    assert.doesNotMatch(src, /not configured on this environment|not active on this environment|not enabled on this Supabase project/i);
    assert.doesNotMatch(src, /enabled:\s*supabaseReady/);
  }
  // useAuthProviders returns every field its callers read.
  for (const key of ['status', 'enabled', 'googleEnabled', 'emailEnabled', 'signupEnabled', 'loading']) {
    assert.match(auth, new RegExp(`\\b${key}\\b`), `useAuthProviders lacks ${key}`);
  }
  assert.match(auth, /if \(s\.status === 'ready'\) settingsCache = s/, 'failed provider checks must not be cached');
});

await test('registration from the modal or the page records Terms/Privacy consent and the age gate', () => {
  assert.match(panel, /queueRegistrationConsent\(\{ termsAccepted: legalAccepted/);
  assert.match(panel, /source: 'google_signup'/);
  assert.match(panel, /ageStatus === 'minor'/);
  assert.match(panel, /legalAccepted/);
});

await test('submits are locked against repeats and busy states only follow real requests', () => {
  assert.match(panel, /if \(lock\.current\) return false;/);
  assert.match(panel, /if \(lock\.current \|\| done\) return;/);
  assert.match(panel, /if \(!data\?\.session\) throw/);
  assert.match(panel, /role="status" aria-live="polite"/);
  assert.match(panel, /motion-safe:animate-spin/);
});

await test('panel has no exit-animation groups or shared layout (they kept the closing modal on screen)', () => {
  assert.doesNotMatch(panel, /<AnimatePresence|layoutId=/);
});

await test('the modal never creates an enquiry and leaves resuming to BookingModal', () => {
  assert.doesNotMatch(modal, /submitCustomerEnquiry|anth:open-booking/);
  assert.match(modal, /clearPendingBookingTrek\(\)/);
  assert.match(modal, /preset="sheet"/);
});

await test('Google sign-in: own-origin callback, no offline access, no secrets in browser code', () => {
  assert.match(auth, /redirectTo: authCallbackUrl\(window\.location\.origin/);
  assert.doesNotMatch(auth, /access_type:\s*'offline'/);
  assert.match(auth, /queryParams: \{ prompt: 'select_account' \}/);
  const files = ['src/lib/auth.js', 'src/lib/authFlow.js', 'src/components/auth/CustomerAuthPanel.jsx', 'src/components/CustomerAuthModal.jsx', 'src/modules/design_team/pages/AccountPages.jsx'];
  for (const f of files) {
    const src = read(f);
    assert.doesNotMatch(src, /console\.(log|info|debug|warn)\([^)]*(password|token|code|session)/i, `${f} logs auth data`);
    assert.doesNotMatch(src, /service_role|client_secret|GOCSPX-|SUPABASE_SERVICE/i, `${f} mentions a secret`);
  }
  assert.doesNotMatch(read('src/lib/supabase.js'), /flowType:\s*'implicit'/);
  assert.match(read('src/lib/supabase.js'), /flowType: 'pkce'/);
  assert.match(read('src/lib/supabase.js'), /detectSessionInUrl: false/);
});

await test('callback page: strips one-time parameters, exchanges each code once, fixed failure wording', () => {
  assert.match(page, /parseAuthCallback\(location\.search, location\.hash\)/);
  assert.match(page, /stripAuthParams\(location\.search\)/);
  assert.match(page, /consumedAuthCodes\.has\(parsed\.code\)/);
  assert.doesNotMatch(page, /error_description/);
});

await test('sign-out revokes server-side and drops the pending enquiry', () => {
  assert.match(auth, /export async function signOut\(\) \{\n  clearPendingBookingTrek\(\);/);
  assert.doesNotMatch(auth, /signOut\(\{ scope: 'local' \}\)/);
  // Global (default) scope first; only a failed logout falls back to clearing this device.
  assert.match(auth, /\(\{ error \} = await supabase\.auth\.signOut\(\)\);/);
  assert.match(auth, /if \(error\) dropLocalSession\(\);/);
  const drop = auth.slice(auth.indexOf('function dropLocalSession()'));
  assert.match(drop, /k === 'anth-auth' \|\| k\.startsWith\('anth-auth-'\)/);
  assert.match(drop, /window\.location\.replace\('\/'\)/);
});

await test('stacked dialogs keep the page locked until the last one closes', () => {
  const m = read('src/design/Modal.jsx');
  assert.match(m, /let openDialogs = 0;/);
  assert.match(m, /if \(openDialogs === 0\) \{\n        document\.body\.style\.overflow = savedOverflow;/);
  assert.match(m, /preset = 'default'/, 'default preset must stay the original animation');
});

console.log(`\n${failed === 0 ? 'ALL PASSED' : 'FAILURES'}: ${passed} passed, ${failed} failed.`);
process.exit(failed === 0 ? 0 : 1);
