# 61 — Step 102 Preflight & Verification Guide

**Date:** 2026-12-20  
**Staging Project:** `uygidabjpzbcmmgwnrku`  
**Staging SQL Editor:** `https://supabase.com/dashboard/project/uygidabjpzbcmmgwnrku/sql/new`  
**NEVER run any of these scripts against Production (`nyeuhreixmpajemmhhwb`).**  
**Status:** `CODE CORRECTED` | `SQL PARSER VALIDATED` | `STAGING PREFLIGHT REQUIRED` | `OWNER EXECUTION REQUIRED` | `LIVE ACCESS TESTED`: **NOT TESTED**

---

## 1. Exact Owner Execution Order

1. **Run** [102P_OPS_EVIDENCE_STORAGE_PREFLIGHT.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102P_OPS_EVIDENCE_STORAGE_PREFLIGHT.sql) (read-only).
   - Confirm `01_prerequisites` = `READY`.
   - Confirm `02_migration_state` (expected `ROLLED_BACK_FAIL_CLOSED` since `102R` succeeded on Staging, or `ABSENT`/`PARTIALLY_APPLIED`).
   - Check `05_storage_policies` for any unexpected `WARN_NO_BUCKET_FILTER` policy.
   - Check `07_existing_objects` (`ALL_CONFORMING_OR_EMPTY` expected).
2. **Stop if `01_prerequisites` is `MISSING_PREREQUISITE` or unexpected wildcard storage policies exist.** Otherwise, **run** [102_OPS_EVIDENCE_STORAGE_HARDENING.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102_OPS_EVIDENCE_STORAGE_HARDENING.sql).
   - Expected result: `Success. No rows returned`.
   - If any error occurs, **stop** and save the exact error message — do not blindly retry.
3. **Run** [102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql) (read-only).
   - Save the complete result table. Confirm **all 11 rows** show `ok = true`.

---

## 2. Expected `102V` Output (`check_name | expected | actual | ok`)

| `check_name` | Expected `actual` | Expected `ok` |
| --- | --- | :---: |
| `01_fn_exists_signature` | `args=p_name text, returns=uuid` | `true` |
| `02_fn_security_attributes` | `vol=i, secdef=false, cfg=search_path=pg_catalog, pg_temp, anon=false, auth=true` | `true` |
| `03_bucket_private_5mb` | `public=false, limit=5242880, mimes=...` | `true` |
| `04_storage_policies_present` | 4 policies (`admin_delete`, `admin_update`, `auth_read`, `auth_upload`) on `authenticated` | `true` |
| `05_select_insert_plan_scoped` | `2 of 2 compliant` | `true` |
| `06_update_delete_ops_manager_only` | `2 of 2 compliant` | `true` |
| `07_no_conflicting_permissive_policies` | `NONE` | `true` |
| `08_no_anon_or_public_ops_evidence_policy` | `0` | `true` |
| `09_photos_insert_path_bound` | `COMPLIANT` | `true` |
| `10_path_parser_test_vectors` | `15/15` | `true` |
| `11_legacy_nonconforming_objects` | `nonconforming_count=0` | `true` |

---

## 3. Separate Live Multi-Account Access Test (Required After `102V` Passes)

Static policy verification does **not** prove runtime authorization alone. After `102V` returns `11/11` `ok = true`, verify with real Staging accounts (`LIVE ACCESS TESTED`: **NOT TESTED**):
1. **Lead A (assigned to Plan A):** Can upload & read `plans/<PlanA>/<ts>-test.jpg`; denied (`403`) on `plans/<PlanB>/...`, `UPDATE` (upsert), and `DELETE`.
2. **Lead B (unassigned to Plan A):** Denied (`403`) reading/uploading Plan A's object.
3. **Customer & Anonymous:** Denied (`403`/`401`) on all `ops-evidence` operations.
4. **Authorized Operations Manager / Admin:** Can read, upload, update, and delete per policy.
