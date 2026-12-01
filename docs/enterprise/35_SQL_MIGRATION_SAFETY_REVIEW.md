# Independent SQL Migration Safety Review (E3) — Anthariksha Trekkers

**Review Date:** 2026-11-27  
**Target Staging Project:** `uygidabjpzbcmmgwnrku` (`https://uygidabjpzbcmmgwnrku.supabase.co`, `ap-southeast-2`, Postgres `17.12.0.002`)  
**Production Project (`Out of Scope / Untouched`):** `nyeuhreixmpajemmhhwb`  
**Excluded Unrelated Scope:** Ticketing project `flvnsahhclwqkonvmplu` and all clinical attendance tables/functions  

---

## 1. Executive Recommendation

> **Verdict: `CONDITIONAL GO` (Proceed to E4 Local SQL Remediation before E5 Staging Execution)**

All six SQL scripts (`SETUP_ALL.sql`, `UPGRADE_PLATFORM.sql`, `20261126_stage3..stage6.sql`) are **non-destructive**, preserve Anthariksha-only scope (**zero clinical object touches**), enforce RLS on every Anthariksha table, and use explicit `set search_path = public` on every `SECURITY DEFINER` function. However, full line-by-line inspection uncovered **five concrete security/integrity defects (`E3-01` through `E3-05`)** that must be fixed in **E4** before executing migrations on `uygidabjpzbcmmgwnrku`.

---

## 2. Files Inspected & Dependency Execution Order

Validated strict execution sequence for empty Staging Postgres `17.12.0.002`:

1. `supabase/SETUP_ALL.sql` (`818` lines) — Creates `pgcrypto`, `is_admin()`, `handle_new_user()`, `16` core tables (`profiles`, `treks`, `bookings`, `audit_log`, `gallery_images`, `nearby_places`, `testimonials`, `homepage_settings`, `batches`, `park_info`, `park_trails`, `park_wildlife`, `announcements`, `social_links`, `terms_documents`, `trek_guidelines`), `3` public image buckets + `4` `storage.objects` policies, `28` treks, `6` weekend batches, indexes, and `supabase_realtime` registration.
2. `supabase/UPGRADE_PLATFORM.sql` (`150` lines) — Depends on `SETUP_ALL.sql` (`treks`, `is_admin()`); adds `trip_categories`, `planning_requests`, `contact_messages`, `treks.badge`, `treks.rating`, and realtime publication entries.
3. `supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql` (`751` lines) — Depends on `SETUP_ALL.sql` (`profiles`, `bookings`, `treks`, `is_admin()`); extends `profiles` & `bookings`, installs `trg_profiles_guard` & `trg_bookings_guard`, adds `coupons`, `coupon_redemptions`, `preview_booking_pricing()`, and `submit_booking_with_coupon()`.
4. `supabase/migrations/20261126_stage4_privacy_consent_compliance.sql` (`306` lines) — Depends on `auth.users`, `SETUP_ALL.sql`, and `Stage 3` (`profiles`, `bookings`, `is_admin()`); creates `user_legal_acceptances`, `user_marketing_preferences`, `marketing_suppression_list`, `cookie_consent_logs`, `guardian_consents`, `privacy_requests`, `compliance_settings`, `unsubscribe_marketing_email()`, and `export_my_data()`.
5. `supabase/migrations/20261126_stage5_public_cms_architecture.sql` (`378` lines) — Depends on `SETUP_ALL.sql` (`treks`, `gallery_images`, `testimonials`, `is_admin()`); creates `site_settings`, `destinations`, `trek_pricing`, `trek_images`, `trek_itinerary_days`, `faqs`, `homepage_sections`, `promotional_banners`, extends `treks`/`gallery_images`/`testimonials`, updates `treks_public_read` & `testimonials_public_read`, and registers realtime.
6. `supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql` (`1067` lines) — Depends on `SETUP_ALL.sql`, `UPGRADE_PLATFORM.sql`, and `Stages 3–5`; revokes `handle_new_user()` client execute, adds `admin_role_assignments`, `has_admin_role()`, `visual_pages`, `content_revisions`, `publish_requests`, `trg_publish_requests_guard`, `fn_apply_revision_payload()`, `approve_publish_request()`, `restore_content_revision()`, `site_themes`, `privileged_sessions`, `open_privileged_session()`, `validate_privileged_session()`, `revoke_privileged_session()`, `security_incidents`, `email_settings`, `email_templates`, `email_delivery_logs`, `cloud_migration_plans`, `backup_policies`, `backup_records`, `inspect_database_readiness()`, and Section 7 split RLS overrides.

*Legacy `supabase/schema*.sql` (`12` historical files) are superseded by `SETUP_ALL.sql` + `UPGRADE_PLATFORM.sql` and must NOT be run on Staging.*

---

## 3. Clinical Isolation & Destructive SQL Proof

1. **Clinical Application Isolation (`0` hits):** Verified by reading all 6 SQL scripts and pattern scanning: zero references to `attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`, or `public.fn_attendance_audit()`. Stage 6 Section 0 only touches `public.handle_new_user()`.
2. **Destructive SQL Scan:**
   - `DROP TABLE`, `DROP SCHEMA`, `TRUNCATE`, `DROP COLUMN`, `ALTER COLUMN TYPE`: **`0`** occurrences across all 6 files.
   - `DELETE` statements: **`0`** occurrences.
   - `DROP POLICY IF EXISTS` & `DROP TRIGGER IF EXISTS`: used solely before immediate idempotent `CREATE POLICY` / `CREATE TRIGGER` replacements on Anthariksha-owned tables.
   - `DROP CONSTRAINT IF EXISTS gallery_images_media_type_check` (`SETUP_ALL.sql:187`): immediately re-adds `check (media_type in ('image', 'video'))`.
   - **Operational Re-Run Caveat (`P2`):** `SETUP_ALL.sql:606-618` runs `treks ... on conflict (id) do update`, overwriting live `price`, `name`, `tag`, `difficulty`, and `display_order` if re-run after CMS edits. Therefore `SETUP_ALL.sql` must run **once** for baseline provisioning only.

---

## 4. Security & Integrity Defects Discovered Requiring E4 Remediation

| ID | Severity | File & Lines | Confirmed Defect | Required E4 Fix |
|---|---|---|---|---|
| **E3-01** | **P0** | `Stage 3:538-558` (`submit_booking_with_coupon`) | `SECURITY DEFINER` idempotency lookup `where client_request_id = p_client_request_id` does not check `user_id`. Because execute is granted to `anon, authenticated`, any caller passing another user's `p_client_request_id` UUID can read that booking's `booking_ref`, `status`, and pricing fields. | Enforce `v_existing.user_id is not distinct from v_user_id` before returning the idempotent record (raise `42501` if a different caller attempts to replay someone else's `client_request_id`). |
| **E3-02** | **P0** | `SETUP_ALL.sql:27-36`, `Stage 3`, `Stage 6` (`is_admin()` & legacy policies) | `public.is_admin()` checks only `role = 'admin'`, ignoring `profiles.account_status = 'suspended'` (Stage 3) and `admin_role_assignments` (`is_active`, `role_key = 'read_only_auditor'`, Stage 6). Consequently, suspended admins and `read_only_auditor` / deactivated admins retain write/delete rights on `bookings`, `batches`, `announcements`, `gallery_images`, `testimonials`, `coupon_redemptions`, `planning_requests`, `contact_messages`, `trip_categories`, `park_*`, `storage.objects`, and trigger bypasses (`fn_profiles_guard`, `fn_bookings_guard`). | Update `public.is_admin()` in Stage 3 to check `account_status = 'active'`, update `public.is_admin()` in Stage 6 to require active non-`read_only_auditor` `admin_role_assignments`, and add split `SELECT` (`has_admin_role(null)`) + writer-only `FOR ALL` policies in Stage 6 Section 7 for all Stage 1–3 tables and `storage.objects`. |
| **E3-03** | **P1** | `Stage 6:586-600` (`open_privileged_session`) & `468-488` (`restore_content_revision`) | `open_privileged_session` only enforces `aal2` if verified TOTP factors exist, ignoring `admin_role_assignments.require_mfa = true` (mismatching Edge `authz.ts`). Also `restore_content_revision` allows `finance_admin` / `content_admin` to restore `'site_theme'` or `'site_settings'` snapshots without per-entity role checks or verifying `aal2` on the `privileged_sessions` row. | Enforce `(v_require_mfa or v_has_verified_mfa) and v_aal <> 'aal2'` in `open_privileged_session`; check `aal2` when `require_mfa = true` and restrict `site_theme` restores to `'super_admin'` (matching `site_themes_super_write`) inside `restore_content_revision`. |
| **E3-04** | **P1** | `Stage 6:366` (`fn_apply_revision_payload`) & `407-440` (`approve_publish_request`) | `fn_apply_revision_payload` `'treks'` write-back uses `coalesce(v_offer, offer_price)`, preventing rollback/publishing from clearing a trek's `offer_price` back to `NULL`. Also `approve_publish_request` allows `'finance_admin'` to dual-approve `'site_theme'` requests and does not reject re-approving `'rejected'` requests. | Use `case when p_payload ? 'offer_price' then v_offer else offer_price end`, block `approve_publish_request` on terminal `'rejected'`/`'published'`/`'rolled_back'` requests, and exclude `'finance_admin'` from approving `'site_theme'` requests. |
| **E3-05** | **P1** | `SETUP_ALL.sql:535-567` (Storage buckets & RLS) | `SETUP_ALL.sql` creates buckets without SQL-level `file_size_limit` / `allowed_mime_types` and uses `public.is_admin()` on `storage.objects`. If SQL permissions skip the `do $$` block, zero storage RLS policies exist on Staging (`verified earlier in Phase C: storage_policies = []`). | Harden `storage.buckets` (`5242880` bytes, `jpeg/png/webp`) and `storage.objects` policies (`Public images read`, `Admin images write/update/delete` scoped to `has_admin_role(array['super_admin', 'content_admin'])`) inside Stage 6 safely (with `insufficient_privilege` handler) + verify explicitly in E5/E6. |

---

## 5. Transaction, Idempotency & Security Checklist Summary

- **Extensions:** `pgcrypto` (Stage 1) — already installed on Staging `uygidabjpzbcmmgwnrku`.
- **SECURITY DEFINER Functions:** `is_admin`, `handle_new_user` (execute revoked from `public/anon/authenticated` in Stage 6), `preview_booking_pricing`, `submit_booking_with_coupon`, `unsubscribe_marketing_email`, `export_my_data`, `has_admin_role`, `fn_apply_revision_payload` (execute revoked), `approve_publish_request`, `restore_content_revision`, `open_privileged_session`, `validate_privileged_session`, `revoke_privileged_session`, `inspect_database_readiness` — **all** specify `set search_path = public`.
- **Direct REST Protections:**
  - `profiles` updates guarded by `trg_profiles_guard` (`role`, `account_status`, `id`, `email`, `auth_provider` locked for non-admins).
  - `bookings` direct inserts sanitized by `trg_bookings_guard` (`status = 'new'`, `payment_status = 'enquiry'`, pricing/coupon fields nulled unless via `submit_booking_with_coupon` RPC transaction-local `anth.via_rpc = '1'`).
  - `publish_requests` guarded by `trg_publish_requests_guard` (`submitted_by = auth.uid()`, `approved_by = null`, `status = 'pending_approval'`, `requires_dual_approval` forced server-side for high-risk entities, direct REST `UPDATE` rejected without `anth.via_publish_rpc = '1'`).
- **Bootstrap Security:** Stage 6 bootstrap inserts `'super_admin'` only for existing `profiles.role = 'admin' and account_status = 'active'`; empty Staging (`0` users) requires explicit controlled Staging bootstrap in E5, unreachable from public signup (`handle_new_user()` forces default `'user'`).

**Next Gate:** Apply **E4** fixes to `Stage 3` & `Stage 6`, add regression assertions in `scripts/test_p0_remediation.mjs`, compute checksums, re-verify (`GO`), and document in `docs/enterprise/36_SQL_REMEDIATION_AND_REVIEW.md` before executing **E5** on `uygidabjpzbcmmgwnrku`.
