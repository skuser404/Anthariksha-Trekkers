-- =============================================================================
-- 120R — State Tourism Itinerary Approval Workflow Rollback
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NOTE  : Destructive to values stored in public.itineraries.itinerary_status.
--         Leaves approved_by / approved_at intact for audit trail unless
--         explicitly cleared by the owner.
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
    raise exception 'ABORTED (step 120R, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
end $$;

drop function if exists public.admin_set_state_itinerary_status(text, text, text);
drop index if exists public.itineraries_approval_status_idx;
alter table if exists public.itineraries
  drop constraint if exists itineraries_itinerary_status_chk;
alter table if exists public.itineraries
  drop column if exists itinerary_status;

notify pgrst, 'reload schema';

commit;
