-- =============================================================================
-- REMEDIATION 07 — FINAL CONSOLIDATED STAGING VERIFICATION (READ-ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET  : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- USAGE   : Run LAST in Staging SQL Editor after 02..06 (+ 65, 92, 96 as needed).
--           Every check should read PASS or INFO. Stop on any FAIL.
-- =============================================================================

with checks as (
  -- ── 1. Step 54 Priority Catalogue & Coming Soon ──────────────────────────────
  select 'S54-01' as id, 'Step 52 lifecycle guard installed' as item,
    case when to_regprocedure('public.trek_lifecycle(public.treks)') is not null then 'PASS' else 'FAIL' end as status,
    '' as detail
  union all
  select 'S54-02', 'Coming Soon priority treks transitioned (bandaje/kurinjal/gangadikal/kumara-parvatha/merthi-gudda)',
    case when not exists (
      select 1 from public.treks t
       where t.id in ('bandaje', 'kurinjal', 'gangadikal', 'kumara-parvatha', 'manali', 'merthi-gudda')
         and public.trek_lifecycle(t) <> 'coming_soon'
    ) and exists (select 1 from public.treks where id = 'merthi-gudda')
    then 'PASS' else 'FAIL' end,
    (select string_agg(id || '=' || public.trek_lifecycle(t), ', ' order by id)
       from public.treks t
      where id in ('bandaje', 'kurinjal', 'gangadikal', 'kumara-parvatha', 'manali', 'merthi-gudda'))
  union all
  select 'S54-03', 'Gokarna regular & NY27 priority trips untouched and bookable',
    case when exists (select 1 from public.treks where id = 'gokarna' and public.trek_lifecycle(treks) = 'booking_open')
          and exists (select 1 from public.treks where id = 'gokarna-beachside-new-year-2027' and public.trek_lifecycle(treks) = 'booking_open')
          and exists (select 1 from public.treks where id = 'kudremukh' and public.trek_lifecycle(treks) = 'booking_open')
          and exists (select 1 from public.treks where id = 'netravati' and public.trek_lifecycle(treks) = 'booking_open')
    then 'PASS' else 'FAIL' end, ''

  -- ── 2. Step 64 Price Sanity Check (INFO/PASS depending on owner audit) ──────
  union all
  select 'S64-01', 'Kudremukh & Coorg normal trip prices (documented Rs 4,499 / Rs 6,999)',
    case when (select price from public.treks where id = 'kudremukh') = 4499
          and (select price from public.treks where id = 'coorg') = 6999
    then 'PASS' else 'INFO' end,
    (select string_agg(id || '=Rs ' || coalesce(price::text, 'null'), ', ' order by id)
       from public.treks where id in ('kudremukh', 'coorg'))

  -- ── 3. Step 90 Campaign Packages ─────────────────────────────────────────────
  union all
  select 'S90-01', 'Campaign packages tables exist with RLS & zero direct anon/auth writes',
    case when to_regclass('public.campaign_trek_packages') is not null
          and to_regclass('public.campaign_review_items') is not null
          and (select bool_and(relrowsecurity) from pg_class where oid in ('public.campaign_trek_packages'::regclass, 'public.campaign_review_items'::regclass))
          and not has_table_privilege('anon', 'public.campaign_trek_packages', 'SELECT')
          and not has_table_privilege('authenticated', 'public.campaign_trek_packages', 'INSERT')
    then 'PASS' else 'FAIL' end, ''
  union all
  select 'S90-02', 'Package booking RPCs callable by authenticated, never anon',
    case when to_regprocedure('public.customer_submit_campaign_booking_request(jsonb)') is not null
          and has_function_privilege('authenticated', 'public.customer_submit_campaign_booking_request(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.customer_submit_campaign_booking_request(jsonb)', 'EXECUTE')
    then 'PASS' else 'FAIL' end, ''

  -- ── 4. Step 94/95 New Year 2027 Campaign & Itinerary Parity ──────────────────
  union all
  select 'NY-01', 'Campaign new-year-2027 exists and links ATNEWYEAR2027',
    case when exists (
      select 1 from public.seasonal_campaigns c
      join public.coupons cp on cp.id = c.coupon_id
      where c.slug = 'new-year-2027' and cp.code = 'ATNEWYEAR2027'
    ) then 'PASS' else 'FAIL' end, ''
  union all
  select 'NY-02', 'ATNEWYEAR2027 Gokarna coupon rule untouched',
    case when exists (
      select 1 from public.coupons
      where code = 'ATNEWYEAR2027'
        and 'gokarna-beachside-new-year-2027' = any(eligible_destinations)
        and not ('kudremukh-new-year-2027' = any(coalesce(eligible_destinations, array[]::text[])))
    ) then 'PASS' else 'FAIL' end, ''
  union all
  select 'NY-03', 'Normal kudremukh itinerary populated & matched verbatim by kudremukh-new-year-2027',
    case when coalesce((select jsonb_array_length(itinerary) from public.treks where id = 'kudremukh' and jsonb_typeof(itinerary) = 'array'), 0) >= 3
          and (select itinerary::text from public.treks where id = 'kudremukh-new-year-2027')
              = (select itinerary::text from public.treks where id = 'kudremukh')
          and exists (
            select 1 from public.campaign_treks ct join public.seasonal_campaigns c on c.id = ct.campaign_id
             where c.slug = 'new-year-2027' and ct.trek_id = 'kudremukh-new-year-2027' and ct.base_trek_id = 'kudremukh'
          )
    then 'PASS' else 'FAIL' end, ''
  union all
  select 'NY-04', 'Unverified Kyatanamakki stops absent from trip copy (tracked only in review items)',
    case when not exists (
      select 1 from public.treks
       where id = 'kyatanamakki-new-year-2027'
         and concat_ws(' ', highlights::text, itinerary::text, inclusions::text, important_info::text) ~* '(hanging bridge|samse|belur)'
    ) then 'PASS' else 'FAIL' end, ''
  union all
  select 'NY-05', 'NY27 stays safely draft/closed/unpriced until owner enters prices and dates in Admin',
    case when exists (select 1 from public.seasonal_campaigns where slug = 'new-year-2027' and status = 'draft' and not is_enabled)
          and (select count(*) from public.campaign_trek_packages k join public.seasonal_campaigns c on c.id = k.campaign_id
                where c.slug = 'new-year-2027' and not k.booking_open and not k.is_enabled and k.list_price_inr is null) = 4
    then 'PASS' else 'FAIL' end, ''

  -- ── 5. Certificates (92), Reviews (96), Gateways OFF, Temp Cleanup ──────────
  union all
  select 'SEC-01', 'Certificate trek-only eligibility gate & group-pictures consent gate active',
    case when to_regprocedure('public._is_certificate_eligible_trek(text)') is not null
          and exists (select 1 from pg_constraint where conname = 'trek_group_pictures_publish_gate_chk' and convalidated)
    then 'PASS' else 'FAIL' end, ''
  union all
  select 'SEC-02', 'Testimonials public RLS anon-only; export RPC enforces MFA & audit',
    case when exists (
      select 1 from pg_policies p
       where p.schemaname = 'public' and p.tablename = 'testimonials'
         and p.policyname = 'testimonials_public_read' and p.roles = array['anon']::name[]
    ) and position('admin_mfa_satisfied' in (select prosrc from pg_proc where oid = to_regprocedure('public.admin_export_certificate_reviews(text)'))) > 0
    then 'PASS' else 'FAIL' end, ''
  union all
  select 'SEC-03', 'Payment gateway & WhatsApp Cloud API remain disabled on Staging',
    case when not exists (select 1 from public.site_settings where coalesce((to_jsonb(site_settings) ->> 'online_payments_enabled')::boolean, false) = true)
          and not exists (select 1 from public.site_settings where coalesce((to_jsonb(site_settings) ->> 'whatsapp_enabled')::boolean, false) = true)
    then 'PASS' else 'FAIL' end, ''
  union all
  select 'SEC-04', 'Zero leftover _s54/_s64/_s90/_s94 temporary or guard snapshot artifacts',
    case when not exists (select 1 from pg_class where relname ~ '^_s(54|64|90|94)_')
          and not exists (select 1 from public.catalogue_change_snapshots where change_set = '90-coupon-guard')
    then 'PASS' else 'FAIL' end, ''

  -- ── 6. Step 53 Lifecycle Summary (INFO) ──────────────────────────────────────
  union all
  select 'INF-01', 'Staging treks summary after remediation (INFO)', 'INFO',
    (select string_agg(lifecycle || '=' || cnt::text, ', ' order by lifecycle)
       from (select public.trek_lifecycle(t) as lifecycle, count(*) as cnt from public.treks t group by 1) s)
)
select id, item, status, detail from checks order by id;
