-- =============================================================================
-- 04_PROD_POST_CHECK.sql — STRICTLY READ-ONLY (PRODUCTION ONLY)
-- TARGET PROJECT : nyeuhreixmpajemmhhwb
-- Run after 02_PROD_CONTACT_NUMBER_UPDATE.sql & 03_PROD_SKANDAGIRI_LOCK.sql.
-- =============================================================================

select 'site_settings' as tbl, support_phone, whatsapp_phone,
       (support_phone = '+91 91878 76375' and whatsapp_phone = '+919187876375') as ok
from public.site_settings where id = 1;

select 'social_links' as tbl, platform, url, handle,
       case
         when platform = 'whatsapp' then (url = 'https://wa.me/919187876375' and handle = '+91 91878 76375')
         when platform = 'phone' then (url = 'tel:+919187876375' and handle = '+91 91878 76375')
         else true
       end as ok
from public.social_links
where platform in ('whatsapp', 'phone')
order by platform;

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
