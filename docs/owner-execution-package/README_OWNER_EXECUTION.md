# Owner Manual SQL Execution Package — Anthariksha Trekkers Staging

> **CRITICAL SAFETY WARNING**
> - **TARGET PROJECT ONLY:** `uygidabjpzbcmmgwnrku` (**Anthariksha Trekkers Staging**, `ap-southeast-2`, Postgres `17.12.0.002`)
> - **DO NOT RUN ON PRODUCTION:** `nyeuhreixmpajemmhhwb` (**strictly excluded until separate explicit Production approval**)
> - **NO HOSTED SQL WAS EXECUTED BY THE AGENT.** You execute **one file at a time** manually in Supabase Dashboard → SQL Editor.

---

## How to Select the Right Project in Supabase Dashboard
1. Open `https://supabase.com/dashboard` and sign in.
2. Select organization **Anthariksha Trekkers** → project **`Anthariksha Trekkers Staging`**.
3. Verify the URL contains **`uygidabjpzbcmmgwnrku`** (and **NOT** `nyeuhreixmpajemmhhwb`).
4. Click **SQL Editor** → **New query**.
5. Paste the contents of **one** file below and click **Run**. Confirm the result before moving to the next file.

---

## Execution Order (Diagnostics vs Mutations Clearly Separated)

### Phase A — STRICTLY READ-ONLY Diagnostics (Zero Changes, Safe First)
1. `01_STAGING_PRECHECK.sql` — verifies Staging identity (Production marker abort = `0`), inspects current business contact values, Skandagiri DB rows, and counts any Kaiwara/Skandagiri `2027-01-01` bookings/enquiries.
2. `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/117_REVIEW_VISIBILITY_DIAGNOSTIC_READ_ONLY.sql`
3. `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/118_STEPS_43_50_76_99_100_AUDIT_VERIFY_READ_ONLY.sql`
4. `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/81_ADMIN_READ_BOUNDARIES_VERIFICATION.sql`
5. `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/83_COUPON_WRITE_PATHS_VERIFICATION.sql`
6. `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql` (expect **7/7 `ok = true`**)

### Phase B — Owner-Approved Data Corrections (MODIFIES DATA — Staging Only)
7. `02_CONTACT_NUMBER_UPDATE.sql` — updates outdated `9902704361` / `+91 99027 04361` business contact rows ONLY to owner-confirmed **`+91 91878 76375`** (`tel:+919187876375`, `https://wa.me/919187876375`). Transactional; never touches customer phones. *(Save `01_STAGING_PRECHECK.sql` outputs BEFORE running!)*
8. `04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql` — locks `skandagiri` / `skandagiri-trek-bangalore` in `public.treks` & `public.trek_pricing` to `coming_soon`, `is_open = false`, `bookable = false`, `best_season = 'Upcoming — Dates TBA'`, nulls active price/offer_price so no stale DB value can re-enable booking.

### Phase C — Optional Feature Migrations (Run Individually Only If Approved)
See `07_ORDERED_MIGRATION_MANIFEST.md` for full details on:
- `114` + `114V` (only if `01_STAGING_PRECHECK.sql` shows `fn_block_unbookable_trek_enquiries` trigger missing; now checks `id OR slug`)
- `119` + `119V` (optional Regional Festival DB persistence; now carries 7-marker Production abort guard)
- `120` + `120V` (optional State Tourism Itinerary Operational Approval Workflow; `'tentative'` default)

### Phase D — Post-Execution Verification (STRICTLY READ-ONLY)
9. `05_POST_EXECUTION_VERIFICATION.sql` — confirms contact consistency across all 6 tables (including `homepage_settings` & `trek_departures`), Skandagiri locked (`price` & `offer_price` both `NULL`), Step `114` trigger status, and optional `119`/`120` status.

### Emergency Rollbacks Only
- `03_CONTACT_NUMBER_ROLLBACK.sql` (now guarded with `9187876375` `WHERE` clauses + commented snapshot templates for `seasonal_campaigns` excluding NY27 & `trek_departures`)
- `06_SKANDAGIRI_ROLLBACK.sql` (commented template covering both IDs, `offer_price`, `tag`, `trek_pricing`, and 7-marker abort — requires explicit owner reopening confirmation)
- `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/119R_*`, `120R_*` (both now carry 7-marker abort guards), `114R_*`, `113AR_*`

### Production Package (Strictly Separate — NOT Approved Yet)
See [docs/production-execution-package/README_PRODUCTION_EXECUTION.md](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/production-execution-package/README_PRODUCTION_EXECUTION.md). **Never mix Staging and Production SQL.**

### GitHub Handover
See `GITHUB_COMMANDS.md` for exact staged copy-paste commands (**do not** run `git add .`).
