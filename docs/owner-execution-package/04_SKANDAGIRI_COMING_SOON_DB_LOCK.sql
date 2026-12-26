-- =============================================================================
-- 04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql — MODIFIES SKANDAGIRI ROWS ONLY
-- TARGET PROJECT : uygidabjpzbcmmgwnrku (Anthariksha Trekkers STAGING ONLY)
-- PURPOSE        : Permanently enforce owner-approved COMING SOON restriction
--                  on Skandagiri (zero active price, zero booking, no auto-reopen
--                  on July 1, no impact on unrelated treks).
-- =============================================================================

begin;

-- 0. Production safety abort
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
    raise exception 'ABORTED (zero changes): detected % Production marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
end $$;

-- 1. Lock public.treks rows for Skandagiri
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

-- 2. Lock public.trek_pricing rows for Skandagiri (never deletes audit history)
do $$
begin
  if to_regclass('public.trek_pricing') is not null then
    update public.trek_pricing
    set availability_status = 'coming_soon',
        is_active = false
    where trek_id in ('skandagiri', 'skandagiri-trek-bangalore');
  end if;
end $$;

-- 3. Remove Skandagiri from any active homepage seasonal campaign promotion if present (optional check)
--    Inspect first with SELECT before deleting anything; this script intentionally does NOT delete campaign rows.

commit;
