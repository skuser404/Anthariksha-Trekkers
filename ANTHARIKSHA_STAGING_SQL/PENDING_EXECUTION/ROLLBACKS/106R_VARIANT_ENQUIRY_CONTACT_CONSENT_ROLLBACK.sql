-- =============================================================================
-- STEP 106 ROLLBACK (RECONCILED) — Non-Destructive Safety Note
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NOTE  : Reconciled Step 106 only removes the erroneous 6-arg overload and
--         re-affirms least-privilege grants on Step 68's canonical 7-arg RPC.
--         It does NOT drop Step 68's canonical RPC or any consent records.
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
    raise exception 'ABORTED (step 106R, zero changes): detected % Production-only marker table(s).', v_prod_cnt;
  end if;
  raise notice 'Step 106R (reconciled): no objects dropped; Step 68 canonical 7-arg RPC and communication_consent_events remain intact.';
end $$;

notify pgrst, 'reload schema';

commit;
