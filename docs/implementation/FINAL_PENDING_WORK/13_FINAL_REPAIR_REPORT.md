# Anthariksha Trekkers — Final Supabase Repair Report

> **Staging Project:** `uygidabjpzbcmmgwnrku`
> **Production Project:** `<production-ref>` (never accessed, queried, or modified)
> **Working Tree:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` on `main` (`e49853b`, all uncommitted changes preserved)

---

## 1. Issues Resolved

1. **Step 64 (`ERROR: 42P01: relation "_s64_plan" does not exist`):**
   - Replaced top-level `CREATE TEMPORARY TABLE _s64_plan ... ON COMMIT DROP` with inline `VALUES` inside a single atomic PL/pgSQL `DO $$` block in [03_STEP64_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql), adding explicit preflight checks for Steps `43`, `50`, and `62`.
2. **Step 54 (`relation "_s54_priority_ids" does not exist`):**
   - Eliminated all 5 cross-statement `ON COMMIT DROP` temp tables in [02_STEP54_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql), adding Step `50` + `52` prerequisite guards, atomic single-`DO $$` execution, snapshot deduplication, and `research_import` preservation.
3. **Step 90 (`relation "_s90_coupons" does not exist`):**
   - Replaced `_s90_coupons ... ON COMMIT DROP` in [04_STEP90_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql) with persistent RLS-locked rows in `public.catalogue_change_snapshots` (`change_set = '90-coupon-guard'`), verified and deleted cleanly at the end of the migration.
4. **Step 94 / 95 (`missing normal Kudremukh itinerary`, `NY-01` & `NY-03` FAIL):**
   - Added [05_KUDREMUKH_ITINERARY_PREFLIGHT.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql) and [06_NEW_YEAR_CAMPAIGN_FIX.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql): backfills `'kudremukh'.itinerary` verbatim from [trekCatalog.js](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/data/trekCatalog.js#L66-L70) only when empty, removes `_s94_guard`, preserves Gokarna (`₹7,000` / `₹5,499` / `ATNEWYEAR2027`), keeps NY27 draft/off/unpriced, and leaves unverified Kyatanamakki stops (`Hanging bridge`, `Samse Tea Estate`, `Belur Temple`) solely in `campaign_review_items`.
5. **Step 96 / 97 Review Privacy, MFA & Audit Hardening:**
   - Scoped `testimonials_public_read` strictly `to anon` in [96_...](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql) (reverted cleanly in [96R_...](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql)), enforced `fn_testimonials_guard()` prerequisite, added `admin_mfa_satisfied()` + `audit_log` logging (`review_certificate_export`) to `admin_export_certificate_reviews`, and added read-only assertions to [97_...](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql).
6. **Windows CRLF/LF Test Failure (`test:auth`):**
   - Normalized `\r\n -> \n` in `read()` inside [scripts/test_customer_auth.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_customer_auth.mjs#L28) (`19/19` passing).

---

## 2. Deliverables Created / Updated

- **Owner Execution & Cleanup Package:**
  - [MANUAL_EXECUTION_COMMANDS.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/MANUAL_EXECUTION_COMMANDS.md)
  - [MANUAL_CLEANUP_COMMANDS.sql](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/REMEDIATION/MANUAL_CLEANUP_COMMANDS.sql)
  - [12_AUTHORITATIVE_STAGING_EXECUTION_PLAN.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/FINAL_PENDING_WORK/12_AUTHORITATIVE_STAGING_EXECUTION_PLAN.md)
  - [13_FINAL_REPAIR_REPORT.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/implementation/FINAL_PENDING_WORK/13_FINAL_REPAIR_REPORT.md)
- **Migration & Verification Scripts (`ANTHARIKSHA_STAGING_SQL/REMEDIATION/`):** `00_REMEDIATION_README.md`, `01_STAGING_PREFLIGHT.sql`, `02_STEP54_FIX.sql`, `02R_STEP54_ROLLBACK.sql`, `03_STEP64_FIX.sql`, `03R_STEP64_ROLLBACK.sql`, `04_STEP90_FIX.sql`, `04R_STEP90_ROLLBACK.sql`, `05_KUDREMUKH_ITINERARY_PREFLIGHT.sql`, `06_NEW_YEAR_CAMPAIGN_FIX.sql`, `06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql`, `07_FINAL_STAGING_VERIFICATION.sql`, `EXECUTION_ORDER.md`.
- **Tests:** [scripts/test_supabase_remediation.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_supabase_remediation.mjs), [scripts/test_customer_auth.mjs](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_customer_auth.mjs).

---

## 3. Safe Cleanup vs Destructive Operations (`MANUAL_CLEANUP_COMMANDS.sql`)

- **Safe Read-Only (`A1`–`A3`):** Inspect Step 84 columns/RPCs (`list_visible_group_pictures` permission signature), temporary `_s*` relations / `catalogue_change_snapshots`, `research_import` row counts, and `accommodations` RLS policies.
- **Safe Structural Cleanup (`B1`):** Delete transient `'90-coupon-guard'` checksum rows if Step 90 aborted mid-run.
- **Data-Preserving Repair (`C1`, `C2`):** Drop conflicting Step 84 RPCs ONLY if `[A1]` detects them (skipping `84R`'s `list_visible_group_pictures` overwrite), pause NY27 draft, restore `ATNEWYEAR2027`, and run Step `65` to hide `accommodations` from public clients.
- **Destructive — Explicit Owner Approval Required (`D1`):** `ALTER TABLE ... DROP COLUMN` for unused Step 84 columns (`package_variant`, `variant_label`, `without_transport_promo_inr`, `variant_booking_open`) **only after backup AND proving zero non-null rows**.

---

## 4. Rollback Sequence (Reverse Order Only)

1. `ROLLBACKS/06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql` *(must run before `04R`)*
2. `ROLLBACKS/04R_STEP90_ROLLBACK.sql`
3. `ROLLBACKS/03R_STEP64_ROLLBACK.sql`
4. `ROLLBACKS/02R_STEP54_ROLLBACK.sql`

---

## 5. Observed Local Verification Results & Unverified Live Conditions

| Check | Result | Notes |
|---|---|---|
| `node scripts/test_supabase_remediation.mjs` | **13 passed, 0 failed** | Re-run after all final SQL/test edits |
| `npm.cmd run test:auth` | **19 passed, 0 failed** | Windows CRLF/LF fix verified |
| `npm.cmd run test:p0` / `test:iam` / `test:site` / `test:festival` / `test:security` / `test:destinations` / `test:seo` | **All passed** (`33`, `55`, `24`, `16`, `7`, `22`, `16`) | Zero failures |
| `node scripts/test_enterprise_review_system.mjs` / `test_campaign_packages.mjs` / `test_security_mascot_seasonal_protection.mjs` | **All passed** (`6`, `19`, `13`) | Zero failures |
| `test:reviews` / `test:hardening` / `test:catalogue` / `test_backend_steps_58_64.mjs` | `14`, `13`, `44`, `10` passed (**1 DB sim skipped each**) | PGlite / `CATALOGUE_SQL_SIM` absent |
| `npm.cmd run validate:sql` | **SKIPPED** | `@libpg-query/parser` not installed |
| `npm.cmd run scan:secrets` | **0 blocking findings** (`1174` files; `1 INFO` anon key) | Clean |
| `git diff --check` | `exit 0` | Clean |
| `SITEMAP_OFFLINE=1 npx.cmd vite build --mode staging` | `exit 0` (`23.84s`, `250` pages & URLs) | Build clean |

### Unverified Live Database Conditions & Remaining Blockers
- **Live Staging SQL Execution:** Not executed by agent (`01` -> `07` + `53`, `65`, `91`, `92`/`93`, `95`, `96`/`97`).
- **Owner Decisions Pending:** Whether to run optional `03_STEP64_FIX.sql` after `01_` `audit_log` inspection; retention/cleanup of `204` Step-55 `research_import` drafts; NY27 prices, departure dates, seats, coupon rules, and resolution of the `19` `campaign_review_items`; Razorpay & WhatsApp credentials (remain OFF).
