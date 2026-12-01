# Round 5 Repository & Environment Baseline — Anthariksha Trekkers

**Audit Date:** 2026-11-27  
**Repository Root:** `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers`  
**Git HEAD (`main`):** `ce4ee70` (`Complete Anthariksha Trekkers global redesign and customer platform`, synced with `origin/main`)  
**Staging Project (`Read-Only Scope`):** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`, PostgreSQL `17.12` on Staging per Round 4 / operational records)  
**Production Project (`DENYLISTED / Strictly Untouched`):** `nyeuhreixmpajemmhhwb`  
**Local Host PostgreSQL Tooling:** `psql`, `postgres`, `initdb`, `pg_ctl`, `docker`, and `supabase` CLI are **NOT installed** (`NOT_FOUND`); `node` (`C:\Program Files\nodejs\node.exe`) is available for static validation and PostgreSQL ACL model simulation.

---

## 1. Repository & Git Baseline (Pre-Round-5 Edits)

- **Working Tree State:** All enterprise work remains uncommitted locally (`git push` has NOT been executed):
  - Tracked files modified (`44`) + deleted (`1` — `public/diag.html`) across app code, Vite/Tailwind config, `SETUP_ALL.sql`, and `20261126_stage3_profiles_bookings_coupons.sql`.
  - Untracked directories/files (`106+` across `docs/`, `scripts/`, `src/admin/modules/`, `src/services/platform/`, `supabase/functions/admin-secure-ops/`, `supabase/migrations/20261126_stage4..6*.sql`, `supabase/remediation/`).
- **Important Repository Hygiene Note:** A stale outer copy from `2026-07-19` exists outside the active Git root at `E:\AT WEBSITE\Anthariksha-Trekkers\supabase\SETUP_ALL.sql` (`50,144` bytes). All edits and builds operate strictly inside `E:\AT WEBSITE\Anthariksha-Trekkers\Anthariksha-Trekkers\`.

---

## 2. Migration & Remediation File Inventory + Baseline SHA-256 Checksums

*(Pre-Round-5 checksums recorded before applying Round 5 fixes to `SETUP_ALL.sql`, `UPGRADE_PLATFORM.sql`, and `supabase/remediation/*`.)*

| File | SHA-256 (Pre-Round-5 Baseline) | Role in Architecture |
|---|---|---|
| `supabase/SETUP_ALL.sql` | `8D4AC458F126FED41C4E5ABAB1885A2423743DAA1464C20ABECF4EBF10ADBF81` | Stage 1 bootstrap (`16` tables, `audit_log_id_seq`, `pgcrypto`, `28` treks + initial seeds) |
| `supabase/UPGRADE_PLATFORM.sql` | `AE0D6E2E2A2227440B7C68B484DE2A8422ADCA95F85018A9821B67DCCCC3C0A6` | Stage 2 additions (`3` tables: `trip_categories`, `planning_requests`, `contact_messages`) |
| `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D` | Stage 3 (`2` tables: `coupons`, `coupon_redemptions`, customer profile cols, guards & booking/pricing RPCs) |
| `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` | Stage 4 (`7` privacy/consent tables + `unsubscribe_marketing_email`, `export_my_data`) |
| `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` | Stage 5 (`8` public CMS tables + `treks`/`testimonials` extensions) |
| `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` | Stage 6 (`13` governance/CMS/security tables, `has_admin_role`, RBAC split policies, publish/step-up RPCs) |
| `supabase/remediation/20261127_staging_least_privilege_remediation.sql` | `F4F48E74A9D4F687C0CE658FB41E7FFFA5824CBFF9CC1C921E270F4B985980D3` | Round 3 least-privilege script (superseded by Round 5 fixes) |
| `supabase/remediation/20261127_staging_privilege_verification.sql` | `869CBB87E9EEC36FB5FA1BD670A7630A23D8155FDF13F1C2FCE9CB3B37F631C8` | Round 3 verification suite (superseded by Round 5 fixes) |
| `supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql` | `AE6CF5BC5E3F18947259023CA38496654E4D700B032661F4B25477AF55B194CB` | Stage 1–6 read-only inventory |
| `supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql` | `32885376FF7C51D6DF3152A777D677A62DECB8B73FCE66C90C6F0B3B0AC271C6` | Round 4 catalog/grantor/sequence/trigger/extension inventory addendum |

---

## 3. Database Architecture, Dependencies, Extensions, Sequences & Roles

### 3.1 Schema & Table Breakdown (`49` Application Tables in `public`)
- **Stage 1 (`16`):** `profiles`, `treks`, `bookings`, `audit_log`, `gallery_images`, `nearby_places`, `testimonials`, `homepage_settings`, `batches`, `park_info`, `park_trails`, `park_wildlife`, `announcements`, `social_links`, `terms_documents`, `trek_guidelines`.
- **Stage 2 (`3`):** `trip_categories`, `planning_requests`, `contact_messages`.
- **Stage 3 (`2`):** `coupons`, `coupon_redemptions`.
- **Stage 4 (`7`):** `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings`.
- **Stage 5 (`8`):** `site_settings`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`.
- **Stage 6 (`13`):** `admin_role_assignments`, `visual_pages`, `content_revisions`, `publish_requests`, `site_themes`, `privileged_sessions`, `security_incidents`, `email_settings`, `email_templates`, `email_delivery_logs`, `cloud_migration_plans`, `backup_policies`, `backup_records`.

### 3.2 Extensions, Sequences, Views & Triggers
- **Repository-Declared Extension:** `pgcrypto` (`SETUP_ALL.sql:22`, no explicit `SCHEMA` clause — on Supabase, `pgcrypto` may live in `extensions` or `public`; future PostGIS/mapping extensions are planned in application design per Round 4 M2).
- **Sequences:** Exactly **1** application sequence in the repository migrations: `public.audit_log_id_seq` backing `public.audit_log.id bigserial primary key` (`SETUP_ALL.sql:151`). All other 48 tables use `uuid` (`gen_random_uuid()`), `text`, or singleton integer/smallint defaults.
- **Views / Materialized Views:** `0` defined in repository SQL (Round 4 verified; live `pg_class` check via `55` A4 confirms whether any dashboard views exist).
- **Active Triggers (`4`):**
  1. `auth.users` -> `on_auth_user_created` (`public.handle_new_user()`, `SECURITY DEFINER`)
  2. `public.profiles` -> `trg_profiles_guard` (`public.fn_profiles_guard()`, `SECURITY INVOKER`)
  3. `public.bookings` -> `trg_bookings_guard` (`public.fn_bookings_guard()`, `SECURITY INVOKER`)
  4. `public.publish_requests` -> `trg_publish_requests_guard` (`public.fn_publish_requests_guard()`, `SECURITY INVOKER`)
- **All `17` Application Functions:** Verified in Stage 3 (`5`), Stage 4 (`2`), Stage 6 (`10`) — all 17 schema-qualify application tables (`public.*`, `auth.*`) and rely solely on `pg_catalog` built-ins (`pg_class`, `pg_namespace`, `pg_stat_user_tables`, `now()`, `gen_random_uuid()`, etc.).

### 3.3 Existing Security Controls & Outstanding Uncertainties
- **Existing Controls:** RLS enabled on all 49 table DDLs; Stage 6 split `SELECT` vs. role-scoped write policies (`has_admin_role(array[...])`, excluding `read_only_auditor` from writes); server-side pricing/coupon lock via `submit_booking_with_coupon`; Edge Function `admin-secure-ops` running with `service_role` and strict `authz.ts` RBAC/MFA/step-up validation; Vite `envGuard.mjs` isolating Staging vs. Production builds.
- **Confirmed Uncertainties Requiring Live Read-Only SQL (`52` + `55`):**
  1. Stage 4–6 (`28` tables) confirmed absent by Round 4 PostgREST probe; `17` functions, `4` triggers, `audit_log_id_seq` ACLs, exact `relacl` grantors (`postgres` vs. `supabase_admin`), and installed extensions on Staging remain catalog-unverified until `52` + `55` execute manually in a read-only SQL Editor / `psql` session.
  2. Local host lacks `postgres`/`psql` binaries, so live SQL syntax & catalog execution cannot run locally on this workstation; PostgreSQL 17 semantics must be validated against official PG 17 docs and live Staging read-only queries.
