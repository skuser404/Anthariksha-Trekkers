# Anthariksha Trekkers — Staging SQL Remediation Package

> **TARGET:** STAGING ONLY (`uygidabjpzbcmmgwnrku`)
> **NEVER EXECUTE AGAINST PRODUCTION** (`nyeuhreixmpajemmhhwb`)
> **STATUS:** PREPARED FOR MANUAL REVIEW — NOT EXECUTED

## Root Causes Diagnosed

### 1. Failed Migrations (`54`, `64`, `90`) — Cross-Statement `ON COMMIT DROP` Temporary Tables
- **`54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql`** (`relation "_s54_priority_ids" does not exist`)
- **`64_STAGING_PRICE_RECONCILIATION.sql`** (`relation "_s64_plan" does not exist`)
- **`90_CAMPAIGN_PACKAGES_AND_TRANSPORT_OPTIONS_MIGRATION.sql`** (`relation "_s90_coupons" does not exist`)
- **Cause:** All three scripts created top-level `CREATE TEMPORARY TABLE ... ON COMMIT DROP` outside PL/pgSQL `DO $$ ... $$` blocks and referenced them in later top-level statements. When run through Supabase Dashboard SQL Editor or Supavisor (`pool_mode = transaction`) or when statements auto-commit individually, `ON COMMIT DROP` drops the temp table as soon as its statement finishes (or if an earlier statement committed/pooled), causing subsequent `DO` blocks or `UPDATE` statements to fail.
- **Remediation:**
  - `02_STEP54_FIX.sql`: Executes the entire Step 54 logic inside a **single atomic `DO $$` block** using PL/pgSQL variables, `jsonb` maps, and inline `VALUES` — zero temporary tables, idempotent on re-runs, preserves all priority treks (`gokarna`, `gokarna-beachside-new-year-2027`, `kudremukh`, `netravati`).
  - `03_STEP64_FIX.sql`: Replaces `_s64_plan` with inline `VALUES` inside the `DO $$` loop — zero temporary tables, idempotent on re-runs.
  - `04_STEP90_FIX.sql`: Replaces `_s90_coupons` with RLS-locked persistent pre-check rows in `public.catalogue_change_snapshots` (`change_set = '90-coupon-guard'`) verified at the end and cleaned up automatically, making every statement Supavisor-safe and re-runnable even after partial autocommit runs.

### 2. New Year 2027 Campaign Blockers (`94`, `95` `NY-01` & `NY-03`)
- **`STEP94 PREFLIGHT: the normal Kudremukh trip has no itinerary in the database.`**
- **Cause:** Stage 1 database seed (`supabase/SETUP_ALL.sql` / `supabase/schema_v10_seed_treks.sql`) inserted `'kudremukh'` with empty `'[]'::jsonb` (or null) `itinerary`, while the canonical owner-approved Kudremukh itinerary lives in `src/data/trekCatalog.js` (`Day 0 · Friday: Departure`, `Day 1 · Saturday: Summit Day`, `Day 2 · Sunday: Sunrise & Return`). Because `'kudremukh'` lacked `itinerary` in Staging DB, Step 94 aborted at preflight before creating `'new-year-2027'`, `'kudremukh-new-year-2027'`, or `'kyatanamakki-new-year-2027'`, causing Step 95 `NY-01` and `NY-03` to fail.
- **Remediation:**
  - `05_KUDREMUKH_ITINERARY_PREFLIGHT.sql` inspects Staging `public.treks` (`kudremukh`), `public.trek_itinerary_days`, and `new-year-2027` leftovers read-only.
  - `06_NEW_YEAR_CAMPAIGN_FIX.sql` snapshots `'kudremukh'`, backfills ONLY the empty `itinerary` JSONB column verbatim from `src/data/trekCatalog.js` (zero price/status/availability changes), and idempotently runs Step 94 (creating draft trips, draft/off `'new-year-2027'` campaign, 4 unpriced/closed packages, and 19 verification review items) using PL/pgSQL in-memory guard checksums instead of `_s94_guard`.
  - Gokarna New Year campaign, regular ₹7,000 / ₹5,499 offer, and `ATNEWYEAR2027` coupon applicability remain untouched.
  - Unverified Kyatanamakki stops (`Hanging bridge`, `Samse Tea Estate`, `Belur Temple`) remain strictly excluded from trip copy and tracked only in `campaign_review_items`.

### 3. Step 53 Lifecycle Readout (`235` rows: `29 booking_open, 2 coming_soon, 204 draft`)
- `31` curated records (`28` Stage-1 trips + `3` Step-50 trips: `gokarna-beachside-new-year-2027`, `gadaikallu`, `bandaje-ballalarayana-durga`) account for the `29 booking_open + 2 coming_soon` rows.
- `204` `draft` rows come from `ANTHARIKSHA_STAGING_SQL/p2_research_seed/03_treks_01..11.sql` (`source_kind = 'research_import'`, Staging Step 55).
- Because Step 54 failed on `_s54_priority_ids`, curated rows that should be `coming_soon` (`bandaje`, `kurinjal`, `gangadikal`, `kumara-parvatha`, `manali`) stayed `booking_open` until `02_STEP54_FIX.sql` is executed.

## Files in This Folder
- `01_STAGING_PREFLIGHT.sql` — Read-only Staging inventory, partial-run detection & Step 53 235-row audit.
- `02_STEP54_FIX.sql` + `ROLLBACKS/02R_STEP54_ROLLBACK.sql` — Atomic single-block Step 54 fix & snapshot rollback.
- `03_STEP64_FIX.sql` + `ROLLBACKS/03R_STEP64_ROLLBACK.sql` — Optional price reconciliation (`kudremukh` `2000 -> 4499`, `coorg` `7997 -> 6999`) — run ONLY if `audit_log` confirms no intentional staging override.
- `04_STEP90_FIX.sql` + `ROLLBACKS/04R_STEP90_ROLLBACK.sql` — Supavisor-safe, re-runnable Step 90 campaign package migration & rollback.
- `05_KUDREMUKH_ITINERARY_PREFLIGHT.sql` — Read-only Kudremukh itinerary & NY27 preflight audit.
- `06_NEW_YEAR_CAMPAIGN_FIX.sql` + `ROLLBACKS/06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql` — Verbatim Kudremukh itinerary backfill + NY27 campaign seed & rollback.
- `07_FINAL_STAGING_VERIFICATION.sql` — Consolidated read-only PASS/FAIL/INFO verification across Steps 53–97.
- `EXECUTION_ORDER.md` — Exact manual Staging SQL Editor runbook.
