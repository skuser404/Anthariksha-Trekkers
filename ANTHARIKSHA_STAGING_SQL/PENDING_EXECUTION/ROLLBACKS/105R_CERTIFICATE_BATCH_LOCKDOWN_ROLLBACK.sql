-- =============================================================================
-- STEP 105 ROLLBACK — Restores Step 101 trigger/FK/grant baseline (no data loss)
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

begin;

do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 105R, zero changes): detected % Production-only marker table(s).', v_prod_cnt;
  end if;
end $$;

drop trigger if exists trg_certificate_batch_items_approval_guard on public.certificate_batch_items;
drop function if exists public.fn_certificate_batch_items_approval_guard();
drop trigger if exists trg_certificate_batches_approval_guard on public.certificate_batches;
drop function if exists public.fn_certificate_batches_approval_guard();
alter table public.certificate_batch_items drop constraint if exists certificate_batch_items_review_id_fkey;
-- Note: do NOT re-grant unconstrained UPDATE on approval columns unless emergency revert to pre-105 is approved.

notify pgrst, 'reload schema';

commit;
