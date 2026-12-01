# Security Audit Report: Staging Default ACLs & Table Privilege Hardening — Anthariksha Trekkers

**Audit Date:** 2026-11-27  
**Target Environment (Staging Only):** `Anthariksha Trekkers Staging` (`uygidabjpzbcmmgwnrku`, `https://uygidabjpzbcmmgwnrku.supabase.co`)  
**Production Environment (`Strictly Out of Scope / Untouched`):** `nyeuhreixmpajemmhhwb`  
**Audit Method:** Repository static SQL & application code analysis combined with supplied read-only Staging `pg_default_acl`, `pg_class.relacl`, RLS, and function metadata. Zero SQL executed remotely.  
**Review Status:** **`ROUND 5 REMEDIATION CANDIDATE — NOT APPROVED FOR EXECUTION`** (pending live read-only Staging inventory `52` + `55` exports and owner authorization).

---

## 1. Executive Summary

A read-only privilege inspection on the Staging Supabase project (`uygidabjpzbcmmgwnrku`) identified excessive table-level PostgreSQL privileges granted to client-facing API roles **`anon`** and **`authenticated`** across **`public.profiles`**, **`public.bookings`**, **`public.coupons`**, and **`public.coupon_redemptions`**, alongside permissive `pg_default_acl` entries for both **`postgres`** and **`supabase_admin`** grantors in schema `public`.

- **Confirmed vs. Unconfirmed Migration State:** The last confirmed database state on Staging covers **Stage 1–3** (`profiles`, `bookings`, `coupons`, `coupon_redemptions`). **Stage 4–6 presence is unverified** and must be checked first with [`supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql`](../../supabase/remediation/52_STAGING_READ_ONLY_OBJECT_INVENTORY.sql). Do not run the Stage 1–6 privilege remediation if Stage 4–6 are not yet applied — Section 0 of the remediation script now aborts before any changes if any of the 49 tables, 17 functions, or required Stage 3/6 RLS policies are missing.
- **Repository Finding:** Zero `ALTER DEFAULT PRIVILEGES` or broad `GRANT ALL ON TABLE` statements exist anywhere in `supabase/`. All broad table ACLs came from **Supabase's default `pg_default_acl` configuration** (`{postgres=arwdDxtm, anon=arwdDxtm, authenticated=arwdDxtm, service_role=arwdDxtm}`).
- **Schema & `search_path` Assessment:** Every object and helper referenced inside all 17 Anthariksha functions is schema-qualified (`public.*`, `auth.*`, `pg_catalog.*`). Therefore, hardening schema `public` (`REVOKE CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated`) **plus** pinning **`SET search_path = pg_catalog, pg_temp`** on all 17 functions removes `public` from implicit object resolution entirely while keeping `pg_temp` last.
- **Partial Future-Table Protection Disclosure:** Only `postgres` `pg_default_acl` can be altered from a normal hosted `postgres` connection; `supabase_admin` defaults remain unchanged unless altered by a superuser/`supabase_admin` session, requiring a strict operational SOP for Dashboard-created tables.

---

## 2. Supplied Staging Database Evidence

### 2.1 Observed `pg_default_acl` Output (`defaclobjtype = 'r'`, Schema `public`)

| Grantor Role | Schema | Object Type | Observed `defaclacl` | Decoded Privileges Per Role |
|---|---|---|---|---|
| `postgres` | `public` | `r` (tables/relations) | `{postgres=arwdDxtm/postgres,anon=arwdDxtm/postgres,authenticated=arwdDxtm/postgres,service_role=arwdDxtm/postgres}` | `a` INSERT, `r` SELECT, `w` UPDATE, `d` DELETE, `D` TRUNCATE, `x` REFERENCES, `t` TRIGGER, `m` MAINTAIN (PG 17) |
| `supabase_admin` | `public` | `r` (tables/relations) | `{postgres=arwdDxtm/supabase_admin,anon=arwdDxtm/supabase_admin,authenticated=arwdDxtm/supabase_admin,service_role=arwdDxtm/supabase_admin}` | Same full relation privilege set (`arwdDxtm`) for all 4 roles |

### 2.2 Observed Direct Table Privileges (`anon` and `authenticated`)

Both `anon` and `authenticated` held `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES`, `TRIGGER` (plus PG 17 `MAINTAIN` per `arwdDxtm`) on `public.profiles`, `public.bookings`, `public.coupons`, and `public.coupon_redemptions`. All other Stage 1–6 tables created in `public` under the same `pg_default_acl` inherit the identical broad privilege set until explicitly remediated.

---

## 3. Root Cause Analysis & `search_path` / Schema Security Assessment

### 3.1 Root Cause Breakdown
1. **Supabase Platform `pg_default_acl`:** Initializes tables created in `public` by `postgres` or `supabase_admin` with `arwdDxtm` (`ALL`) for `postgres`, `anon`, `authenticated`, and `service_role`. Zero repository SQL files grant table privileges.
2. **Global vs. Schema-Specific `pg_default_acl` Semantics:** In PostgreSQL, schema-specific `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ...` **cannot cancel a global grant (`defaclnamespace = 0`) or PostgreSQL's built-in global `PUBLIC=X` default on functions (`acldefault('f', owner)`)** because per-schema defaults are additive to global defaults. Both global and `IN SCHEMA public` defaults must therefore be handled explicitly for `ON TABLES` and `ON FUNCTIONS`.
3. **Non-Retroactive Defaults:** `ALTER DEFAULT PRIVILEGES` affects future objects only; existing tables (`pg_class.relacl`) and existing column grants (`pg_attribute.attacl`) require explicit per-table and per-column revocation.
4. **`supabase_admin` Permission Boundary:** Modifying `ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin` requires superuser or `SET` membership in `supabase_admin`. Hosted SQL Editor connections run as `postgres`, so `supabase_admin` table and function defaults remain unchanged unless changed by superuser/Support.

### 3.2 Reassessed `SECURITY DEFINER` `search_path`, Schema `CREATE` & Source Body Proof
- **Why `SET search_path = public, pg_temp` Alone Is Insufficient If `CREATE` Exists on `public`:** Any role holding `CREATE` privilege on `public` could create shadow objects in `public` ahead of other search rules. Verifying effective `has_schema_privilege()` and revoking `CREATE ON SCHEMA public FROM PUBLIC, anon, authenticated` is mandatory.
- **Line-by-Line Function-Body Proof (All 17 Active Functions):** Source inspection of the latest active definitions (`Stage 3:61–98, 101–134, 261–288, 328–513, 519–771`; `Stage 4:87–124, 266–303`; `Stage 6:47–68, 74–91, 215–244, 252–405, 409–481, 486–555, 620–664, 669–691, 696–711, 914–945`) established:
  - Every application table/view (`public.*`, `auth.users`, `auth.mfa_factors`) and helper function (`public.is_admin()`, `public.has_admin_role()`, `public.fn_apply_revision_payload()`, `auth.uid()`, `auth.jwt()`) is **schema-qualified**.
  - Zero calls to `pgcrypto` or other `extensions.*` functions/operators/types occur inside any of the 17 function bodies.
  - The only unqualified object/view names across all 17 bodies are `pg_class` (`Stage 6:934`), `pg_namespace` (`Stage 6:935`), and `pg_stat_user_tables` (`Stage 6:936`) inside `inspect_database_readiness()`, plus standard SQL built-ins (`now()`, `coalesce()`, `gen_random_uuid()`, `jsonb_*`, `pg_total_relation_size()`, etc.) — **all residing in `pg_catalog`**.
- **Safest Compatible Configuration:** Revoke `CREATE` on schema `public` from `PUBLIC, anon, authenticated` **and** pin **`SET search_path = pg_catalog, pg_temp`** across all 17 functions (`pg_catalog` first, `public` excluded from implicit lookup, `pg_temp` last), **plus** set global `ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated` so newly added `SECURITY DEFINER` functions never inherit public execution accidentally. Detailed per-function proof is recorded in [`54_ROUND3_POSTGRESQL_DEFAULT_ACL_REVIEW.md`](./54_ROUND3_POSTGRESQL_DEFAULT_ACL_REVIEW.md).

### 3.3 SQL Source-File References & Line Numbers

| Object / Pattern | Repository File | Line Numbers | Security Note |
|---|---|---|---|
| `public.profiles` DDL + `profiles_self_read` | `supabase/SETUP_ALL.sql` | `28–35, 68–70` | Inherits default ACL; `profiles_self_read` omits `TO authenticated` |
| `public.bookings` DDL + `bookings_anon_insert` | `supabase/SETUP_ALL.sql` | `123–145` | `bookings_anon_insert` uses `WITH CHECK (true)` on `PUBLIC` |
| `planning_requests` & `contact_messages` | `supabase/UPGRADE_PLATFORM.sql` | `12–112` | Lead tables have `WITH CHECK (true)` `INSERT` |
| `profiles` extensions, `fn_profiles_guard()`, self RLS | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `10–180` | `role`/`account_status` protected only by trigger, not column ACL |
| `coupons`, `bookings` extensions, `coupon_redemptions` | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `182–325` | `fn_bookings_guard()` strips price/coupon on direct non-RPC inserts |
| `preview_booking_pricing`, `submit_booking_with_coupon` | `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` | `328–774` | `SECURITY DEFINER`, `set search_path = public`, granted to `anon, authenticated` |
| Stage 4 privacy tables & RPCs (`unsubscribe_marketing_email`, `export_my_data`) | `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` | `11–306` | `cookie_consent_logs` is `anon` `INSERT`; 6 tables are `authenticated`/admin |
| Stage 5 CMS tables & public read RLS | `supabase/migrations/20261126_stage5_public_cms_architecture.sql` | `13–359` | 8 public-read CMS tables; admin CRUD via Stage 6 RBAC |
| Stage 6 RBAC (`has_admin_role`), 13 tables, publish/step-up RPCs, split RLS | `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` | `13–1286` | `handle_new_user()` revoked (`L16`); `fn_apply_revision_payload()` revoked (`L407`) |

---

## 4. Complete Table-by-Table Privilege Matrix (All 49 Tables)

All **49** tables across Stage 1 (`16`), Stage 2 (`3`), Stage 3 (`2`), Stage 4 (`7`), Stage 5 (`8`), and Stage 6 (`13`) preserve `ALL` for **`postgres`** and **`service_role`**, clear all pre-existing `pg_attribute.attacl` grants, and revoke `TRUNCATE`, `REFERENCES`, `TRIGGER`, and `MAINTAIN` from `PUBLIC`, `anon`, and `authenticated`.

### 4.1 Core 4 Audited Tables

| Table | `anon` Grants | `authenticated` Grants | Verified Application & RLS Basis |
|---|---|---|---|
| `public.profiles` | **NONE** | `SELECT`; `UPDATE (full_name, phone, date_of_birth, gender)` | `AdminRouter.jsx:111`, `customer.js:47,71,111`, `BusinessFinanceView.jsx:19`, `CloudAndBackupView.jsx:18`; `handle_new_user()` creates rows; `role`/`account_status`/`email`/`auth_provider`/`id` cannot be targeted. |
| `public.bookings` | **NONE** | `SELECT`; `UPDATE (status, payment_status, trek_date, party_size, pickup_location, notes)` | `pricing.js:166` routes public/customer bookings via `submit_booking_with_coupon()` RPC whenever Stage 3 exists (`isRpcMissingError` fallback `L183` only triggers pre-Stage 3); `customer.js:142`, `BookingsView.jsx:4`, `Dashboard.jsx:349`, `BusinessFinanceView.jsx:20` `SELECT`; `bookings_admin_write` gates operational updates. |
| `public.coupons` | **NONE** | `SELECT`; `INSERT` (all config cols except `id, usage_count, created_at`); `UPDATE` (config cols except `id, code, usage_count, created_at`) | Validation via RPCs; `BusinessFinanceView.jsx:21,62,85` reads/creates/toggles; `usage_count` locked to `submit_booking_with_coupon()`. |
| `public.coupon_redemptions` | **NONE** | `SELECT` | `BusinessFinanceView.jsx:22`, `CloudAndBackupView.jsx`, `coupon_redemptions_self_select`, `coupon_redemptions_admin_select`; append-only via `submit_booking_with_coupon()`. |

### 4.2 Remaining 45 Anthariksha Tables

| Category (`Count`) | Exact Table Names | `anon` | `authenticated` | Verified Application Flow |
|---|---|---|---|---|
| **Public Catalog / CMS (`24`)** | `treks`, `gallery_images`, `nearby_places`, `testimonials`, `homepage_settings`, `batches`, `park_info`, `park_trails`, `park_wildlife`, `announcements`, `social_links`, `terms_documents`, `trek_guidelines`, `trip_categories`, `site_settings`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`, `visual_pages`, `site_themes` | `SELECT` | `SELECT, INSERT, UPDATE, DELETE` | Public browsing + admin CRUD editors under Stage 6 `has_admin_role(...)` RLS. |
| **Lead Submission (`2`)** | `planning_requests`, `contact_messages` | `INSERT` (column-scoped: excludes `id`, `status`, `created_at` per Round 5 `L5` hardening) | `SELECT, INSERT, UPDATE` | Public lead forms (`PlanTrip.jsx:82`, `ContactSection.jsx:34`, `HomepageSections.jsx:445`) + admin triage (`PlanningRequestsView.jsx:17`, `MessagesView.jsx:15`). |
| **Sequences (`1`)** | `public.audit_log_id_seq` (`bigserial`) | **NONE** (`PUBLIC` & `anon` revoked) | `USAGE` only (no `SELECT`/`UPDATE`) | `audit_log` `INSERT` by admins under RLS (`SECURITY INVOKER`); `postgres`/`service_role` retain `ALL`. |
| **Cookie Audit (`1`)** | `cookie_consent_logs` | `INSERT` | `SELECT, INSERT` | `consent.js:94` append-only insert + `PrivacyComplianceView.jsx:67` audit read. |
| **Privacy & Consent Governance (`5`)** | `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `guardian_consents`, `privacy_requests` | **NONE** | `SELECT, INSERT, UPDATE` | `privacy.js:94,166,178,228,252` `.upsert()`/`.insert()` + `PrivacyComplianceView.jsx:65-111` updates; `unsubscribe_marketing_email()` RPC serves `anon`. |
| **Admin Governance & Config (`7`)** | `compliance_settings`, `admin_role_assignments`, `security_incidents`, `email_settings`, `email_templates`, `cloud_migration_plans`, `backup_policies` | **NONE** | `SELECT, INSERT, UPDATE` | `SecurityOperationsView.jsx`, `EmailSmtpView.jsx`, `CloudAndBackupView.jsx` admin config & RBAC under Stage 6 RLS. |
| **Append-Only Logs & Manifests (`4`)** | `audit_log`, `content_revisions`, `publish_requests`, `backup_records` | **NONE** | `SELECT, INSERT` | `SecurityOperationsView.jsx:18`, `EnterpriseCmsViews.jsx:134,148`, `ThemeStudioView.jsx:102,112`, `CloudAndBackupView.jsx:153` client exports & `service_role` Edge manifests. `publish_requests` `UPDATE` flows via `approve_publish_request()` RPC. |
| **Server-Mutated Sessions & Delivery Logs (`2`)** | `privileged_sessions`, `email_delivery_logs` | **NONE** | `SELECT` | Browser reads only; writes strictly via `open_privileged_session`/`revoke_privileged_session` (`SECURITY DEFINER`) or `admin-secure-ops` (`service_role`). |

---

## 5. Complete Review of All 17 Functions

Every function listed below has been inspected in `SETUP_ALL.sql` and `Stages 3–6`: all 17 schema-qualify `public.*`/`auth.*`, receive **`SET search_path = pg_catalog, pg_temp`**, and belong to `postgres` on Staging migrations.

| Function Signature | Security | Dependencies | Target `EXECUTE` Grants |
|---|---|---|---|
| `public.is_admin()` | `STABLE SECURITY DEFINER` | `public.profiles`, `public.admin_role_assignments`, `auth.uid()` | `anon, authenticated` (needed for RLS evaluation) |
| `public.has_admin_role(text[])` | `STABLE SECURITY DEFINER` | `public.profiles`, `public.admin_role_assignments`, `auth.uid()` | `authenticated` |
| `public.handle_new_user()` | `SECURITY DEFINER` (`trigger`) | `public.profiles` | **`NONE`** (`PUBLIC, anon, authenticated` revoked) |
| `public.preview_booking_pricing(text, integer, text, text)` | `SECURITY DEFINER` | `public.treks`, `public.coupons`, `public.coupon_redemptions`, `auth.uid()` | `anon, authenticated` |
| `public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid)` | `SECURITY DEFINER` | `public.bookings`, `public.treks`, `public.coupons`, `public.coupon_redemptions`, `auth.uid()` | `anon, authenticated` |
| `public.unsubscribe_marketing_email(text, text)` | `SECURITY DEFINER` | `public.marketing_suppression_list`, `public.user_marketing_preferences`, `auth.users` | `anon, authenticated` |
| `public.export_my_data()` | `SECURITY DEFINER` | `profiles`, `bookings`, `user_legal_acceptances`, `user_marketing_preferences`, `privacy_requests`, `guardian_consents` | `authenticated` |
| `public.fn_apply_revision_payload(text, text, jsonb)` | `SECURITY DEFINER` | `visual_pages`, `site_settings`, `site_themes`, `treks` | **`NONE`** (called only by publish/restore RPCs) |
| `public.approve_publish_request(uuid, text, text)` | `SECURITY DEFINER` | `publish_requests`, `content_revisions`, `audit_log`, `fn_apply_revision_payload` | `authenticated` |
| `public.restore_content_revision(uuid)` | `SECURITY DEFINER` | `admin_role_assignments`, `privileged_sessions`, `content_revisions`, `profiles`, `audit_log`, `fn_apply_revision_payload` | `authenticated` |
| `public.open_privileged_session(text)` | `SECURITY DEFINER` | `admin_role_assignments`, `auth.mfa_factors`, `privileged_sessions`, `audit_log` | `authenticated` |
| `public.validate_privileged_session(uuid)` | `STABLE SECURITY DEFINER` | `public.privileged_sessions`, `auth.uid()` | `authenticated` |
| `public.revoke_privileged_session(uuid)` | `SECURITY DEFINER` | `public.privileged_sessions`, `auth.uid()` | `authenticated` |
| `public.inspect_database_readiness()` | `SECURITY DEFINER` | `pg_catalog.pg_class`, `pg_namespace`, `pg_stat_user_tables`, `public.has_admin_role` | `authenticated` |
| `public.fn_profiles_guard()` | `SECURITY INVOKER` (`trigger`) | `auth.uid()`, `public.is_admin()` | **`NONE`** (`PUBLIC, anon, authenticated` revoked) |
| `public.fn_bookings_guard()` | `SECURITY INVOKER` (`trigger`) | `current_setting()`, `public.is_admin()`, `auth.uid()` | **`NONE`** (`PUBLIC, anon, authenticated` revoked) |
| `public.fn_publish_requests_guard()` | `SECURITY INVOKER` (`trigger`) | `auth.uid()`, `current_setting()` | **`NONE`** (`PUBLIC, anon, authenticated` revoked) |

---

## 6. Remaining Risks Outside This Privilege Patch
1. **Unverified Stage 4–6 Presence on Staging:** Last confirmed state is Stage 1–3; Stage 4–6 must be inventoried and applied before privilege remediation runs.
2. **Partial Future-Table Protection (`supabase_admin`):** Tables created via Dashboard Table Editor under `supabase_admin` still receive default broad ACLs until hardened manually or `supabase_admin` defaults are updated by superuser/Support.
3. **Functional Gaps in `submit_booking_with_coupon()` (`Stage 3:519-771`):** Does not check `v_trek.is_open` or Stage 5's `publication_status = 'published'`, and allows anonymous (`user_id IS NULL`) `client_request_id` collisions (`NULL IS NOT DISTINCT FROM NULL`). Tracked for a separate functional migration review.
