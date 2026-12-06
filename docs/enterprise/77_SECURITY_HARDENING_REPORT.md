# Anthariksha Trekkers — Security Hardening Report (Phase 2)

**Date:** 2026-12-05  
**Frameworks Referenced:** OWASP ASVS v4.0.3, OWASP Top 10 (2021), OWASP API Security Top 10 (2023), Supabase RLS & Edge Security Best Practices  
**Target Environment:** Local Workspace & Staging Specification (`uygidabjpzbcmmgwnrku` · Production `nyeuhreixmpajemmhhwb` untouched)

> [!NOTE]
> Security is implemented in depth across browser validation, CSP/HTTP headers, Edge Function validation, and database RLS/triggers. No system is claimed 100% immune; all residual risks and external dependency items are documented honestly below.

---

## A. SQL Injection (SQLi) & Filter Injection Verification

### Audited Scope
- All 38 Staging SQL files under `ANTHARIKSHA_STAGING_SQL/` plus base schemas and Edge Functions (`handler.ts`, `iam.ts`, `bookingOps.ts`, `operationsOps.ts`).
- All Supabase JS client queries under `src/lib/` and `src/admin/`.

### Controls & Findings
1. **Zero Parameterized SQLi Concatenation:** Automated scan across all 38 SQL migrations confirmed zero `EXECUTE ... || p_<param>` dynamic user-input string concatenations. Migration-time `EXECUTE format(...)` loops exclusively quote identifiers (`%I`) and literals (`%L`) or use `$1/$2` parameter bindings.
2. **Audit Log Filter Hardening (`src/lib/adminIam.js`):** Hardened `listAuditLog()` so `action` strips all characters outside `[a-zA-Z0-9_.-]` (blocking PostgREST wildcard DoS & filter manipulation), `result` is strictly allowlisted (`['success', 'failure', 'denied', 'error']`), and `actor` requires valid UUID format (`/^[0-9a-f-]{36}$/i`).
3. **RPC & Stored Procedure Safety:** Every privilege-sensitive PostgreSQL `SECURITY DEFINER` function pins `SET search_path = pg_catalog, pg_temp`, checks role/ownership (`auth.uid()`, `_theme_publisher_ok()`, `fn_can_manage_ticketing()`, `fn_current_lead_id()`), and revokes `PUBLIC`/`anon` execution privileges.
4. **Verification:** Verified via `scripts/test_sqli_and_rls.mjs` across classic, boolean-blind, time-based (`pg_sleep`), UNION, stacked DDL, identifier, PostgREST wildcard, CSS injection, and CSV formula payloads (`6/6` passed).

---

## B. Authentication, Session & Redirect Security

1. **Google OAuth & Customer Auth:** Uses Supabase PKCE auth (`signInWithOAuth`), safe single-use `?code=` consumption with `window.history.replaceState` stripping parameters before storage/DOM exposure (`AccountPages.jsx`).
2. **Same-Site Open Redirect Guard (`src/lib/safeRedirect.js`):** Strictly rejects `//evil`, `/\evil`, `\t`/`\n`/null bytes, protocol prefixes (`javascript:`, `https://`), and oversized paths (`>2048` chars) across sign-in, Google OAuth, and password recovery returns (`redirectTo`).
3. **Password Policies & Rate Limiting:**
   - Staff passwords require 12+ characters with mixed classes and email exclusion (`src/admin/iamPolicy.js`).
   - Edge Function enforces per-actor sliding window rate limiting (`checkRateLimit`: max 10 req/min per actor + bounded bucket cache cleanup added in `index.ts`).
   - Account enumeration prevention: generic messages returned on forgot-password and signup confirmation (`"If an account exists for …"`).
4. **Admin MFA & Session Lifetime:** Admin dashboard enforces TOTP AAL2 + server `admin_sessions` (idle 30m / max 8h) + `privileged_sessions` step-up verification verified in Edge `authorizeEdgeAdminAction()`.

---

## C. RLS, Least Privilege & Authorization Isolation

- **Customer Data Isolation (`33_BOOKING_TICKETING_INVOICING_MIGRATION.sql`):** `booking_enquiries`, `bookings`, `booking_travellers`, `booking_payments`, `invoices`, `booking_documents`, `cancellations`, and `refunds` enable RLS scoping customer reads strictly to `(select auth.uid()) = user_id` or join-verified parent ownership, and private Storage (`booking-documents`) denies anonymous/cross-customer reads.
- **Trek Lead Least Privilege (`35_OPERATIONS_MANAGEMENT_MIGRATION.sql`):**
  - Leads can access ONLY active non-expired assignments (`fn_lead_can_access_departure`) and explicitly permitted pickup IDs.
  - Triggers & RPCs block pickup status changes for unauthorized pickup points (`Permission denied: customer belongs to another pickup point`).
  - `admin_verify_collection_report()` enforces `v_lead_user <> v_uid` (leads cannot self-verify collections) and requires ticketing/finance management permissions.
- **Admin Theme Safeguards (`37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql`):** Only `super_admin` + step-up MFA can activate, schedule, archive, or roll back live themes; `sync_scheduled_site_themes()` execute privilege is restricted exclusively to `service_role` / `pg_cron`.
- **28 Existing `public.treks`:** Guarded against deletion/modification across Steps 01–38 and verified in automated SQL tests.

---

## D. XSS, CSRF, SSRF, Uploads, Headers & DoS Protections

1. **CSP & HTTP Headers (`vercel.json`):** `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `COOP`/`CORP`, and `noindex, no-store` on `/control-room` and `/antariksha-control-panel`.
2. **XSS Prevention:** Zero `dangerouslySetInnerHTML`, zero `innerHTML`, zero `eval()`. Theme CSS overrides pass strict allow-list `sanitizeThemeCss()` (`body.public-site` scoped, blocking `url()`, `@import`, `@rules`, `expression()`, HTML tags); theme images block `.svg` uploads and path traversal (`..`).
3. **SSRF & Mail Header Injection (`admin-secure-ops/handler.ts`, `index.ts`):** `validateTrustedSmtpConfig()` rejects localhost, IPv4 literals, `169.254.169.254`, `.internal`, `.local`, unencrypted SMTP, and arbitrary hosts outside `APPROVED_SMTP_HOSTS`; enforces `AbortSignal.timeout(12_000)` on outbound Resend calls and `hasCrLfOrNull()` on addresses/subjects.
4. **CORS & Oversized Body DoS (`handler.ts`):** Supports strict `ALLOWED_ORIGINS` origin checking (403 on disallowed origins; documented residual: ensure `ALLOWED_ORIGINS` is populated in Supabase Staging/Production Edge secrets so wildcard `*` fallback does not apply), rejects requests `> 4 MB` (HTTP `413`), and attaches `X-Correlation-ID` response headers without leaking internal errors.
5. **Malware / CSV / ZIP Upload Hardening (`src/lib/spreadsheetImport.js`):** Verifies binary `PK\x03\x04` signature for `.xlsx`, enforces max file/cell/zip bounds (anti-ZIP-bomb), strips control characters, neutralizes Excel CSV formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`), and blocks HTML/SVG scripts.

---

## E. Dependency & Secret Audit

- **Secret Scan (`npm run scan:secrets`):** 510 files scanned — **0 blocking (CRITICAL/HIGH) findings** (1 INFO publishable Supabase anon key in built dist, public by design). `.env.example` contains placeholders only; zero passwords/tokens exist in frontend code or `email_sender_identities`.
- **Dependency Audit (`npm audit --audit-level=low`):** 4 findings reported:
  1. `esbuild <=0.24.2` (Moderate, dev-only — via `vite`; mitigated locally by binding dev server strictly to `127.0.0.1`).
  2. `vite <=6.4.3` (High, dev-only — build/dev tooling only, not shipped to public runtime; requires breaking upgrade to `vite@8.x`).
  3. `react-router` / `react-router-dom 6.30.6` (High/Moderate — advisories relate to open redirect via backslash/tab in `<Link>`/`useNavigate`, SSR hydration `deserializeErrors`, and `matchRoutes` ReDoS; anthariksha is client-side CSR and explicitly protects all dynamic redirects with `safeInternalPath()`). Upgrading `vite` (`8.x`) and `react-router-dom` (`7.x`) should be scheduled deliberately as a major framework upgrade rather than forced in-place pre-staging.
