-- =============================================================================
-- STEP 77 — Verify step 76 (READ-ONLY; STAGING)
-- =============================================================================
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with checks as (
  select 'RPT-01' id, 'Report, export and dashboard functions exist' item,
    case when to_regprocedure('public.admin_operations_report(text, date, date, integer)') is not null
          and to_regprocedure('public.admin_export_report(text, date, date)') is not null
          and to_regprocedure('public.admin_report_catalogue()') is not null
          and to_regprocedure('public.admin_dashboard_operations_summary()') is not null
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'RPT-02', 'Step 62 report functions still present (passed through, not replaced)',
    case when to_regprocedure('public.admin_report(text, date, date, integer)') is not null
          and to_regprocedure('public.admin_dashboard_summary(date, date)') is not null
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'RPT-03', 'Visitors cannot run reports or exports; helpers are internal',
    case when not has_function_privilege('anon', 'public.admin_operations_report(text, date, date, integer)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_export_report(text, date, date)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_dashboard_operations_summary()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._csv_cell(jsonb)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._report_catalogue()', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'RPT-04', 'Catalogue lists 20 reports; personal-data reports are flagged',
    case when jsonb_array_length(public._report_catalogue()) = 20
          and (select count(*) from jsonb_array_elements(public._report_catalogue()) e where (e ->> 'personal_data')::boolean) = 2
         then 'PASS' else 'FAIL' end,
    (select string_agg(e ->> 'key', ', ') from jsonb_array_elements(public._report_catalogue()) e where (e ->> 'personal_data')::boolean)
  union all
  select 'RPT-05', 'Spreadsheet formula injection is neutralised in exports',
    case when public._csv_cell('"=HYPERLINK(1)"'::jsonb) = '"''=HYPERLINK(1)"' and public._csv_cell('"a\"b"'::jsonb) = '"a""b"'
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'RPT-06', 'Who can export (INFO): roles holding bookings.export or analytics.export', 'INFO',
    coalesce((select string_agg(distinct role_key || ':' || permission_key, ', ')
                from public.admin_role_permissions where permission_key in ('bookings.export', 'analytics.export')), 'none')
      || ' (super_admin always)'
  union all
  select 'RPT-07', 'Exports recorded in the audit log (INFO)', 'INFO',
    (select format('%s exports', count(*)) from public.audit_log where action = 'report.exported')
)
select id, item, status, detail from checks order by id;
