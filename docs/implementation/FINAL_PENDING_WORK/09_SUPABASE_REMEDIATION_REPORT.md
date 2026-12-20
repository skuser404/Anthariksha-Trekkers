# Anthariksha Trekkers — Supabase & Application Remediation Report

> **Target Environment:** STAGING ONLY (`uygidabjpzbcmmgwnrku`)
> **Production Project:** `nyeuhreixmpajemmhhwb` (NEVER touched, queried, or modified)
> **Git Context:** Branch `main`, HEAD `e49853b` (all existing uncommitted work preserved; zero commits, pushes, merges, or deployments performed)
> **SQL Execution Status:** PREPARED FOR MANUAL REVIEW — ZERO SQL EXECUTED BY AGENT

---

## 1. Executive Summary of Root Causes

| Incident / Blocker | Observed Symptom | Exact Root Cause | Remediation Delivered |
|---|---|---|---|
| **Step 54 Failed** | `relation "_s54_priority_ids" does not exist` | `54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql` declared 5 top-level `CREATE TEMPORARY TABLE ... ON COMMIT DROP` tables referenced across separate top-level `DO` / DML statements. Under Supavisor (`pool_mode = transaction`) / Supabase Dashboard statement dispatch, `ON COMMIT DROP` drops temp relations between statements. | `REMEDIATION/02_STEP54_FIX.sql` runs inside a **single atomic `DO $$` block** using PL/pgSQL variables, `jsonb` snapshots, and inline `VALUES` (zero temp tables). |
| **Step 64 Failed** | `relation "_s64_plan" does not exist` | `64_STAGING_PRICE_RECONCILIATION.sql` created `_s64_plan ... ON COMMIT DROP` outside the `DO $$` loop. | `REMEDIATION/03_STEP64_FIX.sql` replaces `_s64_plan` with inline `VALUES` inside the `DO $$` loop. Optional pending `audit_log` owner check. |
| **Step 90 Failed** | `relation "_s90_coupons" does not exist` | `90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql` created `_s90_coupons ... ON COMMIT DROP` at line 104 and checked it at line 1537 across ~1,400 lines of DDL/functions. | `REMEDIATION/04_STEP90_FIX.sql` replaces `_s90_coupons` with RLS-locked persistent snapshot rows (`change_set = '90-coupon-guard'` in `catalogue_change_snapshots`), cleaned up on post-check pass. |
| **Step 94 / 95 Blocked (`NY-01`, `NY-03` FAIL)** | `STEP94 PREFLIGHT: the normal Kudremukh trip has no itinerary in the database` | Stage 1 seed (`SETUP_ALL.sql` / `schema_v10_seed_treks.sql`) seeded `'kudremukh'` with empty `'[]'::jsonb` `itinerary`, while the canonical approved itinerary lives in `src/data/trekCatalog.js` (`Day 0 · Friday`, `Day 1 · Saturday`, `Day 2 · Sunday`). Because preflight aborted, `new-year-2027` and `kudremukh-new-year-2027` were never created. Also `94_` used `_s94_guard ... ON COMMIT DROP`. | `REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql` + `REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql` backfills ONLY `'kudremukh'.itinerary` verbatim from `src/data/trekCatalog.js` when empty, eliminates `_s94_guard`, keeps NY27 draft/off/unpriced & Gokarna/`ATNEWYEAR2027` untouched, and tracks unverified Kyatanamakki stops strictly in `campaign_review_items`. |
| **Step 53 Readout (`235` rows)** | `29 booking_open, 2 coming_soon, 204 draft` | `31` curated records (`28` Stage 1 treks + `3` Step-50 trips: `gokarna-beachside-new-year-2027`, `gadaikallu`, `bandaje-ballalarayana-durga`) plus `204` Step-55 `research_import` drafts from `p2_research_seed/03_treks_01..11.sql` (`31 + 204 = 235`). Because Step 54 failed, `bandaje`, `kurinjal`, `gangadikal`, `kumara-parvatha`, and `manali` remained `booking_open` instead of `coming_soon`. | Explained & audited in `REMEDIATION/01_STAGING_PREFLIGHT.sql`; curated `coming_soon` targets corrected by `02_STEP54_FIX.sql`. |

---

## 2. Classification Matrix

### A. `FIXED IN CODE`
1. **Step 96 Review PII RLS Hardening & MFA/Audit Export Gate:**
   - [96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql):
     - Scoped `testimonials_public_read` strictly `to anon` (preventing signed-in `authenticated` users from selecting other customers' `certificate_email`, `certificate_full_name`, `private_traveller_name`, `user_id`, or `booking_id` columns via direct PostgREST `testimonials` reads; authenticated public reads use `get_public_trek_reviews()`, self reads use `testimonials_self_read`, admins use `testimonials_admin_all`).
     - Added `public.admin_mfa_satisfied()` enforcement and `audit_log` persistence (`action = 'review_certificate_export'`) to `public.admin_export_certificate_reviews(text)` (removed `stable` volatility since it writes to `audit_log`).
   - [96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql): Restores prior `testimonials_public_read` policy on rollback.
   - [97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql): Added read-only checks `testimonials_public_read_anon_only` and `export_mfa_audit_ok`.
2. **Automated Remediation Test Suite:**
   - [scripts/test_supabase_remediation.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_supabase_remediation.mjs): 10 automated checks covering staging/prod isolation, elimination of cross-statement temp tables, rerun idempotency, read-only SQL checks, canonical Kudremukh itinerary deep equality with `TREKS`, NY27 safety/Kyatanamakki stop exclusion, `204` `p2_research_seed` draft count reconciliation, certificate trek-only gate, gallery consent gate, Step 96/97 PII/MFA hardening, and Payment/WhatsApp OFF gates.

### B. `SQL PREPARED — OWNER EXECUTION REQUIRED`
Run manually in the **Staging Supabase SQL Editor (`uygidabjpzbcmmgwnrku`)** following [EXECUTION_ORDER.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/EXECUTION_ORDER.md):
- [00_REMEDIATION_README.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/00_REMEDIATION_README.md)
- [01_STAGING_PREFLIGHT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/01_STAGING_PREFLIGHT.sql) *(Read-only)*
- [02_STEP54_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql) + [02R_STEP54_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/02R_STEP54_ROLLBACK.sql)
- [03_STEP64_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql) + [03R_STEP64_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/03R_STEP64_ROLLBACK.sql) *(Optional; run only if Section 4 of `01_STAGING_PREFLIGHT.sql` shows no deliberate override)*
- [04_STEP90_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql) + [04R_STEP90_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/04R_STEP90_ROLLBACK.sql)
- [05_KUDREMUKH_ITINERARY_PREFLIGHT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql) *(Read-only)*
- [06_NEW_YEAR_CAMPAIGN_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql) + [06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql)
- [07_FINAL_STAGING_VERIFICATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/07_FINAL_STAGING_VERIFICATION.sql) *(Read-only)*
- Existing unexecuted migrations in `PENDING_EXECUTION/` (`65_`, `92_`, `96_`, plus verification scripts `53_`, `91_`, `93_`, `95_`, `97_`).

### C. `VERIFIED IN STAGING`
*Important Boundary:* No live database connection or SQL execution was performed by the agent. Therefore, live database state in Staging (`uygidabjpzbcmmgwnrku`) must be verified by running `01_STAGING_PREFLIGHT.sql` and `07_FINAL_STAGING_VERIFICATION.sql` in the Staging SQL Editor.
Locally verified against repository SQL definitions, frontend modules, and offline staging bundle (`SITEMAP_OFFLINE=1 npx.cmd vite build --mode staging`):
- Step 92 `_is_certificate_eligible_trek(text)` excludes `state_tourism`, `homestays`, `sightseeing`, `other`, and `chikmagalur-backpacking`, and `admin_issue_trek_certificate` requires `status = 'completed'`, `trek_date <= current_date`, `fn_can_manage_ticketing()`, and `_require_admin_step_up()`.
- Step 13 & Step 92 gallery protection enforces `trek_group_pictures_publish_gate_chk` (`moderation_status = 'approved' and consent_status = 'all_participants_consented'`), private `group-pictures` bucket, and `gallery.publish` step-up.
- Step 60 `online_payments_enabled` default `false`, `PAYMENT_GATEWAY_STATUS.enabled === false`, `WHATSAPP_API_STATUS.enabled === false`, `WHATSAPP_BUSINESS_CONFIG.apiEnabled === false`.
- Custom trips validate through `src/lib/stateTourism.js`, `src/lib/tamilNadu.js`, and `src/lib/ticketPayload.js` without fabricated tariffs.

### D. `BLOCKED BY OWNER INFORMATION`
1. **Step 64 Staging Price Reconciliation (`03_STEP64_FIX.sql`):** Confirm via `01_STAGING_PREFLIGHT.sql` Section 4 (`audit_log`) whether `kudremukh` (`₹2,000`) and `coorg` (`₹7,997`) were deliberate staging tests or unexplained overrides before approving reconciliation to `₹4,499` / `₹6,999`.
2. **New Year 2027 Commercial & Verification Details (Admin > Campaigns):**
   - Exact package pricing (`list_price_inr`, `campaign_price_inr`) for `with_transport` and `without_transport` across `kudremukh-new-year-2027` and `kyatanamakki-new-year-2027`.
   - Whether `campaign_price_requires_coupon` should be `true` (coupon required) or `false`.
   - Departure date(s), seat limits, campaign `starts_at` / `ends_at`, and `ATNEWYEAR2027` expiry / per-customer limits.
   - Resolution of the `19` `campaign_review_items` (including verification of `Hanging bridge`, `Samse Tea Estate`, `Belur Temple`, `~14 km` distance, homestay name/location, inclusions, permits, and reporting/pickup points).
3. **204 `research_import` Drafts & Duplicate Name Choices:** Owner decision on promoting/retaining/cleaning Step 55 drafts (e.g., `Merthigutta` / `Accommodations` lockdown via Step 65).
4. **Razorpay & WhatsApp Business Cloud API:** Intentionally disabled until owner provides live credentials and explicit approval.

### E. `NOT FIXED — INVESTIGATION REQUIRED`
1. **`scripts/test_customer_auth.mjs` (`test:auth`: `17 passed, 2 failed`):** Pre-existing Windows CRLF (`\r\n`) mismatch on line 28 (`fs.readFileSync(...)` without `.replace(/\r\n/g, '\n')`) causes two multi-line `\n` regex checks (lines 250 and 263 against `src/lib/auth.js` and `src/design/Modal.jsx`) to fail on Windows checkouts even though the exact implementations exist. Left unmodified to avoid touching unrelated auth test files.
2. **Live Staging & PGlite Database Simulations:** PGlite / replica simulation checks (`test_catalogue_coupons_campaigns.mjs` 5.1, `test_backend_steps_58_64.mjs` 5.2, `test:reviews`, `test:hardening`) were `SKIP`ped in this environment (`CATALOGUE_SQL_SIM` / PGlite absent). Real PostgreSQL execution against Staging (`01` → `07`) and live interactive browser tests against updated Staging RPCs remain pending owner SQL execution.

---

## 3. Exact Test, Audit & Build Evidence (Observed Post-Edit)

| Command | Result | Notes |
|---|---|---|
| `node scripts/test_supabase_remediation.mjs` | **10 passed, 0 failed** | All remediation, itinerary, 204-draft, cert/gallery/review, and OFF-state checks passed |
| `node scripts/test_enterprise_review_system.mjs` | **6 passed, 0 failed** | Includes updated `96_` / `96R_` / `97_` checks |
| `node scripts/test_campaign_packages.mjs` | **19 passed, 0 failed** | Step 90/92/94 package & NY27 contracts |
| `node scripts/test_catalogue_coupons_campaigns.mjs` | **44 passed, 0 failed** | `SKIP: 5.1 PostgreSQL simulation` |
| `node scripts/test_security_mascot_seasonal_protection.mjs` | **13 passed, 0 failed** | Modal, scrollLock, mascot, seasonal, protection |
| `node scripts/test_backend_steps_58_64.mjs` | **10 passed, 0 failed** | `SKIP: 5.2 PostgreSQL simulation` |
| `npm.cmd run test:p0` | **33 passed, 0 failed** | P0/P1/P2 + state tourism verification |
| `npm.cmd run test:iam` | **55 passed, 0 failed** | IAM, RBAC, step-up, MFA, recovery SQL |
| `npm.cmd run test:site` | **24 passed, 0 failed** | Site settings, themes, social links, guidelines |
| `npm.cmd run test:festival` | **16 passed, 0 failed** | Theme Studio + festival scenes |
| `npm.cmd run test:security` | **7 passed, 0 failed** | Security headers, CSP, Step 32 |
| `npm.cmd run test:destinations` | **22 passed, 0 failed** | Explorer, env guard, admin fail-closed |
| `npm.cmd run test:reviews` | **14 passed, 0 failed** | `SKIP` PGlite database simulation |
| `npm.cmd run test:hardening` | **13 passed, 0 failed** | `SKIP` PGlite database simulation |
| `npm.cmd run test:seo` | **16 passed, 0 failed** | Prerender, SEO routes, sitemap |
| `npm.cmd run test:auth` | **17 passed, 2 failed** | Pre-existing CRLF `\r\n` vs `\n` mismatch at `test_customer_auth.mjs:28` |
| `node scripts/scan_secrets.mjs` | **0 blocking findings** | 1173 files scanned; 1 `INFO` publishable anon key in `dist/assets/` |
| `git diff --check` | **Exit 0** | Clean whitespace check |
| `SITEMAP_OFFLINE=1 npx.cmd vite build --mode staging` | **Built in 18.61s** | 250 static SEO pages + 250 URLs in `dist/sitemap.xml` |
