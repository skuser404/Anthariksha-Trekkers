-- ============================================================================
-- CLASSIFICATION : TEST — creates temporary test records ONLY inside rolled-back tx
-- SCRIPT         : CROSS_STAGE_INTEGRATION_TESTS.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- DEPENDS ON     : Stage 1–6 COMPLETE
-- CLEANUP POLICY : Runs entirely inside `BEGIN; ... ROLLBACK;`.
--                  Zero test rows persist after script finishes. Verify at end
--                  by confirming zero test rows exist for '__test_%' markers.
-- ============================================================================

begin;

do $$
declare
  v_preview jsonb;
  v_booking jsonb;
  v_unsub jsonb;
  v_ready jsonb;
  v_trek_id text;
  v_coupon_code text := '__TEST_DISC10__';
  v_coupon_id uuid;
  v_req_id uuid;
begin
  -- 1. Select an existing active trek
  select id into v_trek_id from public.treks where is_active = true order by display_order limit 1;
  if v_trek_id is null then
    raise exception 'TEST FAIL: No active trek found in public.treks';
  end if;

  -- 2. Stage 3 + Stage 5 preview_booking_pricing() test with temporary coupon
  insert into public.coupons (code, title, discount_type, discount_value, is_active)
  values (v_coupon_code, '__Test 10% Coupon__', 'percent', 10, true)
  returning id into v_coupon_id;

  v_preview := public.preview_booking_pricing(v_trek_id, 2, v_coupon_code, 'trekking');
  if coalesce((v_preview ->> 'valid')::boolean, false) is not true then
    raise exception 'TEST FAIL: preview_booking_pricing returned invalid: %', v_preview;
  end if;

  -- 3. Stage 3 submit_booking_with_coupon() atomic insert + coupon redemption test
  v_booking := public.submit_booking_with_coupon(
    v_trek_id, '__Test Trekker__', '9999999999', current_date + 7, 2,
    'Bangalore', '__integration_test__', v_coupon_code, 'trekking', gen_random_uuid()
  );
  if (v_booking ->> 'booking_id') is null or coalesce((v_booking ->> 'discount_paise')::int, 0) <= 0 then
    raise exception 'TEST FAIL: submit_booking_with_coupon unexpected output: %', v_booking;
  end if;

  -- 4. Stage 4 unsubscribe_marketing_email() suppression test
  v_unsub := public.unsubscribe_marketing_email('__test_unsub@example.com', 'integration_test');
  if coalesce((v_unsub ->> 'ok')::boolean, false) is not true then
    raise exception 'TEST FAIL: unsubscribe_marketing_email failed: %', v_unsub;
  end if;

  -- 5. Stage 6 publish_requests guard test (direct UPDATE outside RPC must fail with 42501)
  insert into public.publish_requests (entity_type, entity_id, title, risk_level)
  values ('visual_page', 'home', '__test_publish__', 'low')
  returning id into v_req_id;

  begin
    update public.publish_requests set status = 'published' where id = v_req_id;
    raise exception 'TEST FAIL: Direct UPDATE to publish_requests.status succeeded without approve_publish_request RPC';
  exception when sqlstate '42501' then
    -- expected guard rejection
    null;
  end;

  -- 6. Stage 6 FK relationship smoke check (Stage 5 trek_pricing + Stage 6 visual_pages)
  if not exists (select 1 from public.visual_pages where page_key = 'home') then
    raise exception 'TEST FAIL: Stage 6 visual_pages seed missing';
  end if;

  raise notice 'CROSS_STAGE_INTEGRATION_TESTS_PASSED (trek=%, preview_valid=true, booking_id=%, unsub=true, publish_guard=42501). Rolling back test data now.',
    v_trek_id, v_booking ->> 'booking_id';
end $$;

rollback;

-- Post-rollback cleanup verification (must return all 0 counts)
select
  (select count(*) from public.bookings where full_name = '__Test Trekker__') as leftover_bookings,
  (select count(*) from public.coupons where code = '__TEST_DISC10__') as leftover_coupons,
  (select count(*) from public.marketing_suppression_list where email = '__test_unsub@example.com') as leftover_suppressions,
  (select count(*) from public.publish_requests where title = '__test_publish__') as leftover_publish_requests;
