# 86 — Master Execution: Google OAuth Branding, the localhost Redirect, and Authentication Completion

**Date:** 2026-12-13
**Brief:** "Master Execution Prompt — Claude" (backend, authentication, security). This report covers **Priority 0** (Google OAuth branding and the localhost redirect) and **Priority 1** (authentication completion). Priorities 2–10 are listed in §8 with their status. They are not done yet.
**Builds on:** report 85 (the shared customer sign-in form, which is still uncommitted).
**Projects:** staging `<staging-ref>` and production `<production-ref>`. The full refs are in the dashboard and in each environment's `VITE_SUPABASE_URL`.

**Safety:**
- No Supabase, Google Cloud, Vercel or DNS setting was changed.
- No SQL was run.
- Nothing was committed, pushed or deployed.
- No secret or environment value was printed or written anywhere.
- Every request to production was anonymous. None changed data; the only trace is short-lived Google sign-in records (§6.4).

**Corrections to the brief:**
- The project is a **Vite 5 + React 18 single-page app**, not Next.js. It has no server-side callback route; `/login` in the browser is the callback page.
- The Android screenshots mentioned in the brief were not attached. The two symptoms, "account chooser shows the Supabase hostname" and "`localhost:5173/?code=…` with ERR_CONNECTION_REFUSED", were reproduced and measured directly (§1, §2).

---

## 1. Problem B: customers are sent to `localhost:5173/?code=…`

### 1.1 Root cause (verified)

Production Supabase Auth has its **Site URL set to `http://localhost:5173`**, and its Redirect URL allow-list does **not** contain `antharikshatrekkers.com` in any form.

When the address a sign-in asks to return to is not allowed, Supabase ignores it and uses the Site URL. The customer then lands on the Site URL's root plus the one-time code: `http://localhost:5173/?code=…`. That is exactly the address in the screenshot. On a phone nothing listens on localhost, so the browser shows ERR_CONNECTION_REFUSED.

**How this was measured.** Supabase's public e-mail-link endpoint `GET /auth/v1/verify` runs the same allow-list check as the Google callback. With a deliberately invalid token it creates nothing; it redirects (303) either to the requested address, if allowed, or to the Site URL. No Referer header was sent, so Supabase's referrer fallback could not affect the result.

| Requested return address | Production sends to | Staging sends to |
|---|---|---|
| `https://antharikshatrekkers.com/login?next=%2Fpricing` | **`http://localhost:5173/`** | `http://localhost:5173/` |
| `https://antharikshatrekkers.com/login` | **`http://localhost:5173/`** | — |
| `https://antharikshatrekkers.com/` | **`http://localhost:5173/`** | `http://localhost:5173/` |
| `https://www.antharikshatrekkers.com/login` | **`http://localhost:5173/`** | `http://localhost:5173/` |
| `https://anthariksha-trekkers.vercel.app/…` (`/`, `/login`, `/login?mode=recovery&next=…`, `/control-room`) | allowed (same address) | `http://localhost:5173/` |
| `https://anthariksha-trekkers-git-main-example.vercel.app/login` (Preview-style host) | `http://localhost:5173/` | — |
| `http://localhost:5173/login?next=%2F` | allowed | allowed |
| `https://probe-not-allowed.invalid/` (unknown host) | `http://localhost:5173/` (this shows the Site URL) | `http://localhost:5173/` |

These results show:
- **Production Site URL:** `http://localhost:5173`.
- **Production allow-list:** a wildcard entry for `https://anthariksha-trekkers.vercel.app` (every path and query was accepted). Nothing for `antharikshatrekkers.com`, `www.` or Vercel Preview hosts. Localhost is accepted, because it matches the Site URL host.
- **Staging Site URL:** `http://localhost:5173`. Staging accepts only localhost: no vercel.app and no Preview hosts.

The most likely history: the allow-list was set up while the site lived on `anthariksha-trekkers.vercel.app` and was not updated when `antharikshatrekkers.com` was attached to the Vercel project.

### 1.2 What is affected

**Affected:**
- Everything that starts on `antharikshatrekkers.com` or `www.antharikshatrekkers.com` and comes back through Supabase:
  - customer Google sign-in;
  - registration confirmation links. The e-mail address *is* confirmed, because Supabase verifies before redirecting, but the customer ends on the localhost error page;
  - customer password-reset links;
  - administrator Google sign-in on `/control-room`;
  - administrator password-reset links requested on the custom domain.
- Even if the localhost page were reachable, the sign-in could not finish there. The PKCE verifier is stored in the browser for the origin that started the sign-in, so a code delivered to another origin cannot be exchanged.

**Not affected:**
- E-mail and password sign-in (no redirect).
- Everything started on `anthariksha-trekkers.vercel.app` (allowed).

**Depends on a secret:** administrator invitation e-mails return to the `ADMIN_SITE_URL` Edge Function secret, and the same allow-list check applies to that address. If the secret is the custom domain, invitations are affected too. If it is vercel.app, they work. The secret's value was not read.

### 1.3 The code is not the cause

There is no hard-coded localhost in any sign-in code. Every return address is built from the page's own origin (`window.location.origin`):

| Flow | Return address sent to Supabase |
|---|---|
| Customer Google (`signInWithGoogle`) | `authCallbackUrl(origin, { next })` → `<origin>/login?next=<page>` |
| Registration confirmation (`signUp`) | `<origin>/login?next=<page>` |
| Password reset (`resetPassword`) | `<origin>/login?mode=recovery&next=<page>` |
| Administrator Google (`src/admin/Login.jsx`) | `<origin>/control-room` |

The only localhost references are in development tooling: `vite.config.js`, `scripts/devOrigin.mjs`, `scripts/devPortGuard.mjs`, and tests. `supabase/config.toml` sets no `site_url` and is not linked to production.

**Why there is no "site URL" environment variable.** The current origin is the only address that works for every environment:
- local: `http://localhost:5173`;
- Vercel Preview: per-deployment hosts;
- production: the custom domain or vercel.app.

It is also the only origin whose browser storage holds the PKCE verifier. A build-time variable could be set wrong, which is the same class of bug as this one. It would also break Preview deployments and send customers to a different origin than the one they started on. The environment separation that matters is which **Supabase project** a build talks to, and `scripts/build.mjs` plus `scripts/envGuard.mjs` already enforce that (staging for local and Preview, production for Production).

### 1.4 Code changes for this problem

1. **Home-page fallback is now handled.** `src/app/AuthReturnForwarder.jsx` (new, mounted in `src/app/AppRouter.jsx`) and `authReturnTarget()` in `src/lib/authFlow.js` act after the Site URL is corrected. Supabase still falls back to the Site URL, now the home page, whenever it cannot use the requested address, for example an old or expired e-mail link (`/#error=…&error_code=otp_expired`) or a code delivered to `/`. Before, the home page ignored these: the customer stayed signed out with no message. Now:
   - such a visit is passed, unchanged, to `/login`, the single callback page;
   - the sign-in completes, or the fixed "link expired" message is shown.

   It acts only on `/` and only on Supabase-shaped parameters: a well-formed `code`, or `error_code` / `error_description`. `/?utm_source=…&code=x` is left alone; this was tested.
2. **Reset links are recognised without `mode=recovery`.** `src/modules/design_team/pages/AccountPages.jsx` now also checks auth-js's own result (`redirectType === 'recovery'`). A reset link that reaches `/login` through the fallback opens the new-password form instead of signing the customer in and navigating away.

**Neither change replaces the configuration fix in §3.** Until the production Site URL and allow-list are corrected, Supabase keeps sending custom-domain customers to localhost, which is not this site, so no website code can intercept it.

---

## 2. Problem A: the account chooser shows the Supabase hostname

### 2.1 Measured

A headless Chromium with an Android user agent opened production's Google authorise URL and stopped on Google's first screen. The page reads **"…continue to `<production-ref>`"**, the project's `supabase.co` hostname. There is no error.

### 2.2 The three hops

| Hop | Host | What the customer sees | Can change? |
|---|---|---|---|
| 1. Google authorisation | `accounts.google.com` | "to continue to …": the **app name if the brand is verified**, otherwise the redirect host | Google brand verification, or a custom domain (hop 2) |
| 2. Provider callback | `https://<production-ref>.supabase.co/auth/v1/callback` | a brief redirect | Only by a Supabase custom domain. It must stay registered in Google while in use. |
| 3. Final redirect | `https://antharikshatrekkers.com/login?next=<page>` → `<page>` | the Anthariksha site | **Broken today** by the Site URL and allow-list (§1); fixed by §3 |

Hop 3 working does not mean branding is fixed. Hop 1 must be checked separately after any change, using the same screen check (§6.3).

### 2.3 Options (owner decisions)

1. **Google brand verification.** This has no Supabase cost.
   - In Google Cloud → OAuth consent screen (Branding), set the app name "Anthariksha Trekkers", logo, support e-mail, and home page, privacy policy and terms URLs on `https://antharikshatrekkers.com`.
   - Add `antharikshatrekkers.com` as an authorised domain and prove ownership in Google Search Console.
   - Submit for verification.
   - Once verified, the chooser shows the app name and logo.
2. **Supabase custom domain**, such as `auth.antharikshatrekkers.com`.
   - It needs a **paid Supabase plan** and the **Custom Domain add-on, about US$10 per domain per month**, billed hourly and not covered by the spend cap (Supabase pricing page).
   - The domain must be a subdomain.
   - **DNS:** a CNAME from `auth` to the project's Supabase host, plus the `_acme-challenge` TXT record that Supabase issues. Supabase then provisions the TLS certificate.
   - **Order matters:**
     1. Add `https://auth.antharikshatrekkers.com/auth/v1/callback` to the Google client's Authorised redirect URIs.
     2. `supabase domains create --project-ref <production-ref> --custom-hostname auth.antharikshatrekkers.com`
     3. Add the DNS records.
     4. `supabase domains reverify …`
     5. `supabase domains activate …`

     After activation, Supabase uses the custom domain for OAuth callbacks. The `supabase.co` callback keeps working; keep it in Google until nothing uses it.
   - If `VITE_SUPABASE_URL` is later changed to the custom domain, add the new host to `connect-src` in `vercel.json` first.
   - This changes DNS, so it needs the owner's approval. The domain is live (it serves production).

The two options can be combined. The plan and billing state of both projects could not be checked from outside.

---

## 3. Required configuration

The repository uses placeholders. The real refs are in each Supabase dashboard URL.

### 3.1 Supabase production (`<production-ref>`), under Authentication → URL Configuration

| Setting | Value |
|---|---|
| **Site URL** | `https://antharikshatrekkers.com` (today `http://localhost:5173`: this is the bug) |
| Redirect URLs, add | `https://antharikshatrekkers.com/**` |
| | `https://www.antharikshatrekkers.com/**` (www gives a 308 to the apex; harmless) |
| Redirect URLs, keep | `https://anthariksha-trekkers.vercel.app/**`, until a vercel.app → apex redirect is in place |
| Redirect URLs, remove | any `localhost` / `127.0.0.1` entries. Local development uses staging only; production never needs them. |
| Later | `https://antharikshatrekkers.in/**`, only after `.in` is bought and attached (it does not resolve today) |

The `/**` is required, because return addresses carry `?next=` and `?mode=recovery`.

### 3.2 Supabase staging (`<staging-ref>`)

| Setting | Value |
|---|---|
| Site URL | `http://localhost:5173`, which is correct for staging |
| Redirect URLs | `http://localhost:5173/**`<br>`http://127.0.0.1:5173/**`<br>`https://anthariksha-trekkers-*-<team-slug>.vercel.app/**` (Vercel Preview and branch URLs; `*` does not cross `.` or `/`) |

### 3.3 Google Cloud

- **Staging client:** add `https://<staging-ref>.supabase.co/auth/v1/callback` to the Authorised redirect URIs. **Still missing on 2026-12-13:** Google shows "Access blocked: redirect_uri_mismatch".
- **Production client:** `https://<production-ref>.supabase.co/auth/v1/callback` is accepted: Google shows its sign-in screen with no error. Keep it.
- Authorised JavaScript origins: not needed for this redirect flow.
- **Consent screen (production):**
  - publishing status **In production** (could not be checked from outside);
  - branding as in §2.3;
  - authorised domains: only owned domains.
- The client ID and secret are entered only in Supabase → Authentication → Providers → Google. They never go in the repository, Vercel or `VITE_` variables.

### 3.4 Vercel

| Environment | Setting |
|---|---|
| Production | `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` = production project (unchanged). Remove `VITE_GOOGLE_AUTH_ENABLED`; it is no longer read. |
| Preview | The same two variables, set to the **staging** project and scoped to Preview only. `scripts/build.mjs` selects staging for `VERCEL_ENV=preview`. |
| Domains | Decision needed: redirect `anthariksha-trekkers.vercel.app` to `https://antharikshatrekkers.com` (then drop it from the production allow-list), or keep both. |
| Old preview | The `release-preview` deployment (aca4894) is an outdated login page; delete it or rebuild it. |

No new environment variables are needed for redirects (§1.3).

### 3.5 Checking the fix after the owner changes it

- Repeat the `/auth/v1/verify` test from §1.1 with an invalid token. Expected: `https://antharikshatrekkers.com/login?next=%2Fpricing` comes back unchanged, and an unknown host falls back to `https://antharikshatrekkers.com/`.
- Then sign in with Google once from `https://antharikshatrekkers.com/pricing` on a phone.

---

## 4. Priority 1: authentication completion

| Requirement | Status | Evidence |
|---|---|---|
| Sign in | Done | Browser scenarios 8 and 9; real staging wrong-password message |
| Register: validation, consent, duplicates | Done | Scenarios 10 and 11; neutral message for existing accounts |
| Reset password | Done | Scenarios 12–14 and 20; real staging `/recover` neutral reply |
| Google sign-in | Code done | Scenarios 4–7 and 18. **Real completion blocked** by §3.1 on production and §3.3 on staging. |
| E-mail verification | Done | Scenario 22 (confirmation link → back on the trek page, signed in) |
| Password update | Done | Scenario 13: strength and confirmation rules; admin accounts keep the admin rules |
| Logout and revocation | Done | Scenarios 16 and 17: server-side revoke (global scope); local clean-up if the network fails |
| Session persistence | Done | Scenario 4 (session survives a reload) |
| Account linking | Supabase behaviour | Supabase links a Google identity to an existing account with the same verified e-mail, so there are no duplicate accounts. It could not be tested without a real Google account. |
| Enquiry continuation | Done | Scenarios 4, 8 and 18: same page, enquiry reopened with the same trek |
| No automatic enquiry | Done | Unit test: the sign-in modal never creates an enquiry; the customer submits the form |
| Duplicate-submit protection | Done | Unit test: locked buttons; scenario 8 sends one request |
| One sign-in implementation | Done | Unit test: the modal and `/login` both render `CustomerAuthPanel` |

---

## 5. Files changed in this session

These are in addition to the uncommitted report-85 set.

| File | Change |
|---|---|
| `src/lib/authFlow.js` | `authReturnTarget()` (home-page fallback rule) |
| `src/app/AuthReturnForwarder.jsx` | **New.** Applies the rule inside the router; renders nothing. |
| `src/app/AppRouter.jsx` | Mounts `<AuthReturnForwarder />` (2 lines) |
| `src/modules/design_team/pages/AccountPages.jsx` | Reset detection also uses `redirectType === 'recovery'` (1 line) |
| `scripts/test_customer_auth.mjs` | +1 test (the fallback rule, its wiring, and recovery detection) |
| `docs/enterprise/85_…`, `86_…` | Reports |

---

## 6. Tests

### 6.1 Repository suites (main working tree)

| Suite | Result |
|---|---|
| test_customer_auth | 19 / 19 |
| test_site | 24 / 24 |
| test_iam | 55 / 55 |
| test_security | 7 / 7 |
| test_seo_sitemap | 14 / 14 |
| test_email_and_leads | 4 / 4 |
| test_admin_catalogue_and_pricing | 9 / 9 |
| test_booking_consent_hardening | 13 / 13 (1 skipped: needs the SQL simulation path) |
| test_booking_ticketing | 6 / 6 |
| test_destination_explorer | 22 / 22 |
| test_festival_scenes | 16 / 16 |
| test_operations_extension | 4 / 4 |
| test_p0_remediation | pass |
| test_review_moderation | 14 / 14 (1 skipped: needs the SQL simulation path) |
| test_seasonal_experience_engine | 8 / 8 |
| test_sqli_and_rls | 6 / 6 |
| test_theme_scheduler | 27 / 27 (1 skipped: needs the SQL simulation path) |
| scan_secrets | 0 blocking |
| `npm run build:production` | succeeds (sitemap 247 URLs) |

In the first run, test_seo_sitemap failed 1 check. It requires `<SeoManager />` immediately before `<Routes>`, and the forwarder had been placed between them. The forwarder was moved above `<ScrollManager />`; the test was not changed.

### 6.2 Browser scenarios

These ran on a staging build served with production `vercel.json` headers, with Supabase mocked. **22 / 22 passed**, and the full run was repeated after the last code change. Scenarios 1–17 are listed in report 85 §4.2. New:

18. **Home-page fallback, Google:** Supabase returns to `/?code=…`. The sign-in completes, the code is exchanged once, and the enquiry reopens with the same trek.
19. **Home-page fallback, expired e-mail link** `/#error=…otp_expired`: forwarded to `/login` with the fixed message, and the error is removed from the address bar.
20. **Home-page fallback, reset link** `/?code=…`: the new-password form opens.
21. **Home page without auth parameters** (`/?utm_source=test&code=x`): left alone.
22. **E-mail confirmation link:** the code is exchanged with the stored verifier, and the customer is back on `/pricing`, signed in.

**Negative control:** the same build with the forwarder removed fails scenarios 18–20 (0 / 3). The tests detect the problem they target.

### 6.3 Real services (2026-12-13)

| Check | Result |
|---|---|
| Allow-list and Site URL, both projects | §1.1 table |
| Google screen, staging | `accounts.google.com/signin/oauth/error`: "Access blocked", `redirect_uri_mismatch` |
| Google screen, production | Google sign-in screen, no error, "continue to `<production-ref>`" |

### 6.4 Requests made to Supabase in this session

| Request | Count | Effect |
|---|---|---|
| Anonymous `GET /auth/v1/verify` with a fixed invalid token | 18 (12 across both projects, 6 more on production) | No account or token is touched. Each counts toward Supabase's token-verification rate limit. |
| Anonymous `/auth/v1/authorize?provider=google` | 2 (one per project) | Each leaves a short-lived OAuth state record, like a visitor who opens Google sign-in and closes the window. |

About 14 authorise requests were made in the report-85 session.

### 6.5 Not tested

- **A completed real Google sign-in.** It needs §3.1 / §3.3 and a real Google account.
- **Real delivery of confirmation and reset e-mails.** SMTP is Priority 2; it would send real mail.
- **Account linking with a real Google identity.**
- **A live Vercel Preview of this change.** Nothing was pushed; Preview is SSO-protected and the staging allow-list lacks Preview hosts.
- **Supabase plan, SMTP and e-mail templates.** These are visible only in the dashboard.

---

## 7. Remaining risks before production

1. Until §3.1 is applied, every redirect-based sign-in from the custom domain fails, whatever code is deployed.
2. The report-85 code is not deployed. Production still runs 5387d89, where the enquiry modal's Google button never contacts Google (report 85 §1 A).
3. Without custom SMTP, customers receive no confirmation or reset e-mails (Priority 2).
4. The Google consent screen status and branding are unverified.

---

## 8. Priorities 2–10: status

These priorities were **not worked on in this session**. The starting state comes from earlier reports and will be re-checked when each priority starts.

| Priority | Starting state | Next step |
|---|---|---|
| 2. SMTP and customer e-mails | The `admin-secure-ops` Edge Function has templates and a trusted-SMTP check. There is no notification outbox table on either project (report 82). Edge Function sends use `PUBLIC_SITE_URL`, defaulting to vercel.app links. | Check SMTP with the owner; design outbox, retry, deduplication and failure log as staging SQL plus function changes. Deploying functions needs approval. |
| 3. Review approval | Root cause found and fixed in staging SQL 45 / 46 / 45R (report 82). **Not run.** | Owner runs 45 → 46 on staging; then the real staging review test (needs an admin sign-in). |
| 4. RLS, grants, migration 43 | Report 83 and SQL 47 / 48 / 49 (not run). Migration 43 is reported as applied to staging only. | Read-only comparison of 43 and its production package against the live production schema. |
| 5. Booking and financial integrity | Booking audit (BK register); SQL 47 hardening not run. | Audit trails for bookings, payments, refunds and pricing; private invoice storage check. |
| 6. Notifications, Notify-Me, security alerts | No subscribers or security_events tables on either project. Newsletter writes to contact_messages. | Design tables, RPCs and deduplication. |
| 7. Security hardening | Reports 82 and 83 and the `docs/security/` register. | Re-test against OWASP areas; GitHub, Vercel and Supabase access review. |
| 8. Backup and DR | Not verified. | Check plan backups and PITR; write the restore runbook and a test restore on staging. |
| 9. AWS readiness | — | Documentation only. |
| 10. Domains | `.com` live on Vercel; `.in` NXDOMAIN. | DNS, TLS, canonical, auth and e-mail DNS plan; no live DNS change without approval. |

---

## 9. Handoff to Gemini (authentication callbacks)

- `/login` is the **only** callback page: Google, e-mail confirmation and reset links all return there. Do not add another page that reads `?code=`, `?error_description=` or `#access_token`.
- `<AuthReturnForwarder />` (in `AppRouter.jsx`) forwards Supabase's home-page fallback to `/login`. Keep it mounted inside `BrowserRouter`. Do not use `code`, `error_code` or `error_description` as query parameters on the home page.
- To start a sign-in from a page, dispatch the existing `anth:open-customer-auth` event with the trek, or link to `/login?next=<same-site path>`. Return paths are checked by `resolveReturnPath()`, so off-site values are ignored.
- The rules from report 85 §6 still apply: `CustomerAuthPanel` is the single sign-in form, with no `AnimatePresence` or `layoutId` inside it.

---

## 10. Update: owner changes, re-measured (2026-12-13)

The owner changed the Supabase redirect settings and the Google client. They were re-measured with the same method as §1.1 and §6.3: 9 more invalid-token `verify` requests, and 3 more `authorize` starts abandoned at Google's first screen.

**Production allow-list: fixed.**
- `https://antharikshatrekkers.com/login?next=…` and `…/login?mode=recovery&next=…` now return unchanged.
- `https://www.antharikshatrekkers.com/login?next=…` and the vercel.app host also return unchanged.
- Customers on the custom domain are no longer sent to localhost.

**Production Site URL: still `http://localhost:5173`.** An unknown address still falls back there. Change it to `https://antharikshatrekkers.com` (§3.1).

Optional clean-up of the production allow-list. None of these entries is needed, because local development uses staging:
- the exact `localhost` entries;
- the old `/antariksha-control-panel` entry, already covered by `vercel.app/**`;
- the exact `https://antharikshatrekkers.com` entry, already covered by `/**`.

**Staging Google: still "Access blocked: redirect_uri_mismatch".**
- The staging callback was added to the "Antariksha Server" OAuth client. That client is the one **production** uses.
- Staging's Google provider uses a different client in the same Google Cloud project; its ID ends `…vi3np.apps.googleusercontent.com`.
- The staging callback must be added to that client, or staging's provider must be switched to a client that has it.

**Google account chooser (production):** still "continue to `<production-ref>`". Expected: branding has not been changed or verified yet (§2.3).

**Google authorised domains.** Do not add a vercel.app address as a Google redirect URI. Google only ever redirects to the Supabase callback. Google also adds every redirect URI's domain to the consent screen's authorised domains, and domains you cannot verify there work against brand verification.

---

## 11. Update: re-measured (2026-12-14)

The owner reports that **Google sign-in now works on the live site**. A completed sign-in was done by the owner, not by this test run. Production still runs commit 5387d89, so this result comes from the corrected production allow-list, not from the report-85/86 code.

Re-measured with the same method: 4 more invalid-token `verify` requests (2 per project) and 2 more `authorize` starts abandoned at Google's first screen.

| Check | Staging | Production |
|---|---|---|
| Allowed return address comes back unchanged | `http://localhost:5173/login` yes | `https://antharikshatrekkers.com/login?next=…` yes |
| Unlisted address falls back to (the Site URL) | `http://localhost:5173/` | **`http://localhost:5173/`, still wrong** |
| Google's first screen | No error. `redirect_uri_mismatch` is **fixed**. | No error |
| Account chooser text | "continue to `<staging-ref>`" | "continue to `<production-ref>`" |

**Still open:**
1. **Production Site URL.** It must become `https://antharikshatrekkers.com` (§3.1). Until then, these links point at localhost:
   - any link Supabase builds without an allowed return address, including e-mail templates that use `{{ .SiteURL }}`;
   - any address that is not on the list.
2. **Branding.** The chooser still shows the Supabase project ref. This is fixed by Google brand verification or a paid custom auth domain (§2.3), not by redirect settings.
3. **Deployment.** The report-85/86 sign-in code is not deployed. Two fixes in it wait on deployment:
   - the enquiry modal's Google button (report 85 §1 A);
   - the home-page fallback forwarder (§1.4).

**Later on 2026-12-14:** 4 more `verify` requests were made. The Site URL `https://antharikshatrekkers.com` was saved on **staging**, not production.
- Staging now falls back to the live domain. Staging sign-in codes sent there cannot work, because the live site uses the production project. Staging's Site URL should go back to `http://localhost:5173`.
- Production still falls back to `http://localhost:5173/`.

**Confirmed later on 2026-12-14** (4 more `verify` requests):
- Production's Site URL is now `https://antharikshatrekkers.com`; an unlisted address falls back to the live domain.
- Staging is back to `http://localhost:5173`.
- Allowed addresses still return unchanged on both projects.

This closes item 1 under "Still open" above and risk 1 in §7. Items 2 (branding) and 3 (deployment) remain.
