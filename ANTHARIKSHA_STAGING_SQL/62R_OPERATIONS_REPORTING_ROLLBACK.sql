-- ============================================================================
-- CLASSIFICATION : ROLLBACK — reverses step 62 (BEGIN..COMMIT)
-- SCRIPT         : 62R_OPERATIONS_REPORTING_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- Step 62 created functions only (no tables, no data), so the rollback drops exactly those.
-- ============================================================================

begin;
do $$
begin
  -- Step 76 passes nine reports through to admin_report(); step 78 replaces admin_report().
  if to_regprocedure('public.admin_operations_report(text, date, date, integer)') is not null then
    raise exception 'STEP62R: roll back step 76 first (76R).';
  end if;
  if exists (select 1 from pg_constraint where conrelid = 'public.bookings'::regclass and conname = 'bookings_trip_identified') then
    raise exception 'STEP62R: roll back step 78 first (78R).';
  end if;
end $$;
drop function if exists public.admin_report(text, date, date, integer);
drop function if exists public.admin_dashboard_summary(date, date);
drop function if exists public._report_range(date, date);
do $$ begin raise notice 'STEP62R_OK: reporting functions removed. No data was affected.'; end $$;
commit;
