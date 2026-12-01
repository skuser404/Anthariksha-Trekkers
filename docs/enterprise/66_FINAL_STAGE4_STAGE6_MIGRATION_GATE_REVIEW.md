# Final Migration Gate Review: Stages 4, 5 & 6 (`uygidabjpzbcmmgwnrku`)

**Review Date:** 2026-11-27  
**Target Environment (Staging Only):** `Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`, PostgreSQL `17.12`)  
**Production Environment (`Strictly Prohibited / Untouched`):** `nyeuhreixmpajemmhhwb`  
**Reviewed Against:**
- Live Round 6 Staging inventory & baseline (`docs/enterprise/evidence/2026-11-27_staging_inventory/*.json`)
- Staging live `information_schema.columns`, table row counts, function flags, and `storage.*` read-only checks
- Latest [`supabase/SETUP_ALL.sql`](../../supabase/SETUP_ALL.sql), [`supabase/UPGRADE_PLATFORM.sql`](../../supabase/UPGRADE_PLATFORM.sql), [`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql), [`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql), [`52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql), and [`55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql`](../../supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql)

> ## **FINAL GATE DECISION: `READY FOR OWNER APPROVAL`**
>
> All three frozen migrations (**Stage 4**, **Stage 5**, and **Stage 6**) pass technical gate verification for **Staging (`uygidabjpzbcmmgwnrku`)** when applied in strict sequence **`Stage 4 → Stage 5 → Stage 6`**, immediately followed by Round 5/6 privilege remediation ([`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql)). Zero migrations or remediation SQL were modified or executed during this review.

---

## 1. Per-Migration Gate Verdicts

| Migration File | Frozen SHA-256 | Verdict | Blocking Defects | Mandatory Operational Notes |
|---|---|---|---|---|
| [`20261126_stage4_privacy_consent_compliance.sql`](../../supabase/migrations/20261126_stage4_privacy_consent_compliance.sql) | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` | **PASS** | None | Wrap execution in `BEGIN; ... COMMIT;`; `export_my_data()` retains `anon=X` from current `pg_default_acl` (`55_A1`) until Remediation SQL runs; L6 comment only (`-- Target: nyeuhreixmpajemmhhwb`). |
| [`20261126_stage5_public_cms_architecture.sql`](../../supabase/migrations/20261126_stage5_public_cms_architecture.sql) | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` | **PASS** | None | Must run after Stage 4 (not strictly SQL-dependent on Stage 4, but required before Stage 6); `testimonials` defaults new `moderation_status` to `'pending'` (`0` rows currently on Staging); L7 comment only. |
| [`20261126_stage6_enterprise_admin_control_centre.sql`](../../supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql) | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` | **PASS** | None | **MUST run strictly after Stage 4 and Stage 5** (drops/splits Stage 4 & 5 policies); `storage.objects` policy updates (`L1288–1321`) will safely emit `insufficient_privilege` notice under `postgres` (`supabase_storage_admin` owns `storage.objects`); `0` initial admins bootstrapped (`profiles_admin_count = 0`); L7 comment only. |

---

## 2. Detailed Verification Across All 10 Audit Dimensions

### 2.1 Correct Migration Order & Dependencies
- **Confirmed Stage 1–3 Live State (`uygidabjpzbcmmgwnrku`):** All `21` tables and all `6` Stage 1–3 functions exist, including `profiles.account_status`, `profiles.auth_provider`, `treks.is_open`, `coupons`, `coupon_redemptions`, `preview_booking_pricing`, and `submit_booking_with_coupon`.
- **Stage 4:** Depends only on Stage 1 (`auth.users`, `public.profiles`, `public.is_admin()`, `public.bookings`). Safe to run first.
- **Stage 5:** Depends on Stage 1 (`public.treks`, `public.gallery_images`, `public.testimonials`, `public.is_admin()`, `supabase_realtime`). Safe after Stage 4.
- **Stage 6:** Hard dependency on **both Stage 4 and Stage 5** already being applied (`L953–1120` drops `site_settings_admin_all`, `compliance_settings_admin_all`, `trek_pricing_admin_all`, `suppression_admin_all`, `guardian_admin_all`, `privacy_requests_admin_all`, `destinations_admin_all`, `trek_images_admin_all`, `trek_itinerary_admin_all`, `faqs_admin_all`, `homepage_sections_admin_all`, `promo_banners_admin_all`). **Order MUST be Stage 4 → Stage 5 → Stage 6.**

### 2.2 Object Creation & Ownership
- Executed under `postgres` on Staging (`55_A0`: `session_role = postgres`, `session_is_superuser = false`), matching all 21 existing Stage 1–3 tables and 6 existing functions (`owner_role = postgres`).
- Combined creation target: `7` (Stage 4) + `8` (Stage 5) + `13` (Stage 6) = `28` new tables (reaching `49/49` tables) and `2` (Stage 4) + `9` (Stage 6) = `11` new functions (reaching `17/17` functions) plus `trg_publish_requests_guard`.
- `storage.objects` is owned by `supabase_storage_admin` on Staging. Stage 6 `L1288–1321` catches `insufficient_privilege` safely without aborting the migration; Stage 1–configured `trek-images`, `gallery-images`, and `hero-images` buckets already have `public = true`, `file_size_limit = 5242880`, and `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp']` verified live.

### 2.3 RLS Policies & Policy Conflicts
- Verified against Staging's live 44 `pg_policies` baseline ([`pre_change_baseline_staging.json`](./evidence/2026-11-27_staging_inventory/pre_change_baseline_staging.json)):
  - Every `CREATE POLICY` across Stages 4, 5, and 6 is preceded by `DROP POLICY IF EXISTS`.
  - Stage 6 cleanly drops all `31` legacy Stage 1–5 broad `*_admin_all` / `*_admin_write` policies checked by Remediation Section `0.8` (`c_legacy_stage6_replaced_policies`), splitting them into separate `SELECT` (`has_admin_role(null)`) and role-scoped `FOR ALL` writer policies.
  - `bookings_anon_insert` (`WITH CHECK (true)`) intentionally remains until Remediation Section `2B` drops it immediately after Stage 6.
  - **Guard parity with latest [`SETUP_ALL.sql`](../../supabase/SETUP_ALL.sql) & [`UPGRADE_PLATFORM.sql`](../../supabase/UPGRADE_PLATFORM.sql):** Re-running either bootstrap script after Stage 4–6 will not overwrite Stage 3/5/6 policies, `is_admin()`, `handle_new_user()`, or `bookings_anon_insert` thanks to Round 5 non-regression guards (`admin_role_assignments`, `account_status`, `auth_provider`, `coupons`/`submit_booking_with_coupon`, `publication_status`, `moderation_status`).

### 2.4 Existing Data Compatibility (Verified Live on `uygidabjpzbcmmgwnrku`)
- Live Staging counts: `profiles = 0` (`admins = 0`), `bookings = 0`, `testimonials = 0`, `gallery_images = 0`, `treks = 28` (all `is_active = true`).
- Stage 5 `update public.treks set slug = id where slug is null` (`L107`) populates `28` unique slugs matching `treks.id` primary keys (`treks_slug_uidx` safe).
- Stage 6 `insert into public.admin_role_assignments` (`L41–45`) inserts `0` rows currently (`profiles_admin_count = 0`); operational onboarding must insert both `profiles` and `admin_role_assignments` (`role_key = 'super_admin'`) when creating the first Staging admin user.
- Stage 5 `testimonials_public_read` requires `moderation_status = 'approved'`; `0` existing rows are affected on Staging.

### 2.5 Function & Trigger Dependencies
- Stage 6 creates `admin_role_assignments` (`L21`) before compiling `LANGUAGE sql` functions `has_admin_role(text[])` (`L47`) and `is_admin()` (`L74`), preventing `42P01` relation errors.
- Stage 6 `approve_publish_request()`, `restore_content_revision()`, and `open_privileged_session()` write to `public.audit_log (actor, action, entity, entity_id, meta)`, matching Stage 1 `audit_log` columns verbatim; `open_privileged_session()` queries `auth.mfa_factors` (`status = 'verified'`).
- Stage 6 `fn_apply_revision_payload()` columns for `visual_pages`, `site_settings` (`18` cols), `site_themes`, and `treks` (`name, price, offer_price, difficulty, duration, tag, publication_status, is_open, updated_at`) match Stage 1/3/5 schemas cleanly.
- All 3 triggers on Staging (`on_auth_user_created`, `trg_profiles_guard`, `trg_bookings_guard`) remain intact; Stage 6 adds `trg_publish_requests_guard` cleanly (`fn_publish_requests_guard()`).
- **Remediation Compatibility:** Post-Stage-6 catalog satisfies all Section 0 checks (`49` tables, `17` canonical `to_regprocedure` signatures, `admin_role_assignments` & `auth_provider` body discriminators, `49/49` RLS + policies, `0` legacy `*_admin_*` policies, `audit_log_id_seq`, `postgres` ownership matching `current_user = postgres`).

### 2.6 Grants & Default Privileges (Critical Pre-Remediation Window)
- **Important Interaction with Live `pg_default_acl` (`55_A1`):** Because Staging `postgres` currently has `IN SCHEMA public` default grants (`r=arwdDxtm`, `f=X`, `S=rwU` to `anon` and `authenticated`), tables and functions created during Stage 4–6 inherit broad `anon`/`authenticated` defaults, and `revoke all ... from public;` in Stage 4/6 (`L305`, `L70`, `L483`, `L557`, `L666`, `L693`, `L713`, `L947`) plus omitted `revoke` on `fn_publish_requests_guard()` leave temporary excess grants **until** [`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql) runs.
- **Required Sequence:** Apply `Stage 4 → Stage 5 → Stage 6`, capture post-Stage-6 baseline, then **immediately apply Remediation SQL** and run [`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql).

### 2.7 Idempotency & Rollback Limitations
- **Idempotency:** All 3 files use `create table if not exists`, `add column if not exists`, `create or replace function`, `drop policy if exists`, `drop trigger if exists`, and `on conflict do nothing`, making retries safe.
- **Rollback Limitation:** None of the 3 files contains an explicit `BEGIN; ... COMMIT;` block or down-migration script. Operators MUST execute each migration inside an explicit transaction (`BEGIN; ... COMMIT;`) after taking a pre-migration database checkpoint/backup, so partial failure never persists half-applied DDL.

### 2.8 Production Reference Inspection (`nyeuhreixmpajemmhhwb`)
- **Executable SQL statements:** Zero references to `nyeuhreixmpajemmhhwb` anywhere in executable DDL/DML/PLpgSQL of Stage 4, Stage 5, or Stage 6.
- **Comment-Only Metadata Warning (Non-Blocking):** Header comments `-- Target: nyeuhreixmpajemmhhwb` (`stage4:6`, `stage6:7`) and `-- Target project: nyeuhreixmpajemmhhwb` (`stage5:7`) are inert SQL comments left from original authoring. Frozen migration SHA-256 checksums were preserved untouched per instructions; operators must execute strictly against verified Staging project `uygidabjpzbcmmgwnrku`.

---

## 3. Approved Staging Execution Sequence (Pending Owner Authorization)

1. Verify active project reference is **`uygidabjpzbcmmgwnrku`** (`Anthariksha Trekkers Staging`) and capture Staging backup/checkpoint.
2. Execute `20261126_stage4_privacy_consent_compliance.sql` inside `BEGIN; ... COMMIT;`.
3. Execute `20261126_stage5_public_cms_architecture.sql` inside `BEGIN; ... COMMIT;`.
4. Execute `20261126_stage6_enterprise_admin_control_centre.sql` inside `BEGIN; ... COMMIT;` (expect safe `NOTICE` if `postgres` skips `storage.objects` policies; handle `storage.objects` RBAC tightening separately via privileged Storage migration/UI if needed).
5. Run read-only [`52`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql) + [`55`](../../supabase/remediation/55_STAGING_INVENTORY_ADDENDUM_READ_ONLY.sql) to confirm `49/49` tables and `17/17` functions, capture T0 baseline (`50_..._PLAN.md` §2), then execute [`20261127_staging_least_privilege_remediation.sql`](../../supabase/remediation/20261127_staging_least_privilege_remediation.sql) and verify with [`20261127_staging_privilege_verification.sql`](../../supabase/remediation/20261127_staging_privilege_verification.sql).
6. Seed initial Staging admin user in both `public.profiles` and `public.admin_role_assignments` (`super_admin`) when onboarding test accounts.
