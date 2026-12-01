# Independent Review & Corrections Report: Staging Database Least-Privilege Remediation

**Review Date:** 2026-11-27  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Target Staging Reference:** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`)  
**Production Reference (`Strictly Untouched`):** `nyeuhreixmpajemmhhwb`  
**Status:** **`NOT APPROVED FOR EXECUTION`** (Superseded by [`53_REMEDIATION_FINAL_TECHNICAL_REVIEW.md`](./53_REMEDIATION_FINAL_TECHNICAL_REVIEW.md) and Round-3 [`54_ROUND3_POSTGRESQL_DEFAULT_ACL_REVIEW.md`](./54_ROUND3_POSTGRESQL_DEFAULT_ACL_REVIEW.md)).

---

## 1. Round-1 Issues Found & Initial Corrections

1. Invalid `has_function_privilege('PUBLIC', ...)` replaced with `aclexplode(proacl)` + `proacl IS NULL` inspection.
2. Missing PostgreSQL 17 `MAINTAIN` privilege added safely across `server_version_num >= 170000` and `aclexplode(c.relacl)`.
3. `supabase_admin` `pg_default_acl` check changed from error-catching `EXCEPTION` to upfront `rolsuper` / `pg_has_role(..., 'SET')` check + formal `WARNING` when left unchanged.
4. Added missing `INSERT` privilege on `public.backup_records` for `authenticated` admins (`CloudAndBackupView.jsx:153`).
5. Extended explicit function `EXECUTE` verification across all 17 functions and isolated non-cataloged extension tables in RLS Query 6.

---

## 2. Round-2 Additional Corrections Applied (Superseded in Report `53`)

Following strict independent review against Staging's confirmed Stage 1–3 state:
1. Added [`supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql) and converted remediation Section 0 to strict **fail-fast Stage 1–6 preconditions** across all 49 tables, 17 functions, and critical RLS policies (zero silent skips).
2. Added explicit **`pg_attribute.attacl` column-level revocation** across all non-dropped columns of all 49 tables + residual `attacl` assertion before applying least-privilege grants.
3. Hardened schema `public` (`REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated`) and updated all 17 function `search_path` targets from `public` (no `pg_temp` in source migrations) to **`pg_catalog, pg_temp`** (verified all 17 function bodies are 100% schema-qualified).
4. Fixed Verification Query 8 to resolve **`PUBLIC EXECUTE` strictly per each function's own `proowner` + `pronamespace` + `proacl IS NULL`** (never another owner's default ACL).
5. Converted Verification Queries 2, 3, 4, 6, 8, and 9 to report explicit **`FAIL: MISSING_*`** rows for any absent table or function.
6. Replaced blanket rollback claims with a **baseline-snapshot-driven rollback design**, downgrading the blanket grant script strictly to **`EMERGENCY-ONLY FALLBACK`** and adding an explicit **`supabase_admin` Dashboard SOP**.

Full details, local validation output, and remaining risks are documented in [`docs/enterprise/53_REMEDIATION_FINAL_TECHNICAL_REVIEW.md`](./53_REMEDIATION_FINAL_TECHNICAL_REVIEW.md).
