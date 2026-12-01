# Round 5 Design: Grantor-Aware Remediation & Fail-Closed Assertions (`B4`, `M4`)

**Document ID:** `59_GRANTOR_AWARE_REMEDIATION_DESIGN.md`  
**Date:** 2026-11-27  
**Target Environment (Staging Only):** `uygidabjpzbcmmgwnrku`  
**Production Environment (`Strictly Untouched`):** `nyeuhreixmpajemmhhwb`  

---

## 1. PostgreSQL Grantor-Sensitive `REVOKE` Risk (`B4`)

In PostgreSQL, `REVOKE ... FROM role` only removes privileges originally granted by `current_user` or roles for which `current_user` holds superuser or **`SET`** authority (`pg_has_role(current_user, grantor, 'SET')`).
- If an existing privilege item (`nspacl`, `relacl`, `attacl`, or `proacl`) was granted by `supabase_admin` (for example on a Dashboard-created object) and remediation connects as non-superuser `postgres` lacking `SET` on `supabase_admin`:
  - `REVOKE ALL ON TABLE ...` emits only a silent `WARNING: no privileges could be revoked for ...`, exits `0`, and **leaves the privilege active**!
- Relying on `REVOKE` exit status without inspecting grantors upfront and verifying effective privileges before `COMMIT` created an unacceptable silent partial-remediation risk (**B4**).

---

## 2. Fail-Fast Preflight + Grantor Preflight (`Section 0` of Remediation SQL)

[`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql) executes strict `DO $$ ... END $$;` checks inside `BEGIN; ...` **before** altering any privilege:
1. **Stage 1–6 Completeness (`0.1`–`0.2`):** Aborts immediately if any of the **49 tables** or **17 function signatures** is absent.
2. **Unexpected Non-Extension Functions & Sequences (`0.3`, `0.5`):** Excludes extension objects (`pg_depend.deptype = 'e'`) and aborts if any uncataloged `public` function or non-`audit_log_id_seq` sequence exists.
3. **Stage 3/6 Body Discriminators (`0.4`):** Confirms `is_admin()` and `has_admin_role(text[])` reference `admin_role_assignments`, and `handle_new_user()` references `auth_provider`.
4. **RLS-Before-Write & Legacy Policy Absence (`0.6`–`0.8`):** Verifies `relrowsecurity = true` and `policy_count > 0` across all 49 tables, verifies all 19 core Stage 3/6 policies exist, and aborts if any of the 31 Stage 6-replaced legacy `*_admin_all` / `*_admin_write` policies remain (`bookings_anon_insert` is explicitly dropped in Section 2B and verified absent in Section 6).
5. **Grantor Authority Preflight (`0.9`):** Iterates every existing ACL item granting privileges to `PUBLIC` (`grantee = 0`), `anon`, or `authenticated` across:
   - Schema `public` (`nspacl` `CREATE`),
   - All 49 target tables (`relacl`),
   - All non-dropped columns on those 49 tables (`attacl`),
   - Sequence `public.audit_log_id_seq` (`relacl`),
   - All 17 target functions (`proacl`),
   and aborts via `RAISE EXCEPTION` if non-superuser `current_user` lacks `pg_has_role(current_user, grantor, 'SET')`.

---

## 3. Fail-Closed Pre-Commit Postcondition Assertions (`Section 6`)

Before `COMMIT;`, Section 6 verifies the **resulting** catalog and privilege state directly inside the open transaction (rolling back atomically on any mismatch):
1. **Schema `public` (`6.1`):** `anon` & `authenticated` retain `USAGE` and have `CREATE = false`; `PUBLIC` has no `CREATE` in `nspacl`.
2. **49 Tables Zero Dangerous/PUBLIC ACLs (`6.2`):** Zero `grantee = 0` (`PUBLIC`) ACLs; zero `TRUNCATE`, `REFERENCES`, `TRIGGER`, or `MAINTAIN` (PG 17) ACLs for `PUBLIC`/`anon`/`authenticated`.
3. **Core 4 & Column-Scoped Tables (`6.3`–`6.4`):**
   - `bookings_anon_insert` confirmed absent.
   - `anon` has zero table/column access to `profiles`, `bookings`, `coupons`, `coupon_redemptions`.
   - `authenticated` cannot `UPDATE` `profiles.role`, `profiles.account_status`, `bookings.final_amount_paise`, `bookings.user_id`, or `INSERT`/`UPDATE` `coupons.usage_count` (and cannot `INSERT`/`DELETE` `profiles`/`bookings`, nor `DELETE` `coupons`, nor mutate `coupon_redemptions`).
   - `planning_requests` & `contact_messages` allow `anon` `INSERT` only on safe user fields (verified `status` = `false` and `SELECT`/`UPDATE`/`DELETE` = `false`).
   - Unexpected `pg_attribute.attacl` entries outside the explicit column allowlist trigger rollback.
4. **Sequence `public.audit_log_id_seq` (`6.5`):** Zero `PUBLIC`/`anon` privileges; `authenticated` holds `USAGE` only (`SELECT = false`, `UPDATE = false`).
5. **All 17 Functions (`6.6`):** Zero `proacl IS NULL`, exact `proconfig = {'search_path=pg_catalog, pg_temp'}`, zero `PUBLIC` `EXECUTE`, and exact per-role `EXECUTE` checks across all 12 RPCs and 5 internal/trigger functions.
6. **`postgres` `pg_default_acl` (`6.7`):** Confirms global function default (`defaclnamespace = 0`, `defaclobjtype = 'f'`) exists without `PUBLIC`/`anon`/`authenticated`, and schema `public` defaults (`r`, `f`, `S`) retain zero `PUBLIC`/`anon`/`authenticated` entries.

---

## 4. `supabase_admin` Boundary (`M4`)

Section 4D checks `rolsuper` / `pg_has_role(current_user, 'supabase_admin', 'SET')` before altering `supabase_admin` `pg_default_acl` (`r`, `f`, `S`). On hosted Postgres sessions lacking `SET` on `supabase_admin`, it does NOT swallow errors silently — it leaves `supabase_admin` defaults untouched and emits an explicit `PARTIAL FUTURE-OBJECT PROTECTION ONLY` warning directing operators to run [`50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md`](./50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md) §3.3 SOP after any Dashboard object creation. Actual table ownership (`owner_role`) on Staging must first be confirmed from `52` Inventory 2 and `55` A2/A3/A7.
