# Staging SQL Remediation Execution Order

> **TARGET:** Supabase **STAGING** SQL Editor (`uygidabjpzbcmmgwnrku`) ONLY.
> **NEVER** run any of these files in Production (`nyeuhreixmpajemmhhwb`).
> Run files one by one in the exact order below and confirm every step outputs `NOTICE: ..._OK` or `PASS`/`INFO` rows with **zero `FAIL` or `ERROR`** before advancing.

---

## Step-by-Step Sequence

1. **Preflight & Lifecycle Audit (Read-Only):**
   - Run `01_STAGING_PREFLIGHT.sql`.
   - Inspect Section 4 (`audit_log` for `kudremukh` and `coorg`):
     - If `audit_log` shows an **authorized manual staging price override**, **SKIP Step 3** (`03_STEP64_FIX.sql`).
     - If `audit_log` has no deliberate explanation for `2000`/`7997` and you approve reconciling them to `4499`/`6999`, include Step 3.
   - Confirm `Step 84 Conflict Check` is `false`. If `true`, run the Step 84 rollback before proceeding.

2. **Step 54 Fix — Priority Catalogue Coming Soon Statuses:**
   - Run `02_STEP54_FIX.sql`.
   - Expected notice: `STEP54_FIX_OK: priority experiences untouched; Coming Soon targets applied cleanly.`
   - Optional verification: re-run `PENDING_EXECUTION/53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql` (V-01..V-13).

3. *(Optional, Owner-Approved Only)* **Step 64 Fix — Kudremukh & Coorg Staging Prices:**
   - Only if Section 4 of Step 1 confirmed unexplained `2000` / `7997`: run `03_STEP64_FIX.sql`.
   - Expected notice: `STEP64_FIX_OK: ... trip(s) reconciled.`

4. **Step 65 (if shown `false` in Preflight Step 1):**
   - Run `ANTHARIKSHA_STAGING_SQL/65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql` so Staging `accommodations` / research data is no longer publicly readable via `anon`/`authenticated`.

5. **Step 90 Fix — Campaign Packages & Transport Options:**
   - Run `04_STEP90_FIX.sql`.
   - Expected notice: `STEP90_OK: campaign packages installed; no price, coupon or trip was changed.`
   - Verify with `PENDING_EXECUTION/91_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_VERIFICATION.sql` (`PASS`/`INFO` only).

6. **Step 92 (if not yet installed on Staging):**
   - Run `PENDING_EXECUTION/92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql`.
   - Verify with `PENDING_EXECUTION/93_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_VERIFICATION.sql` (`CE-01`..`CE-08`, `BA-01`, `GA-01`..`GA-03` = `PASS`).

7. **Kudremukh Itinerary Preflight (Read-Only):**
   - Run `05_KUDREMUKH_ITINERARY_PREFLIGHT.sql`.
   - Confirm `kudremukh` row exists (`itinerary_items = 0` or already populated), and confirm `ATNEWYEAR2027` still targets `gokarna-beachside-new-year-2027`.

8. **Step 94/95 Fix — Kudremukh Itinerary Backfill + New Year 2027 Campaign Seed:**
   - Run `06_NEW_YEAR_CAMPAIGN_FIX.sql`.
   - Expected notice: `STEP94_FIX_OK: NY27 campaign ready (hidden/draft/unpriced) with 19 verification items.`
   - Verify with `PENDING_EXECUTION/95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION.sql` (`NY-01`..`NY-08` MUST ALL BE `PASS`).

9. **Step 96 (Enterprise Traveller Review System, if not yet installed or to apply MFA/PII hardening):**
   - Run `PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql`.
   - Verify with `PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql` (`testimonials_public_read_anon_only = true`, `export_mfa_audit_ok = true`).

10. **Final Consolidated Verification (Read-Only):**
    - Run `07_FINAL_STAGING_VERIFICATION.sql`.
    - Confirm every check reads `PASS` (or expected `INFO`).

---

## Rollbacks
Rollback scripts live under `ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/`:
- `06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql` (run BEFORE `04R` if rolling back both NY27 and campaign packages)
- `04R_STEP90_ROLLBACK.sql`
- `03R_STEP64_ROLLBACK.sql`
- `02R_STEP54_ROLLBACK.sql`
