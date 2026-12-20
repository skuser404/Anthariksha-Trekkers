-- =============================================================================
-- REMEDIATION 01 — STAGING PREFLIGHT & LIFECYCLE INVENTORY (READ-ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET  : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- SAFETY  : Pure SELECT diagnostics. Changes ZERO rows, schemas, or policies.
-- =============================================================================

-- ── 1. INSTALLED MIGRATION & FEATURE FOOTPRINT (CATALOG PROOF) ───────────────
with probes as (
  select 'Step 13 & 17 (Group Pictures & Permission Rule)' as step_name,
    (to_regclass('public.trek_group_pictures') is not null
     and to_regprocedure('public.list_visible_group_pictures(text, integer, integer)') is not null
     and position('has_admin_permission(''gallery'', ''view'')' in coalesce((select prosrc from pg_proc where oid = to_regprocedure('public.list_visible_group_pictures(text, integer, integer)')), '')) > 0) as installed
  union all select 'Step 33 & 43 (Ticketing Ledger & Pricing History)',
    (to_regclass('public.trek_pricing') is not null and to_regclass('public.trek_pricing_history') is not null
     and to_regprocedure('public.admin_complete_bookings(uuid[], text)') is not null)
  union all select 'Step 50 (Campaigns & Coupons)' as step_name,
    (to_regclass('public.seasonal_campaigns') is not null and to_regclass('public.campaign_treks') is not null) as installed
  union all select 'Step 62 (Operations Reporting)',
    (to_regprocedure('public.admin_dashboard_summary(date, date)') is not null
     and to_regprocedure('public.admin_report(text, date, date)') is not null)
  union all select 'Step 52 (Trip Lifecycle Guard)',
    to_regprocedure('public.trek_lifecycle(public.treks)') is not null
  union all select 'Step 54 (Snapshots / Merthi Gudda)',
    exists (select 1 from public.treks where id = 'merthi-gudda')
    or exists (select 1 from public.catalogue_change_snapshots where change_set = '54-priority-catalogue')
  union all select 'Step 55 (P2 Research Import Drafts)',
    exists (select 1 from public.treks where coalesce(source_kind, '') = 'research_import')
  union all select 'Step 60 (Payment Gateway Infrastructure — OFF)',
    to_regclass('public.payment_orders') is not null
  union all select 'Step 64 (Staging Price Reconciliation)',
    exists (select 1 from public.catalogue_change_snapshots where change_set = '64-price-reconciliation')
  union all select 'Step 65 (Accommodations Public Access Lockdown)',
    exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'accommodations')
  union all select 'Step 66 (Coupon Server Rules)',
    to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean, date)') is not null
  union all select 'Step 70 (Booking Requests & Tickets)',
    to_regprocedure('public.customer_submit_booking_request(jsonb)') is not null
  union all select 'Step 72 (Departures & Seats)',
    to_regprocedure('public._departure_open_for_booking(uuid)') is not null
  union all select 'Step 78 (Custom Trip Tickets)',
    to_regprocedure('public.admin_create_custom_booking(jsonb)') is not null
  union all select 'Step 80 (Admin Read Boundaries)',
    to_regprocedure('public.admin_enquiry_queue(text, integer)') is not null
  union all select 'Step 82 (Coupon Write Paths)',
    not has_table_privilege('authenticated', 'public.coupons', 'INSERT')
  union all select 'Step 84 Conflict Check (MUST BE FALSE)',
    exists (select 1 from information_schema.columns
            where table_schema = 'public' and table_name in ('booking_enquiries', 'bookings')
              and column_name in ('package_variant', 'variant_label'))
  union all select 'Step 90 (Campaign Packages)',
    to_regclass('public.campaign_trek_packages') is not null and to_regclass('public.campaign_review_items') is not null
  union all select 'Step 92 (Certificates & Batch Galleries)',
    to_regclass('public.trek_certificates') is not null and to_regprocedure('public._is_certificate_eligible_trek(text)') is not null
  union all select 'Step 94 (New Year 2027 Campaign Seed)',
    exists (select 1 from public.seasonal_campaigns where slug = 'new-year-2027')
  union all select 'Step 96 (Enterprise Traveller Reviews)',
    to_regclass('public.trek_leaders') is not null and to_regclass('public.review_qr_tokens') is not null
)
select step_name, installed from probes order by step_name;

-- ── 2. STEP 53 LIFECYCLE DISTRIBUTION (~235 ROWS EXPLAINED) ─────────────────
select
  coalesce(source_kind, '(null)') as source_kind,
  public.trek_lifecycle(t) as lifecycle,
  count(*) as trip_count,
  count(*) filter (where coalesce(price, 0) <= 0) as without_price,
  count(*) filter (where jsonb_typeof(itinerary) <> 'array' or jsonb_array_length(itinerary) = 0) as empty_itinerary
from public.treks t
group by coalesce(source_kind, '(null)'), public.trek_lifecycle(t)
order by source_kind, lifecycle;

-- ── 3. SUSPICIOUS ROWS AUDIT IN PUBLIC.TREKS ─────────────────────────────────
-- Flags any trip that is booking_open without price/itinerary, or research_import not in draft,
-- or priority/NY27 target rows whose state needs attention.
select
  id,
  name,
  coalesce(source_kind, '(null)') as source_kind,
  public.trek_lifecycle(t) as lifecycle,
  price,
  offer_price,
  district,
  coalesce(jsonb_array_length(case when jsonb_typeof(itinerary) = 'array' then itinerary else '[]'::jsonb end), 0) as itinerary_days,
  case
    when coalesce(source_kind, '') = 'research_import' and public.trek_lifecycle(t) <> 'draft' then 'RISK: research_import is not draft'
    when public.trek_lifecycle(t) = 'booking_open' and coalesce(price, 0) <= 0 then 'RISK: booking_open with zero/null price'
    when public.trek_lifecycle(t) = 'booking_open' and coalesce(jsonb_array_length(case when jsonb_typeof(itinerary) = 'array' then itinerary else '[]'::jsonb end), 0) = 0 then 'WARN: booking_open with empty itinerary'
    when id in ('bandaje', 'kurinjal', 'gangadikal', 'kumara-parvatha', 'manali') and public.trek_lifecycle(t) = 'booking_open' then 'PENDING STEP 54: should be coming_soon'
    else 'OK'
  end as diagnostic
from public.treks t
where (
  (coalesce(source_kind, '') = 'research_import' and public.trek_lifecycle(t) <> 'draft')
  or (public.trek_lifecycle(t) = 'booking_open' and (coalesce(price, 0) <= 0 or coalesce(jsonb_array_length(case when jsonb_typeof(itinerary) = 'array' then itinerary else '[]'::jsonb end), 0) = 0))
  or id in ('gokarna', 'gokarna-beachside-new-year-2027', 'kudremukh', 'netravati', 'kyatanamakki', 'coorg',
            'bandaje', 'kurinjal', 'gangadikal', 'kumara-parvatha', 'manali', 'merthi-gudda', 'belum-caves',
            'kudremukh-new-year-2027', 'kyatanamakki-new-year-2027')
)
order by diagnostic desc, id;

-- ── 4. STAGING PRICE HISTORY CHECK FOR STEP 64 (KUDREMUKH & COORG) ──────────
-- Read-only audit: if audit_log shows an authorised manual staging override, do NOT run 03_STEP64_FIX.sql.
select id, price, offer_price, updated_at
from public.treks
where id in ('kudremukh', 'coorg')
order by id;

select created_at, actor, action, entity, entity_id, status, meta
from public.audit_log
where entity_id in ('kudremukh', 'coorg')
order by created_at desc
limit 25;

-- ── 5. COUPON & CAMPAIGN INTEGRITY (ATNEWYEAR2027 + NY27) ────────────────────
select
  code,
  is_active,
  discount_type,
  discount_value,
  eligible_destinations,
  starts_at,
  expires_at
from public.coupons
where code = 'ATNEWYEAR2027';

select id, slug, title, status, is_enabled, starts_at, ends_at
from public.seasonal_campaigns
where slug in ('new-year-2027', 'gokarna-new-year-2027', 'winter-trek-fest')
order by slug;

-- ── 6. PAYMENT GATEWAY & WHATSAPP OFF-STATE CHECK ────────────────────────────
select
  to_jsonb(s) -> 'online_payments_enabled' as site_online_payments_enabled,
  to_jsonb(s) -> 'whatsapp_enabled' as site_whatsapp_enabled
from public.site_settings s
limit 1;

-- ── 7. LEFTOVER TEMP-TABLE GUARD CHECK ───────────────────────────────────────
select relname
from pg_class
where relname like '\_s54\_%' escape '\'
   or relname like '\_s64\_%' escape '\'
   or relname like '\_s90\_%' escape '\'
   or relname like '\_s94\_%' escape '\';
