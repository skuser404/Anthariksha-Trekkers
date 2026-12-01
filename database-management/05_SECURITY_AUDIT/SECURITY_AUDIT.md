# Security Audit — Anthariksha Trekkers Staging (`uygidabjpzbcmmgwnrku`)

**Audit Date:** 2026-11-27  
**Pre-Remediation Verification Script:** [`sql/08_STAGING_SECURITY_AUDIT.sql`](./sql/08_STAGING_SECURITY_AUDIT.sql) (`READ ONLY`)  
**Remediation Script (Requires Approval After Stage 1–6):** [`supabase/remediation/20261127_staging_least_privilege_remediation.sql`](../supabase/remediation/20261127_staging_least_privilege_remediation.sql) (`REMEDIATION`)  
**Post-Remediation Verification:** [`sql/10_FINAL_STAGING_ACCEPTANCE_TEST.sql`](./sql/10_FINAL_STAGING_ACCEPTANCE_TEST.sql) & [`supabase/remediation/20261127_staging_privilege_verification.sql`](../supabase/remediation/20261127_staging_privilege_verification.sql)

---

## 1. Confirmed Pre-Remediation Security Findings (Staging Baseline)

| Finding | Risk Level | Current Known State on Staging | Planned Remediation (`09`) |
|---|---|---|---|
| **Excessive Table Grants (`arwdDxtm`)** | **HIGH** | All 21 tables (and any new tables in Stages 4–6) grant `SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, MAINTAIN` to `anon` & `authenticated` via `pg_default_acl` | Revoke all `attacl` & `relacl` from `PUBLIC, anon, authenticated` across all 49 tables; apply exact per-table & per-column least-privilege grants |
| **Permissive Sequence ACL (`audit_log_id_seq`)** | **MEDIUM** | `raw_relacl = {postgres=rwU, anon=rwU, authenticated=rwU, ...}` (`anon` holds `USAGE` + `UPDATE`) | Revoke all from `PUBLIC, anon, authenticated`; grant `USAGE` only to `authenticated` (`postgres` & `service_role` keep `ALL`) |
| **Legacy `bookings_anon_insert` Policy** | **MEDIUM** | `WITH CHECK (true)` allows direct table `INSERT` on `bookings` alongside Stage 3 RPC | Dropped cleanly in Remediation `09`; booking intake uses `submit_booking_with_coupon()` RPC |
| **Broad Lead Intake `INSERT` (`planning_requests`, `contact_messages`)** | **LOW** | Table-wide `anon` `INSERT` lets anonymous callers supply `id`, `status`, `created_at` | Scoped cleanly in Remediation `09` to user form columns only (excluding `id, status, created_at`) |
| **`pg_default_acl` (`r`, `f`, `S`) & Global Function `PUBLIC=X`** | **HIGH** | Future `postgres` objects in `public` grant `arwdDxtm`/`X`/`rwU` to `anon` & `authenticated` | Harden `postgres` global (`0`) + schema `public` (`r, f, S`); document `supabase_admin` SOP (`postgres` lacks `SET` on `supabase_admin`) |
| **Function `search_path = public` & `PUBLIC=X`** | **HIGH** | Stage 1–6 functions pin `search_path = public` (allowing `pg_temp` resolution) and trigger/internal helpers keep `PUBLIC=X` or `anon=X` | Pin `search_path = pg_catalog, pg_temp` on all 17 functions (bodies verified 100% schema-qualified); revoke `PUBLIC, anon, authenticated` on 5 internal/trigger functions and lock exact RPC ACLs |

---

## 2. Fail-Closed Guarantees Inside Remediation Script

- **Section 0 Preflight:** Aborts with `RAISE EXCEPTION` (zero changes) if any of the 49 tables or 17 `to_regprocedure` signatures is missing, if any unexpected non-extension function/sequence exists, if Stage 3/6 body discriminators fail, if any table lacks RLS/policies (**RLS-before-write**), if legacy Stage 1–5 broad `*_admin_*` policies remain, or if `current_user` lacks `SET`/superuser authority over any existing ACL grantor (**preventing silent no-op `REVOKE` warnings**).
- **Section 6 Postconditions:** Asserts all schema, table, column, sequence, function, RLS, legacy-policy-absence, and `postgres` `pg_default_acl` invariants inside `BEGIN; ... COMMIT;`, rolling back atomically on any mismatch.
