-- =============================================================================
-- STEP 113AR — Rollback of Step 113A (Corrected) Phase 3B / Phase 4 Objects
-- =============================================================================
-- TARGET : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- WARNING: Drops trek_expenses, expense_categories, departure_permit_checks,
--          notification_jobs and finance.* permission entries ONLY if empty or
--          explicitly approved for rollback.
-- =============================================================================

begin;

do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 113AR, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
end $$;

drop function if exists public.admin_executive_dashboard_kpis(date, date, text, uuid);
drop function if exists public.admin_update_departure_permit(jsonb);
drop function if exists public.admin_departure_profitability(date, date, text, uuid);
drop function if exists public.admin_decide_expense(uuid, text, text);
drop function if exists public.admin_upsert_expense(jsonb);
drop function if exists public.admin_save_expense_category(jsonb);

-- Drop tables (and their dependent RLS policies) BEFORE dropping has_finance_permission().
drop table if exists public.notification_jobs;
drop table if exists public.departure_permit_checks;
drop table if exists public.trek_expenses;
drop table if exists public.expense_categories;

drop function if exists public.has_finance_permission(text);

delete from public.admin_role_permissions where permission_key like 'finance.%';
delete from public.admin_permissions where permission_key like 'finance.%';

notify pgrst, 'reload schema';

commit;
