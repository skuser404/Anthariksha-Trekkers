-- =============================================================================
-- STEP 113AV — Phase 3B / Phase 4 (Verification for Corrected 113A) Finance, Ops, Permits, KPIs & Notification Queue Verification (READ-ONLY)
-- =============================================================================
-- TARGET : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

with prod_markers as (
  select count(*)::integer as cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null
),
fin_perms as (
  select count(*)::integer as cnt
  from public.admin_permissions
  where permission_key in ('finance.view', 'finance.create', 'finance.edit', 'finance.approve', 'finance.export', 'finance.configure')
),
tbl_rls as (
  select count(*)::integer as enabled_cnt
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('expense_categories', 'trek_expenses', 'departure_permit_checks', 'notification_jobs')
    and c.relrowsecurity = true
),
cat_cnt as (
  select count(*)::integer as cnt from public.expense_categories
),
fn_check as (
  select count(*)::integer as cnt
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in (
      'has_finance_permission', 'admin_save_expense_category', 'admin_upsert_expense',
      'admin_decide_expense', 'admin_departure_profitability', 'admin_update_departure_permit',
      'admin_executive_dashboard_kpis'
    )
    and p.prosecdef = true
    and pg_catalog.array_to_string(p.proconfig, ', ') = 'search_path=pg_catalog, pg_temp'
    and not pg_catalog.has_function_privilege('anon', p.oid, 'execute')
    and pg_catalog.has_function_privilege('authenticated', p.oid, 'execute')
)
select '00_staging_identity'::text as check_name, '0 of 7 Production marker tables'::text as expected, format('%s of 7 present', cnt) as actual, (cnt = 0) as ok from prod_markers
union all
select '01_finance_permissions_seeded', '6 finance.* keys', format('%s of 6', cnt), (cnt = 6) from fin_perms
union all
select '02_tables_rls_enabled', '4 of 4 new tables with RLS', format('%s of 4', enabled_cnt), (enabled_cnt = 4) from tbl_rls
union all
select '03_expense_categories_seeded', '>= 9 configurable categories', format('%s rows', cnt), (cnt >= 9) from cat_cnt
union all
select '04_rpcs_hardened_secdef', '7 of 7 SECDEF, pg_catalog search_path, anon=false, auth=true', format('%s of 7', cnt), (cnt = 7) from fn_check
union all
select '05_separation_of_duties_finance_admin', 'finance_admin does NOT hold finance.approve',
  format('has_approve=%s', exists (select 1 from public.admin_role_permissions where role_key = 'finance_admin' and permission_key = 'finance.approve')::text),
  not exists (select 1 from public.admin_role_permissions where role_key = 'finance_admin' and permission_key = 'finance.approve')
union all
select '06_sensitive_finance_perms_super_admin_grant_only',
  '3 of 3 finance.{approve,export,configure} flagged super_admin_grant_only=true',
  format('%s of 3 flagged', (select count(*)::integer from public.admin_permissions where permission_key in ('finance.approve', 'finance.export', 'finance.configure') and super_admin_grant_only = true)),
  (select count(*) from public.admin_permissions where permission_key in ('finance.approve', 'finance.export', 'finance.configure') and super_admin_grant_only = true) = 3
order by check_name;
