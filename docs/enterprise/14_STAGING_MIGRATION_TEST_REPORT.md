# Staging Migration Validation & Parity Test Report

**Prepared:** 2026-11-26  
**Staging Execution Status:** **NOT EXECUTED — BLOCKED PENDING STAGING PROJECT PROVISIONING & OWNER APPROVAL**  
**Production Safety Status:** `nyeuhreixmpajemmhhwb` remains completely untouched (zero DDL/DML changes executed).

---

## 1. Critical Pre-Staging Baseline Discovery (Schema Parity)

An empty Supabase project does **not** initially contain `public.profiles`, `public.bookings`, `public.treks`, `public.gallery_images`, `public.testimonials`, `public.audit_log`, or `public.is_admin()`. Therefore, migrating an isolated Staging project requires applying baseline scripts **before** Stage 3:

| Step | SQL Script Path | Role in Staging Provisioning | Live Staging Result |
|---:|---|---|---|
| **0a** | [`supabase/SETUP_ALL.sql`](../../supabase/SETUP_ALL.sql) | Creates baseline Phase 1/2 schema (`profiles`, `treks`, `bookings`, `batches`, `gallery_images`, `testimonials`, `audit_log`, `is_admin()`, `handle_new_user()`) | **Pending Staging Project** |
| **0b** | [`supabase/UPGRADE_PLATFORM.sql`](../../supabase/UPGRADE_PLATFORM.sql) | Creates `trip_categories` (15 defaults), `planning_requests`, `contact_messages`, `treks` badges/offers | **Pending Staging Project** |
| **1** | [`supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql`](../../supabase/migrations/20261126_stage3_profiles_bookings_coupons.sql) | Extends `profiles`/`bookings`, creates `coupons` + `coupon_redemptions`, adds guards & booking/coupon RPCs (`28,048 B`) | **Pending Staging & Approval** |
| **2** | [`supabase/migrations/20261126_stage4_privacy_consent_compliance.sql`](../../supabase/migrations/20261126_stage4_privacy_consent_compliance.sql) | Creates `7` DPDP/privacy tables, `unsubscribe_marketing_email`, `export_my_data` (`13,710 B`) | **Pending Staging & Approval** |
| **3** | [`supabase/migrations/20261126_stage5_public_cms_architecture.sql`](../../supabase/migrations/20261126_stage5_public_cms_architecture.sql) | Creates `8` CMS tables, extends `treks`/`gallery_images`/`testimonials`, registers `supabase_realtime` (`17,413 B`) | **Pending Staging & Approval** |
| **4** | [`supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql`](../../supabase/migrations/20261126_stage6_enterprise_admin_control_centre.sql) | Hardens `handle_new_user()` ONLY (`0` clinical refs), creates `13` enterprise tables, `9` functions, dual-approval trigger, MFA `aal2` gate & Stage 3–5 RBAC policies (`38,404 B`) | **Pending Staging & Approval** |

> **Stop-on-Error Rule:** Each script must execute one at a time via `psql -v ON_ERROR_STOP=1` or Supabase SQL Editor / MCP `apply_migration`. Never proceed to the next script if any constraint, trigger, or RLS check fails.

---

## 2. Per-Migration Post-Execution Verification Queries (To Execute on Staging)

Run these read-only verification checks immediately after each migration in Staging and record exact observed outputs here once executed:

```sql
-- A. Verify all public tables have RLS enabled (relrowsecurity = true)
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- B. Verify Stage 3–6 functions & exact execution grants (no anon execute on privileged RPCs)
select p.proname, p.prosecdef,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
       has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'is_admin', 'handle_new_user', 'has_admin_role',
    'preview_booking_pricing', 'submit_booking_with_coupon',
    'unsubscribe_marketing_email', 'export_my_data',
    'fn_publish_requests_guard', 'fn_apply_revision_payload',
    'approve_publish_request', 'restore_content_revision',
    'open_privileged_session', 'validate_privileged_session',
    'revoke_privileged_session', 'inspect_database_readiness'
  )
order by p.proname;

-- C. Verify active triggers & foreign keys
select event_object_table, trigger_name, action_timing, string_agg(event_manipulation, ', ') as events
from information_schema.triggers
where trigger_schema in ('public', 'auth')
group by 1, 2, 3
order by 1, 2;
```

---

## 3. Production vs. Expected Staging Parity Differences

| Dimension | Production (`nyeuhreixmpajemmhhwb`) Today | Target Staging Project (Once Created & Migrated) | Parity Action Needed |
|---|---|---|---|
| **Unrelated Clinical App** | Contains `7` clinical rotation/attendance tables + `fn_attendance_audit()` | Will **not** contain clinical tables (Stage 6 leaves `fn_attendance_audit` untouched anyway) | Expected environment difference (Anthariksha-only staging DB). |
| **Migration Schema State** | Pre-Stage 3 baseline (`19` Anthariksha tables live, `0` Edge Functions) | `SETUP_ALL` + `UPGRADE_PLATFORM` + **Stages 3–6** + `admin-secure-ops` | Cutover will close this schema gap after staging sign-off. |
| **Customer & Booking Data** | Live customer `bookings`, `profiles` (`2` rows), `planning_requests` | Synthetic dummy treks, test coupons (`STAGE10`), synthetic users ONLY | **Zero production PII permitted in staging.** |
| **Testimonials Default Moderation** | `testimonials_public_read` shows `is_published = true` | Stage 5 sets `moderation_status = 'approved'` required (`'pending'` default on old rows) | Pre-announce & review `testimonials` approval SQL during prod cutover. |
| **Auth Protections** | `auth_leaked_password_protection: WARN` (currently disabled) | Enable HaveIBeenPwned + Admin TOTP MFA + Google OAuth staging URIs | Must also enable on `nyeuhreixmpajemmhhwb` at cutover. |

---

## 4. Production Go / No-Go Decision

**NO-GO for Production Migration** — Staging execution (`Stages 3–6`, advisor audit, triggers/constraints/indexes check) has `0` live DB test runs completed yet.
