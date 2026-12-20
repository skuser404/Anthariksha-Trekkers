-- =============================================================================
-- STEP 91 — Verify step 90 (campaign packages) (READ-ONLY; STAGING)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with fn as (
  select p.oid, p.proname, p.oid::regprocedure::text sig, p.prosrc, p.prosecdef, p.proconfig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('_package_quote', '_package_seats', '_campaign_package_request', '_campaign_package_for',
                       '_campaign_package_feed', 'preview_campaign_package_pricing', 'customer_submit_campaign_booking_request',
                       'get_campaign_packages', 'admin_get_campaign_packages', 'admin_save_campaign_package',
                       'admin_add_campaign_review_item', 'admin_resolve_campaign_review_item',
                       'preview_booking_pricing_variant', 'customer_submit_booking_enquiry_variant', 'get_live_campaigns',
                       'fn_booking_enquiries_package_guard', 'fn_bookings_package_from_enquiry')
), checks as (
  select 'PK-01' id, 'Package and review tables exist with row-level security on' item,
    case when to_regclass('public.campaign_trek_packages') is not null and to_regclass('public.campaign_review_items') is not null
          and (select bool_and(relrowsecurity) from pg_class where oid in ('public.campaign_trek_packages'::regclass, 'public.campaign_review_items'::regclass))
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'PK-02', 'Visitors cannot read packages directly; no client role can write them',
    case when not has_table_privilege('anon', 'public.campaign_trek_packages', 'SELECT')
          and not has_table_privilege('authenticated', 'public.campaign_trek_packages', 'INSERT')
          and not has_table_privilege('authenticated', 'public.campaign_trek_packages', 'UPDATE')
          and not has_table_privilege('authenticated', 'public.campaign_trek_packages', 'DELETE')
          and not has_table_privilege('authenticated', 'public.campaign_review_items', 'INSERT')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-03', 'Package rows keep their foreign keys (campaign trip; enquiries and bookings -> package)',
    case when exists (select 1 from pg_constraint where conname = 'campaign_trek_packages_trip_fk' and contype = 'f')
          and exists (select 1 from pg_constraint c where c.conrelid = 'public.booking_enquiries'::regclass and c.contype = 'f'
                         and c.confrelid = 'public.campaign_trek_packages'::regclass)
          and exists (select 1 from pg_constraint c where c.conrelid = 'public.bookings'::regclass and c.contype = 'f'
                         and c.confrelid = 'public.campaign_trek_packages'::regclass)
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-04', 'Price rules are enforced by the table (campaign < original; open needs a price; coupon-only price reachable)',
    case when (select count(*) from pg_constraint where conrelid = 'public.campaign_trek_packages'::regclass and contype = 'c'
                 and conname in ('campaign_trek_packages_discount_chk', 'campaign_trek_packages_open_needs_price_chk',
                                 'campaign_trek_packages_coupon_reachable_chk')) = 3
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-05', 'Every step 90 function is SECURITY DEFINER with search_path pg_catalog, pg_temp',
    case when (select count(*) from fn) >= 17
          and not exists (select 1 from fn where not prosecdef
                            or not exists (select 1 from unnest(proconfig) c where c = 'search_path=pg_catalog, pg_temp'))
         then 'PASS' else 'FAIL' end, (select format('%s functions found', count(*)) from fn)
  union all
  select 'PK-06', 'Internal pricing functions are not callable by visitors or customers',
    case when not exists (select 1 from fn where proname like '\_%' and proname not like 'fn\_%'
                             and (has_function_privilege('anon', oid, 'EXECUTE') or has_function_privilege('authenticated', oid, 'EXECUTE')))
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-07', 'Booking entry points need sign-in; previews and the public feed are open to visitors',
    case when not has_function_privilege('anon', 'public.customer_submit_campaign_booking_request(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text, text)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text, text)', 'EXECUTE')
          and has_function_privilege('anon', 'public.preview_booking_pricing_variant(text, integer, text, text, text, date)', 'EXECUTE')
          and has_function_privilege('anon', 'public.get_campaign_packages(text)', 'EXECUTE')
          and has_function_privilege('anon', 'public.get_live_campaigns(boolean)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_save_campaign_package(jsonb)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-08', 'Admin price changes need a step-up and are audited',
    case when position('_require_admin_step_up' in (select prosrc from fn where proname = 'admin_save_campaign_package')) > 0
          and position('campaign_package.saved' in (select prosrc from fn where proname = 'admin_save_campaign_package')) > 0
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-09', 'Package request locks the package and coupon rows; price comes from the server quote',
    case when position('for update' in (select prosrc from fn where proname = '_package_quote')) > 0
          and position('_package_quote(v_pkg, v_count, v_code, v_uid, true, v_dep)' in (select prosrc from fn where proname = '_campaign_package_request')) > 0
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-10', 'Guards: package trips need a package; the package is copied from the enquiry to the booking',
    case when exists (select 1 from pg_trigger where tgrelid = 'public.booking_enquiries'::regclass and tgname = 'trg_booking_enquiries_package_guard' and tgenabled <> 'D')
          and exists (select 1 from pg_trigger where tgrelid = 'public.bookings'::regclass and tgname = 'trg_bookings_package_from_enquiry' and tgenabled <> 'D')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-11', 'get_live_campaigns has the step 90 text (packages); _booking_quote is not changed by step 90',
    case when position('step 90' in (select prosrc from fn where proname = 'get_live_campaigns')) > 0
          and position('campaign_trek_packages' in (select p.prosrc from pg_proc p where p.oid = to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean, date)'))) = 0
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-12', 'The other step 84 (84_NY27 variant columns) is NOT installed',
    case when not exists (select 1 from information_schema.columns where table_schema = 'public'
                            and ((table_name in ('booking_enquiries', 'bookings') and column_name in ('package_variant', 'variant_label'))
                              or (table_name = 'campaign_treks' and column_name in ('without_transport_promo_inr', 'variant_booking_open'))))
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'PK-13', 'ATNEWYEAR2027 eligibility (INFO: step 90 does not change it; Gokarna-only is expected)', 'INFO',
    (select coalesce(array_to_string(eligible_destinations, ', '), '(all trips)') from public.coupons where code = 'ATNEWYEAR2027')
  union all
  select 'PK-14', 'Packages configured (INFO)', 'INFO',
    (select format('%s package(s); %s shown; %s open for booking; %s without an original price',
                   count(*), count(*) filter (where is_enabled), count(*) filter (where booking_open),
                   count(*) filter (where list_price_inr is null))
       from public.campaign_trek_packages)
  union all
  select 'PK-15', 'Review items waiting for verification (INFO)', 'INFO',
    (select format('%s pending, %s verified, %s removed', count(*) filter (where status = 'pending'),
                   count(*) filter (where status = 'verified'), count(*) filter (where status = 'removed'))
       from public.campaign_review_items)
)
select id, item, status, detail from checks order by id;
