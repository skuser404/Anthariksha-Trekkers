-- =============================================================================
-- 01_PROD_READ_ONLY_PRECHECK.sql — STRICTLY READ-ONLY (PRODUCTION ONLY)
-- TARGET PROJECT : nyeuhreixmpajemmhhwb (Anthariksha Trekkers PRODUCTION)
-- STATUS         : READY FOR READ-ONLY OWNER CHECK (ZERO MUTATIONS, ZERO PII)
-- SHARED DB NOTE : Never touches tables belonging to the co-hosted application.
-- =============================================================================

-- 1. Confirm you are connected to PRODUCTION (expect prod_marker_tables_found > 0; STOP if 0!)
select
  '01_prod_identity_check' as check_name,
  count(*)::integer as prod_marker_tables_found,
  (count(*) > 0) as confirmed_is_production
from pg_catalog.unnest(array[
  'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
  'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
]) t
where pg_catalog.to_regclass('public.' || t) is not null;

-- 2. Inspect Anthariksha business contact rows (SAVE ALL OUTPUTS as rollback baseline!)
select '02_site_settings' as source_table, id, support_phone, whatsapp_phone
from public.site_settings where id = 1;

select '03_social_links' as source_table, id, platform, label, url, handle, is_active
from public.social_links where platform in ('phone', 'whatsapp') order by platform, id;

-- 3. Inspect Skandagiri rows (SAVE OUTPUT as rollback baseline!)
select '04_treks_skandagiri' as source_table, id, slug, name, availability_status, is_open, bookable, price, offer_price, best_season, tag
from public.treks
where id in ('skandagiri', 'skandagiri-trek-bangalore') or slug like '%skandagiri%';

-- 4. Check which optional Anthariksha tables/functions exist on Production
select t as object_name, (pg_catalog.to_regclass('public.' || t) is not null) as exists
from pg_catalog.unnest(array[
  'homepage_settings', 'business_invoice_settings', 'seasonal_campaigns',
  'trek_departures', 'trek_pricing', 'booking_enquiries', 'planning_requests',
  'site_regional_festivals', 'itineraries', 'departure_permit_checks'
]) t;

select '05_step114_trigger_exists' as check_name,
       (to_regprocedure('public.fn_block_unbookable_trek_enquiries()') is not null) as installed;
