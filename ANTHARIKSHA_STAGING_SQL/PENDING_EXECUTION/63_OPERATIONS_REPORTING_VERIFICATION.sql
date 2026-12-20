-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION (no changes)
-- SCRIPT         : 63_OPERATIONS_REPORTING_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING (<staging-ref>), after step 62.
-- Every row must say PASS.
-- ============================================================================

with checks(check_name, ok) as (
  select 'RP-01 reporting functions exist',
         to_regprocedure('public.admin_dashboard_summary(date,date)') is not null
         and to_regprocedure('public.admin_report(text,date,date,integer)') is not null
  union all
  select 'RP-02 visitors cannot run reports',
         not has_function_privilege('anon', 'public.admin_dashboard_summary(date,date)', 'execute')
         and not has_function_privilege('anon', 'public.admin_report(text,date,date,integer)', 'execute')
  union all
  select 'RP-03 reports are security definer, read-only (stable) and use a fixed search path',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('admin_dashboard_summary', 'admin_report')
             and p.prosecdef and p.provolatile = 's'
             and array_to_string(p.proconfig, ',') like '%search_path=pg_catalog, pg_temp%') = 2
  union all
  select 'RP-04 reports check booking view permission before reading',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('admin_dashboard_summary', 'admin_report')
             and p.prosrc like '%fn_can_view_ticketing()%') = 2
  union all
  select 'RP-05 the range helper is not callable from the browser',
         not has_function_privilege('authenticated', 'public._report_range(date,date)', 'execute')
)
select check_name, case when ok then 'PASS' else 'FAIL' end as result from checks order by 1;
