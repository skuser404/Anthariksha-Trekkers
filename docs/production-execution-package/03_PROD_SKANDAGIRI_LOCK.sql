-- =============================================================================
-- 03_PROD_SKANDAGIRI_LOCK.sql — NOT APPROVED (SEPARATE OWNER APPROVAL REQUIRED)
-- TARGET PROJECT : nyeuhreixmpajemmhhwb (Anthariksha Trekkers PRODUCTION ONLY)
-- PRECONDITIONS  : 1) Staging QA passed. 2) Verified backup/PITR recorded.
--                  3) 01_PROD_READ_ONLY_PRECHECK.sql output SAVED.
--                  4) Explicit written Production owner approval.
-- PURPOSE        : Enforce owner-approved COMING SOON lock on Skandagiri.
--                  Never auto-reopens on July 1. Zero impact on unrelated treks.
-- ROLLBACK       : 05_PROD_ROLLBACK_TEMPLATE.sql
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
  if v_prod_cnt = 0 then
    raise exception 'ABORTED (zero changes): Production marker tables NOT found. Do not run Production script on Staging!';
  end if;
end $$;

do $$
begin
  update public.treks
  set availability_status = 'coming_soon',
      is_open = false,
      bookable = false,
      price = null,
      offer_price = null,
      best_season = 'Upcoming — Dates TBA',
      tag = 'Coming soon. Sunrise above the clouds, 60 km from Bangalore.'
  where id in ('skandagiri', 'skandagiri-trek-bangalore')
     or slug in ('skandagiri', 'skandagiri-trek-bangalore');

  if to_regclass('public.trek_pricing') is not null then
    update public.trek_pricing
    set availability_status = 'coming_soon',
        is_active = false
    where trek_id in ('skandagiri', 'skandagiri-trek-bangalore');
  end if;
end $$;

commit;
