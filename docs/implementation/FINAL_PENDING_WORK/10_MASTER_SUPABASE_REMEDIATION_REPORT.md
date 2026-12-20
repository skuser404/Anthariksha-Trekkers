# Anthariksha Trekkers — Master Supabase Remediation & Staging Readiness Report

> **Staging Project:** `uygidabjpzbcmmgwnrku`
> **Production Project:** `nyeuhreixmpajemmhhwb` (NOT accessed, queried, seeded, or modified)
> **Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` at `e49853b`, all prior uncommitted work preserved)
> **Execution Rule:** Zero live SQL executed; zero commits, pushes, merges, or deployments performed.

---

## A. Executive Summary

Three Staging SQL failures (**Step 54**, **Step 64**, **Step 90**) and the **New Year 2027** seed preflight block (**Step 94 / 95 `NY-01` & `NY-03`**) were audited, root-caused, and resolved via standalone Supavisor-safe scripts under [ANTHARIKSHA_STAGING_SQL/REMEDIATION/](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/00_REMEDIATION_README.md). Additional RLS PII isolation and MFA/audit export hardening were applied to Steps **96 / 96R / 97**, client-to-SQL RPC contracts were verified across all `47` frontend `.rpc()` sites, and the Windows CRLF/LF failure in `test:auth` was resolved cleanly without weakening any assertion.

All local static checks, security scans, and the offline staging build pass. **Live database execution and live post-migration verification in Staging (`uygidabjpzbcmmgwnrku`) remain pending manual owner execution in the Staging Supabase SQL Editor.**

---

## B. Identified Root Causes

1. **Primary Blocker — Step 64 (`ERROR: 42P01: relation "_s64_plan" does not exist`):**
   - [64_STAGING_PRICE_RECONCILIATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/64_STAGING_PRICE_RECONCILIATION.sql) created `create temporary table _s64_plan ... on commit drop` at top level and queried it in a later top-level `DO $$` block. Under Supabase SQL Editor statement dispatch / Supavisor `pool_mode = transaction`, an intervening commit drops `ON COMMIT DROP` relations before the next statement executes.
   - **Fix:** [03_STEP64_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql) eliminates `_s64_plan` and iterates directly over inline `VALUES (('kudremukh', 2000, 4499), ('coorg', 7997, 6999))` inside one atomic `DO $$` block while keeping snapshot/audit-log protections and skipping deliberate overrides (`offer_price is not null` or already reconciled).

2. **Step 54 (`relation "_s54_priority_ids" does not exist`):**
   - [54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql) declared five top-level `ON COMMIT DROP` temp tables (`_s54_priority_ids`, `_s54_priority_rows`, `_s54_priority_tiers`, `_s54_wanted`, `_s54_targets`).
   - **Fix:** [02_STEP54_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql) executes all freezing, matching, first-change snapshotting, updates, Merthi Gudda single creation, and post-checks inside one `DO $$` block (idempotent, preserves `research_import` drafts and frozen priority trips `gokarna`, `gokarna-beachside-new-year-2027`, `kudremukh`, `netravati`).

3. **Step 90 (`relation "_s90_coupons" does not exist`):**
   - [90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql) declared `create temp table _s90_coupons on commit drop` at line 104 and verified it ~1,400 lines later at line 1537 across DDL/function statements.
   - **Fix:** [04_STEP90_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql) stores coupon checksums in RLS-locked persistent rows in `public.catalogue_change_snapshots` (`change_set = '90-coupon-guard'`), verifies unchanged `public.coupons` in post-checks, and deletes the `'90-coupon-guard'` guard rows cleanly.

4. **Step 94 / 95 Blockers (`STEP94 PREFLIGHT: the normal Kudremukh trip has no itinerary in the database`, `NY-01` & `NY-03` FAIL):**
   - Stage 1 SQL (`supabase/SETUP_ALL.sql`, `schema_v10_seed_treks.sql`) created `'kudremukh'` with empty `'[]'::jsonb` `itinerary`, while the canonical approved itinerary exists in [src/data/trekCatalog.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/data/trekCatalog.js#L66-L70). Step 94 also used a top-level `_s94_guard` temp table.
   - **Fix:** [05_KUDREMUKH_ITINERARY_PREFLIGHT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql) + [06_NEW_YEAR_CAMPAIGN_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql) backfill `'kudremukh'.itinerary` verbatim from `src/data/trekCatalog.js` only when empty/null (snapshotted, zero price/availability edits), replace `_s94_guard` with PL/pgSQL checksums, seed NY27 strictly `draft` / `is_enabled = false` / `4` unpriced closed packages / `19` review items, preserve Gokarna (`₹7,000` / `₹5,499` / `ATNEWYEAR2027`), and keep unverified Kyatanamakki stops (`Hanging bridge`, `Samse Tea Estate`, `Belur Temple`) excluded from trip copy.

5. **Step 53 Readout (`235` rows: `29 booking_open, 2 coming_soon, 204 draft`):**
   - Reconciled locally: `31` curated records (`28` Stage-1 + `3` Step-50 trips) + `204` Step-55 `research_import` drafts in `ANTHARIKSHA_STAGING_SQL/p2_research_seed/03_treks_*.sql` = `235`. Because Step 54 failed on `_s54_priority_ids`, `bandaje`, `kurinjal`, `gangadikal`, `kumara-parvatha`, and `manali` stayed `booking_open` in Staging instead of `coming_soon`. Exact live DB verification awaits running `01_STAGING_PREFLIGHT.sql`.

6. **Step 96 / 97 Review PII & MFA Export Gaps:**
   - `testimonials_public_read` previously applied to `public` (allowing signed-in `authenticated` users to query other customers' PII columns via PostgREST because `09_` granted table-wide `SELECT` to `authenticated`), and `admin_export_certificate_reviews` lacked `admin_mfa_satisfied()` + `audit_log`.
   - **Fix:** Scoped `testimonials_public_read` to `anon` only in Step 96 (restored in 96R), added `admin_mfa_satisfied()` + `audit_log` (`review_certificate_export`) to `admin_export_certificate_reviews`, and added `testimonials_public_read_anon_only` + `export_mfa_audit_ok` checks to Step 97.

7. **Windows CRLF/LF Test Failure (`test:auth`):**
   - [scripts/test_customer_auth.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_customer_auth.mjs#L28) read files without normalizing `\r\n` to `\n`, failing two multi-line regex assertions on Windows CRLF checkouts (`src/lib/auth.js`, `src/design/Modal.jsx`). Normalized `\r\n -> \n` in `read()` without modifying any assertion.

---

## C. Files Changed / Created

- Created Staging SQL Remediation Package:
  - [00_REMEDIATION_README.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/00_REMEDIATION_README.md)
  - [01_STAGING_PREFLIGHT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/01_STAGING_PREFLIGHT.sql)
  - [02_STEP54_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql) & [02R_STEP54_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/02R_STEP54_ROLLBACK.sql)
  - [03_STEP64_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql) & [03R_STEP64_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/03R_STEP64_ROLLBACK.sql)
  - [04_STEP90_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql) & [04R_STEP90_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/04R_STEP90_ROLLBACK.sql)
  - [05_KUDREMUKH_ITINERARY_PREFLIGHT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql)
  - [06_NEW_YEAR_CAMPAIGN_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql) & [06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql)
  - [07_FINAL_STAGING_VERIFICATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/07_FINAL_STAGING_VERIFICATION.sql)
  - [EXECUTION_ORDER.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/EXECUTION_ORDER.md)
- Updated Review Security SQL:
  - [96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql)
  - [96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql)
  - [97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql)
- Tests & Documentation:
  - Created [scripts/test_supabase_remediation.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_supabase_remediation.mjs)
  - Updated [scripts/test_customer_auth.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_customer_auth.mjs#L28)
  - Created [09_SUPABASE_REMEDIATION_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/FINAL_PENDING_WORK/09_SUPABASE_REMEDIATION_REPORT.md) and this report.

---

## D. Before-and-After Behavior

| Area | Before | After |
|---|---|---|
| Steps 54 / 64 / 90 / 94 Temp Tables | `ON COMMIT DROP` tables dropped under transaction pooling (`_s54_*`, `_s64_plan`, `_s90_coupons`, `_s94_guard`) | Zero `CREATE TEMP TABLE` across all 4 remediation scripts; single `DO $$` blocks / RLS-locked `catalogue_change_snapshots` guard |
| Kudremukh / NY27 Campaign | Blocked at Step 94 preflight (`kudremukh.itinerary` empty) -> `NY-01`/`NY-03` FAIL | `kudremukh.itinerary` safely backfilled verbatim from `trekCatalog.js` when empty; NY27 seeded draft/closed/unpriced; Gokarna & `ATNEWYEAR2027` untouched |
| Direct `testimonials` Read as `authenticated` | `testimonials_public_read` applied to `public`, exposing PII columns alongside `09_` grants | `testimonials_public_read` scoped strictly `to anon` (safe column subset only); customers use `get_public_trek_reviews()` or `testimonials_self_read` |
| `admin_export_certificate_reviews` | `stable`, checked RBAC only, no MFA check, no audit entry | Enforces `public.admin_mfa_satisfied()`, logs `review_certificate_export` in `audit_log` |
| `test:auth` on Windows | 2 CRLF vs LF assertion failures | Passes 19/19 on Windows & POSIX |

---

## E. SQL Migration Status

| Step | Original Script Status | Replacement / Action Prepared | Static Validation | Live Staging Execution | Live Staging Verification |
|---|---|---|---|---|---|
| Step 54 | Failed (`_s54_priority_ids` missing) | `02_STEP54_FIX.sql` + `02R` | Passed (`test_supabase_remediation`) | **Not performed** | **Not performed** |
| Step 64 | Failed (`_s64_plan` missing) | `03_STEP64_FIX.sql` + `03R` *(optional)* | Passed (`test_supabase_remediation`) | **Not performed** | **Not performed** |
| Step 65 | Pending (per Step 55 public exposure) | Existing `65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql` | Passed (`test_backend_steps_58_64`) | **Not performed** | **Not performed** |
| Step 90 | Failed (`_s90_coupons` missing) | `04_STEP90_FIX.sql` + `04R` | Passed (`test_supabase_remediation`, `test_campaign_packages`) | **Not performed** | **Not performed** |
| Step 92 | Pending / check Staging via `01_` | Existing `92_` (`_is_certificate_eligible_trek`) | Passed (`test_campaign_packages`, `test_supabase_remediation`) | **Not performed** | **Not performed** |
| Step 94/95 | Blocked (empty Kudremukh itinerary) | `05_` + `06_NEW_YEAR_CAMPAIGN_FIX.sql` + `06R` | Passed (`test_supabase_remediation`) | **Not performed** | **Not performed** |
| Step 96/97 | Updated locally (`testimonials_public_read` + MFA export) | `96_` + `96R` + `97_` | Passed (`test_enterprise_review_system`, `test_supabase_remediation`) | **Not performed** | **Not performed** |

---

## F. Security Findings by Severity

- **Critical:** None unaddressed in local SQL/code; **live Staging still requires Step 65 (`accommodations` public lockdown) and Step 96/97 (`review_qr_tokens` + `testimonials` PII isolation)** to be executed in the Staging SQL Editor.
- **High:**
  - *(Fixed locally in `96_`, pending Staging SQL execution)* Direct `testimonials` SELECT PII exposure for signed-in users via `testimonials_public_read` + table-level grant from Step 09.
  - *(Fixed locally in `96_`, pending Staging SQL execution)* Missing `admin_mfa_satisfied()` + `audit_log` on `admin_export_certificate_reviews`.
- **Medium:**
  - Legacy fallback `supabase.rpc('admin_dashboard_summary')` in `src/admin/Dashboard.jsx:416` and `supabase.rpc('submit_booking_with_coupon')` in `src/lib/pricing.js:225` are Stage-1/3 relics not present in `ANTHARIKSHA_STAGING_SQL/` (modern bookings use `customer_submit_booking_request` / `customer_submit_booking_enquiry_variant`; Dashboard safely catches and falls back cleanly).
  - `@libpg-query/parser` (`validate:sql`) and PGlite (`CATALOGUE_SQL_SIM`) are not installed locally, so SQL AST parsing & local Postgres simulation remain `SKIPPED`.
- **Low:**
  - `npm audit` React Router advisories documented in earlier tasks; React Router deliberately kept pinned on `^6.28.0` per repository constraints.

---

## G. Exact Test & Build Results (Observed After Final Code Edit)

| Suite / Command | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|
| `node scripts/test_supabase_remediation.mjs` | 12 | 0 | 0 | Zero temp tables, Kudremukh JSON parity, NY27 safety, 204 drafts, RPC parity, OFF gates |
| `npm.cmd run test:auth` | 19 | 0 | 0 | CRLF/LF fix verified |
| `npm.cmd run test:p0` | 33 | 0 | 0 | P0/P1/P2 + state tourism checks |
| `npm.cmd run test:iam` | 55 | 0 | 0 | IAM, RBAC, MFA, step-up |
| `npm.cmd run test:site` | 24 | 0 | 0 | Themes, social links, guidelines |
| `npm.cmd run test:festival` | 16 | 0 | 0 | Theme Studio + festival scenes |
| `npm.cmd run test:security` | 7 | 0 | 0 | Headers, CSP, Step 32 |
| `npm.cmd run test:destinations` | 22 | 0 | 0 | Explorer, env guard, admin fail-closed |
| `npm.cmd run test:reviews` | 14 | 0 | 1 | PGlite DB simulation skipped |
| `npm.cmd run test:hardening` | 13 | 0 | 1 | PGlite DB simulation skipped |
| `npm.cmd run test:seo` | 16 | 0 | 0 | Prerender, canonical, sitemap |
| `npm.cmd run test:catalogue` | 44 | 0 | 1 | `5.1 PostgreSQL simulation` skipped |
| `node scripts/test_enterprise_review_system.mjs` | 6 | 0 | 0 | QR V1-V8, PDF xref parser, CSV safety, 96/97 |
| `node scripts/test_campaign_packages.mjs` | 19 | 0 | 0 | Step 90/92/94 package & NY27 rules |
| `node scripts/test_backend_steps_58_64.mjs` | 10 | 0 | 1 | `5.2 PostgreSQL simulation` skipped |
| `node scripts/test_security_mascot_seasonal_protection.mjs` | 13 | 0 | 0 | Modals, scrollLock, mascot, seasonal, 503 protection |
| `npm.cmd run validate:sql` | 0 | 0 | 1 | `SKIPPED: @libpg-query/parser is not installed` |
| `npm.cmd run scan:secrets` | 1174 files | 0 blocking | 0 | 1 `INFO` publishable anon key in `dist/assets/` |
| `git diff --check` | exit 0 | 0 | 0 | Clean whitespace |
| `SITEMAP_OFFLINE=1 npx.cmd vite build --mode staging` | exit 0 | 0 | 0 | `21.96s`; `250` SEO pages + `250` sitemap URLs |

---

## H. Remaining Owner Decisions

1. Run `01_STAGING_PREFLIGHT.sql` Section 4 and decide whether Staging prices (`kudremukh = ₹2,000`, `coorg = ₹7,997`) should be reconciled via **optional** `03_STEP64_FIX.sql` (`₹4,499` / `₹6,999`) or preserved.
2. Decide cleanup/retention/promotion of the `204` Step-55 `research_import` drafts.
3. Supply New Year 2027 commercial parameters in **Admin > Campaigns** (with/without transport rupee prices, `campaign_price_requires_coupon`, departure dates, seats, campaign window, and resolve the `19` `campaign_review_items` including `Hanging bridge`, `Samse Tea Estate`, and `Belur Temple`).
4. Keep Razorpay & WhatsApp Cloud API disabled until live credentials and explicit owner sign-off.

---

## I. Ordered Staging SQL Execution Checklist

Run sequentially in **Staging Supabase SQL Editor (`uygidabjpzbcmmgwnrku`)** per [EXECUTION_ORDER.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/EXECUTION_ORDER.md):
1. `REMEDIATION/01_STAGING_PREFLIGHT.sql` *(Read-only; inspect `audit_log` & confirm Step 84 conflict check = `false`)*
2. `REMEDIATION/02_STEP54_FIX.sql` -> verify `PENDING_EXECUTION/53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql`
3. *(Optional, only if approved)* `REMEDIATION/03_STEP64_FIX.sql`
4. *(If false in step 1)* `65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql`
5. `REMEDIATION/04_STEP90_FIX.sql` -> verify `PENDING_EXECUTION/91_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_VERIFICATION.sql`
6. *(If missing in step 1)* `PENDING_EXECUTION/92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql` -> verify `PENDING_EXECUTION/93_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_VERIFICATION.sql`
7. `REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql` *(Read-only)*
8. `REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql` -> verify `PENDING_EXECUTION/95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION.sql`
9. `PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql` -> verify `PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql`
10. `REMEDIATION/07_FINAL_STAGING_VERIFICATION.sql` *(Read-only; stop on any `FAIL`)*

---

## J. Production Readiness Assessment

- **Current State:** Ready for **Owner Staging SQL execution and live Staging QA**, **NOT** ready for Production release until:
  1. Owner runs Steps `01`–`07` (+ `65`, `92`, `96`) in **Staging** (`uygidabjpzbcmmgwnrku`) with all `PASS` results.
  2. Live Playwright / browser QA verifies booking submission, package pricing, review upload/QR/export, certificates, and auth against the migrated Staging DB.
  3. Owner commercial confirmations (Section H) are finalized and separately approved for Production promotion.

---

## K. Production Safety Statement

**Explicit Confirmation:** Production Supabase (`nyeuhreixmpajemmhhwb`) and live production site infrastructure (`https://antharikshatrekkers.com/`) were **NEVER** connected to, queried, modified, seeded, or deployed to during this assignment. No Git commits, pushes, branch switches, or Vercel/Supabase project setting changes were made.
