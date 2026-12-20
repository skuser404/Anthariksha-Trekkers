# Manual Staging SQL Execution Commands (Copy-Paste Guide)

> **Environment:** Supabase Dashboard -> Project **`uygidabjpzbcmmgwnrku`** (**STAGING ONLY**) -> **SQL Editor**
> **NEVER** open or execute any script below inside Production (`nyeuhreixmpajemmhhwb`).
> **Method:** For each numbered step below, open the exact file listed, select **ALL (`Ctrl+A`)**, copy (`Ctrl+C`), paste into a new Staging SQL Editor tab, and click **Run** (`Ctrl+Enter`). Wait for the exact success output before moving to the next step.

---

## Step 1 — Staging Preflight & Baseline Audit *(Read-Only)*
- **Order:** #1 (Required)
- **File:** `ANTHARIKSHA_STAGING_SQL/REMEDIATION/01_STAGING_PREFLIGHT.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:**
  - Table 1 (`probes`): Confirm `Step 84 Conflict Check (MUST BE FALSE)` is **`false`**. Confirm Steps `50`, `52`, `43`, `62`, `66`, `68`, `70`, `72`, `13 & 17`, `33` are **`true`**.
  - Table 2 & 3: Shows lifecycle summary (~`235` rows: `29 booking_open`, `2 coming_soon`, `204 draft`) and any un-migrated `bandaje`/`kurinjal`/`gangadikal`/`kumara-parvatha`/`manali`.
  - Table 4 (`audit_log` for `kudremukh` / `coorg`): Check whether `₹2,000` / `₹7,997` came from an authorized test edit or an unexplained mismatch.
  - Table 6 (`site_settings`): Confirm `site_online_payments_enabled` and `site_whatsapp_enabled` are `false` or `null`.
  - Table 7 (`pg_class`): Empty (0 rows).
- **STOP Conditions:**
  - If `Step 84 Conflict Check (MUST BE FALSE)` is **`true`**, STOP and run Inspection `[A1]` in `MANUAL_CLEANUP_COMMANDS.sql` before proceeding.
  - If any prerequisite step (`13 & 17`, `33`, `43`, `50`, `52`, `62`, `66`, `68`, `70`, `72`) reports **`false`**, STOP and install that prerequisite migration first.

---

## Step 2 — Step 54 Fix (Priority Catalogue Coming Soon) *(Required)*
- **Order:** #2
- **File:** `ANTHARIKSHA_STAGING_SQL/REMEDIATION/02_STEP54_FIX.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:**
  - Notices ending with: `STEP54_FIX_OK: priority experiences untouched; Coming Soon targets applied cleanly.`
  - `Query returned successfully` (0 rows).
- **Verification SQL (Run Immediately After):**
  - Open & run entire `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/53_TRIP_LIFECYCLE_AND_BOOKING_GUARD_VERIFICATION.sql`.
  - Expected: All `V-01`..`V-13` read **`PASS`** (zero `FAIL`).
- **STOP / Error Action:** If `ABORTED (step 54 fix)` appears (e.g., duplicate match or research-draft ambiguity), PostgreSQL rolls back automatically with zero changes; inspect the exact trip ID named in the exception before continuing.
- **Rollback (Only If Reverting Step 2):** Run `ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/02R_STEP54_ROLLBACK.sql` (`STEP54R_OK`).

---

## Step 3 — Step 64 Fix (Kudremukh & Coorg Staging Prices) *(OPTIONAL — Owner Approval Required)*
- **Order:** #3 *(Skip completely if Step 1 Table 4 showed an intentional Staging price override)*
- **File:** `ANTHARIKSHA_STAGING_SQL/REMEDIATION/03_STEP64_FIX.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:**
  - Notices showing `STEP64_CHANGED kudremukh : Rs 2000 -> Rs 4499` / `STEP64_SKIP ...` and ending with `STEP64_FIX_OK: <N> trip(s) reconciled.`
- **Verification SQL:**
  ```sql
  SELECT id, price, offer_price, updated_at
  FROM public.treks
  WHERE id IN ('kudremukh', 'coorg')
  ORDER BY id;
  ```
- **STOP / Error Action:** If `ABORTED (step 64 fix)` appears (missing Step 43/50/62 prerequisite), install the missing prerequisite first.
- **Rollback (Only If Reverting Step 3):** Run `ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/03R_STEP64_ROLLBACK.sql` (`STEP64R_OK`).

---

## Step 4 — Step 65 (Lock Public Access to Research Accommodations) *(Conditional)*
- **Order:** #4 *(Run if Step 1 `Step 65 (Accommodations Public Access Lockdown)` was `false`)*
- **File:** `ANTHARIKSHA_STAGING_SQL/65_RESEARCH_DATA_PUBLIC_ACCESS_FIX.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Verification SQL:** Confirm `pg_policies` on `public.accommodations` no longer has anonymous public read.
- **Rollback:** `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/65R_RESEARCH_DATA_PUBLIC_ACCESS_FIX_ROLLBACK.sql`.

---

## Step 5 — Step 90 Fix (Campaign Packages & Transport Options) *(Required)*
- **Order:** #5
- **File:** `ANTHARIKSHA_STAGING_SQL/REMEDIATION/04_STEP90_FIX.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:**
  - `STEP90_OK: campaign packages installed; no price, coupon or trip was changed.`
- **Verification SQL (Run Immediately After):**
  - Open & run entire `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/91_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_VERIFICATION.sql`.
  - Expected: Every row reads **`PASS`** or **`INFO`** (zero `FAIL`).
- **STOP / Error Action:**
  - If `STEP90 PREFLIGHT` aborts on Step `50`/`52`/`66`/`68`/`70`/`72` or `84_NY27`, STOP and resolve that prerequisite/conflict first.
  - If an unrelated mid-run error happens, no coupons are altered and `'90-coupon-guard'` snapshot rows can be inspected/cleared via `[B1]` in `MANUAL_CLEANUP_COMMANDS.sql`.
- **Rollback (Only If Reverting Step 5):** Run `06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql` first if Step 8 already ran, then run `ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/04R_STEP90_ROLLBACK.sql` (`STEP90R_OK`).

---

## Step 6 — Step 92 (Completion Certificates & Batch Galleries) *(Conditional / If Missing in Step 1)*
- **Order:** #6 *(Required before Step 96 if Step 1 reported `Step 92 = false`)*
- **File:** `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/92_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_MIGRATION.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:**
  - `STEP92_OK: certificates, batch numbers and batch galleries installed; no existing row changed.`
- **Verification SQL (Run Immediately After):**
  - Run `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/93_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_VERIFICATION.sql`.
  - Expected: `CE-01`..`CE-08`, `BA-01`, `GA-01`..`GA-03` all read **`PASS`**.
- **Rollback:** `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/92R_COMPLETION_CERTIFICATES_AND_BATCH_GALLERIES_ROLLBACK.sql`.

---

## Step 7 — Kudremukh Itinerary & NY27 Preflight *(Read-Only)*
- **Order:** #7 (Required)
- **File:** `ANTHARIKSHA_STAGING_SQL/REMEDIATION/05_KUDREMUKH_ITINERARY_PREFLIGHT.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:**
  - Query 1 shows `kudremukh`, `kyatanamakki`, `gokarna`, `gokarna-beachside-new-year-2027` (`kudremukh` may show `itinerary_items = 0`).
  - Query 4 shows `ATNEWYEAR2027` active and scoped cleanly (`gokarna-beachside-new-year-2027`).
- **STOP Conditions:** Stop if `kudremukh` or `ATNEWYEAR2027` is missing, or if `new-year-2027` already exists in a live/published state.

---

## Step 8 — Step 94/95 Fix (Kudremukh Itinerary Backfill + NY27 Campaign Seed) *(Required)*
- **Order:** #8
- **File:** `ANTHARIKSHA_STAGING_SQL/REMEDIATION/06_NEW_YEAR_CAMPAIGN_FIX.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:**
  - Notice `STEP94 FIX: Backfilled canonical Kudremukh itinerary from src/data/trekCatalog.js...` (if empty) and `STEP94_FIX_OK: NY27 campaign ready (hidden/draft/unpriced) with 19 verification items.`
- **Verification SQL (Run Immediately After):**
  - Open & run entire `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/95_NEW_YEAR_2027_CAMPAIGN_VERIFICATION.sql`.
  - Expected: `NY-01`..`NY-08` ALL read **`PASS`**; `IN-01`..`IN-07` show `draft` / closed / unpriced / `19` pending review items.
- **STOP / Error Action:** If any `NY-01`..`NY-08` fails, STOP immediately and inspect the `detail` column; do not publish NY27.
- **Rollback:** Run `ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql` (`STEP94R`).

---

## Step 9 — Step 96 (Enterprise Traveller Review System & Hardening) *(Required)*
- **Order:** #9
- **File:** `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/96_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_MIGRATION.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:** `Query returned successfully` (with 5 trek leaders seeded: Manoj, Harsh, Hari Krishna, Sunil, Devaraju; `testimonials_public_read` scoped to `anon`; `admin_export_certificate_reviews` MFA + audit gated).
- **Verification SQL (Run Immediately After):**
  - Open & run entire `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/97_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_VERIFICATION.sql`.
  - Expected:
    - Result 1: `preloaded_leaders = 5`, `trek_leaders_ok = true`, `qr_tokens_ok = true`, `cooldowns_ok = true`.
    - Result 2: `is_public_bucket = false`, `upload_policy_ok = true`, `read_policy_ok = true`.
    - Result 3: All 8 privilege columns = **`false`**, `testimonials_public_read_anon_only` = **`true`**.
    - Result 4: All 14 functions `prosecdef = true`, `proconfig = {search_path=pg_catalog, pg_temp}`, and `export_mfa_audit_ok = true`.
- **Rollback:** `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/96R_ENTERPRISE_TRAVELLER_REVIEW_SYSTEM_ROLLBACK.sql`.

---

## Step 10 — Final Consolidated Staging Verification *(Read-Only)*
- **Order:** #10 (Required)
- **File:** `ANTHARIKSHA_STAGING_SQL/REMEDIATION/07_FINAL_STAGING_VERIFICATION.sql`
- **Select & Copy:** Entire file (`Ctrl+A`, `Ctrl+C`)
- **Expected Output:** Every row (`S54-01`..`S54-03`, `S90-01`..`S90-02`, `NY-01`..`NY-05`, `SEC-01`..`SEC-04`) reads **`PASS`**, `S64-01` reads `PASS` (or `INFO` if intentionally skipped), and `INF-01` prints the post-remediation lifecycle distribution.
- **STOP Conditions:** Any row reporting **`FAIL`** blocks staging sign-off.
