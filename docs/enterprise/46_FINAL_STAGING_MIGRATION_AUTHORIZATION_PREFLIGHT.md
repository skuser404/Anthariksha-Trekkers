# Final Staging Migration Authorization Preflight (E5 Entry Gate) — Anthariksha Trekkers

**Preflight Date:** 2026-11-27  
**Verified Staging Project:** `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`, region `ap-southeast-2`, Postgres `17.12.0.002`, status `ACTIVE_HEALTHY`)  
**Verified Staging URL:** `https://uygidabjpzbcmmgwnrku.supabase.co`  
**Organization:** `Anthariksha Trekkers` (`ijktcjjmsiffrciekiha`)  
**Production Reference (`Out of Scope / Never Queried / Untouched`):** `nyeuhreixmpajemmhhwb`  
**Excluded Unrelated Scope:** `flvnsahhclwqkonvmplu` and clinical attendance objects  

---

## 1. Final Safety Decision

> **DECISION: `GO` — Authorized for Sequential Owner-Approved Staging Execution (`uygidabjpzbcmmgwnrku` only)**

All six current SQL scripts were re-read in full on `2026-11-27`, every SHA-256 checksum matches Report `36_SQL_REMEDIATION_AND_REVIEW.md` bit-for-bit (`0` post-review drift), the live Staging database baseline was independently verified read-only as a clean empty schema (`0` public tables, `0` migrations, `0` auth users), dependency order is unambiguous, no conflicting definitions exist, and empty-baseline recovery risk is minimal.

*Per preflight rules, zero `apply_migration` calls, DDL/DML writes, storage policy changes, Edge deployments, secrets, admin bootstraps, or production actions were executed during this preflight.*

---

## 2. Re-Verified Migration Approval Status & Checksum Reconciliation

Compared live SHA-256 hashes (`Get-FileHash -Algorithm SHA256`) against Report `36_SQL_REMEDIATION_AND_REVIEW.md`:

| Step | Script Path | Size (Bytes) | Current SHA-256 Checksum | Matches Report 36? |
|---:|---|---:|---|---|
| **1** | `supabase/SETUP_ALL.sql` | `50,962` | `2FC07C0401AC7CABEF5BB1994365A0E38B59B372EB2311286F3094DE534B0B26` | **EXACT MATCH** |
| **2** | `supabase/UPGRADE_PLATFORM.sql` | `7,116` | `AE0D6E2E2A2227440B7C68B484DE2A8422ADCA95F85018A9821B67DCCCC3C0A6` | **EXACT MATCH** |
| **3** | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `29,175` | `C05B3797844C6D649E274BC220D178646E92922E1C438A1631A86F61F17D115D` | **EXACT MATCH** |
| **4** | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `14,094` | `9151DA832ED18B7B4C7B7863745179127E213D3F46FE69FA9184A7E17871C650` | **EXACT MATCH** |
| **5** | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `17,970` | `4DE3814485D777254A75DB637175ED27D6E1CA94D85848F72E1FB6903E22C72E` | **EXACT MATCH** |
| **6** | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `63,892` | `6EC47646BF7A2FC2E865B062BD9C6C8A284EF41BEE02C99AD60958780E45470A` | **EXACT MATCH** |

Previous report check (`35`, `36`, `37`, `38`, `45`) confirmed consistent: previous `apply_migration` for `SETUP_ALL.sql` was cancelled cleanly at `0.3s` with zero SQL executed.

---

## 3. Verified Live Staging Baseline (`uygidabjpzbcmmgwnrku` — Read-Only)

Verified directly via `get_project`, `get_project_url`, `list_migrations`, and read-only `execute_sql` targeting `uygidabjpzbcmmgwnrku` (Production was not queried):

| Inspection Check | Observed Staging State |
|---|---|
| **Project ID / Ref** | `uygidabjpzbcmmgwnrku` (`Anthariksha Trekkers Staging`) |
| **URL** | `https://uygidabjpzbcmmgwnrku.supabase.co` |
| **Schemas Present** | `["auth", "extensions", "graphql", "graphql_public", "public", "realtime", "storage", "vault"]` |
| **Installed Extensions** | `["pg_stat_statements", "pgcrypto", "plpgsql", "supabase_vault", "uuid-ossp"]` (`pgcrypto` already active) |
| **Public Table Count & Names** | **`0`** (`[]`) |
| **Public Functions & Triggers** | **`0`** functions (`[]`), **`0`** triggers (`[]`) |
| **Public RLS Policies** | **`0`** (`[]`) |
| **Storage Buckets** | **`3`**: `gallery-images`, `hero-images`, `trek-images` (all `public: true`, `file_size_limit: 5242880`, `allowed_mime_types: ["image/jpeg", "image/png", "image/webp"]`) |
| **Storage Policies (`pg_policies`)** | **`0`** (`[]`) — RLS storage policies do not exist yet and will be created by Step 1 & hardened by Step 6 (unless `insufficient_privilege` occurs, which post-step checks detect) |
| **Migration History (`list_migrations`)** | `[]` (`0` migrations recorded) |
| **Existing `auth.users`** | `0` |

---

## 4. Script-by-Script Dependency, Overlap & Impact Plan

### Overlap & Conflict Analysis (`SETUP_ALL.sql` + `UPGRADE_PLATFORM.sql` vs `Stages 3–6`)

- **Table definitions (`49` distinct tables total: `16 + 3 + 2 + 7 + 8 + 13`):** Zero duplicate `CREATE TABLE` names; every extension to existing tables (`treks`, `profiles`, `bookings`, `gallery_images`, `testimonials`) uses additive `alter table ... add column if not exists` with non-colliding column names and guarded constraint blocks.
- **Function upgrades (`is_admin()`, `handle_new_user()`):** Clean progressive hardening across scripts (`SETUP_ALL` -> `Stage 3` -> `Stage 6`) via `create or replace function` (zero signature conflicts).
- **Policy replacements:** `Stage 5` cleanly replaces `treks_public_read` and `testimonials_public_read` (`drop policy if exists` + `create policy`); `Stage 6` Section 7 cleanly replaces Stage 1–5 shared `*_admin_all` / `*_admin_write` policies with split `FOR SELECT` + role-scoped `FOR ALL` policies; `Stage 6` replaces `Admin images write/update/delete` on `storage.objects`.
- **Intentional behavior changes / operational cautions (Non-Conflicting):**
  1. `SETUP_ALL.sql:606-618` uses `on conflict (id) do update` on `treks`, overwriting trek attributes if ever re-run over edited rows -> run **once** on clean Staging only.
  2. `SETUP_ALL.sql:694-698` seeds short draft rows into `terms_documents` (`is_published = true`) that override static `complianceConfig.js` copy until replaced/unpublished during UAT (`GAP-07`).
  3. `Stage 5:264-265` tightens `testimonials_public_read` to require `is_published = true and moderation_status = 'approved'` (`0` impact on empty Staging).
  4. `Stage 6:15-17` revokes `EXECUTE` on `handle_new_user()` from `public, anon, authenticated` (blocks REST probing while Postgres still invokes it via `on_auth_user_created` trigger on `auth.users`).

### Detailed Migration Breakdown (`Step 1` -> `Step 6`)

| Step | Script & Checksum | Dependencies | Expected Tables & Functions | Existing Compatibility, RLS, Triggers & Storage | Rollback / Recovery | Expected Post-Migration Verification |
|---:|---|---|---|---|---|---|
| **1** | `supabase/SETUP_ALL.sql`<br>`2FC07C04...B0B26` | Empty `public` schema, `auth.users`, `storage`, `pgcrypto` (all verified present) | **16 tables:** `profiles`, `treks`, `bookings`, `audit_log`, `gallery_images`, `nearby_places`, `testimonials`, `homepage_settings`, `batches`, `park_info`, `park_trails`, `park_wildlife`, `announcements`, `social_links`, `terms_documents`, `trek_guidelines`.<br>**2 fns:** `is_admin()`, `handle_new_user()`.<br>Seed: `28` treks, `8` nearby places, `15` park trails, `14` wildlife/flora, `4` social links, `3` terms docs, `1` trek guidelines, `6` weekend batches. | Clean baseline creation; RLS enabled on all 16 tables; installs trigger `on_auth_user_created` (`auth.users`); runs `insert into storage.buckets ... on conflict do nothing` + 4 `storage.objects` policies (wrapped in `insufficient_privilege` handler); adds 14 tables to `supabase_realtime`. | Atomic DDL if executed via single migration/transaction (empty baseline -> drop/recreate fresh schema or forward-fix cleanly if error). Never re-run after live trek edits. | `public_tables = 16`, `treks = 28`, `batches = 6`, `terms_documents = 3`, `public_triggers = 0` (`on_auth_user_created` in `auth`), verify `storage.objects` policy count (`expected = 4`). |
| **2** | `supabase/UPGRADE_PLATFORM.sql`<br>`AE0D6E2E...C0A6` | Step 1 (`treks`, `is_admin()`, `supabase_realtime`) | **3 tables:** `trip_categories` (`15` seeded rows), `planning_requests`, `contact_messages`.<br>Adds `badge`, `rating` to `treks` + starter badges. | Additive `IF NOT EXISTS`; enables RLS (`cats_public_read`, `plan_anon_insert`, `contact_anon_insert`, `*_admin_all`); no new triggers or storage changes; adds 3 tables to `supabase_realtime`. | Atomic migration rollback or forward-fix SQL; zero user data impacted. | `public_tables = 19` (`+3`), `trip_categories = 15`, `treks.badge` & `treks.rating` columns exist. |
| **3** | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`<br>`C05B3797...115D` | Step 1 (`profiles`, `bookings`, `treks`, `is_admin()`) | **2 tables:** `coupons`, `coupon_redemptions`.<br>**5 fns:** `handle_new_user()` (OAuth metadata), `fn_profiles_guard()`, `is_admin()` (`account_status='active'`), `fn_bookings_guard()`, `preview_booking_pricing()`, `submit_booking_with_coupon()` (`6` functions total with guards). | Additive columns on `profiles` & `bookings`; RLS on `coupons`, `coupon_redemptions`, `profiles_self_*`, `bookings_self_select`; installs `trg_profiles_guard` (`profiles`) & `trg_bookings_guard` (`bookings`); caller-scoped `client_request_id` ownership check; zero storage changes. | Idempotent re-run after fixing defect; atomic DDL. | `public_tables = 21` (`+2`), `trg_profiles_guard` & `trg_bookings_guard` exist in `information_schema.triggers`, `preview_booking_pricing` & `submit_booking_with_coupon` exist in `pg_proc`. |
| **4** | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql`<br>`9151DA83...C650` | `auth.users`, Step 1 (`profiles`), Step 3 (`bookings`, `is_admin()`) | **7 tables:** `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings` (`1` row seeded).<br>**2 fns:** `unsubscribe_marketing_email()`, `export_my_data()`. | Self-scoped + admin RLS on all 7 tables; explicit `set search_path = public` + revoked `public` execute on both RPCs; zero triggers; zero storage changes. | Idempotent; atomic DDL; reversible forward-fix migration. | `public_tables = 28` (`+7`), `compliance_settings = 1`, `unsubscribe_marketing_email` & `export_my_data` present in `pg_proc`. |
| **5** | `supabase/migrations/20261126_stage5_public_cms_architecture.sql`<br>`4DE38144...C72E` | Step 1 (`treks`, `gallery_images`, `testimonials`, `is_admin()`, `supabase_realtime`) | **8 tables:** `site_settings` (`1` row), `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`.<br>Additive CMS columns on `treks`, `gallery_images`, `testimonials`. | Enables RLS on all 8 new tables; updates `treks_public_read` (`publication_status = 'published'`) and `testimonials_public_read` (`moderation_status = 'approved'`); no triggers; no storage changes; adds 8 tables to `supabase_realtime`. | Idempotent; atomic DDL; policy tweaks reversible via forward migration. | `public_tables = 36` (`+8`), `site_settings = 1`, `treks_public_read` & `testimonials_public_read` updated cleanly. |
| **6** | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql`<br>`6EC47646...470A` | Steps 1–5 (all core, upgrade, Stage 3, 4, 5 tables & `handle_new_user()`) | **13 tables:** `admin_role_assignments`, `visual_pages` (`4` seeded pages), `content_revisions`, `publish_requests`, `site_themes`, `privileged_sessions`, `security_incidents`, `email_settings` (`1` row), `email_templates` (`4` rows), `email_delivery_logs`, `cloud_migration_plans`, `backup_policies` (`1` row), `backup_records`.<br>**7 fns:** `has_admin_role()`, upgraded `is_admin()`, `fn_publish_requests_guard()`, `fn_apply_revision_payload()`, `approve_publish_request()`, `restore_content_revision()`, `open_privileged_session()`, `validate_privileged_session()`, `revoke_privileged_session()`, `inspect_database_readiness()` (`9` fns total with guard). | Revokes direct execute on `handle_new_user()` & `fn_apply_revision_payload()`; installs `trg_publish_requests_guard` (`publish_requests`); splits `SELECT` vs role-scoped `FOR ALL` across Stage 1–6 tables (excluding `read_only_auditor` from all `FOR ALL` policies); sets `5242880` bytes & MIME whitelist on 3 buckets + upgrades `storage.objects` write/update/delete policies to `has_admin_role(array['super_admin','content_admin'])`. | Idempotent; atomic DDL; reversible forward-fix migration. Note bootstrap inserts `'super_admin'` only when active `profiles.role = 'admin'` exists (`0` users today -> explicit Staging bootstrap required after Step 6). | `public_tables = 49` (`+13`), `visual_pages = 4`, `email_templates = 4`, `backup_policies = 1`, `trg_publish_requests_guard` active, `0` clinical objects, `get_advisors(security)` cleanly inspected, verify `storage.objects` policies (`4`). |

---

## 5. Prepared Step-by-Step Verification Queries (Ready for Post-Approval Execution)

Run these **read-only** queries against **`uygidabjpzbcmmgwnrku`** after each respective step when authorized:

```sql
-- Post-Step Check Template (Schema, Tables, Triggers, Functions, Clinical Isolation & Storage Policies)
select json_build_object(
  'public_table_count', (select count(*) from pg_tables where schemaname = 'public'),
  'rls_disabled_tables', (select coalesce(json_agg(tablename), '[]'::json) from pg_tables where schemaname = 'public' and rowsecurity = false),
  'public_triggers', (select coalesce(json_agg(trigger_name order by trigger_name), '[]'::json) from information_schema.triggers where trigger_schema = 'public'),
  'public_functions', (select coalesce(json_agg(p.proname order by p.proname), '[]'::json) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'),
  'clinical_object_hits', (select count(*) from pg_tables where schemaname = 'public' and tablename in ('attendance_audit','attendance_logs','extension_completion_logs','institution_holidays','rotation_extensions','rotation_schedule_import_rows','rotation_schedule_imports')),
  'storage_object_policies', (select coalesce(json_agg(json_build_object('policyname', policyname, 'cmd', cmd) order by policyname), '[]'::json) from pg_policies where schemaname = 'storage' and tablename = 'objects')
);
```

And post-Step-1 / Step-6 seed & security check:
```sql
select
  (select count(*) from public.treks) as treks_count,
  (select count(*) from public.batches) as batches_count,
  (select count(*) from public.terms_documents) as terms_count,
  (select count(*) from public.trip_categories) as categories_count,
  (select count(*) from public.visual_pages) as visual_pages_count,
  (select count(*) from public.email_templates) as email_templates_count;
```

---

## 6. Explicit Approval Gate — Stop & Wait

Preflight complete. **No migrations or remote mutations were executed.**  
Requesting explicit owner confirmation to proceed with executing Steps **1 -> 2 -> 3 -> 4 -> 5 -> 6** sequentially against verified Staging project **`uygidabjpzbcmmgwnrku`** (`Anthariksha Trekkers Staging`), validating after each step and leaving Production **`nyeuhreixmpajemmhhwb`** untouched.
