# 291 — Final Database Compatibility Report

- **Date / Time (IST):** 2026-12-26 20:52 IST
- **Hosted SQL Executed by Agent:** **NONE (0 statements)** — strictly read-only local reconciliation + live UI observation.
- **Staging Target:** `uygidabjpzbcmmgwnrku` (`ap-southeast-2`, Postgres `17.12.0.002`, locally linked via `supabase/.temp/project-ref`).
- **Production Target:** `nyeuhreixmpajemmhhwb` (`ap-southeast-2`, Postgres `17.11.0.003`, unlinked — **shared DB with another app; strictly untouched**).

---

## 1. Key Live Observation Discovered During Final Headless Edge Run
When headless Edge rendered the Staging-mode `dist/` build at `1440x900` (where the desktop contact top bar is visible), the app **hydrated live from Staging Supabase `uygidabjpzbcmmgwnrku`** and displayed:

- **`"oldPhoneSnippet": "+91 99027 04361"`** on `/destinations?view=india`, `/destinations?view=international`, `/experiences/kudremukh`, `/experiences/skandagiri`, and `/new-year-gokarna-2027` at `1440x900`.
- Exhaustive scan of `index.html`, `src/`, and `dist/` returned **`0` occurrences** of `99027` / `9902704361` (only historical migrations `20261126_stage5_public_cms_architecture.sql` and `20261126_stage6_enterprise_admin_control_centre.sql` contain the old seed value).
- **Conclusion:** App code is 100% clean, AND Staging DB `uygidabjpzbcmmgwnrku` **genuinely still holds `+91 99027 04361`** in `public.site_settings` (and possibly `homepage_settings` / `social_links` / `business_invoice_settings` / `seasonal_campaigns` / `trek_departures`). Running **`docs/owner-execution-package/02_CONTACT_NUMBER_UPDATE.sql`** is mandatory on Staging (and later via the separate Production package after approval).

---

## 2. Local SQL Compatibility & Safety Matrix (`docs/owner-execution-package/` — STAGING ONLY)

| Order | Script | Mode | Abort Guard | Compatibility Notes |
| :---: | --- | :---: | :---: | --- |
| 1 | `01_STAGING_PRECHECK.sql` | READ-ONLY | 7-marker check | Snapshots phone values, Skandagiri (`tag`, `price`, `offer_price`), and `2027-01-01` Kaiwara/Skandagiri rows. **Save output before running `02`/`04`.** |
| 2 | `117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql` | READ-ONLY | Read-only | 5 diagnostic result sets for review publication/consent/RPCs; zero PII. |
| 3 | `118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql` | READ-ONLY | Read-only | 12-row check across Steps 43/50/76/99/100/social/google. |
| 4 | `81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql` | READ-ONLY | Read-only | Verifies Step 80 policy tightening. |
| 5 | `83_COUPON_WRITE_PATHS_VERIFICATION.sql` | READ-ONLY | Read-only | Verifies Step 82 coupon write lockdown. |
| 6 | `113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql` | READ-ONLY | Read-only | Verifies corrected `113A` (`7/7 ok = true`; never run superseded original `113`). |
| 7 | `02_CONTACT_NUMBER_UPDATE.sql` | **MUTATES** | 7-marker abort | Transactional; updates ONLY rows matching `9902704361` across 6 tables (`site_settings`, `homepage_settings`, `social_links`, `business_invoice_settings`, `seasonal_campaigns`, `trek_departures`) → `+91 91878 76375`. Customer phones untouched. |
| 8 | `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` | **MUTATES** | 7-marker abort | Locks `skandagiri` & `skandagiri-trek-bangalore` in `treks` + `trek_pricing` (`coming_soon`, `is_open=false`, `bookable=false`, `price=null`, `offer_price=null`, `'Upcoming — Dates TBA'`). |
| 9 (if trigger missing) | `114` + `114V` | DDL + DATA | 7-marker abort | Matches `id OR slug` in `UPDATE` and `fn_block_unbookable_trek_enquiries`; fixes review approval flow. |
| 10 (optional) | `119` + `119V` | DDL | 7-marker abort | Regional Festival DB persistence (`RegionalFestivalPanel`). |
| 11 (optional) | `120` + `120V` | DDL | 7-marker abort | State Tourism Itinerary approval workflow (`'tentative'` default). |
| 12 | `05_POST_EXECUTION_VERIFICATION.sql` | READ-ONLY | Read-only | Checks all 6 phone tables, `offer_price IS NULL`, Step `114` trigger, and optional `119`/`120`. |

Rollback scripts (`03`, `06`, `113AR`, `114R`, `119R`, `120R`) are preserved and 7-marker guarded (`03` guards `9187876375` `WHERE` and preserves NY27; `06` is a commented template requiring explicit owner reopening approval).

## 3. Separate Production Package (`docs/production-execution-package/`)
- Status: **`NOT APPROVED FOR EXECUTION`** (`01`–`05` with **inverse** 7-marker abort guard).
- **Never** execute Staging SQL on Production (`nyeuhreixmpajemmhhwb`) or Production SQL on Staging (`uygidabjpzbcmmgwnrku`).

## 4. Schema Fallback Compatibility Verified Locally
- `TripStatusView.jsx` handles missing `best_season` / optional columns cleanly.
- `CountdownWidget` / `GokarnaNewYearCampaignBanner` / `GokarnaNewYearPage` handle offline/missing server feed safely with IST fallback expiry guards.
- `validate:sql` + `check_rpc_contracts` both **PASS** in `quality:gate` (`72/72`).
