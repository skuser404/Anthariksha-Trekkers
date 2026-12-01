# Anthariksha Trekkers — Complete Staging Database Completion Package

**Target Environment:** `Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`)  
**Production Environment (`Strictly Prohibited`):** `nyeuhreixmpajemmhhwb`  
**Execution Model:** **Operator-Controlled Manual SQL Editor Execution** (Step-by-Step)

> [!IMPORTANT]
> Every database mutation or read-only live verification in this workflow is executed **manually by the project owner** inside the **Supabase Dashboard SQL Editor** for project **`uygidabjpzbcmmgwnrku`**. Never run any script in this folder against Production (`nyeuhreixmpajemmhhwb`).

---

## SQL Package Index (`anthariksha-staging-completion/sql/`)

| Script | Classification | Purpose |
|---|---|---|
| [`00_STAGING_BASELINE_READ_ONLY.sql`](./sql/00_STAGING_BASELINE_READ_ONLY.sql) | **READ ONLY** | Captures complete live schema, columns, constraints, indexes, functions, triggers, RLS/policies, ACLs, sequences, storage, and Stage 1–6 completeness summary in a single JSONB output. |
| [`01_STAGE1_VERIFICATION.sql`](./sql/01_STAGE1_VERIFICATION.sql) | **READ ONLY** | Verifies all 16 Stage 1 tables, triggers, `is_admin()`, `handle_new_user()`, seeds, and 3 storage buckets. |
| [`02_STAGE2_VERIFICATION.sql`](./sql/02_STAGE2_VERIFICATION.sql) | **READ ONLY** | Verifies `trip_categories`, `planning_requests`, `contact_messages`, indexes, policies, and `treks.badge`/`rating`. |
| [`03_STAGE3_VERIFICATION.sql`](./sql/03_STAGE3_VERIFICATION.sql) | **READ ONLY** | Verifies `coupons`, `coupon_redemptions`, extended `profiles`/`bookings` columns, guard triggers, and `preview_booking_pricing`/`submit_booking_with_coupon`. |
| [`04_STAGE4_MIGRATION.sql`](./sql/04_STAGE4_MIGRATION.sql) | **MIGRATION** | Transactional (`BEGIN..COMMIT`) Stage 4 deployment: 7 privacy/consent tables + `unsubscribe_marketing_email()` + `export_my_data()`. Requires manual approval. |
| [`04_STAGE4_VERIFICATION.sql`](./sql/04_STAGE4_VERIFICATION.sql) | **READ ONLY** | Verifies all 7 Stage 4 tables, indexes, RLS, singleton seed, and 2 RPCs. |
| [`05_STAGE5_MIGRATION.sql`](./sql/05_STAGE5_MIGRATION.sql) | **MIGRATION** | Transactional Stage 5 deployment: 8 CMS tables, `treks`/`gallery_images`/`testimonials` extensions, slug backfill, policies, and realtime publication. Requires manual approval. |
| [`05_STAGE5_VERIFICATION.sql`](./sql/05_STAGE5_VERIFICATION.sql) | **READ ONLY** | Verifies all 8 Stage 5 tables, slug unique index, CMS extensions, updated public policies, and realtime publication. |
| [`06_STAGE6_MIGRATION.sql`](./sql/06_STAGE6_MIGRATION.sql) | **MIGRATION** | Transactional Stage 6 deployment with strict Stage 1–5 preflight: 13 enterprise tables, RBAC (`has_admin_role`, upgraded `is_admin()`), publish workflow, step-up sessions, split policies, and safe storage block. Requires manual approval. |
| [`06_STAGE6_VERIFICATION.sql`](./sql/06_STAGE6_VERIFICATION.sql) | **READ ONLY** | Verifies all 13 Stage 6 tables, 10 RBAC/enterprise functions, trigger `trg_publish_requests_guard`, seeds, and legacy policy elimination. |
| [`07_CROSS_STAGE_INTEGRATION_TESTS.sql`](./sql/07_CROSS_STAGE_INTEGRATION_TESTS.sql) | **TEST** | Safe cross-stage DB integration suite running strictly inside `BEGIN; ... ROLLBACK;` (zero persistent test rows; confirms 0 leftover rows at end). |
| [`08_STAGING_SECURITY_AUDIT.sql`](./sql/08_STAGING_SECURITY_AUDIT.sql) | **READ ONLY** | Captures full pre-remediation security & baseline snapshot (`A–H`) across all 49 tables, 17 functions, `audit_log_id_seq`, and `pg_default_acl`. |
| [`09_LEAST_PRIVILEGE_REMEDIATION.sql`](./sql/09_LEAST_PRIVILEGE_REMEDIATION.sql) | **REMEDIATION** | Directs operator to [`supabase/remediation/20261127_staging_least_privilege_remediation.sql`](../supabase/remediation/20261127_staging_least_privilege_remediation.sql) (single-sourced fail-closed least-privilege hardening after Stage 1–6 & `08` baseline). Requires manual approval. |
| [`10_FINAL_STAGING_ACCEPTANCE_TEST.sql`](./sql/10_FINAL_STAGING_ACCEPTANCE_TEST.sql) | **READ ONLY** | Final single-statement post-remediation security & schema acceptance check (`10` PASS assertions). |

---

## Execution Order Summary

1. `00_STAGING_BASELINE_READ_ONLY.sql` *(Start Here — paste output back for verification)*
2. `01_STAGE1_VERIFICATION.sql` → `02_STAGE2_VERIFICATION.sql` → `03_STAGE3_VERIFICATION.sql`
3. `04_STAGE4_MIGRATION.sql` → `04_STAGE4_VERIFICATION.sql`
4. `05_STAGE5_MIGRATION.sql` → `05_STAGE5_VERIFICATION.sql`
5. `06_STAGE6_MIGRATION.sql` → `06_STAGE6_VERIFICATION.sql`
6. `07_CROSS_STAGE_INTEGRATION_TESTS.sql`
7. `08_STAGING_SECURITY_AUDIT.sql`
8. `supabase/remediation/20261127_staging_least_privilege_remediation.sql` *(referenced by `09_LEAST_PRIVILEGE_REMEDIATION.sql`)*
9. `10_FINAL_STAGING_ACCEPTANCE_TEST.sql` + deep checks in [`20261127_staging_privilege_verification.sql`](../supabase/remediation/20261127_staging_privilege_verification.sql)
