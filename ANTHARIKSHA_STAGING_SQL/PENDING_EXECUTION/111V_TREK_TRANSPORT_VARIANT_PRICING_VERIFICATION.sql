-- =============================================================================
-- STEP 111V — Read-Only Verification: Trek Transport Variant Pricing & Wiring
-- =============================================================================
select
  '01_trek_pricing_variant_cols' as check_name,
  (select count(*)::text || ' of 6 present' from information_schema.columns
   where table_schema='public' and table_name='trek_pricing'
     and column_name in ('with_transport_price_paise','without_transport_price_paise','with_transport_available','without_transport_available','transport_details','self_arrival_reporting_point')) as actual,
  (select count(*)=6 from information_schema.columns
   where table_schema='public' and table_name='trek_pricing'
     and column_name in ('with_transport_price_paise','without_transport_price_paise','with_transport_available','without_transport_available','transport_details','self_arrival_reporting_point')) as ok
union all
select
  '02_bookings_variant_cols',
  (select count(*)::text || ' of 2 present' from information_schema.columns
   where table_schema='public' and table_name='bookings'
     and column_name in ('package_variant','package_price_breakdown')),
  (select count(*)=2 from information_schema.columns
   where table_schema='public' and table_name='bookings'
     and column_name in ('package_variant','package_price_breakdown'))
union all
select
  '03_booking_enquiries_variant_cols',
  (select count(*)::text || ' of 2 present' from information_schema.columns
   where table_schema='public' and table_name='booking_enquiries'
     and column_name in ('package_variant','package_price_breakdown')),
  (select count(*)=2 from information_schema.columns
   where table_schema='public' and table_name='booking_enquiries'
     and column_name in ('package_variant','package_price_breakdown'))
union all
select
  '04_resolve_variant_price_rpc_and_internal_helper_locked',
  case when to_regprocedure('public.fn_resolve_trek_variant_price(text,text,integer)') is not null
    and to_regprocedure('public._booking_quote_variant(text,integer,text,uuid,boolean,date,text)') is not null
    and not has_function_privilege('anon', 'public._booking_quote_variant(text,integer,text,uuid,boolean,date,text)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public._booking_quote_variant(text,integer,text,uuid,boolean,date,text)'::regprocedure, 'EXECUTE')
    then 'present and helper locked' else 'missing or exposed' end,
  to_regprocedure('public.fn_resolve_trek_variant_price(text,text,integer)') is not null
    and to_regprocedure('public._booking_quote_variant(text,integer,text,uuid,boolean,date,text)') is not null
    and not has_function_privilege('anon', 'public._booking_quote_variant(text,integer,text,uuid,boolean,date,text)'::regprocedure, 'EXECUTE')
    and not has_function_privilege('authenticated', 'public._booking_quote_variant(text,integer,text,uuid,boolean,date,text)'::regprocedure, 'EXECUTE')
union all
select
  '05_booking_and_preview_rpcs_wired',
  case when strpos(pg_get_functiondef('public.preview_booking_pricing_variant(text,integer,text,text,text,date)'::regprocedure), '_booking_quote_variant') > 0
    and strpos(pg_get_functiondef('public.customer_submit_booking_request(jsonb)'::regprocedure), '_booking_quote_variant') > 0
    and strpos(pg_get_functiondef('public.customer_submit_booking_request(jsonb)'::regprocedure), 'package_variant') > 0
    then 'both wired to _booking_quote_variant' else 'missing wiring' end,
  strpos(pg_get_functiondef('public.preview_booking_pricing_variant(text,integer,text,text,text,date)'::regprocedure), '_booking_quote_variant') > 0
    and strpos(pg_get_functiondef('public.customer_submit_booking_request(jsonb)'::regprocedure), '_booking_quote_variant') > 0
    and strpos(pg_get_functiondef('public.customer_submit_booking_request(jsonb)'::regprocedure), 'package_variant') > 0
union all
select
  '06_enquiry_to_booking_variant_trigger',
  case when exists (
    select 1 from pg_catalog.pg_trigger
    where tgname = 'trg_bookings_variant_from_enquiry' and tgrelid = 'public.bookings'::regclass
  ) then 'present' else 'missing' end,
  exists (
    select 1 from pg_catalog.pg_trigger
    where tgname = 'trg_bookings_variant_from_enquiry' and tgrelid = 'public.bookings'::regclass
  )
union all
select
  '07_atomic_admin_pricing_rpc_locked',
  case when to_regprocedure('public.admin_save_trek_pricing_with_variants(jsonb)') is not null
    and not has_function_privilege('anon', 'public.admin_save_trek_pricing_with_variants(jsonb)'::regprocedure, 'EXECUTE')
    then 'present and anon-locked' else 'missing or exposed' end,
  to_regprocedure('public.admin_save_trek_pricing_with_variants(jsonb)') is not null
    and not has_function_privilege('anon', 'public.admin_save_trek_pricing_with_variants(jsonb)'::regprocedure, 'EXECUTE');
