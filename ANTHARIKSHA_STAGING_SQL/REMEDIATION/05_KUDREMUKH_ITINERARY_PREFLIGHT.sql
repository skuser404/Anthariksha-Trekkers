-- =============================================================================
-- REMEDIATION 05 — KUDREMUKH ITINERARY & NEW YEAR 2027 PREFLIGHT (READ-ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET  : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PURPOSE : Inspect existing Kudremukh & Kyatanamakki trip records, day-wise
--           itinerary table rows, existing NY27 artifacts, and ATNEWYEAR2027
--           before running 06_NEW_YEAR_CAMPAIGN_FIX.sql.
-- =============================================================================

-- 1. Normal Kudremukh & Kyatanamakki trip inspection
select
  id,
  name,
  price,
  offer_price,
  public.trek_lifecycle(t) as lifecycle,
  jsonb_typeof(itinerary) as itinerary_type,
  coalesce(jsonb_array_length(case when jsonb_typeof(itinerary) = 'array' then itinerary else '[]'::jsonb end), 0) as itinerary_items,
  itinerary
from public.treks t
where id in ('kudremukh', 'kyatanamakki', 'gokarna', 'gokarna-beachside-new-year-2027')
order by id;

-- 2. Structured trek_itinerary_days rows (Stage 5 table, if present)
select
  trek_id,
  day_number,
  title,
  summary,
  activities
from public.trek_itinerary_days
where trek_id in ('kudremukh', 'kyatanamakki')
order by trek_id, day_number;

-- 3. Any existing New Year 2027 campaign, trips, packages, or review items
select id, slug, title, status, is_enabled, coupon_id
from public.seasonal_campaigns
where slug = 'new-year-2027';

select id, name, public.trek_lifecycle(t) as lifecycle, price,
       coalesce(jsonb_array_length(case when jsonb_typeof(itinerary) = 'array' then itinerary else '[]'::jsonb end), 0) as itinerary_items
from public.treks t
where id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027')
order by id;

-- 4. Coupon ATNEWYEAR2027 exact scope (Gokarna eligibility MUST remain intact)
select code, discount_type, discount_value, is_active, eligible_destinations, eligible_categories, starts_at, expires_at
from public.coupons
where code = 'ATNEWYEAR2027';
