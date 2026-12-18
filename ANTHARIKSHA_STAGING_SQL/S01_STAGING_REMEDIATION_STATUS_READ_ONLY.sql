-- ============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- CLASSIFICATION : READ_ONLY STATUS CHECK (one SELECT statement; changes nothing)
-- SCRIPT         : S01_STAGING_REMEDIATION_STATUS_READ_ONLY.sql
-- TARGET         : Anthariksha Trekkers STAGING (project uygidabjpzbcmmgwnrku).
-- PURPOSE        : Shows whether the consolidated-remediation steps 78, 80 and 82 are installed,
--                  and whether staging has the latest step 74 grievance function (finding CD-13).
--                  Run it before and after each step.
-- HOW TO RUN     : Supabase Dashboard → staging project (the URL must contain
--                  uygidabjpzbcmmgwnrku) → SQL Editor → New query → paste this file → Run.
-- SAFE OUTPUT    : Step numbers, yes/no flags and counts only. No names, e-mails, phone numbers,
--                  user ids, secrets or function bodies.
-- ============================================================================
with
s78 as (
  select exists (select 1 from pg_trigger
                  where tgname = 'trg_bookings_custom_trip_guard' and tgrelid = 'public.bookings'::regclass) as trigger_present,
         exists (select 1 from pg_constraint
                  where conname = 'bookings_trip_identified' and conrelid = 'public.bookings'::regclass) as check_present,
         not (select attnotnull from pg_attribute
               where attrelid = 'public.bookings'::regclass and attname = 'trek_id') as trek_id_nullable
),
s80 as (
  select not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'audit_log'
                      and policyname = 'audit_admin_read') as old_audit_policy_gone,
         exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles'
                  and policyname = 'profiles_admin_read' and qual like '%has_admin_permission%') as profiles_by_permission
),
s82 as (
  select count(*) filter (where policyname in ('coupons_admin_write', 'coupon_redemptions_admin_write')) as old_write_policies
    from pg_policies where schemaname = 'public' and tablename in ('coupons', 'coupon_redemptions')
),
s74 as (
  select (select position('v_received' in p.prosrc) > 0 from pg_proc p
           where p.oid = to_regprocedure('public.admin_log_grievance_on_behalf(jsonb)')) as has_fix
)
select '78' as step, 'Custom-trip tickets' as title,
       case when trigger_present and check_present and trek_id_nullable then 'INSTALLED'
            when not trigger_present and not check_present and not trek_id_nullable then 'NOT_INSTALLED'
            else 'PARTIAL — stop and review' end as status,
       format('trigger=%s check=%s trek_id_nullable=%s', trigger_present, check_present, trek_id_nullable) as detail
  from s78
union all
select '80', 'Admin read boundaries',
       case when old_audit_policy_gone and profiles_by_permission then 'INSTALLED'
            when not old_audit_policy_gone and not profiles_by_permission then 'NOT_INSTALLED'
            else 'PARTIAL — stop and review' end,
       format('old_audit_policy_gone=%s profiles_by_permission=%s', old_audit_policy_gone, profiles_by_permission)
  from s80
union all
select '82', 'Coupon write paths',
       case old_write_policies when 0 then 'INSTALLED' when 2 then 'NOT_INSTALLED' else 'PARTIAL — stop and review' end,
       format('old_write_policies=%s (0 after step 82, 2 before)', old_write_policies)
  from s82
union all
select '74', 'Grievance on-behalf deadlines use the received time (CD-13)',
       case when has_fix is null then 'STEP 74 NOT INSTALLED'
            when has_fix then 'LATEST'
            else 'OLDER VERSION — run 74 again, then 75' end,
       format('has_received_time_fix=%s', coalesce(has_fix::text, 'n/a'))
  from s74
order by 1;
