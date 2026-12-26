# 245 — Database and Supabase Readiness Report

- **Date:** 2026-12-26 IST
- **Staging Target:** `uygidabjpzbcmmgwnrku` (`ap-southeast-2`, `ACTIVE_HEALTHY`, PG `17.12.0.002`, `linked: true`)
- **Production Target:** `nyeuhreixmpajemmhhwb` (`ap-southeast-2`, `ACTIVE_HEALTHY`, PG `17.11.0.003`, `linked: false` — **strictly untouched, read-only**)
- **Execution Rule:** **Zero hosted SQL executed.** All migrations and diagnostics below are for manual owner execution **one file at a time** in Supabase Dashboard → SQL Editor against **Staging (`uygidabjpzbcmmgwnrku`) ONLY**.

---

## 1. Migration & Diagnostic Readiness Matrix

| SQL / Step | Exact File | Type / Environment | Current Evidence | Dependencies | Destructive? | Idempotent? | Rollback | Verification Query / Expected Output | Owner Action |
| --- | --- | --- | --- | --- | :---: | :---: | --- | --- | --- |
| `117` | `PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql` | READ-ONLY diagnostic (Staging) | Local file verified (zero PII, zero DDL/DML) | Steps `12, 45, 96, 98, 110, 114` | No | Yes | N/A | 5 result sets (`visibility_diagnosis`, RPC grants, `reviews.*`, RLS, `review-photos` privacy, anon review count) | **Run first** (no approval risk — read-only) |
| `118` | `PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql` | READ-ONLY diagnostic (Staging) | Local file verified | None (`social_links` / `google_integration_configs` expected) | No | Yes | N/A | 12-row `PASS`/`MISSING` table + `social_links` + `google_integration_configs` | **Run first** (read-only) |
| `81` | `PENDING_EXECUTION/81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql` | READ-ONLY verifier (Staging) | Owner previously ran Step `80` | Step `80` | No | Yes | `80R` | Every row `PASS` or `INFO` (`audit_admin_read` dropped; `profiles_admin_read` tightened) | **Run** to confirm Step `80` |
| `83` | `PENDING_EXECUTION/83_COUPON_WRITE_PATHS_VERIFICATION.sql` | READ-ONLY verifier (Staging) | Owner previously ran Step `82` | Step `82` | No | Yes | `82R` | Every row `PASS` or `INFO` (direct REST write policies removed from `coupons`/`coupon_redemptions`) | **Run** to confirm Step `82` |
| `113A` / `113AV` | `PENDING_EXECUTION/113A_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS_FIXED.sql` + `113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql` | Migration (previously owner-reported PASS 7/7) + READ-ONLY verifier | Original `113` FAILED (`is_sensitive`); superseded by `113A` (do **not** rerun `113`) | Steps `15, 33, 35, 55, 60, 68, 72, 74, 99, 112` | `113AR` is destructive to finance/permit tables | Yes (`create if not exists`) | `ROLLBACKS/113AR_PHASE3B_FINANCE_OPS_ROLLBACK.sql` | `113AV`: **7 of 7** rows `ok = true` | Re-run `113AV` (read-only) to record current baseline |
| `119` / `119V` | `PENDING_EXECUTION/119_REGIONAL_FESTIVAL_ENGINE.sql` + `119V_REGIONAL_FESTIVAL_VERIFICATION.sql` | Optional feature migration (Staging) | Local SQL hardened (`search_path = pg_catalog, pg_temp`, `errcode`, `jsonb_typeof` guards); tested by `test_regional_festival_engine.mjs` | Step `41` (`_theme_publisher_ok`, `_require_admin_step_up`, `_audit`) + `treks >= 28` | Drops table only on `119R` | Yes | `ROLLBACKS/119R_REGIONAL_FESTIVAL_ROLLBACK.sql` | `119V`: 6 read-only checks `ok = true` (`table_exists`, RLS, anon write blocked, RPC grants) | **Optional — owner approval required** (needed only to persist regional festival edits in DB) |
| `120` / `120V` | `PENDING_EXECUTION/120_STATE_ITINERARY_APPROVAL_WORKFLOW.sql` + `120V_STATE_ITINERARY_APPROVAL_VERIFICATION.sql` | Optional feature migration (Staging) | Local SQL created & verified (7-marker Prod abort, `treks >= 28`, `search_path = pg_catalog, pg_temp`, keeps `verification_status` separate, all rows stay `'tentative'`); tested by `test_itinerary_approval_alert.mjs` | Step `23` (`public.itineraries`, `fn_can_publish_tourism_cms`, `admin_mfa_satisfied`), Step `32`, `public.audit_log` | `120R` drops `itinerary_status` column & RPC | Yes (`add column if not exists`) | `ROLLBACKS/120R_STATE_ITINERARY_APPROVAL_ROLLBACK.sql` | `120V`: 5 read-only checks `ok = true` (default `'tentative'`, constraint, zero auto-approval, anon blocked, SECDEF + locked `search_path`) | **Optional — owner approval required** (needed to approve state tourism itineraries in DB) |

> **Older optional/data scripts held separately (NOT auto-approved):** `54` (status updates), `64` (price reconciliation), `94` (hidden NY27 seed). See [00_OWNER_SQL_EXECUTION_CHECKLIST.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/00_OWNER_SQL_EXECUTION_CHECKLIST.md).

---

## 2. Backend / Edge Function Architecture & Security Posture

| Component | Entry / Config | Verification | Findings |
| --- | --- | --- | --- |
| `admin-secure-ops` | `verify_jwt = true` (`supabase/config.toml`) | Static + `test_phase2_tech_security.mjs` | Enforces JWT, IAM permissions, privileged MFA session check, SMTP allowlist / private-host block, and suppression list. Zero wildcard CORS. |
| `payment-gateway` | `verify_jwt = false` (webhook) | Static + `test_payment_gateway.mjs` | Uses `auth.getUser()` for customer actions and HMAC signature for webhooks. Disabled by default (`PAYMENTS_ENABLED` unset). Zero wildcard CORS. |
| `whatsapp-messaging` | `verify_jwt = false` (webhook) | Static + `test_whatsapp_messaging.mjs` | Uses `X-Hub-Signature-256`, verify token, and dispatch token. Disabled by default (`WHATSAPP_ENABLED` unset). Zero wildcard CORS. |
| SQL / RPC contracts | `scripts/check_rpc_contracts.mjs` & `scripts/validate_sql.mjs` | Automated (`quality:gate`) | Checked locally; zero broken signatures or unsafe `search_path` in new SQL `119`/`120`. |
| Runtime Environment Guard | `src/lib/supabase.js` + `scripts/envGuard.mjs` | Static + build mode guard | Staging bundle refuses to instantiate Supabase client if pointed at Production project ref. |

---

## 3. Booking, Enquiry & Customer Data Integrity (5-Stage Separation)

1. **Enquiry received:** `planning_requests` / `contact_messages` (read-only UI guard `bookings.update` enforced; never labeled confirmed booking).
2. **Booking request:** `bookings` enquiry / pending state (server-validated pricing via RPC; never treats client total as authoritative).
3. **Confirmed booking:** Only via authorized admin workflow / audited RPC (`bookings.approve`).
4. **Payment received:** Only via verified server-side webhook / gateway ledger (never set from client redirect alone).
5. **Trip completed:** Tracked via departure / certificate batch workflow (Steps `92`/`101`/`105`).

*(No live DB writes, fake bookings, or consent overrides were executed.)*

---

## 4. Access Isolation Verification Status (Honest Distinction)

| Check | Local / Code Verified? | Live Staging Verified? |
| --- | :---: | :---: |
| Anonymous cannot write `site_regional_festivals` / `itineraries` / `testimonials` | **YES (SQL + tests)** | **UNVERIFIED (Run live after deploy/SQL)** |
| Customers access only own bookings / reviews / consents | **YES (SQL + `test_sqli_and_rls.mjs`)** | **UNVERIFIED (Needs Staging test account)** |
| Admin UI matches IAM roles (`cms.publish`, `cms.create`, `cms.edit`, `treks.edit`, `bookings.update`) | **YES (Code + tests)** | **UNVERIFIED (Needs Admin MFA session)** |
| Public catalogue / `reviews` RPC omit reviewer PII / internal IDs | **YES (`cms.js` + `test_enterprise_review_system.mjs`)** | **UNVERIFIED (Run `117` + anon probe)** |
| Storage `review-photos` & `ops-evidence` private buckets | **YES (SQL `102`/`104`)** | **UNVERIFIED (Run `117` & `118`)** |
| Second campaign phone (`+91 91878 76375`) check | **Confirmed absent from `src/`** | **Pending owner DB check (`D-M29`)** |
