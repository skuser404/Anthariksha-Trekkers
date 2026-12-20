# 46 — Final Security & Privacy Audit

**Date:** 2026-12-20  
**Scope:** RLS policies (`ANTHARIKSHA_STAGING_SQL`), Edge Function authorization (`admin-secure-ops`, `payment-gateway`, `whatsapp-messaging`), storage buckets, secret isolation, webhook HMAC validation, rate limits, privacy consent, and anti-scraping posture.

---

## 1. Verified Security Controls (`PASS`)

- **Permissive Write RLS Scan:** `0` unrestricted `for all/insert/update/delete ... using (true)` or `with check (true)` policies found across all forward SQL files under `ANTHARIKSHA_STAGING_SQL/`.
- **Role Separation (Customer vs. Trek Lead vs. Admin):**
  - Customers cannot access `/control-room` or `/trek-lead` data (`test_iam`: `55/55`, `test_sqli_and_rls`: `6/6`).
  - Trek Leads operate only in `/trek-lead` (`trek_lead_profiles` — never grants `admin_role_assignments`). `99_TREK_LEAD_OPERATIONS_SUITE.sql` enforces `admin_session_valid()` + `has_admin_role(...)`.
  - Edge `admin-secure-ops` (`authz.ts` + `handler.ts:374-402`) enforces verified Auth JWT, active `profiles`, active `admin_role_assignments`, allowed role, MFA `AAL2`, `admin_session_valid()`, and `10 req/min` rate limiting — **now covering all 13 `ADMIN_OPS_ACTIONS` after fixing `F-INT-01`**.
- **Secrets & Credential Isolation:** `npm.cmd run scan:secrets` scanned `1236` files with `0` blocking (`CRITICAL`/`HIGH`) findings (`1` `INFO` public publishable key). Step `100` `google_integration_configs` contains zero `client_secret`/`refresh_token` columns.
- **Webhook & Payment Safety:** `payment-gateway/handler.ts` enforces HMAC checkout signatures, server-to-server provider confirmation, HMAC `X-Razorpay-Signature` webhooks, and fails closed with HTTP `503` while `PAYMENTS_ENABLED !== 'true'` (`S00` confirmed `online_payments = OFF`, `whatsapp_api = OFF`).
- **Headers & Portal Caching (`vercel.json`):** `/control-room(.*)`, `/trek-lead`, and `/lead-portal` enforce `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` + `Cache-Control: no-store, max-age=0`; `/review` enforces `Referrer-Policy: no-referrer`; CSP blocks `unsafe-inline` scripts.
- **Privacy & Consent (`src/lib/consentCore.js`, `ContactSection.jsx`):** Optional categories default `false`, Google Maps `<iframe>` is blocked until Functional consent, and DPDP legal acceptance banners stay fail-closed (`approvedForPublication: false`, `CANCELLATION_POLICY.approved: false`).

---

## 2. Open Security Findings Register

| ID | Severity | Finding & Evidence | Affected Files / Objects | Remediation | Status |
| --- | --- | --- | --- | --- | --- |
| **`F-SEC-01`** | **MEDIUM** | `ops_save_google_integration` is not in `STEP_UP_REQUIRED_ACTIONS`, unlike `ops_save_sender_identity` (`authz.ts:36-41`), because `GoogleIntegrationsPanel.jsx:73` does not request/pass `privileged_session_id`. | `supabase/functions/admin-secure-ops/authz.ts`, `src/admin/modules/GoogleIntegrationsPanel.jsx` | Wire `requestStepUp('save_google_integration')` and add `ops_save_google_integration` to `STEP_UP_REQUIRED_ACTIONS` before enabling OAuth in Production. | **OWNER APPROVAL REQUIRED** |
| **`F-SEC-02`** | **HIGH** | Top-level `CORS` in `admin-secure-ops/handler.ts:21-24` uses `'Access-Control-Allow-Origin': '*'` rather than enforcing an `ALLOWED_ORIGINS` allowlist like `payment-gateway/handler.ts:50-56` (`corsHeadersFor`). | `supabase/functions/admin-secure-ops/handler.ts` (`L21-24`), `index.ts` | Enforce `ALLOWED_ORIGINS` matching `https://antharikshatrekkers.com` + Staging origin and verify `Vary: Origin`. | **BLOCKED (Pre-Prod)** |
| **`F-SEC-03`** | **MEDIUM** | `VALID_ADMIN_ROLE_KEYS` in `authz.ts:7-16` lists 8 roles (omitting `'admin'`, `'editor'`, `'viewer'`). Safe/fail-closed for `editor`/`viewer`, but IAM `'admin'` accounts cannot invoke Edge ops actions. | `supabase/functions/admin-secure-ops/authz.ts` (`L7-16`) | Decide whether `'admin'` should be added to selected booking/ops actions or documented as DB-only. | **OWNER APPROVAL REQUIRED** |
| **`F-SEC-04`** | **MEDIUM** | `ops-evidence` storage policies (`99_TREK_LEAD_OPERATIONS_SUITE.sql:333-353`) allow any active `trek_lead` to `SELECT`/`INSERT` inside bucket `ops-evidence` without verifying plan folder ownership (`fn_lead_can_access_plan`). Isolated from public/anon/customers (`is_public = false`). | `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99_TREK_LEAD_OPERATIONS_SUITE.sql` (`L333-353`) | Add path-prefix plan ownership check `(storage.foldername(name))[1]` inside a follow-up migration before multi-team field rollout. | **BLOCKED (Follow-up SQL)** |
| **`F-SEC-05`** | **LOW** | `rateBuckets` in `admin-secure-ops/index.ts:8-20` is process-local in-memory (`Map`), which resets on Deno cold starts / multi-isolate scaling. | `supabase/functions/admin-secure-ops/index.ts` | Consider DB/KV-backed rate limiting for high-traffic production abuse protection (complementing existing DB cooldowns on reviews & enquiries). | **NOT TESTED** |
| **`F-SEC-06`** | **LOW** | Anti-scraping & public extraction: static catalogue pages are intentionally crawlable (`250` sitemap URLs). Customer data, reviews email addresses, and operational rosters remain behind RLS/no-anon grants. | Public routes, `testimonials` column grants, `robots.txt` | Keep Cloudflare/Vercel WAF bot rules tuned at edge layer; never claim client-side JS provides server DDoS protection. | **PASS (Edge Recommended)** |
