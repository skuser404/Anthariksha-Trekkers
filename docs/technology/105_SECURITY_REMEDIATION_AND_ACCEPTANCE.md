# 105 — Security Remediation & Acceptance Report

**Date:** 24 Dec 2026 · **Scope:** Part 7 (Auth, RBAC, RLS, Edge Functions, Storage, Headers, Secrets, Dependency CVEs).

---

## 1. Security Remediation Summary (Fixed in This Mission)

| ID / Area | Severity | Location | Local Remediation | Status |
|---|---|---|---|---|
| **SQL `105` N-5** | **P2** | `105_...sql:75,100-107`, `105V_...sql` | Blocked moving draft item into approved/dispatched batch (`42501`); added `dispatched_at` privilege check | **FIXED & VERIFIED** (`PGlite 8/8`) |
| **RBAC UI `canMutateFn()`** | **P1** | `CertificateManagementView`, `CollectionMonitoringView`, `GroupUpdatesView`, `TicketBookingManagementView`, `TrekLeadManagementView` | Replaced zero-arg `canMutateFn()` with explicit module/action permission checks | **FIXED (5/20 files; 15 remaining)** |
| **SEC-O2 (partial)** | **P1** | `operationsOps.ts:313,357` | Added `audit_log` actor + `sanitizeHeaderText` on `ops_send_test_campaign_email` | **PARTIAL** (still needs `STEP_UP_REQUIRED_ACTIONS` + UI step-up + recipient suppression check) |
| **SEC-O8 (partial)** | **P2** | `admin-secure-ops/handler.ts:132` | Uses injected `deps.getEnv('ENFORCE_SMTP_ALLOWLIST')` instead of direct `Deno.env.get` | **PARTIAL** (fail-closed prod default + DNS RFC1918/metadata IP block remain open) |
| **SEC-O11 (partial)** | **P3** | `payment-gateway/handler.ts:252`, `emailTemplates.ts:485`, `operationsOps.ts:1057,1153,1357` | `try/catch` on webhook `req.text()`; `post_trek_thankyou` includes `certificate_ref`/`portal_url`; `sanitizeHeaderText` on lead subjects; invalid cert emails marked `'skipped_invalid'` | **FIXED (partial)** |
| **CSV Formula Injection** | **P2** | `TicketBookingManagementView.jsx:386` | Extended regex from `^[=+\-@]` to `^[=+\-@\t\r\n]` | **FIXED** |
| **Reverse Tabnabbing** | **P2** | `ReviewModerationView.jsx:961` | `rel="noreferrer"` → `rel="noopener noreferrer"` | **FIXED** (`bareNoreferrer: 0`) |
| **URL Token Scrub Crash** | **P1** | `TrekLeadPortal.jsx:223` | Removed invalid `.catch()` on PostgREST RPC so `history.replaceState` scrubs `?token=` | **FIXED** |

---

## 2. Complete Open Security Register (`SEC-O1`–`SEC-O11`)

| ID | Sev | Exact Location | Status | Required Action |
|---|---|---|---|---|
| **SEC-O1** | **P1** | `99:35-58` (propagates to `100`, `101`, `102`, `105:146`) | **OPEN** | SQL `112_`: require `admin_session_valid()` + `admin_mfa_satisfied()` in `fn_can_manage_trek_operations()` |
| **SEC-O2** | **P1** | `operationsOps.ts:296-361`, `authz.ts:28,41-46` | **PARTIAL** (`audit_log` added) | Add `ops_send_test_campaign_email` to `STEP_UP_REQUIRED_ACTIONS` + UI step-up + suppression check |
| **SEC-O3** | **P2** | `authz.ts:25-46` | **OPEN** | Add 6 sensitive `ops_*` actions to `STEP_UP_REQUIRED_ACTIONS` with coordinated UI `requestStepUp()` |
| **SEC-O4** | **P2** | `35:371-489` | **OPEN** | Split 7 baseline `FOR ALL` policies into per-command policies |
| **SEC-O5** | **P2** | `98:119-133`, `12:229-231` | **OPEN** | Revoke `anon` `SELECT (photo_paths)`; drop `testimonials_self_read` after caller check |
| **SEC-O6** | **P2** | `100:42-48`, `101:76-134` | **OPEN** | Replace `public.is_admin()` OR-branches with `has_admin_permission(...)` |
| **SEC-O7** | **P2** | `bookingOps.ts:592-630` | **OPEN** | Derive idempotency key & load cancellation/refund amounts from DB |
| **SEC-O8** | **P2** | `handler.ts:132` | **PARTIAL** (`deps.getEnv` wired) | Fail closed when unset in prod + DNS resolution guard against private/metadata IPs |
| **SEC-O9** | **P2** | `104:313-324` | **OPEN** | Turnstile/IP proxy rate limiting + purge job for `review_submission_rate_limits` |
| **SEC-O10** | **P2** | `package.json` (`vite@^5.3.1`, `react-router-dom@^6.28.0`) | **OPEN** | Dedicated SemVer-major upgrade PR (`npm audit` exact counts below) |
| **SEC-O11** | **P3** | In-memory rate limits, pre-size `req.text()`, `ANTHARIKSHA_BACKUP_TABLES` (27 tables), `testimonials_admin_write` `DELETE`, `102`/`103` 7-marker gate | **PARTIAL** | Track in hardening sprint |

---

## 3. Verified Baseline Controls & Scans
- **Secret scan (`npm.cmd run scan:secrets`):** **`1,583` files scanned, `0` blocking (CRITICAL/HIGH), `1` INFO** (public publishable anon key).
- **DOM XSS / Sink scan (`audit_platform_health.mjs`):** **`dangerousSinks: 0`**, **`legacyVercelRefs: 0`**, **`bareNoreferrer: 0`** across `335` code files.
- **`npm audit --json` (read-only, 24 Dec 2026):** **`4` total** (`1` critical `vite`, `1` high `react-router`, `2` moderate `esbuild` & `react-router-dom`). Zero auto-upgrades performed.
- **CORS / JWT / Webhooks:** Explicit `ALLOWED_ORIGINS` (zero `*`), `auth.getUser()` + `claims.sub === actorId`, AAL2 MFA, constant-time HMAC-SHA256 for Razorpay & Meta webhooks.
- **CSP (`vercel.json:101`):** Strong baseline (HSTS preload, `DENY`, `nosniff`, COOP/CORP `same-origin`, `frame-ancestors 'none'`). Note: allowlist `https://checkout.razorpay.com` when enabling `PAYMENTS_ENABLED=true`.
- **Auth & Redirects:** PKCE, `safeInternalPath` blocks `//`, `\`, control chars, foreign origins.
