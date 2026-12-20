-- =============================================================================
-- STEP 81 — Verify step 80 (READ-ONLY; STAGING)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with pol as (
  select tablename, policyname, cmd, qual from pg_policies where schemaname = 'public' and tablename in ('audit_log', 'profiles')
), checks as (
  select 'RB-01' id, 'Row level security is on for audit_log and profiles' item,
    case when (select relrowsecurity from pg_class where oid = 'public.audit_log'::regclass)
          and (select relrowsecurity from pg_class where oid = 'public.profiles'::regclass)
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'RB-02', 'audit_log is read only through audit.view (role-only policy removed)',
    case when not exists (select 1 from pol where tablename = 'audit_log' and policyname = 'audit_admin_read')
          and exists (select 1 from pol where tablename = 'audit_log' and policyname = 'audit_log_perm_select' and qual like '%has_admin_permission%audit%view%')
          and not exists (select 1 from pol where tablename = 'audit_log' and cmd in ('SELECT', 'ALL') and policyname not in ('audit_log_perm_select'))
         then 'PASS' else 'FAIL' end,
    (select string_agg(policyname || ':' || cmd, ', ') from pol where tablename = 'audit_log')
  union all
  select 'RB-03', 'Customer profiles need bookings.view; admin profiles also members.view; own profile unchanged',
    case when exists (select 1 from pol where tablename = 'profiles' and policyname = 'profiles_admin_read'
                        and qual like '%has_admin_permission%bookings%view%' and qual like '%members%view%' and qual not like '%has_admin_role%')
          and exists (select 1 from pol where tablename = 'profiles' and policyname = 'profiles_self_read')
         then 'PASS' else 'FAIL' end,
    (select string_agg(policyname || ':' || cmd, ', ') from pol where tablename = 'profiles')
  union all
  select 'RB-04', 'Roles that read the audit log by default (INFO; super_admin always)', 'INFO',
    coalesce((select string_agg(role_key, ', ' order by role_key) from public.admin_role_permissions where permission_key = 'audit.view'), 'none')
  union all
  select 'RB-05', 'Member-level audit.view overrides now honoured (INFO)', 'INFO',
    (select format('%s grant(s), %s deny(s)', count(*) filter (where effect = 'grant'), count(*) filter (where effect = 'deny'))
       from public.admin_member_permissions where permission_key = 'audit.view')
  union all
  select 'RB-06', 'Roles that read customer profiles by default (INFO; super_admin always)', 'INFO',
    coalesce((select string_agg(role_key, ', ' order by role_key) from public.admin_role_permissions where permission_key = 'bookings.view'), 'none')
)
select id, item, status, detail from checks order by id;
