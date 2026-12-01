# Database Migration Safety & Dependency Report (`Stages 3–6`)

**Updated:** 2026-11-26  
**Target Database:** `nyeuhreixmpajemmhhwb` (PostgreSQL `17.11.0.003`, `26` existing live tables)  
**Execution Status:** **PENDING OWNER APPROVAL** (`Stages 3–6` NOT yet executed remotely)

---

## 1. Unrelated Clinical Application Isolation Verification

Verified directly against live `pg_proc`, `pg_tables`, `pg_policies`, and `information_schema.triggers`:

1. **The 7 Unrelated Clinical Rotation / Attendance Tables:**
   - Tables: `attendance_audit`, `attendance_logs`, `extension_completion_logs`, `institution_holidays`, `rotation_extensions`, `rotation_schedule_import_rows`, `rotation_schedule_imports`.
   - Zero foreign keys connect these 7 tables to any Anthariksha table (`0` live rows).
2. **`fn_attendance_audit()` Remediated Out of Stage 6:**
   - Verified `public.fn_attendance_audit()` is called strictly by trigger `trg_attendance_audit` on `public.attendance_logs`.
   - **Remediation Applied:** Removed `revoke all on function public.fn_attendance_audit()` from [`20261126_stage6_enterprise_admin_control_centre.sql`](../../supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql). Static regex scan across all 4 migrations confirms `fn_attendance_audit` appears **0 times**.
   - Stage 6 now revokes direct PostgREST `EXECUTE` solely on `public.handle_new_user()` (preserving its PostgreSQL `on_auth_user_created` trigger behavior on `auth.users`).

---

## 2. Static Migration Audit (`Stages 3, 4, 5, 6`)

Automated verification on `2026-11-26` confirmed all 4 migration files contain zero unguarded `CREATE TABLE` statements without `IF NOT EXISTS` and zero destructive table drops:

| Migration File | Order | Dependencies | `CREATE TABLE` Safety | Pre-Execution Hardening Added | Notes |
|---|---|---|---|---|---|
| [`20261126_stage3_profiles_bookings_coupons.sql`](../../supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql) | **1st** | `profiles`, `bookings`, `treks`, `is_admin()` | `IF NOT EXISTS` (`28,048 B`) | Verified safe `handle_new_user()`, `fn_profiles_guard`, `fn_bookings_guard`, coupon RPCs | Live `treks` has `0` rows; seed `treks` rows before live booking coupon tests. |
| [`20261126_stage4_privacy_consent_compliance.sql`](../../supabase/migrations/20261126_stage4_privacy_consent_compliance.sql) | **2nd** | `auth.users`, `profiles`, `bookings`, `is_admin()` | `IF NOT EXISTS` (`13,710 B`) | `privacy_requests_request_type_check` aligned with `PrivacyDashboardPage.jsx` | Additive only. |
| [`20261126_stage5_public_cms_architecture.sql`](../../supabase/migrations/20261126_stage5_public_cms_architecture.sql) | **3rd** | `treks`, `gallery_images`, `testimonials`, `is_admin()` | `IF NOT EXISTS` (`17,413 B`) | Safe additive schema + moderation policies | **Caution:** Pre-existing `testimonials` default to `'pending'`, hiding unapproved testimonials until Admin approves them. |
| [`20261126_stage6_enterprise_admin_control_centre.sql`](../../supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql) | **4th** | `profiles`, `audit_log`, `auth.users`, Stages 3–5 | `IF NOT EXISTS` (`36,307 B`) | Added `fn_publish_requests_guard`, `fn_apply_revision_payload`, `restore_content_revision`, `aal2` check in `open_privileged_session()`, `validate_privileged_session()`, `revoke_privileged_session()`, removed `fn_attendance_audit` touch | Enforce `requires_dual_approval` + status transitions server-side; executes transactional payload write-back cleanly on approval & rollback. |

---

## 3. Recommended Execution & Rollback Checklist (Upon Owner Approval)

1. Take an explicit backup (`pg_dump` / Supabase backup) of `nyeuhreixmpajemmhhwb`.
2. Execute SQL in strict order: Stage 3 -> Stage 4 -> Stage 5 -> Stage 6.
3. Verify post-run integrity: confirm `trg_attendance_audit` untouched, `handle_new_user()` trigger active, `select public.inspect_database_readiness()`, and verify `publish_requests` rejects forged `status = 'published'` inserts via PostgREST.
4. Rollback strategy: Stage 3–6 changes are additive (new tables/columns/triggers). Rollback scripts remain `DROP TRIGGER IF EXISTS` / `DROP FUNCTION IF EXISTS` / `DROP TABLE IF EXISTS` for Stage 3–6 objects before production traffic writes data.
