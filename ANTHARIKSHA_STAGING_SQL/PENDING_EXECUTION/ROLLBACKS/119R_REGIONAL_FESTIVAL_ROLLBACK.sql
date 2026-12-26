-- ============================================================================
-- 119R_REGIONAL_FESTIVAL_ROLLBACK.sql
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NOTE  : Destructive to rows stored in public.site_regional_festivals.
-- ============================================================================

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
    raise exception 'ABORTED (step 119R, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
end $$;

drop function if exists public.admin_delete_site_regional_festival(text);
drop function if exists public.admin_upsert_site_regional_festival(jsonb);
drop table if exists public.site_regional_festivals;
commit;
