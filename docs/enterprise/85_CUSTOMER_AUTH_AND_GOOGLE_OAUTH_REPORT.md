# 85 — Customer Authentication, Google OAuth, Redirects and Login Consistency

**Date:** 2026-12-12
**Scope:** customer sign-in, registration and password reset; Google OAuth; post-login return to the enquiry; sign-in animations; the "login page looks different on Vercel" report.
**Production domain:** https://antharikshatrekkers.com
**Supabase projects:** staging `<staging-ref>` and production `<production-ref>`. The full refs are in the dashboard and in each environment's `VITE_SUPABASE_URL`.

**Safety:**
- No SQL was run.
- No Supabase, Google Cloud, Vercel or DNS setting was changed.
- Nothing was committed, pushed or deployed.
- No secrets or environment values were printed or written anywhere.
- Production was contacted only anonymously and read-only. Those requests were page loads, `GET /auth/v1/settings`, and `/authorize` redirects that were never completed.

**Update 2026-12-13:** the production Site URL and allow-list have now been measured: the Site URL is `http://localhost:5173`, and the custom domain is not allowed. That is why customers are sent to localhost. See report 86 §1.

**Screenshots:** the brief refers to screenshots, but none were supplied. The findings below come from the repository, the live site and the deployment records.

---

## 1. Root causes

### A. "Google sign-in is not configured on this environment yet"

**Primary cause: a code bug in the enquiry sign-in modal.** It was verified on production before any change.

`src/components/CustomerAuthModal.jsx` (commit e3ace29) read a field that the hook never returns:

```js
const { googleEnabled, emailEnabled, enabled: supabaseReady } = useAuthProviders()
```

`useAuthProviders()` returned `{ loading, googleEnabled, emailEnabled, signupEnabled }`. It had no `enabled` field, so `supabaseReady` was always `undefined`. The Google click handler checked `!supabaseReady` first, so every click showed "Google sign-in is not configured on this environment yet." and stopped.

A headless browser test on https://antharikshatrekkers.com/pricing showed:
- `/auth/v1/settings` returned 200 with Google enabled;
- the Google button was enabled;
- clicking it showed that exact message;
- no `/authorize` request was sent.

The Supabase provider was working. The modal never called it.

**Secondary causes:**

| # | Problem | Effect |
|---|---|---|
| A2 | The modal started with `googleEnabled = false` and showed "Google OAuth is not active on this environment yet" while settings loaded. | Visitors saw a misleading message on every open. |
| A3 | `getAuthProviders()` cached its first result forever, including a failed fetch. | One network blip disabled Google for the whole page life. |
| A4 | The staging Google OAuth client does not list the staging Supabase callback as an Authorized redirect URI. | On staging and local development, Google shows "Access blocked: … redirect_uri_mismatch". This was confirmed with a real browser against staging. Production's Google client accepts the production callback and reaches Google's account chooser. |
| A5 | `VITE_GOOGLE_AUTH_ENABLED` could force the button on while the provider was off. | The button looked available and then failed. |

Staging and production use different Google OAuth clients. That is correct, but the staging client needs its own redirect URI (see §3.1).

### B. The Supabase project URL appears during sign-in

Google's account chooser says "continue to `<production-ref>.supabase.co`". Google shows the domain that receives the OAuth callback. For Supabase Auth, that domain is the project's `supabase.co` host. **The website code cannot change this.** Two owner-side options remove it:

1. **Google brand verification.** In Google Cloud → OAuth consent screen, set the app name, logo, home page, privacy policy and terms on the Anthariksha domain, then submit for verification. A verified app shows "Anthariksha Trekkers" instead of the callback host.
2. **A Supabase custom domain** such as `auth.antharikshatrekkers.com`. This is a paid add-on on a paid plan (§3.4). The callback, and so the domain Google shows, becomes the Anthariksha subdomain.

In the code, every auth flow now returns the customer to the **same origin they started on**: `<origin>/login?next=<page>`, which then navigates to `<page>`. The `supabase.co` callback is kept, because it is required, and the customer never ends on it.

Two things could not be verified from outside, because they are visible only in the dashboard:
- the production **Site URL**;
- the **Redirect URL allowlist**.

GoTrue checks `redirect_to` only when it completes the callback. If the requested URL is not allowed, it falls back to the Site URL. The customer then lands on a different origin without the PKCE verifier, and sign-in fails. §3 lists the exact values to check.

The site is also served at `anthariksha-trekkers.vercel.app`. A customer who signs in there needs that host in the allowlist. Better, redirect it to the apex domain (§3.5).

### C. "The login page on Vercel is different from the code"

**Live production is exactly the repository's HEAD.** Evidence:
- The GitHub deployment record for Production is commit 5387d89, which succeeded on 2026-12-12.
- A clean production build of HEAD gives the same content-hashed file names (`index-DfvImo5i.js`, `AccountPages-CEgg-WFH.js`) as those served on both antharikshatrekkers.com and the vercel.app host.
- There is no stale cache: HTML is `max-age=0, must-revalidate`, and there is no service worker.

**The real inconsistency was in the code.** It had two different customer sign-in implementations:

| | Enquiry modal (`CustomerAuthModal.jsx`) | `/login` page (`AccountPages.jsx`) |
|---|---|---|
| Heading | "Sign in to Continue Your Enquiry" | "Welcome back" / "Join the trail" split panel |
| Layout | 3 tabs, Google first | different layout |
| Google | broken (cause A) | working |
| Registration | **no Terms/Privacy consent, no age gate** | consent and age gate present |
| Close button | two X buttons | — |

After Google sign-in, an e-mail confirmation link or a reset link, the customer always lands on `/login`. So a customer who started in the modal finished on a page that looked like another site.

Other things that can make the deployed page look different:
- **The only Preview deployment** is the `release-preview` branch at commit aca4894 (2026-12-01). It is an old login page and is protected by Vercel SSO. Anyone who opens a Preview link sees that old page.
- **An old duplicate source folder** exists one level above the repository. It has no `CustomerAuthModal`. It is not used by the build.

**Fix:** a single shared component, `CustomerAuthPanel`, now renders the form in both the modal and `/login`.

---

## 2. What changed

### 2.1 Files

| File | Change |
|---|---|
| `src/lib/authFlow.js` | **New.** Pure, testable auth rules:<br>• e-mail validation;<br>• customer password rules: 8+ characters, at most 72 bytes, a letter and a number, not the e-mail or its local part;<br>• safe return paths (internal only, never `/login` or `/register`);<br>• callback URL building and parsing;<br>• auth-parameter stripping;<br>• fixed, non-enumerating error messages;<br>• client-side sign-in attempt guard. |
| `src/components/auth/CustomerAuthPanel.jsx` | **New.** The one customer sign-in, register and reset form, used by the modal and by `/login` and `/register`. |
| `src/components/CustomerAuthModal.jsx` | Rewritten around the panel. It keeps the selected trek; mobile uses the bottom-sheet animation; there is a single close button. Signing in only closes the modal, and `BookingModal`'s existing effect resumes the enquiry. |
| `src/modules/design_team/pages/AccountPages.jsx` | The `LoginPage` section only; `WishlistPage`, `Field` and `NotFoundPage` are unchanged.<br>• The page uses the shared panel.<br>• The callback is parsed with `parseAuthCallback`, and auth parameters are stripped before the code exchange.<br>• Single-use code guard.<br>• Recovery form with confirmation.<br>• Cancelled and expired states.<br>• "Continue" back to the original page. |
| `src/lib/auth.js` | • Settings fetch: 3 attempts, 6 s timeout, only a successful result cached.<br>• `useAuthProviders()` returns `status` (`checking`, `ready`, `offline`, `unavailable`), `enabled` and `retry`.<br>• The `VITE_GOOGLE_AUTH_ENABLED` override was removed.<br>• Google uses `prompt: 'select_account'` only; `access_type: 'offline'` was removed because Google refresh tokens are not needed.<br>• All callbacks are built by `authCallbackUrl()`, and sign-up confirmation now returns to the original page.<br>• `signOut()` clears the pending enquiry trek and returns `{ error }` instead of throwing. If the logout request fails, it still signs this device out (§2.2). |
| `src/lib/bookingService.js` | The pending trek also stores `availabilityStatus` and `bookingAllowed`, so the resumed enquiry shows the same trek state. |
| `src/design/Modal.jsx` | New opt-in `preset="sheet"`: a bottom sheet with a drag handle below 640 px and a lifted modal on desktop. Opacity only with reduced motion. Also new: a stacking counter, so closing one dialog does not unlock page scroll while another dialog is still open. The default preset is unchanged. |
| `.env.example` | Comments only. They explain that `VITE_GOOGLE_AUTH_ENABLED` is no longer read, and that redirect allowlist entries need `/**` wildcards. |
| `scripts/test_customer_auth.mjs` | **New.** 18 tests. Run with `npm run test:auth`. |
| `scripts/test_site.mjs`, `test_email_and_leads.mjs`, `test_iam.mjs`, `test_security.mjs` | Assertions moved to the new file locations. They check the same properties, and some checks are stronger. No assertion was removed or weakened. |
| `package.json` | Adds `test:auth`. |

### 2.2 Authentication behaviour

| Flow | Behaviour |
|---|---|
| **Google** | • The button becomes active only when `/auth/v1/settings` reports Google enabled. While checking it shows "Checking…"; offline it shows a "Try again" link.<br>• Registering with Google requires the same age and Terms/Privacy consent as e-mail registration.<br>• PKCE (S256) is used. The state is held by Supabase.<br>• The customer returns to `<origin>/login?next=<page>`, and the code is exchanged once and removed from the address bar.<br>• Cancelling on Google shows "Google sign-in was cancelled" with a link back to the enquiry. |
| **E-mail sign-in** | • Success is shown only after Supabase returns a session.<br>• Wrong credentials get one fixed message.<br>• After 5 failures in 10 minutes the form pauses for 60 s. This is a client-side courtesy; the real limit is Supabase's server-side rate limit. |
| **Register** | • Checks: name, e-mail, password rules, age group, and Terms/Privacy acceptance (required).<br>• Marketing preferences are off by default.<br>• No request is sent until every check passes.<br>• A new account and an already-registered e-mail get the **same neutral message**, so there is no account enumeration.<br>• The confirmation link returns to the original page. |
| **Reset password** | • Shows the same neutral message whether or not the account exists.<br>• 60 s cooldown between requests.<br>• The link returns to `/login?mode=recovery&next=<page>`.<br>• The new password needs confirmation and must meet the rules. Admin accounts keep the stricter admin rules.<br>• An expired or used link shows a fixed message and the reset form. |
| **Enquiry** | • The trek and its availability are saved in `sessionStorage`: tab-scoped, 45-minute expiry.<br>• After authentication, `BookingModal` reopens with the same trek.<br>• **No enquiry is created by the sign-in flow.** The customer still submits the enquiry form.<br>• Closing the sign-in modal or signing out clears the saved trek. |
| **Sign-out** | • Revokes the refresh tokens on the server: Supabase default scope `global`.<br>• Removes the local session and the pending trek.<br>• supabase-js keeps the stored session if the logout request fails, for example when offline. In that case the app removes the stored session itself and reloads the home page, so this device is signed out. Without the server call, the server-side session ends when its refresh token expires. |

### 2.3 Animation and loading states

- **Mobile (below 640 px):** a bottom sheet that slides up, with a drag handle.
- **Desktop:** a modal that fades and lifts in.
- **Both:** the overlay fades, and Escape or the close button plays the exit animation.
- **Sign in / Register tabs:** a sliding highlight. Form views fade in.
- **Busy states:** "Signing in…", "Creating your account…", "Sending the reset link…", "Opening Google…". Each comes with a spinner, and the button is locked so it cannot be submitted twice.
- **Success:** "You're signed in" is shown only after Supabase confirms the session.
- **Screen readers:** busy text is announced through a polite live region.
- **Reduced motion:** opacity-only transitions; the spinner stops spinning.
- **Not used:** no progress bars and no particle effects.

Two framer-motion problems were found and fixed during testing, and are recorded here for anyone editing these components:
- A nested `AnimatePresence` (especially `mode="wait"`) inside an exiting tree stopped the outer exit from finishing. The reset notice never appeared.
- A `layoutId` element that unmounts inside an exiting modal stopped the modal from being removed. An invisible overlay was left blocking clicks.

The panel therefore uses entry-only animations and no `layoutId`, and a unit test enforces this.

### 2.4 Security

- **Redirect targets** come only from `resolveReturnPath()`, built on `safeInternalPath()`. It accepts internal paths only. It rejects `//host`, schemes, backslashes, `/login` and `/register`. A crafted `next=//evil.example` stays on the site; this was tested.
- **The callback origin** is always `window.location.origin` and is validated by `authCallbackUrl()`. No redirect target is accepted from the URL.
- **Callback error text** from the URL (`error_description`) is never displayed; only fixed messages are shown.
- **The authorisation code** must match a strict pattern, is exchanged only once, and is removed from the address bar before the exchange.
- **Supabase client:** `flowType: 'pkce'` and `detectSessionInUrl: false`, so only the code path above can create a session from a URL.
- **Secrets:**
  - no Google client secret, service-role key or token is in browser code or `VITE_` variables;
  - no password or token is logged;
  - tests check for these patterns.
- **Out of scope:** server-side authorisation and RLS are unchanged (reports 82 and 83). Customers gain no new database access.

---

## 3. Required configuration (owner actions)

These steps happen in Google Cloud, Supabase and Vercel. None was done for this change.

### 3.1 Google Cloud

**Staging OAuth client** (used by the staging Supabase project):
- Authorized redirect URIs → add `https://<staging-ref>.supabase.co/auth/v1/callback`. **This fixes the current staging "redirect_uri_mismatch".**
- Authorized JavaScript origins: not needed for this redirect flow. Add the site origins only if Google's own sign-in button or One Tap is used later.

**Production OAuth client:**
- Authorized redirect URIs → keep `https://<production-ref>.supabase.co/auth/v1/callback`.
- If a Supabase custom domain is enabled later, **first** add `https://auth.antharikshatrekkers.com/auth/v1/callback`, then activate the domain (§3.4).

**OAuth consent screen (production):**
- App name "Anthariksha Trekkers", logo, support e-mail.
- Home page, privacy policy and terms URLs on `https://antharikshatrekkers.com`.
- Authorized domains: only domains you own (`antharikshatrekkers.com`, and `.in` once owned). Remove `supabase.co` if it is listed.
- Publishing status: **In production**. While the app is in "Testing", only listed test users can sign in. This could not be checked from outside.
- Submit for brand verification to replace the `supabase.co` text in the account chooser (§1 B).

**Client secret:** the client ID and secret are entered **only** in Supabase → Authentication → Providers → Google. They never go in the repository, Vercel or `VITE_` variables.

### 3.2 Supabase production (`<production-ref>`)

Authentication → URL Configuration:
- **Site URL:** `https://antharikshatrekkers.com`
- **Redirect URLs:**
  - `https://antharikshatrekkers.com/**`
  - `https://www.antharikshatrekkers.com/**` (www gives a 308 to the apex; harmless and safe to keep)
  - `https://antharikshatrekkers.in/**`: add only after the domain is bought and configured. It does not resolve today.
  - `https://anthariksha-trekkers.vercel.app/**`: only if that host is **not** redirected to the apex.

Patterns need `/**`, because callbacks carry `?next=…` and `?mode=recovery`.

Authentication → Providers → Google: enabled. It reports enabled today.

Authentication → **SMTP settings: configure custom SMTP.** Supabase's built-in mailer only sends to the project's team members and is limited to a few messages per hour. Without custom SMTP:
- customers do not receive confirmation or reset e-mails;
- registration shows "We could not send the confirmation e-mail…";
- reset still shows the neutral message.

Whether SMTP is configured could not be verified from outside. Use a sender on the Anthariksha domain with SPF, DKIM and DMARC.

Email templates: the confirmation and reset links should use `{{ .ConfirmationURL }}`, the Supabase default. This was not checked. A custom template that builds its own link can break the PKCE redirect.

### 3.3 Supabase staging (`<staging-ref>`)

- **Site URL:** `http://localhost:5173`, or the staging host if one is created.
- **Redirect URLs:**
  - `http://localhost:5173/**`
  - `http://127.0.0.1:5173/**`
  - `https://anthariksha-trekkers-*-<team-slug>.vercel.app/**` (Vercel Preview URLs)
- Google provider: enabled, with the **staging** Google client (§3.1).
- Custom SMTP: recommended, so that registration and reset can be tested with real inboxes.

### 3.4 Optional: Supabase custom domain

This is a paid add-on and needs a paid Supabase plan. The domain must be a subdomain, for example `auth.antharikshatrekkers.com`.

1. Add the new callback to the production Google client (§3.1).
2. `supabase domains create --project-ref <production-ref> --custom-hostname auth.antharikshatrekkers.com`
3. Add the CNAME and `_acme-challenge` TXT records that the command prints. This is a DNS change and needs the owner's approval.
4. `supabase domains reverify --project-ref <production-ref>`, then `supabase domains activate --project-ref <production-ref>`.
5. The `supabase.co` host keeps working. Changing `VITE_SUPABASE_URL` to the custom domain is optional. If it is changed, add the new host to `connect-src` in `vercel.json`'s Content-Security-Policy first.

### 3.5 Vercel

- **No new environment variables** are needed.
- `VITE_GOOGLE_AUTH_ENABLED` is no longer read and can be deleted from every environment.
- **Preview environment:** point Preview builds at the **staging** Supabase project (`VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`), so previews never use production auth.
- **Decision needed:** redirect `anthariksha-trekkers.vercel.app` to `https://antharikshatrekkers.com`, through Vercel → Domains → Redirect, so customers always sign in on one domain. Otherwise, add it to the production allowlist (§3.2).
- The `release-preview` Preview deployment (aca4894) contains an outdated login page. Delete it or rebuild it from current code, so nobody reviews the old design.

---

## 4. Tests

### 4.1 Unit and source suites (main working tree)

| Suite | Result |
|---|---|
| test_customer_auth (**new**) | 18 / 18 |
| test_site | 24 / 24 |
| test_iam | 55 / 55 |
| test_security | 7 / 7 |
| test_email_and_leads | 4 / 4 |
| test_admin_catalogue_and_pricing | 9 / 9 |
| test_booking_consent_hardening | 13 / 13 (1 skipped) |
| test_booking_ticketing | 6 / 6 |
| test_destination_explorer | 22 / 22 |
| test_festival_scenes | 16 / 16 |
| test_operations_extension | 4 / 4 |
| test_p0_remediation | pass |
| test_review_moderation | 14 / 14 (1 skipped) |
| test_seasonal_experience_engine | 8 / 8 |
| test_seo_sitemap | 14 / 14 |
| test_sqli_and_rls | 6 / 6 |
| test_theme_scheduler | 27 / 27 (1 skipped) |
| scan_secrets | 587 files, 0 blocking findings |
| `npm run build:production` | succeeds; sitemap 247 URLs |

Four existing suites first failed because they searched the old `LoginPage` code. Their assertions were moved to the new locations; none was removed.

The change was also built and tested in a clean checkout of HEAD plus only this change's files. Three failures there already exist on a clean checkout and are unrelated to this change; all three pass in the main working tree:
- test_site Step 22 SQL line endings;
- test_iam production SQL package line endings;
- test_destination_explorer photo inventory, which needs an uncommitted document.

### 4.2 Browser tests (staging build, served with production `vercel.json` headers)

Seventeen scenarios ran in headless Chromium with Supabase responses mocked. **All 17 passed**, in two consecutive runs on the final build. Any console error fails a scenario.

1. **Desktop modal:** opens from `/pricing` with the selected trek; Google available; one close button; lift animation; Escape closes; scroll restored; pending trek cleared.
2. **Mobile bottom sheet:** full width, anchored to the bottom, slides up, drag handle.
3. **Reduced motion:** opacity-only transition, no slide.
4. **Google success:**
   - one `/authorize` request with provider Google and an S256 PKCE challenge;
   - `redirect_to=<origin>/login?next=%2Fpricing`; no `access_type`;
   - one code exchange;
   - back on `/pricing` with the enquiry reopened for the same trek;
   - code removed from the URL; session kept after reload.
5. **Google cancelled:** fixed message, URL cleaned, "Back to your enquiry" returns to `/pricing`.
6. **Google disabled by the provider:** note shown, button disabled.
7. **Settings endpoint offline:** retried at least 3 times, network message shown, no `/authorize` request.
8. **E-mail sign-in:** one request, busy label, enquiry opened, sign-in modal removed, scroll lock released.
9. **Wrong password:** 5 attempts, then the pause message.
10. **Registration, new e-mail:**
    - validation before any request, weak password blocked;
    - neutral notice; one sign-up request with `redirect_to=…/login?next=%2Fpricing`;
    - consent queued.
11. **Registration, existing e-mail:** same neutral notice; nothing reveals the account exists.
12. **Reset request:** neutral notice, recovery `redirect_to`, PKCE challenge, 60 s cooldown.
13. **Recovery link:** form shown, code removed, weak and mismatched passwords rejected, password updated with one request.
14. **Expired link:** fixed message, crafted error text not shown, reset form offered.
15. **Open redirect** `next=//evil.example`: stays on the site.
16. **`/login` page:** shared panel; sign-in returns to `next`; sign-out calls the logout endpoint, clears the pending trek and removes the stored session.
17. **Sign-out while the logout request fails:**
    - the logout request is attempted;
    - the page reloads to `/` with the stored session removed;
    - it is still signed out after another reload.

    supabase-js logs the network failure itself (`console.error` in auth-js `lib/fetch.js`). That one library message is allowed in this scenario only.

### 4.3 Against the real staging Supabase project

| Check | Result |
|---|---|
| Google provider | reported enabled |
| Wrong password | "That e-mail and password do not match…" (`POST /token` returned 400) |
| Reset for a made-up `@example.com` address | neutral notice (`/recover` returned 200) |
| Google | Supabase `/authorize` → Google → **"Access blocked: redirect_uri_mismatch"**. This is cause A4; fix it in §3.1. |

### 4.4 Production observations (before any change, read-only)

- The modal opens from `/pricing` with the selected trek, on desktop and mobile.
- Settings returned 200 with Google enabled; there were no console errors.
- Google click: the "not configured" message and no `/authorize` request (cause A).
- A separate `/authorize` request on the production project reaches Google's account chooser with no error page.

About 14 anonymous `/authorize?provider=google` requests were made across the two projects. Each creates a short-lived OAuth state record in Supabase, as when a visitor opens Google sign-in and closes it. No account was created and no sign-in was completed.

### 4.5 Not tested (and why)

- **A completed real Google sign-in.** It needs a real Google account and, on staging, the §3.1 redirect URI fix.
- **Real confirmation and reset e-mail delivery.** It would send real e-mails, and SMTP configuration is unknown.
- **A live Vercel Preview deployment of this change.** Nothing was pushed. Previews are SSO-protected.
- **Supabase Site URL, Redirect URL allowlist and SMTP settings.** These are visible only in the dashboard.
- TypeScript and ESLint are not configured in this repository.

---

## 5. Remaining dependencies before production

1. Fix the staging Google client redirect URI (§3.1) and complete one real Google sign-in on staging.
2. Check the production Site URL and Redirect URLs (§3.2).
3. Configure custom SMTP on production, then register and reset with a real inbox.
4. Set the Google consent screen to "In production"; brand verification is optional but recommended.
5. Decide on the vercel.app → apex redirect (§3.5).
6. After deployment, check production: modal → Google → back to the enquiry with the same trek.

---

## 6. Note for the frontend team (Gemini)

This task explicitly covered the customer auth UI. The changes are:
- `CustomerAuthModal.jsx`: rewritten.
- `AccountPages.jsx`: `LoginPage` section only.
- `Modal.jsx`: new opt-in `preset="sheet"`, plus the stacking scroll-lock.
- New `src/components/auth/CustomerAuthPanel.jsx`.

`BookingModal.jsx` was **not** changed. The enquiry resume uses its existing pending-trek effect.

The existing default `Modal` behaviour is unchanged.

Please keep these when editing:
- no `AnimatePresence` or `layoutId` inside `CustomerAuthPanel`;
- the panel must stay the only customer sign-in form, used by both the modal and `/login`.

`npm run test:auth` checks both rules.
