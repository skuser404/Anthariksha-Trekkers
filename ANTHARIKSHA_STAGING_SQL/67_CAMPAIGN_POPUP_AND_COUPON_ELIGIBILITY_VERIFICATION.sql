-- =============================================================================
-- STEP 67 — Verify step 66 (READ-ONLY; STAGING)
-- =============================================================================
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing. Every row should say PASS
-- (INFO rows are for your records).
-- =============================================================================

with checks as (
  select 'CP-01' id, 'Old 5-argument _booking_quote removed; 6-argument version present' item,
    case when to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean)') is null
          and to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean, date)') is not null
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'CP-02', 'Clients cannot call _booking_quote directly',
    case when not has_function_privilege('anon', 'public._booking_quote(text, integer, text, uuid, boolean, date)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._booking_quote(text, integer, text, uuid, boolean, date)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CP-03', 'Public entry points: preview_booking_pricing (unchanged), preview_booking_pricing_for_departure, get_campaign_popup',
    case when has_function_privilege('anon', 'public.preview_booking_pricing(text, integer, text, text)', 'EXECUTE')
          and has_function_privilege('anon', 'public.preview_booking_pricing_for_departure(text, integer, text, date)', 'EXECUTE')
          and has_function_privilege('anon', 'public.get_campaign_popup(text)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CP-04', 'Staff coupon functions are not callable by anon',
    case when not has_function_privilege('anon', 'public.admin_save_coupon_rules(uuid, jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_void_coupon_redemption(uuid, text)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CP-05', 'Coupon history table: RLS on, no anon access, append-only trigger present',
    case when (select relrowsecurity from pg_class where oid = 'public.coupon_validation_events'::regclass)
          and not has_table_privilege('anon', 'public.coupon_validation_events', 'SELECT')
          and exists (select 1 from pg_trigger where tgname = 'trg_coupon_validation_events_immutable')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CP-06', 'Redemption history and ticket-application triggers present',
    case when exists (select 1 from pg_trigger where tgname = 'trg_coupon_redemptions_history')
          and exists (select 1 from pg_trigger where tgname = 'trg_bookings_apply_reserved_coupon')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CP-07', 'Enquiry submission passes the departure date to the quote',
    case when (select prosrc from pg_proc where oid = to_regprocedure('public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text)'))
              like '%_booking_quote(v_trek, p_traveller_count, v_code, v_uid, true, p_departure_date)%'
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CP-08', 'Gokarna New Year coupon (if present) gives the same quote as before for its campaign trip',
    case when not exists (select 1 from public.coupons where code = 'ATNEWYEAR2027') then 'INFO'
         when (select customer_audience = 'any' and not requires_active_campaign
                      and eligible_departure_from is null and eligible_departure_to is null and eligible_departure_dates is null
                 from public.coupons where code = 'ATNEWYEAR2027') then 'PASS' else 'CHECK' end,
    'No step 66 rule is set on ATNEWYEAR2027, so its result is unchanged.'
  union all
  select 'CP-09', 'Popups switched on (INFO)', 'INFO',
    (select count(*)::text from public.seasonal_campaigns where popup_enabled)
  union all
  select 'CP-10', 'Coupon uses by status (INFO)', 'INFO',
    coalesce((select string_agg(status || '=' || n, ', ' order by status)
                from (select status, count(*) n from public.coupon_redemptions group by status) s), 'none')
)
select id, item, status, detail from checks order by id;
