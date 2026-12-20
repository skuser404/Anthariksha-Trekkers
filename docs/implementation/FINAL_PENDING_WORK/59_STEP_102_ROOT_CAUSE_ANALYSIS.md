# 59 — Step 102 Root Cause Analysis

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `e49853bdb2850be11a838feb0159ed73c41ba1f9`)  
**Target Environment:** Staging ONLY (`uygidabjpzbcmmgwnrku`) — Production (`nyeuhreixmpajemmhhwb`) untouched.  
**Status:** `ROOT CAUSE IDENTIFIED` | `CODE CORRECTED` | `SQL PARSER VALIDATED` | `STAGING PREFLIGHT REQUIRED` | `OWNER EXECUTION REQUIRED`

---

## 1. Exact Failure Evidence

1. **`102_OPS_EVIDENCE_STORAGE_HARDENING.sql`:**
   ```text
   ERROR: 42601: syntax error at or near "p_name"
   LINE 53:
   if p_name like '/%' or p_name like '%\%' or p_name like '%//%' or pg_catalog.position(pg_catalog.chr(0) in p_name) > 0 then
   ```
2. **`102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql`:**
   ```text
   ERROR: 42883: function public.fn_ops_evidence_plan_id(text) does not exist
   LINE 87:
   and public.fn_ops_evidence_plan_id(name) is null;
   ```
3. **`102R_OPS_EVIDENCE_STORAGE_HARDENING_ROLLBACK.sql`:**
   ```text
   Success. No rows returned.
   ```

---

## 2. Primary Root Cause — `ERROR 42601: syntax error at or near "p_name"`

In PostgreSQL's SQL grammar (`gram.y`), `POSITION(substring IN string)` is a **special SQL-standard keyword-argument expression** (`func_expr_common_subexpr`), **NOT** a regular schema-qualifiable function call.

When line 53 wrote:
```sql
pg_catalog.position(pg_catalog.chr(0) in p_name) > 0
```
PostgreSQL parsed `pg_catalog.position(...)` as a normal function application, which forbids the `IN` keyword before `p_name` — throwing `ERROR: 42601: syntax error at or near "p_name"`.

### Why Earlier Automated Checks Missed It
- `parseSync` (outer DDL parser) treats the `AS $$ ... $$` body of `CREATE FUNCTION` as an opaque string literal. Only `parsePlPgSQLSync` (or live PostgreSQL execution) parses PL/pgSQL statements inside the function body.
- `@libpg-query/parser` was not installed in the repository (`validate:sql` printed `SKIPPED`).
- Running the official `@libpg-query/parser@17.8.0` (`parsePlPgSQLSync`) in an isolated scratch directory **reproduced the exact error verbatim** on both `102_OPS_EVIDENCE_STORAGE_HARDENING.sql` and `99_TREK_LEAD_OPERATIONS_SUITE.sql`:
  ```text
  FN_FAIL 102_OPS_EVIDENCE_STORAGE_HARDENING.sql:36 plpgsql public.fn_ops_evidence_plan_id: syntax error at or near "p_name"
  FN_FAIL 99_TREK_LEAD_OPERATIONS_SUITE.sql:302 plpgsql public.fn_ops_evidence_plan_id: syntax error at or near "p_name"
  ```

---

## 3. Secondary Defects Uncovered During Investigation

| # | Location | Defect | Impact | Status |
| --- | --- | --- | --- | --- |
| **D2** | `102` & `99` (`fn_ops_evidence_plan_id`) | `p_name like '%\%'` | In PostgreSQL, `\` is the default `LIKE` escape character even when `standard_conforming_strings = on`. Therefore `'%\%'` matches a string ending in a literal `%`, **NOT** a backslash! | `CODE CORRECTED` (`pg_catalog.strpos(p_name, pg_catalog.chr(92)) > 0`) |
| **D3** | `102` & `99` | `revoke all ... from public;` omitted `anon` | Under Supabase default privileges, `anon` could retain `EXECUTE` on a `public` function unless explicitly revoked. | `CODE CORRECTED` (`revoke all ... from public, anon`) |
| **D4** | `102V` | Direct call to `public.fn_ops_evidence_plan_id(name)` + `from pg_proc` queries returned 0 rows on missing objects | Failed with `ERROR 42883` when `102` had aborted; omitted rows instead of reporting `ok = false`; lacked conflicting permissive-policy detection and path test vectors. | `CODE CORRECTED` |
| **D5** | `102R` | Missing `do $$` preflight check | Could throw a late mid-transaction error if required Step `99` objects were absent. | `CODE CORRECTED` |
| **D6** | `99` (`fn_ops_evidence_plan_id`) | Contained identical `pg_catalog.position(... in ...)` and `like '%\%'` bugs introduced when Step `99` was synced with Step `102` | Fresh installs of Step `99` would have failed identically. | `CODE CORRECTED` |

---

## 4. Why `102V` Failed

Step `102` ran inside an atomic `BEGIN; ... COMMIT;` block. When `CREATE OR REPLACE FUNCTION public.fn_ops_evidence_plan_id(text)` failed with `ERROR 42601`, PostgreSQL rolled back the entire transaction — so `public.fn_ops_evidence_plan_id(text)` was never created. Running `102V` afterward referenced that nonexistent function on line 87 (`and public.fn_ops_evidence_plan_id(name) is null`), causing `ERROR: 42883: function public.fn_ops_evidence_plan_id(text) does not exist`.

---

## 5. Whether `102R` Changed Database Objects

**Yes — `102R` was NOT a no-op.** Although it deleted zero files and zero rows, dropped no shared helper functions (`fn_can_manage_trek_operations`, `fn_lead_can_access_plan`), and its `drop function if exists public.fn_ops_evidence_plan_id(text)` was a no-op, executing `102R` committed the following **5 policy changes** on Staging:
1. Replaced `ops_evidence_auth_upload` (`INSERT` on `storage.objects`) → `fn_can_manage_trek_operations()` **only**.
2. Replaced `ops_evidence_auth_read` (`SELECT` on `storage.objects`) → `fn_can_manage_trek_operations()` **only**.
3. Created `ops_evidence_admin_update` (`UPDATE` on `storage.objects`) → `fn_can_manage_trek_operations()` **only**.
4. Created `ops_evidence_admin_delete` (`DELETE` on `storage.objects`) → `fn_can_manage_trek_operations()` **only**.
5. Replaced `trek_lead_photos_insert` (`INSERT` on `public.trek_lead_evidence_photos`) → `fn_can_manage_trek_operations()` **only**.

**Current Staging Posture:** Fail-closed (stricter than Step `99` — un-scoped Trek Lead access is blocked, and non-admin Trek Leads temporarily cannot upload/read `ops-evidence` photos until repaired `102` is executed). Run read-only `102P` to confirm directly against Staging catalogs.

---

## 6. Related Migrations Audit (`96`–`101`) & Upload Implementation

- Audited `96`–`101` for `pg_catalog.position(`, `like '%\%'`, and `storage.objects` policies: **0 other occurrences** of either syntax/escape defect found.
- Verified actual upload implementation in [TrekLeadPortal.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/trekLead/TrekLeadPortal.jsx#L44-L45) and [TrekLeadPortal.jsx](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/src/trekLead/TrekLeadPortal.jsx#L533-L538):
  - `EVIDENCE_MIME_OK = new Set(['image/jpeg', 'image/png', 'image/webp'])` (bucket also permits `application/pdf` for ops receipts).
  - `MAX_EVIDENCE_BYTES = 5 * 1024 * 1024` (`5242880` bytes).
  - Path format: `` `plans/${activePlan.id}/${Date.now()}-${safeName}` `` with `upsert: false`.
- Existing owner decisions remain intact (Google integration step-up MFA required; IAM generic `admin` **Option B** — DB-only, excluded from `VALID_ADMIN_ROLE_KEYS`).
