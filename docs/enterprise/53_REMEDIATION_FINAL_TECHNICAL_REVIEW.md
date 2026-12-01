# Final Technical Review: Staging Privilege Hardening Package — Anthariksha Trekkers

**Review Date:** 2026-11-27  
**Repository:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Target Staging Reference:** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`)  
**Production Reference (`Strictly Untouched`):** `nyeuhreixmpajemmhhwb`  
**Status:** **`NOT APPROVED FOR EXECUTION — SUPERSEDED BY ROUND 5 REPORT 63`** *(See [`55_ROUND4_INDEPENDENT_REVIEW.md`](./55_ROUND4_INDEPENDENT_REVIEW.md) and [`63_ROUND5_FINAL_INDEPENDENT_REVIEW.md`](./63_ROUND5_FINAL_INDEPENDENT_REVIEW.md).)*

---

## 1. Exact Changed & Created File List

1. **[NEW]** [`supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql) — Read-only Stage 1–6 inventory checking presence/absence of all **49 tables**, **17 exact function signatures**, **18 critical RLS policies**, schema `public` `nspacl`, `pg_default_acl` (`r`, `f`, `S`), and existing `pg_attribute.attacl` column ACLs.
2. **[UPDATED]** [`supabase/remediation/20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql) — Enforces strict fail-fast Stage 1–6 preconditions (zero silent skips), revokes `CREATE` on schema `public`, cleans every column's `pg_attribute.attacl` across all 49 tables prior to applying least-privilege grants, enforces `pg_default_acl` for `postgres` (and safely checks `supabase_admin`), pins `SET search_path = pg_catalog, pg_temp` on all 17 functions, and locks exact `EXECUTE` grants.
3. **[UPDATED]** [`supabase/remediation/20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql) — Missing-object-safe `LEFT JOIN` reporting (`FAIL: MISSING_*`), schema `nspacl` verification, `pg_attribute.attacl` column scan across all 49 tables, version-safe PG 17 `MAINTAIN` check, fixed per-owner/per-namespace Query 8 `PUBLIC EXECUTE` calculation (`proacl IS NULL` + owner-matched `pg_default_acl`), RLS separation from unrelated extension tables, and 23 missing-object-safe application flow assertions.
4. **[UPDATED]** [`docs/enterprise/49_STAGING_DEFAULT_PRIVILEGES_SECURITY_AUDIT.md`](./49_STAGING_DEFAULT_PRIVILEGES_SECURITY_AUDIT.md) — Updated root cause analysis, schema `CREATE` & `pg_catalog, pg_temp` rationale, Stage 1–3 vs. Stage 4–6 state clarification, full 49-table privilege matrix, and 17-function security review.
5. **[UPDATED]** [`docs/enterprise/50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md`](./50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md) — Stage 1–6 prerequisites, 6-part pre-change snapshot queries (schema, default, table, column, function ACL/config, policy), `supabase_admin` partial-protection SOP, baseline-driven rollback procedure, and clearly labeled emergency-only fallback SQL.
6. **[UPDATED]** [`docs/enterprise/51_REMEDIATION_INDEPENDENT_REVIEW_AND_CORRECTIONS.md`](./51_REMEDIATION_INDEPENDENT_REVIEW_AND_CORRECTIONS.md) — Aligned review summary referencing Report `53` and `NOT APPROVED FOR EXECUTION`.
7. **[NEW]** [`docs/enterprise/53_REMEDIATION_FINAL_TECHNICAL_REVIEW.md`](./53_REMEDIATION_FINAL_TECHNICAL_REVIEW.md) — This final technical review document.

---

## 2. Exact Migration Prerequisites (Staging `uygidabjpzbcmmgwnrku`)

1. **Staging Stage Inventory First (`52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`):**
   - Last confirmed Staging database state covers **Stage 1–3** (`SETUP_ALL.sql`, `UPGRADE_PLATFORM.sql`, `20261126_stage3_profiles_bookings_coupons.sql`).
   - [`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql) targets the complete **Stage 1–6** platform (`49` tables, `17` functions, `has_admin_role` RBAC, and Stage 6 split RLS policies) and **intentionally aborts in Section 0 with zero modifications** if Stage 4 (`20261126_stage4_privacy_consent_compliance.sql`), Stage 5 (`20261126_stage5_public_cms_architecture.sql`), or Stage 6 (`20261126_stage6_enterprise_admin_control_centre.sql`) is not yet applied on Staging.
2. **Pre-Change Snapshot Captured:** All 6 snapshot queries in [`50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md`](./50_STAGING_PRIVILEGE_REMEDIATION_PLAN.md#L33-L71) must be executed and exported before remediation so exact pre-change ACLs can be restored cleanly.
3. **Frontend Parity Confirmed:** Deployed Staging build must include `submit_booking_with_coupon` invocation (`src/lib/pricing.js:166`) rather than relying on direct `anon` `.from('bookings').insert(...)`.

---

## 3. Application Flow Verification Summary (Codebase Audit)

| Application Flow | Entry Point(s) | Required DB Mechanism | Remediation Compatibility |
|---|---|---|---|
| **Public Booking & Coupon Preview** | `src/components/BookingModal.jsx`, `src/lib/pricing.js:121,166` | `preview_booking_pricing()` & `submit_booking_with_coupon()` (`SECURITY DEFINER`, `EXECUTE` for `anon, authenticated`) | Preserved; direct `anon` `bookings` `INSERT` (`pricing.js:183` pre-Stage-3 fallback) is cleanly retired once Stage 3 exists. |
| **Coupon Management** | `src/admin/modules/BusinessFinanceView.jsx:21,62,85` | `authenticated` `SELECT`, column-scoped `INSERT`/`UPDATE` on `coupons` + `coupons_admin_*` RLS; `usage_count` locked | Preserved; direct `usage_count`/`DELETE` blocked. |
| **Customer Profile Editing** | `src/lib/customer.js:47,71,111`, `src/admin/AdminRouter.jsx:111` | `authenticated` `SELECT` + `UPDATE (full_name, phone, date_of_birth, gender)` on `profiles`; `handle_new_user()` `SECURITY DEFINER` | Preserved; `role`/`account_status`/`email` blocked at column ACL before trigger. |
| **Privacy Operations** | `src/lib/privacy.js:94..295`, `src/lib/consent.js:94` | `authenticated` `SELECT/INSERT/UPDATE` on Stage 4 privacy tables; `anon` `INSERT` on `cookie_consent_logs`; `export_my_data()` & `unsubscribe_marketing_email()` RPCs | Preserved. |
| **CMS Publishing & Theme Studio** | `src/admin/modules/EnterpriseCmsViews.jsx`, `RevisionsApprovalsView.jsx`, `ThemeStudioView.jsx` | Stage 5/6 CMS tables (`SELECT` for `anon`, CRUD for `authenticated` admins), `content_revisions` / `publish_requests` `SELECT/INSERT`, `approve_publish_request()` & `restore_content_revision()` RPCs | Preserved. |
| **Backup Manifest Insertion & Diagnostics** | `src/admin/modules/CloudAndBackupView.jsx:58,153,177` | `inspect_database_readiness()`, `backup_records` `SELECT/INSERT` (`authenticated` admins), and Edge `admin-secure-ops` (`service_role`) | Preserved (`backup_records` `INSERT` explicitly granted). |
| **Admin RBAC & Step-Up Sessions** | `src/admin/adminSessionContext.jsx:95,176`, `SecurityOperationsView.jsx` | `has_admin_role(text[])`, `open_privileged_session()`, `validate_privileged_session()`, `revoke_privileged_session()`, `admin_role_assignments` `SELECT/INSERT/UPDATE` | Preserved. |
| **Service Role & Owner Ops** | `supabase/functions/admin-secure-ops/handler.ts`, migrations/triggers | Full `ALL` privileges for `postgres` and `service_role` on all 49 tables & schemas | Preserved unchanged. |

---

## 4. Identified Remaining Risks & Limitations

1. **Staging Migration Drift Until Verified:** Because Staging was last confirmed at Stage 1–3, running `20261127_staging_least_privilege_remediation.sql` before verifying/applying Stages 4–6 will abort at Section 0 (`RAISE EXCEPTION`).
2. **Partial Future-Table Protection (`supabase_admin` Grantor):** If hosted `postgres` lacks `rolsuper` or `pg_has_role(..., 'SET')` over `supabase_admin`, `pg_default_acl` for `supabase_admin` remains unchanged. Future tables created via Dashboard Table Editor under `supabase_admin` will still receive broad ACLs unless hardened manually using the documented SOP (`Report 50 Section 3.2`).
3. **`pg_catalog, pg_temp` Future Function Discipline:** Any *newly authored* function added later with `SET search_path = pg_catalog, pg_temp` must schema-qualify all non-`pg_catalog` tables, functions, and extension operators (e.g., `public.*`, `auth.*`, `extensions.*`), or runtime name resolution will fail.
4. **Functional Issues Inside Stage 3 `submit_booking_with_coupon()` (Separate Scope):** `v_trek.is_open` and Stage 5 `publication_status` are not checked inside `submit_booking_with_coupon()` (`Stage 3:595,600`), and `v_existing.user_id IS DISTINCT FROM v_user_id` (`Stage 3:564`) treats two anonymous `NULL` callers with identical `client_request_id` as matching. Keep tracked for a dedicated Stage 7 / functional migration patch.
5. **Local Validation Does Not Prove Live DB Execution:** Exact SQL execution, Supabase role membership (`supabase_admin`), and PG version behavior on Staging remain unverified until `52` and the remediation/verification suite are reviewed and executed on `uygidabjpzbcmmgwnrku`.

---

## 5. Local Static Validation & Test Results

- **Comprehensive Local Static Validation (`node` script):** Executed after final edits — checks schema `public` `CREATE` revocation, `pg_catalog, pg_temp` across all 17 functions, explicit `pg_attribute.attacl` cleanup + zero residual `attacl` check, exact 49-table parity across `52`, Remediation, Verification Queries 2/3/4/6, and Emergency Rollback, strict `pg_default_acl` matching per function `proowner`/`pronamespace` without `'PUBLIC'` argument errors in `has_function_privilege`, PG version-safe `MAINTAIN` inspection, missing-object `FAIL: MISSING_*` coverage in Verification, zero Production/unrelated refs or secrets in SQL files, and `NOT APPROVED FOR EXECUTION` status markings.
- **`npm run test:p0`:** Executed after all file updates (`20 / 20` local P1/P2 checks passed, `0` failures, `0` skipped).
- **Confirmation:** Zero SQL was executed against any database; Production (`nyeuhreixmpajemmhhwb`) was never contacted or modified.

**FINAL STATUS:** **`NOT APPROVED FOR EXECUTION`** *(Pending independent review and Stage 1–6 Staging inventory confirmation via [`52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql). For Round-3 updates on global vs. schema default ACLs, default function `EXECUTE`, `has_schema_privilege()`, Query 8 4-case self-tests, function-body proofs, and prior exit-code resolution, see [`54_ROUND3_POSTGRESQL_DEFAULT_ACL_REVIEW.md`](./54_ROUND3_POSTGRESQL_DEFAULT_ACL_REVIEW.md).)*
