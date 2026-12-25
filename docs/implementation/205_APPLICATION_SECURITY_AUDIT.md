# 205 — Application Security Audit (Phase 15)

- **Date:** `2026-12-25`
- **Method:** Static analysis (`audit_platform_health`, `scan:secrets`, `validate:sql`, `check_rpc_contracts`), security suite tests, and live read-only RLS/Storage/Auth/MFA inspection on both Supabase projects.

## 1. Security Posture Matrix

| Control Area | Status | Evidence |
|---|---|---|
| **XSS / Dangerous DOM Sinks** | **PASS** | `audit_platform_health`: `dangerousSinks=0` across `348` source files |
| **Secret Exposure** | **PASS** | `scan:secrets` PASS; `supabase secrets list` printed names only; zero keys in repo/reports |
| **CSP & Security Headers** | **PASS (config)** | `vercel.json`: HSTS `63072000`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, strict `CSP`, `COOP`/`CORP: same-origin`, `no-store`+`noindex` on admin/lead portals |
| **Environment Isolation** | **PASS** | `scripts/envGuard.mjs` + `src/lib/supabase.js` runtime backstop refuse cross-targeting |
| **Database RLS Enablement** | **PASS** | **Staging `164/164`**, **Production `110/110`** base tables have RLS enabled (`0` tables with RLS off) |
| **Storage Access Control** | **PASS (policy baseline)** | Private buckets (`booking-documents`, `group-pictures`, `review-photos`, Staging `ops-evidence`) strictly private with 5 MB/10 MB limits, MIME allowlists, magic-byte check (`detectImageFormat`), RLS policies verified |
| **Admin MFA / AAL2** | **PARTIAL** | Staging has `1` verified MFA factor (`1` admin); Production has `2` verified MFA factors (`1` admin). **Gap:** Staging `fn_can_manage_trek_operations` lacks `admin_mfa_satisfied`+`aal2` until **Step `112`** executes! |
| **Review RLS Parity** | **PARTIAL** | Staging replaced `testimonials_admin_write:ALL` with `testimonials_editorial_insert:INSERT`. Production **still has** `testimonials_admin_write:ALL` (optional `02_PROD_DROP_DIRECT_ADMIN_WRITE_OPTIONAL.sql` pending). |
| **Edge CORS & Auth** | **PASS (code) / NOT DEPLOYED** | Fail-closed CORS allowlist (no wildcard `*`); `ALLOWED_ORIGINS` secret not set yet on hosted projects |
| **Error Disclosure & Logging** | **PASS (improved)** | `src/lib/logger.js` redacts emails/phones/JWTs/Bearer/secrets; Phase 14 hardened `bookingService.js` + `ReviewPage.jsx` with correlation IDs + `sanitizeUserErrorMessage`. *(Note: `audit_platform_health` tracks `rawErrMessageSites=256` & `consoleSites=17` across legacy files for ongoing hygiene.)* |
| **Dependencies (`npm audit`)** | **OPEN (major upgrades)** | `total=4` (`moderate=2`, `high=1` `react-router`, `critical=1` `vite`) — see [206_DEPENDENCY_REMEDIATION_REPORT.md](206_DEPENDENCY_REMEDIATION_REPORT.md) |
| **Open Redirects / `rel="noreferrer"`** | **PASS** | `safeInternalPath` used on auth/return paths; `bareNoreferrer=0`; `legacyVercelRefs=0` |
| **Single-Use Lead Tokens & Booking Guards** | **PARTIAL (Staging)** | `trek_lead_plan_tokens.used_at` + `resolve_lead_plan_token` `VOLATILE` + `bookings` transition trigger + `trg_block_unbookable_trek_enquiries` all await Steps **`112` & `114`** on Staging |
