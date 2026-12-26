# Production Execution Package — NOT APPROVED YET

> **CRITICAL WARNING — READ BEFORE OPENING ANY FILE IN THIS FOLDER**
> - **TARGET PROJECT (FUTURE ONLY):** `nyeuhreixmpajemmhhwb` (**Anthariksha Trekkers PRODUCTION**, `ap-southeast-2`, Postgres `17.11.0.003` — **SHARED database with another application!**)
> - **STATUS:** **`NOT APPROVED FOR EXECUTION`** — DO NOT execute any SQL in this folder until:
>   1. Live Staging (`uygidabjpzbcmmgwnrku`) SQL + Preview deploy + Report 258 QA pass completely.
>   2. The `react-router-dom@7.18.8` + `vite@6.4.6` security upgrade is verified on Staging (`72/72` + `0` advisories).
>   3. Management confirms Supabase automated backup/PITR status AND takes a separate verified logical backup of Anthariksha-owned tables **before** any Production write.
>   4. Explicit written owner sign-off authorizes each numbered script individually.
> - **Staging SQL is strictly separate:** see [docs/owner-execution-package/](file:///D:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/docs/owner-execution-package/README_OWNER_EXECUTION.md). **Never mix Staging and Production SQL.**

## Contents & Intended Future Execution Order

| Order | File | Purpose | Mode | Rollback |
| :---: | --- | --- | :---: | --- |
| 1 | `01_PROD_READ_ONLY_PRECHECK.sql` | Verify Production identity (`prod_marker_tables_found > 0`), inspect current business contact values, Skandagiri state, & count any `2027-01-01` Skandagiri/Kaiwara rows (**SAVE EVERY RESULT GRID as rollback baseline!**) | **READ-ONLY** | N/A |
| 2 | `02_PROD_CONTACT_NUMBER_UPDATE.sql` | Update outdated `9902704361` business contact rows ONLY → `+91 91878 76375` (never touches customer rows or the shared other application's tables!) | **MUTATES DATA** | `05_PROD_ROLLBACK_TEMPLATE.sql` |
| 3 | `03_PROD_SKANDAGIRI_LOCK.sql` | Lock `skandagiri` / `skandagiri-trek-bangalore` in `public.treks` & `public.trek_pricing` to `coming_soon`, `is_open=false`, `bookable=false`, `price=null`, `offer_price=null` | **MUTATES DATA** | `05_PROD_ROLLBACK_TEMPLATE.sql` |
| 4 | `04_PROD_POST_CHECK.sql` | Verify Production contact consistency & Skandagiri lockdown (`ok = true` on every row) | **READ-ONLY** | N/A |
| — | `05_PROD_ROLLBACK_TEMPLATE.sql` | Commented exact-snapshot rollback template (uncomment ONLY with values from saved `01` output) | **TEMPLATE** | N/A |
