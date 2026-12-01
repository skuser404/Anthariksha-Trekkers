# Complete SQL File Register

All SQL scripts inside `database-management/` and preserved originals in `supabase/` are indexed below.

## Classification Legend

- `READ_ONLY`: Only `SELECT` / PostgreSQL catalog queries (`zero DDL/DML`).
- `MIGRATION`: DDL/DML that creates or alters database objects. Requires explicit approval.
- `TEST`: Integration test wrapped inside `BEGIN; ... ROLLBACK;` (`zero persisted data`).
- `SECURITY_AUDIT`: Permission, ACL, default ACL, and RLS inspection (`SELECT` only).
- `REMEDIATION`: Least-privilege permission / ACL hardening (`REVOKE`/`GRANT`/`ALTER DEFAULT PRIVILEGES`). Requires pre-change baseline + explicit approval.

---

## A. Active Staging Workflow Scripts (`database-management/`)

| Order | File Path | Stage / Scope | Classification | Source / Origin | Execution Status |
|---|---|---|---|---|---|
| **1** | `01_BASELINE/01_STAGING_BASELINE_READ_ONLY.sql` | Baseline | `READ_ONLY` | Custom single-JSON baseline | Run (Stage 1–3 confirmed) |
| **2** | `01_BASELINE/02_STAGE1_STAGE3_DEEP_VERIFICATION.sql` | Stage 1–3 | `READ_ONLY` | Custom deep catalog + `pricing.js` + Stage 5 check | **Next pending manual run** |
| **3** | `03_STAGE_VERIFICATION/01_STAGE1_VERIFICATION.sql` | Stage 1 | `READ_ONLY` | Checks `SETUP_ALL.sql` objects | Optional Stage 1 check |
| **4** | `03_STAGE_VERIFICATION/02_STAGE2_VERIFICATION.sql` | Stage 2 | `READ_ONLY` | Checks `UPGRADE_PLATFORM.sql` objects | Optional Stage 2 check |
| **5** | `03_STAGE_VERIFICATION/03_STAGE3_VERIFICATION.sql` | Stage 3 | `READ_ONLY` | Checks Stage 3 tables, triggers, RPCs | Optional Stage 3 check |
| **6** | `02_STAGE_MIGRATIONS/STAGE4/STAGE4_PRIVACY_CONSENT_MIGRATION_STAGING.sql` | Stage 4 | `MIGRATION` | Reviewed staging copy of `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` (`BEGIN..COMMIT` + preflight) | Staged (wait for approval) |
| **7** | `03_STAGE_VERIFICATION/04_STAGE4_VERIFICATION.sql` | Stage 4 | `READ_ONLY` | Verifies 7 Stage 4 tables + 2 RPCs | Run after Step 6 |
| **8** | `02_STAGE_MIGRATIONS/STAGE5/STAGE5_CMS_MIGRATION_STAGING.sql` | Stage 5 | `MIGRATION` | Reviewed staging copy of `supabase/migrations/20261126_stage5_public_cms_architecture.sql` (`BEGIN..COMMIT` + preflight) | Staged (wait for approval) |
| **9** | `03_STAGE_VERIFICATION/05_STAGE5_VERIFICATION.sql` | Stage 5 | `READ_ONLY` | Verifies 8 Stage 5 tables, extensions, policies | Run after Step 8 |
| **10** | `02_STAGE_MIGRATIONS/STAGE6/STAGE6_ADMIN_MIGRATION_STAGING.sql` | Stage 6 | `MIGRATION` | Reviewed staging copy of `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` (`BEGIN..COMMIT` + 36-table preflight) | Staged (wait for approval) |
| **11** | `03_STAGE_VERIFICATION/06_STAGE6_VERIFICATION.sql` | Stage 6 | `READ_ONLY` | Verifies 13 Stage 6 tables, 10 RBAC functions, policies | Run after Step 10 |
| **12** | `04_INTEGRATION_TESTS/CROSS_STAGE_INTEGRATION_TESTS.sql` | Cross-Stage | `TEST` | Atomic `BEGIN..ROLLBACK` test across Stages 1–6 | Run after Step 11 |
| **13** | `05_SECURITY_AUDIT/RLS_SECURITY_AUDIT.sql` | Security | `SECURITY_AUDIT` | Pre-remediation full RLS/ACL/function baseline JSON | Run before Step 14 |
| **14** | `05_SECURITY_AUDIT/LEAST_PRIVILEGE_REMEDIATION.sql` | Security | `REMEDIATION` | Copied verbatim from `supabase/remediation/20261127_staging_least_privilege_remediation.sql` | Staged (wait for approval) |
| **14b** | `05_SECURITY_AUDIT/PRIVILEGE_VERIFICATION_SUITE.sql` | Security | `SECURITY_AUDIT` | Copied verbatim from `supabase/remediation/20261127_staging_privilege_verification.sql` (13 query blocks; run 1 block at a time) | Diagnostic deep verify |
| **15** | `06_FINAL_REPORTS/FINAL_STAGING_ACCEPTANCE_TEST.sql` | Final Gate | `READ_ONLY` | Single-statement 10-check final sign-off query | Run after Step 14 |

---

## B. Preserved Original Source Reference Copies (`02_STAGE_MIGRATIONS/` — DO NOT EXECUTE ON STAGING)

| Copy Path in `database-management/` | Preserved Repository Source in `supabase/` | Original Header Target | Staging Status |
|---|---|---|---|
| `02_STAGE_MIGRATIONS/STAGE1/ORIGINAL_SOURCE__SETUP_ALL.sql` | `supabase/SETUP_ALL.sql` | Unspecified (Manual SQL Editor setup) | Already applied on Staging (16/16 tables) |
| `02_STAGE_MIGRATIONS/STAGE2/ORIGINAL_SOURCE__UPGRADE_PLATFORM.sql` | `supabase/UPGRADE_PLATFORM.sql` | Unspecified (Manual SQL Editor upgrade) | Already applied on Staging (3/3 tables) |
| `02_STAGE_MIGRATIONS/STAGE3/ORIGINAL_SOURCE__20261126_stage3_profiles_bookings_coupons.sql` | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `nyeuhreixmpajemmhhwb` (Production) | Already applied on Staging (2/2 tables, 4/4 funcs) |
| `02_STAGE_MIGRATIONS/STAGE4/ORIGINAL_SOURCE__20261126_stage4_privacy_consent_compliance.sql` | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `nyeuhreixmpajemmhhwb` (Production) | Superseded for Staging by `STAGE4_PRIVACY_CONSENT_MIGRATION_STAGING.sql` |
| `02_STAGE_MIGRATIONS/STAGE5/ORIGINAL_SOURCE__20261126_stage5_public_cms_architecture.sql` | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `nyeuhreixmpajemmhhwb` (Production) | Superseded for Staging by `STAGE5_CMS_MIGRATION_STAGING.sql` |
| `02_STAGE_MIGRATIONS/STAGE6/ORIGINAL_SOURCE__20261126_stage6_enterprise_admin_control_centre.sql` | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `nyeuhreixmpajemmhhwb` (Production) | Superseded for Staging by `STAGE6_ADMIN_MIGRATION_STAGING.sql` |

---

## C. Additional Legacy / Historical SQL Files Retained Untouched in `supabase/`

- Historical pre-consolidated Stage 1 increments (superseded by `supabase/SETUP_ALL.sql`):  
  `supabase/schema.sql`, `schema_v2_additions.sql`, `schema_v3_batches.sql`, `schema_v4_status.sql`, `schema_v5_park.sql`, `schema_v6_admin.sql`, `schema_v7_phase2.sql`, `schema_v8_offer_price.sql`, `schema_v9_gallery_video.sql`, `schema_v10_seed_treks.sql`, `schema_v11_trek_guidelines.sql`.
- Round 6 live inventory SQL packs retained in `supabase/remediation/`:  
  `52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql` (`READ_ONLY`) and `55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql` (`READ_ONLY`).
