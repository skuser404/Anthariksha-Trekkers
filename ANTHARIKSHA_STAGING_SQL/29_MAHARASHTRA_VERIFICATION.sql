-- ============================================================================
-- CLASSIFICATION : READ_ONLY — SELECT only (no DDL / DML)
-- SCRIPT         : 29_MAHARASHTRA_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : 23_TAMIL_NADU_TOURISM_MIGRATION.sql & 28_MAHARASHTRA_SEED_DATA.sql
-- ============================================================================

with checks(check_order, category, check_name, status, details) as (
  select 1, 'DATA', 'maharashtra_anchor_and_30_destinations_present',
    case when exists (select 1 from public.destinations where id = 'in-mh')
          and (select count(*) from public.destinations where state_code = 'MH' and id <> 'in-mh') >= 30
    then 'PASS' else 'FAIL' end,
    'mh_destinations=' || (select count(*)::text from public.destinations where state_code = 'MH' and id <> 'in-mh')

  union all
  select 2, 'ITINERARIES', 'maharashtra_7_ordered_itineraries_present',
    case when (select count(*) from public.itineraries where state_code = 'MH') >= 7
          and not exists (
            select 1 from public.itineraries i
            where i.state_code = 'MH'
              and not exists (select 1 from public.itinerary_days d where d.itinerary_id = i.id)
          )
    then 'PASS' else 'FAIL' end,
    'mh_itineraries=' || (select count(*)::text from public.itineraries where state_code = 'MH')

  union all
  select 3, 'MEDIA_COMPLIANCE', 'maharashtra_images_attributed_commercial_safe',
    case when (select count(*) from public.destination_images i where i.destination_id like 'mh-dst-%') >= 50
          and not exists (
            select 1 from public.destination_images i
            where i.destination_id like 'mh-dst-%'
              and (char_length(btrim(i.licence_name)) < 2 or char_length(btrim(i.attribution_text)) < 4)
          )
    then 'PASS' else 'FAIL' end,
    'mh_images=' || (select count(*)::text from public.destination_images i where i.destination_id like 'mh-dst-%')

  union all
  select 4, 'PRICING_GUARD', 'maharashtra_booking_disabled_until_open',
    case when not exists (
      select 1 from public.itineraries
      where state_code = 'MH' and (booking_enabled = true or pricing_status = 'booking_open')
    ) and not exists (
      select 1 from public.destinations
      where state_code = 'MH' and (booking_enabled = true or pricing_status = 'booking_open')
    )
    then 'PASS' else 'FAIL' end,
    'open_booking_mh_items=' || (select count(*)::text from public.itineraries where state_code = 'MH' and booking_enabled = true)

  union all
  select 5, 'TREKS_SAFETY', 'existing_28_treks_untouched',
    case when (select count(*) from public.treks) = 28 then 'PASS' else 'FAIL' end,
    'treks=' || (select count(*)::text from public.treks)
)
select check_order, category, check_name, status, details
from checks
order by check_order;
