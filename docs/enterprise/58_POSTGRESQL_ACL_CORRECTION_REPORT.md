# Round 5 Report: PostgreSQL 17 ACL & Default Privilege Corrections (`B2`, `B3`, `M2`, `L2`)

**Document ID:** `58_POSTGRESQL_ACL_CORRECTION_REPORT.md`  
**Date:** 2026-11-27  
**Target Environment (Staging Only):** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`, PostgreSQL 17.12)  
**Production Environment (`Strictly Untouched`):** `nyeuhreixmpajemmhhwb`  
**Status:** **`ROUND 5 CORRECTED — DECISION B (PACKAGE READY FOR READ-ONLY STAGING VERIFICATION)`**

---

## 1. Executive Summary

Round 4 independent audit ([`55_ROUND4_INDEPENDENT_REVIEW.md`](./55_ROUND4_INDEPENDENT_REVIEW.md)) identified two PostgreSQL catalog semantics blockers (**B2**, **B3**), one extension-impact warning (**M2**), and documentation inconsistencies (**L2**) in the Round 3 package. All four items have been corrected in SQL, documented with explicit operational SOPs, and verified with both deterministic PostgreSQL 17 simulation tests and automated negative defect injection (`scripts/validate_round5_remediation.mjs`).

---

## 2. Blocker `B2`: Non-Retroactive `pg_default_acl` vs. Existing Functions (`proacl IS NULL`)

### 2.1 Defect Identified in Round 3
In [`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql), Query 8 attempted to compute `public_exec_effective` for existing functions whose `p.proacl IS NULL` by querying `pg_default_acl`. That violated PostgreSQL ACL evaluation rules:
- **`pg_default_acl` governs ONLY future object creation** (`CREATE TABLE`, `CREATE FUNCTION`, `CREATE SEQUENCE`).
- An **existing** function in `pg_proc` with `p.proacl IS NULL` ALWAYS evaluates using PostgreSQL's built-in type default `acldefault('f', p.proowner)`, which grants **`EXECUTE` to `PUBLIC`** (`=X/owner`), **even if `ALTER DEFAULT PRIVILEGES ... REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC` was executed later**.

### 2.2 Round 5 Correction Implemented
- **Query 8 (Existing Functions):** Now branches strictly on `p.proacl`:
  - `p.proacl IS NULL` → `public_exec_effective = true` and `acl_source = 'SYSTEM_DEFAULT_NULL_PROACL (PUBLIC=X built-in; pg_default_acl does NOT govern existing objects)'`, failing with `'FAIL: PUBLIC_EXECUTE_ENABLED'`.
  - `p.proacl IS NOT NULL` → inspects `aclexplode(p.proacl)` exclusively (`acl_source = 'EXPLICIT_PROACL'`), checks `owner_exec` (`has_function_privilege(owner_role, oid, 'EXECUTE')`), checks consistency (`public_exec_effective AND NOT anon_exec` → `'FAIL: ACL_CONSISTENCY_ERROR'`), verifies `search_path=pg_catalog, pg_temp`, checks Stage 3/6 body discriminators (`admin_role_assignments`, `auth_provider`), and computes `md5(p.prosrc)`.
- **Query 8B (Future-Object Unit Tests Only):** Explicitly scoped and relabeled to `pg_default_acl ONLY` (`expected_future_public_exec`), validating all **6** test vectors of global (`defaclnamespace = 0`) + schema `public` additive merging (fixing the Round 3 comment typo `"ALL 5"` → `"ALL 6"`, **L2**).
- **Query 8C:** Reports any unexpected non-extension functions in schema `public` (`pg_depend.deptype <> 'e'`).

---

## 3. Blocker `B3`: Global `pg_default_acl` Filter (`defaclnamespace = 0`, NEVER `NULL`)

### 3.1 Defect Identified in Round 3
[`50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md`](./50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md) Section 2 Snapshot B used:
```sql
where d.defaclnamespace = 'public'::regnamespace or d.defaclnamespace is null
```
In PostgreSQL `pg_default_acl`, global default ACLs (created without `IN SCHEMA`) store **`defaclnamespace = 0` (`OID 0`)**, NEVER SQL `NULL`. Therefore, pre-change snapshots using `IS NULL` silently omitted global default ACLs (`defaclnamespace = 0`), breaking exact rollback fidelity.

### 3.2 Round 5 Correction Implemented
- **Plan `50` §2 Snapshot B** corrected to `where d.defaclnamespace = 'public'::regnamespace or d.defaclnamespace = 0`, expanded across `defaclobjtype IN ('r', 'f', 'S', 'T')` with exploded `grantor`/`grantee` ACL entries, aligned with [`55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql`](../../supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql) (`A1`).
- Added single machine-readable JSON snapshot export (`pre_change_baseline_json`) and SQL restore-generator (`restore_sql_statement`) in Plan `50` §2.2–2.3 and [`62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md`](./62_ROUND5_ROLLBACK_AND_RECOVERY_PLAN.md).

---

## 4. Finding `M2`: Global `postgres` Function Default Side Effects Beyond `public`

- [`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql) Section 4B runs `alter default privileges for role postgres revoke execute on functions from public, anon, authenticated;` without `IN SCHEMA`.
- That affects **any future function created by `postgres` in any schema**, including future extensions (e.g., planned PostGIS) installed as `postgres`.
- **Remediation SOP Added (`50_..._PLAN.md` §3.2):** Inspect extension owners via `55` Query `A9`, and after any extension install or upgrade as `postgres`, inspect extension functions (`pg_depend.deptype = 'e'`) and grant `EXECUTE` selectively only to API roles that genuinely need them, then verify on Staging.

---

## 5. Finding `L2`: Documentation Accuracy Fixes

- Corrected [`51_REMEDIATION_INDEPENDENT_REVIEW_AND_CORRECTIONS.md`](./51_REMEDIATION_INDEPENDENT_REVIEW_AND_CORRECTIONS.md) line 26: source migrations used `search_path = public` (not `public, pg_temp`), hardened to `pg_catalog, pg_temp`.
- Corrected Query 8B header in [`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql) (`6 vectors` / `ALL 6 test assertions`, matching actual test count).
- Added explicit SQL Editor single-query execution warning (**M3**) in `52`, Verification SQL, and Plan `50`.
