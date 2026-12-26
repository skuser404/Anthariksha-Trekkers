# 279 — Final Database and Supabase Readiness Report

- **Date / Time (IST):** 2026-12-26 12:46 IST
- **Staging Supabase (linked locally, read-only verified):** `uygidabjpzbcmmgwnrku` (`ap-southeast-2`, PG `17.12.0.002`)
- **Production Supabase (unlinked, strictly untouched):** `nyeuhreixmpajemmhhwb` (`ap-southeast-2`, PG `17.11.0.003` — **shared database with co-hosted app**)
- **Hosted SQL Executed by Agent:** **ZERO** (all executed manually by owner in Supabase Dashboard SQL Editor).

## 1. Strictly Separated SQL Execution Packages

### A. Staging Package — `docs/owner-execution-package/` (`uygidabjpzbcmmgwnrku` ONLY)
- All mutating scripts (`02`, `03`, `04`, `06`, `113A`, `113AR`, `114`, `114R`, `119`, `119R`, `120`, `120R`) carry the **7-marker Production abort guard** (`attendance_audit`, etc.) — they raise an exception with zero changes if accidentally pasted into Production.
- Ordered execution:
  1. `01_STAGING_PRECHECK.sql` *(READ-ONLY — save all grids as rollback snapshot!)*
  2. `117`, `118`, `81`, `83`, `113AV` *(READ-ONLY diagnostics; expect `113AV` `7/7 ok = true`)*
  3. `02_CONTACT_NUMBER_UPDATE.sql` *(MUTATES 6 business contact tables → `+91 91878 76375`; never touches customer phones)*
  4. `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` *(MUTATES `treks` + `trek_pricing` for Skandagiri; valid vs Step 43 CHECKs)*
  5. `114` + `114V` *(only if `01` shows `fn_block_unbookable_trek_enquiries` trigger missing; hardened to match `id OR slug`)*
  6. Optional: `119`+`119V` (Regional Festivals DB, now 7-marker guarded), `120`+`120V` (State Itinerary Approval Workflow, `'tentative'` default)
  7. `05_POST_EXECUTION_VERIFICATION.sql` *(READ-ONLY — checks all 6 phone tables, `price`/`offer_price IS NULL`, `trek_pricing`, Step 114 trigger, and optional `119`/`120`)*
- Emergency rollbacks: `03_CONTACT_NUMBER_ROLLBACK.sql` (conditional `9187876375` `WHERE` guards + snapshot templates for `seasonal_campaigns` excluding NY27 & `trek_departures`), `06_SKANDAGIRI_ROLLBACK.sql` (commented template), `113AR`, `114R`, `119R`, `120R`.

### B. Production Package — `docs/production-execution-package/` (`nyeuhreixmpajemmhhwb` — **NOT APPROVED**)
- Strictly isolated folder with **inverse** 7-marker guard (`if v_prod_cnt = 0 then raise exception` — aborts if accidentally pasted into Staging!).
- Files: `README_PRODUCTION_EXECUTION.md`, `01_PROD_READ_ONLY_PRECHECK.sql`, `02_PROD_CONTACT_NUMBER_UPDATE.sql`, `03_PROD_SKANDAGIRI_LOCK.sql`, `04_PROD_POST_CHECK.sql`, `05_PROD_ROLLBACK_TEMPLATE.sql`.
- **Preconditions:** Live Staging pass + `RR 7.18.8`/`Vite 6.4.6` Staging pass + verified backup/PITR + separate written owner sign-off.

## 2. Schema, RLS, RPC & Validation Evidence
- `npm.cmd run validate:sql`: **PASS** (inside `72/72` `quality:gate`).
- `check_rpc_contracts`: **PASS**.
- `test_sqli_and_rls.mjs`, `test_backend_steps_58_64.mjs`, `test_backend_steps_66_76.mjs`, `test_phase3b_phase4.mjs`: **PASS**.
- Historical seed caveat documented: legacy `supabase/SETUP_ALL.sql` / `schema*.sql` / `20261126_stage5-6` still contain original default `9902704361` & `skandagiri 1899`; never re-run those historical bootstrap files against live environments.
- **Unverified Live:** Actual live Staging/Prod row counts, `email_outbox` / `notification_jobs` live state, Storage bucket policies, and backup restore drill on hosted DB remain **`NOT TESTED / BLOCKED`**.
