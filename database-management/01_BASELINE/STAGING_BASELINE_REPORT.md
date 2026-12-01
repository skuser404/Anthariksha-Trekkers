# Staging Database Baseline Report (`uygidabjpzbcmmgwnrku`)

**Report Status:** **`BASELINE CONFIRMED (STAGE 1–3 PRESENT; STAGE 4–6 MISSING)`** *(Manual execution of [`01_STAGING_BASELINE_READ_ONLY.sql`](./01_STAGING_BASELINE_READ_ONLY.sql) confirmed Stage 1: `16/16` tables + `2/2` funcs, Stage 2: `3/3` tables, Stage 3: `2/2` tables + `4/4` funcs, `28` treks, `44` RLS policies; Stage 4–6: `0/28` tables, `0/11` funcs.)*

---

## 1. Confirmed Staging Baseline vs. Expected Target Inventory

Based on manual Staging baseline execution + archived Round 6 metadata ([`07_EXECUTION_RESULTS/BASELINE/ROUND6_EVIDENCE_MANIFEST.json`](../07_EXECUTION_RESULTS/BASELINE/ROUND6_EVIDENCE_MANIFEST.json)):

| Stage | Expected Tables | Confirmed Present Tables | Expected Functions | Confirmed Present Functions | Gap | Next Action |
|---|---|---|---|---|---|---|
| **Stage 1** (`SETUP_ALL.sql`) | 16 | 16 | 2 | 2 | `0` missing | Deep verify via `02_STAGE1_STAGE3_DEEP_VERIFICATION.sql` |
| **Stage 2** (`UPGRADE_PLATFORM.sql`) | 3 | 3 | 0 | 0 | `0` missing | Deep verify via `02_STAGE1_STAGE3_DEEP_VERIFICATION.sql` |
| **Stage 3** (`20261126_stage3_...`) | 2 | 2 | 4 | 4 | `0` missing | Deep verify via `02_STAGE1_STAGE3_DEEP_VERIFICATION.sql` |
| **Stage 4** (`20261126_stage4_...`) | 7 | **0** | 2 | **0** | **7 tables, 2 funcs MISSING** | Run `STAGE4_PRIVACY_CONSENT_MIGRATION_STAGING.sql` -> `04_STAGE4_VERIFICATION.sql` (when approved) |
| **Stage 5** (`20261126_stage5_...`) | 8 | **0** | 0 | 0 | **8 tables + 3 table extensions MISSING** | Run `STAGE5_CMS_MIGRATION_STAGING.sql` -> `05_STAGE5_VERIFICATION.sql` (when approved) |
| **Stage 6** (`20261126_stage6_...`) | 13 | **0** | 9 | **0** | **13 tables, 9 funcs (+1 upgraded), 1 trigger MISSING** | Run `STAGE6_ADMIN_MIGRATION_STAGING.sql` -> `06_STAGE6_VERIFICATION.sql` (when approved) |

---

## 2. Object-Level Baseline Comparison Table (Representative & Complete Groups)

| Object | Expected Stage | Known Status | Migration Source | Planned Action |
|---|---|---|---|---|
| `profiles`, `treks` (28 rows), `bookings`, `audit_log` + 12 Stage 1 tables | Stage 1 | Present (RLS on; broad ACLs) | `SETUP_ALL.sql` | Verify (`01`), then remediate ACLs (`09`) |
| `trip_categories`, `planning_requests`, `contact_messages` | Stage 2 | Present (RLS on; broad ACLs) | `UPGRADE_PLATFORM.sql` | Verify (`02`), then scope `anon` INSERT (`09`) |
| `coupons`, `coupon_redemptions`, `preview_booking_pricing`, `submit_booking_with_coupon`, `fn_profiles_guard`, `fn_bookings_guard` | Stage 3 | Present (`public`/`anon` ACL gaps) | `20261126_stage3_...sql` | Verify (`03`), keep RPCs, harden ACLs (`09`) |
| `audit_log_id_seq` | Stage 1 | Present (`anon`/`authenticated` `rwU` excess) | `SETUP_ALL.sql` | Restrict to `authenticated` `USAGE` only (`09`) |
| `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings`, `unsubscribe_marketing_email()`, `export_my_data()` | Stage 4 | **Missing** | `20261126_stage4_...sql` | Create via `04_STAGE4_MIGRATION.sql` |
| `site_settings`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners` + `treks`/`gallery_images`/`testimonials` CMS cols | Stage 5 | **Missing** | `20261126_stage5_...sql` | Create via `05_STAGE5_MIGRATION.sql` |
| `admin_role_assignments` .. `backup_records` (13 tables), `has_admin_role()`, upgraded `is_admin()`, publish/step-up/readiness RPCs, `trg_publish_requests_guard`, split RBAC policies | Stage 6 | **Missing** | `20261126_stage6_...sql` | Create via `06_STAGE6_MIGRATION.sql` |
| `postgres` `pg_default_acl` (`public`: `r`, `f`, `S`) & legacy `bookings_anon_insert` | Security | Excessive | Supabase platform + Stage 1 | Remediate via `09` after Stage 6 |

---

## 3. Next Operator Step

Run [`02_STAGE1_STAGE3_DEEP_VERIFICATION.sql`](./02_STAGE1_STAGE3_DEEP_VERIFICATION.sql) in Staging SQL Editor (`uygidabjpzbcmmgwnrku`), save the output into [`07_EXECUTION_RESULTS/STAGE1_3/`](../07_EXECUTION_RESULTS/STAGE1_3/), and share it for deep verification before Stage 4 approval.
