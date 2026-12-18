-- =============================================================================
-- STEP 76R — Roll back step 76 (reports, dashboard counts, exports) — STAGING ONLY
-- =============================================================================
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Effect:      drops the step 76 functions. Step 62 reports (admin_report, admin_dashboard_summary)
--              are not touched. Audit rows of past exports stay in the audit log.
-- Destructive: no (functions only; no data). Safe to re-run.
-- Run 76R before 74R, 72R or 70R.
-- =============================================================================

begin;

drop function if exists public.admin_dashboard_operations_summary();
drop function if exists public.admin_export_report(text, date, date);
drop function if exists public.admin_operations_report(text, date, date, integer);
drop function if exists public.admin_report_catalogue();
drop function if exists public._csv_cell(jsonb);
drop function if exists public._report_catalogue();

do $$
begin
  if to_regprocedure('public.admin_export_report(text, date, date)') is not null then
    raise exception 'STEP76R POST-CHECK: step 76 functions are still present.';
  end if;
  if to_regprocedure('public.admin_report(text, date, date, integer)') is null then
    raise exception 'STEP76R POST-CHECK: the step 62 report function is missing.';
  end if;
  raise notice 'STEP76R_OK';
end $$;

commit;
