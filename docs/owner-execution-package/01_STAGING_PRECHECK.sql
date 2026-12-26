-- =============================================================================
-- 01_STAGING_PRECHECK.sql — STRICTLY READ-ONLY DIAGNOSTIC
-- TARGET PROJECT : uygidabjpzbcmmgwnrku (Anthariksha Trekkers STAGING ONLY)
-- MODE           : SELECT-only. Zero mutations. Zero customer PII returned.
-- =============================================================================

-- 1. Production safety check (must be 0 on Staging; STOP immediately if > 0!)
select
  '01_staging_identity_check' as check_name,
  count(*)::integer as prod_marker_tables_found,
  (count(*) = 0) as safe_is_staging
from pg_catalog.unnest(array[
  'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
  'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
]) t
where pg_catalog.to_regclass('public.' || t) is not null;

-- 2. Inspect public.site_settings contact fields
select '02_site_settings' as source_table, id, support_phone, whatsapp_phone
from public.site_settings
where id = 1;

-- 3. Inspect public.homepage_settings whatsapp_phone (if table exists)
select '03_homepage_settings' as source_table, id, whatsapp_phone
from public.homepage_settings
where to_regclass('public.homepage_settings') is not null and id = 1;

-- 4. Inspect public.social_links phone & whatsapp rows
select '04_social_links' as source_table, id, platform, label, url, handle, is_active
from public.social_links
where platform in ('phone', 'whatsapp')
order by platform, id;

-- 5. Inspect public.business_invoice_settings support_phone
select '05_business_invoice_settings' as source_table, id, support_phone, support_email
from public.business_invoice_settings
where to_regclass('public.business_invoice_settings') is not null and id = 1;

-- 6. Inspect public.seasonal_campaigns contact_phone (all rows)
select '06_seasonal_campaigns' as source_table, id, slug, title, contact_phone, status, is_enabled
from public.seasonal_campaigns
order by display_order, slug;

-- 7. Count public.trek_departures holding old emergency_contact (no PII)
select
  '07_trek_departures_old_phone_count' as source_table,
  count(*)::integer as rows_with_99027
from public.trek_departures
where regexp_replace(coalesce(emergency_contact, ''), '\D', '', 'g') like '%9902704361%';

-- 8. Inspect Skandagiri rows in public.treks & public.trek_pricing (SAVE OUTPUT as rollback snapshot!)
select '08_treks_skandagiri' as source_table, id, slug, name, availability_status, is_open, bookable, price, offer_price, best_season, tag
from public.treks
where id in ('skandagiri', 'skandagiri-trek-bangalore') or slug like '%skandagiri%';

select '09_trek_pricing_skandagiri' as source_table, id, trek_id, tier_key, availability_status, original_price_paise, selling_price_paise, is_active
from public.trek_pricing
where trek_id in ('skandagiri', 'skandagiri-trek-bangalore');

-- 9. Check whether Step 114 trigger is already installed
select
  '10_skandagiri_trigger' as check_name,
  (to_regprocedure('public.fn_block_unbookable_trek_enquiries()') is not null) as trigger_fn_exists;

-- 10. Check for ANY Kaiwara or Skandagiri enquiries/bookings around 2027-01-01 (COUNTS ONLY — ZERO PII)
select
  '11_enquiries_skandagiri_kaiwara_counts' as check_name,
  case
    when lower(coalesce(trek_id, '') || ' ' || coalesce(trek_name, '')) like '%kaiwara%' then 'kaiwara'
    else 'skandagiri'
  end as matched_place,
  count(*)::integer as total_rows,
  count(*) filter (where departure_date = date '2027-01-01')::integer as jan1_2027_rows
from public.booking_enquiries
where lower(coalesce(trek_id, '') || ' ' || coalesce(trek_name, '')) similar to '%(skandagiri|kaiwara)%'
group by 2;

select
  '12_planning_requests_skandagiri_kaiwara_counts' as check_name,
  count(*)::integer as total_rows,
  count(*) filter (where start_date <= date '2027-01-01' and coalesce(end_date, start_date) >= date '2027-01-01')::integer as overlaps_jan1_2027
from public.planning_requests
where lower(coalesce(destination, '') || ' ' || coalesce(special_request, '')) similar to '%(skandagiri|kaiwara)%';
