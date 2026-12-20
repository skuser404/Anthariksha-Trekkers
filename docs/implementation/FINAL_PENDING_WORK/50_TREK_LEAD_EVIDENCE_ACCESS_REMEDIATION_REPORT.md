# 50 — Trek Lead Evidence Access Remediation Report (`F-SEC-04`)

**Date:** 2026-12-20  
**Repository:** `d:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `e49853bdb2850be11a838feb0159ed73c41ba1f9`)  
**Finding ID:** `F-SEC-04` (Severity: **MEDIUM**)  
**Status:** **REMEDIATED IN SQL FILES & STATIC-TESTED** — Manual execution of Step `102` + `102V` on **Staging** (`uygidabjpzbcmmgwnrku`) **PENDING OWNER ACTION**. Production untouched.

---

## 1. Original Vulnerability

In `99_TREK_LEAD_OPERATIONS_SUITE.sql` (already executed on Staging prior to this sprint):
1. Both `ops_evidence_auth_upload` (`INSERT`) and `ops_evidence_auth_read` (`SELECT`) on `storage.objects` allowed **any active Trek Lead** (`exists (select 1 from public.trek_lead_profiles lp where lp.user_id = auth.uid() and lp.is_active = true)`) to read or upload objects anywhere inside the private `ops-evidence` bucket, without checking plan assignment (`fn_lead_can_access_plan`) or `access_expires_at`.
2. There were no explicit `UPDATE` or `DELETE` policies separating admin/operations-manager privileges from Trek Leads.
3. `trek_lead_photos_insert` on `public.trek_lead_evidence_photos` checked `fn_lead_can_access_plan(plan_id)` but did not bind `storage_bucket` and `storage_path` to that same `plan_id` (allowing cross-plan metadata pointer insertion).

Note: The `ops-evidence` bucket itself was already private (`public = false`, `5242880` byte limit, image/PDF MIME allowlist), isolating it from anonymous users and customers.

## 2. Root Cause

The initial Step `99` storage policies checked only active Trek Lead membership rather than parsing the `<plan_uuid>` segment from `plans/<plan_uuid>/<timestamp>-<safeName>` (the path produced by `src/trekLead/TrekLeadPortal.jsx:534`).

## 3. Exact Files & Database Policies Changed

**Updated:**
- [99_TREK_LEAD_OPERATIONS_SUITE.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/99_TREK_LEAD_OPERATIONS_SUITE.sql) (so fresh installs are hardened from day one)

**Created (for additive Staging remediation since Step `99` was already executed):**
- [102_OPS_EVIDENCE_STORAGE_HARDENING.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102_OPS_EVIDENCE_STORAGE_HARDENING.sql)
- [102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/102V_OPS_EVIDENCE_STORAGE_HARDENING_VERIFICATION.sql)
- [102R_OPS_EVIDENCE_STORAGE_HARDENING_ROLLBACK.sql](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/102R_OPS_EVIDENCE_STORAGE_HARDENING_ROLLBACK.sql)

**Permanent Tests:**
- [test_security_remediation_sprint.mjs](file:///d:/AT/Anthariksha-Trekkers/Anthariksha-Trekkers/scripts/test_security_remediation_sprint.mjs)

**Target Database Policies (`storage.objects` & `public.trek_lead_evidence_photos`):**
- New helper: `public.fn_ops_evidence_plan_id(p_name text) returns uuid` (`immutable`, `set search_path = pg_catalog, pg_temp`, revoked from `public`, granted to `authenticated`)
- Replaced `ops_evidence_auth_upload` (`INSERT` on `storage.objects`)
- Replaced `ops_evidence_auth_read` (`SELECT` on `storage.objects`)
- Added `ops_evidence_admin_update` (`UPDATE` on `storage.objects`)
- Added `ops_evidence_admin_delete` (`DELETE` on `storage.objects`)
- Replaced `trek_lead_photos_insert` (`INSERT` on `public.trek_lead_evidence_photos`)
- Added `trek_lead_photos_admin_delete` (`DELETE` on `public.trek_lead_evidence_photos`)

## 4. Remediation Implemented

1. **Fail-closed preflight (`102`):** Aborts with zero changes if Step `99` tables/functions (`trek_lead_plans`, `trek_lead_profiles`, `trek_lead_evidence_photos`, `fn_can_manage_trek_operations()`, `fn_lead_can_access_plan(uuid)`) or `storage` schema objects are missing.
2. **Safe path parser (`fn_ops_evidence_plan_id`):**
   - Rejects `NULL`/blank paths, leading `/`, `\`, `//`, null bytes (`chr(0)`), non-3-segment paths, prefixes other than `'plans'`, and `.` / `..` filename segments.
   - Validates UUID format procedurally inside PL/pgSQL `IF` before casting `::uuid` (prevents Postgres optimizer reordering from throwing cast exceptions on malformed paths).
3. **Bucket privacy preserved:** Enforces `public = false`, `file_size_limit = 5242880`, and `allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']`.
4. **Least-privilege permission matrix (`to authenticated`; `anon`/customers default-denied):**
   - **`SELECT` & `INSERT`:** Allowed only for `fn_can_manage_trek_operations()` OR when `CASE WHEN fn_ops_evidence_plan_id(name) IS NOT NULL THEN fn_lead_can_access_plan(fn_ops_evidence_plan_id(name)) ELSE false END`. `fn_lead_can_access_plan` verifies active assignment **and** `access_expires_at > now()`.
   - **`UPDATE`:** Restricted strictly to `fn_can_manage_trek_operations()` in both `USING` and `WITH CHECK` (prevents Trek Lead overwrites/`upsert` tampering or cross-plan moves).
   - **`DELETE`:** Restricted strictly to `fn_can_manage_trek_operations()` (preserves tamper-evident field evidence).
5. **Metadata pointer integrity:** `trek_lead_photos_insert` binds `storage_bucket = 'ops-evidence'` and `fn_ops_evidence_plan_id(storage_path) = plan_id` for non-admin inserts.
6. **Fail-closed rollback (`102R`):** Keeps `ops-evidence` strictly admin/ops-manager only rather than re-opening the un-scoped Step `99` Trek Lead policy. Deletes zero objects or rows.

## 5. Test Evidence

- `node scripts/test_security_remediation_sprint.mjs` (`PASS`):
  - Verified Step `99`, `102`, `102V`, and `102R` policy definitions, `public = false`, `5242880` limit, `immutable` + `search_path = pg_catalog, pg_temp`, `CASE`-guarded `fn_ops_evidence_plan_id` checks on `SELECT`/`INSERT`, admin-only `UPDATE`/`DELETE`, removal of unscoped `trek_lead_profiles` policy, metadata path binding, fail-closed preflight, zero production project refs in `102`, and fail-closed `102R`.
  - Verified `fn_ops_evidence_plan_id` path rules match `TrekLeadPortal.jsx:534` (`plans/${activePlan.id}/${Date.now()}-${safeName}`, `upsert: false`) and reject 12 malformed/traversal inputs while allowing legitimate double-dot filenames (e.g., `photo..v2.png`).
- `node scripts/test_phase5_trek_lead_suite.mjs`: **9 passed, 0 failed**.
- `node scripts/test_e2e_platform.mjs`: **7 passed, 0 failed**.
- `npm.cmd run validate:sql`: **SKIPPED** (`@libpg-query/parser` not installed locally).

## 6. Remaining Limitations

- **Live PostgreSQL Execution Pending:** Step `102` and read-only verification `102V` have **not** been executed against Staging (`uygidabjpzbcmmgwnrku`) yet — owner must run them manually in Staging SQL Editor and confirm all 7 checks in `102V` return `ok = true` (including `legacy_nonconforming_objects` = `0`).
- **Live Multi-Account Storage Probe Pending:** Once Step `102` is executed, verify interactively with two Trek Lead accounts (Lead A assigned to Plan A, Lead B assigned to Plan B), a Customer account, and an Admin account that Lead A receives HTTP `403` when signing/reading/uploading/updating/deleting Plan B paths.
- **No PGlite/Live Postgres Simulation Locally:** Local environment lacks PGlite and `@libpg-query/parser`.
