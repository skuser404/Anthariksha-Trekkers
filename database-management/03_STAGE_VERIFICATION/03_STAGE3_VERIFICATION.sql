-- ============================================================================
-- CLASSIFICATION : READ_ONLY — safe Stage 3 verification (zero DDL/DML)
-- SCRIPT         : 03_STAGE3_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- DEPENDS ON     : Stage 1 + Stage 2 + Stage 3
-- ============================================================================

select check_item, status, details from (
  values
    ('table:public.coupons',
      case when to_regclass('public.coupons') is not null and (select relrowsecurity from pg_class where oid = to_regclass('public.coupons')) then 'PASS' else 'FAIL' end,
      'rows=' || coalesce((select count(*)::text from public.coupons), 'N/A')),
    ('table:public.coupon_redemptions',
      case when to_regclass('public.coupon_redemptions') is not null and (select relrowsecurity from pg_class where oid = to_regclass('public.coupon_redemptions')) then 'PASS' else 'FAIL' end,
      'rows=' || coalesce((select count(*)::text from public.coupon_redemptions), 'N/A')),
    ('columns:public.profiles_stage3_fields',
      case when (select count(*) from information_schema.columns where table_schema='public' and table_name='profiles' and column_name in ('full_name','avatar_url','phone','date_of_birth','gender','auth_provider','account_status','updated_at')) = 8 then 'PASS' else 'FAIL' end,
      '8 Stage 3 profile columns'),
    ('columns:public.bookings_stage3_pricing_fields',
      case when (select count(*) from information_schema.columns where table_schema='public' and table_name='bookings' and column_name in ('user_id','booking_ref','client_request_id','category','currency','unit_price_paise','subtotal_paise','coupon_id','coupon_code','discount_paise','final_amount_paise','payment_status')) = 12 then 'PASS' else 'FAIL' end,
      '12 Stage 3 booking columns'),
    ('columns:public.treks.is_open',
      case when exists (select 1 from information_schema.columns where table_schema='public' and table_name='treks' and column_name='is_open') then 'PASS' else 'FAIL' end,
      'required by Stage 3 & Stage 6'),
    ('triggers:trg_profiles_guard_and_trg_bookings_guard',
      case when exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace='public'::regnamespace and c.relname='profiles' and t.tgname='trg_profiles_guard' and not t.tgisinternal)
                and exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace='public'::regnamespace and c.relname='bookings' and t.tgname='trg_bookings_guard' and not t.tgisinternal)
           then 'PASS' else 'FAIL' end,
      'fn_profiles_guard(), fn_bookings_guard()'),
    ('rpc:public.preview_booking_pricing',
      case when to_regprocedure('public.preview_booking_pricing(text,integer,text,text)') is not null
                and has_function_privilege('anon', to_regprocedure('public.preview_booking_pricing(text,integer,text,text)'), 'EXECUTE')
                and has_function_privilege('authenticated', to_regprocedure('public.preview_booking_pricing(text,integer,text,text)'), 'EXECUTE')
           then 'PASS' else 'FAIL' end,
      'SECURITY DEFINER callable by anon + authenticated'),
    ('rpc:public.submit_booking_with_coupon',
      case when to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)') is not null
                and has_function_privilege('anon', to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)'), 'EXECUTE')
                and has_function_privilege('authenticated', to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)'), 'EXECUTE')
           then 'PASS' else 'FAIL' end,
      'SECURITY DEFINER callable by anon + authenticated'),
    ('func:handle_new_user_and_is_admin_stage3',
      case when (select prosrc ilike '%auth_provider%' from pg_proc where oid = to_regprocedure('public.handle_new_user()'))
                and (select prosrc ilike '%account_status%' from pg_proc where oid = to_regprocedure('public.is_admin()'))
           then 'PASS' else 'FAIL' end,
      'Stage 3 hardened definitions present')
) as v(check_item, status, details)
order by status desc, check_item;
