-- =============================================================================
-- 05_POST_EXECUTION_VERIFICATION.sql — STRICTLY READ-ONLY
-- TARGET PROJECT : uygidabjpzbcmmgwnrku (Anthariksha Trekkers STAGING ONLY)
-- PRECONDITION   : Run after 01_STAGING_PRECHECK.sql confirms tables exist
--                  and after 02_CONTACT_NUMBER_UPDATE.sql + 04_SKANDAGIRI_COMING_SOON_DB_LOCK.sql.
-- =============================================================================

-- 1. Contact number consistency check (all 6 tables updated by 02)
select 'site_settings' as tbl, support_phone, whatsapp_phone,
       (support_phone = '+91 91878 76375' and whatsapp_phone = '+919187876375') as ok
from public.site_settings where id = 1;

select 'homepage_settings' as tbl, whatsapp_phone,
       (whatsapp_phone = '+919187876375') as ok
from public.homepage_settings where id = 1;

select 'social_links' as tbl, platform, url, handle,
       case
         when platform = 'whatsapp' then (url = 'https://wa.me/919187876375' and handle = '+91 91878 76375')
         when platform = 'phone' then (url = 'tel:+919187876375' and handle = '+91 91878 76375')
         else true
       end as ok
from public.social_links
where platform in ('whatsapp', 'phone')
order by platform;

select 'business_invoice_settings' as tbl, support_phone,
       (support_phone = '+91 91878 76375') as ok
from public.business_invoice_settings where id = 1;

select 'seasonal_campaigns_old_phone_count' as tbl,
       count(*)::integer as old_phone_rows,
       (count(*) = 0) as ok
from public.seasonal_campaigns
where regexp_replace(coalesce(contact_phone, ''), '\D', '', 'g') like '%9902704361%';

select 'trek_departures_old_phone_count' as tbl,
       count(*)::integer as old_phone_rows,
       (count(*) = 0) as ok
from public.trek_departures
where regexp_replace(coalesce(emergency_contact, ''), '\D', '', 'g') like '%9902704361%';

-- 2. Skandagiri Coming Soon lock check (includes offer_price is null)
select 'treks_skandagiri_locked' as tbl, id, availability_status, is_open, bookable, price, offer_price, best_season,
       (
         availability_status = 'coming_soon'
         and is_open = false
         and bookable = false
         and price is null
         and offer_price is null
       ) as ok
from public.treks
where id in ('skandagiri', 'skandagiri-trek-bangalore') or slug like '%skandagiri%';

select 'trek_pricing_skandagiri_locked' as tbl, count(*)::integer as active_or_available_rows,
       (count(*) = 0) as ok
from public.trek_pricing
where trek_id in ('skandagiri', 'skandagiri-trek-bangalore')
  and (is_active = true or availability_status = 'available');

-- 3. Backend trigger check (Step 114 defense-in-depth)
select 'step_114_enquiry_trigger' as check_name,
       (to_regprocedure('public.fn_block_unbookable_trek_enquiries()') is not null) as installed;

-- 4. Optional migrations installed status
select 'optional_119_regional_festivals' as check_name,
       (to_regclass('public.site_regional_festivals') is not null) as installed;
select 'optional_120_state_itinerary_status' as check_name,
       exists (
         select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 'itineraries' and column_name = 'itinerary_status'
       ) as installed;
