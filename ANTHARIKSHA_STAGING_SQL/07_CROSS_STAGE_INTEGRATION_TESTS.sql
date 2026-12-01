-- ============================================================================
-- CLASSIFICATION : TEST — cross-stage DB integration suite (auto-rolled back)
-- SCRIPT         : 07_CROSS_STAGE_INTEGRATION_TESTS.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Stage 1–6 COMPLETE
-- CLEANUP POLICY : All write tests execute inside an explicit PL/pgSQL
--                  subtransaction that raises SQLSTATE 'PT001' to force 100%
--                  automatic rollback of all real-table writes. Zero test rows
--                  persist afterward; final query proves 0 leftover rows.
-- LIMITATION     : Auth/MFA RPCs (`export_my_data`, `open_privileged_session`,
--                  `approve_publish_request`, `restore_content_revision`)
--                  require live authenticated / AAL2 JWTs and are marked
--                  explicitly as NOT TESTED in SQL-only context.
-- ============================================================================

drop table if exists pg_temp._integration_results;
create temp table pg_temp._integration_results (
  test_id text primary key,
  status text not null,
  details text not null
);

do $$
declare
  v_results jsonb := '[]'::jsonb;
  v_trek_id text;
  v_coupon_id uuid;
  v_coupon_code text := '__TEST_STAGE_1_6__';
  v_preview jsonb;
  v_booking jsonb;
  v_unsub jsonb;
  v_req_id uuid;
  v_err text;
  v_item jsonb;
begin
  -- Inner subtransaction ensures EVERY public.* mutation rolls back cleanly
  begin
    -- Test 1: Stage 1 active trek & Stage 5 slug parity
    select id into v_trek_id
    from public.treks
    where is_active = true and publication_status = 'published'
    order by display_order limit 1;

    if v_trek_id is null then
      v_results := v_results || jsonb_build_object('test_id','01_stage1_5_trek_slug_ready','status','FAIL','details','No active published trek found');
    else
      v_results := v_results || jsonb_build_object('test_id','01_stage1_5_trek_slug_ready','status','PASS','details','Verified published trek id=' || v_trek_id);
    end if;

    -- Test 2 & 3: Stage 3 + Stage 5 preview_booking_pricing & submit_booking_with_coupon
    insert into public.coupons (code, title, discount_type, discount_value, is_active)
    values (v_coupon_code, '__Temp Integration Test 10%__', 'percentage', 10, true)
    returning id into v_coupon_id;

    v_preview := public.preview_booking_pricing(v_trek_id, 2, v_coupon_code, 'trekking');
    if coalesce((v_preview ->> 'valid')::boolean, false) is true then
      v_results := v_results || jsonb_build_object('test_id','02_stage3_preview_booking_pricing','status','PASS','details','Valid quote discount_paise=' || coalesce(v_preview ->> 'discount_paise', '0'));
    else
      v_results := v_results || jsonb_build_object('test_id','02_stage3_preview_booking_pricing','status','FAIL','details','Unexpected preview: ' || coalesce(v_preview::text, 'null'));
    end if;

    v_booking := public.submit_booking_with_coupon(
      v_trek_id, '__Test Trekker__', '9999999999', current_date + 7, 2,
      'Bangalore', '__integration_test__', v_coupon_code, 'trekking', gen_random_uuid()
    );
    if (v_booking ->> 'booking_id') is not null and coalesce((v_booking ->> 'discount_paise')::int, 0) > 0 then
      v_results := v_results || jsonb_build_object('test_id','03_stage3_submit_booking_with_coupon','status','PASS','details','Atomic RPC booking+redemption succeeded inside rolled-back tx');
    else
      v_results := v_results || jsonb_build_object('test_id','03_stage3_submit_booking_with_coupon','status','FAIL','details','Unexpected booking output: ' || coalesce(v_booking::text, 'null'));
    end if;

    -- Test 4 & 5: Stage 4 unsubscribe_marketing_email & bad-email rejection
    v_unsub := public.unsubscribe_marketing_email('  __Test_Unsub@Example.COM ', 'too frequent!!');
    if coalesce((v_unsub ->> 'ok')::boolean, false) is true
       and (v_unsub ->> 'email') = '__test_unsub@example.com' then
      v_results := v_results || jsonb_build_object('test_id','04_stage4_unsubscribe_rpc','status','PASS','details','Normalized email & suppressed cleanly');
    else
      v_results := v_results || jsonb_build_object('test_id','04_stage4_unsubscribe_rpc','status','FAIL','details','Unexpected unsubscribe output');
    end if;

    begin
      perform public.unsubscribe_marketing_email('invalid-email', 'test');
      v_results := v_results || jsonb_build_object('test_id','05_stage4_unsubscribe_rejects_bad_email','status','FAIL','details','Invalid email was accepted');
    exception when others then
      get stacked diagnostics v_err = message_text;
      v_results := v_results || jsonb_build_object('test_id','05_stage4_unsubscribe_rejects_bad_email','status','PASS','details','Rejected invalid email: ' || v_err);
    end;

    -- Test 6: Stage 5 FK integrity (trek_pricing + trek_itinerary_days -> treks.id)
    insert into public.trek_pricing (trek_id, tier_key, original_price_paise, selling_price_paise)
    values (v_trek_id, '__test_tier__', 100000, 90000);
    insert into public.trek_itinerary_days (trek_id, day_number, title)
    values (v_trek_id, 999, '__Test Day__');
    v_results := v_results || jsonb_build_object('test_id','06_stage5_cms_fk_integrity','status','PASS','details','Stage 5 trek_pricing and trek_itinerary_days FK inserts passed');

    -- Test 7: Stage 6 trg_publish_requests_guard blocks direct status spoofing (42501)
    insert into public.publish_requests (entity_type, entity_id, title, risk_level)
    values ('visual_page', 'home', '__test_publish_guard__', 'low')
    returning id into v_req_id;

    begin
      update public.publish_requests set status = 'published' where id = v_req_id;
      v_results := v_results || jsonb_build_object('test_id','07_stage6_publish_guard_42501','status','FAIL','details','Direct UPDATE to publish_requests.status succeeded');
    exception when sqlstate '42501' then
      v_results := v_results || jsonb_build_object('test_id','07_stage6_publish_guard_42501','status','PASS','details','Blocked direct UPDATE outside approve_publish_request RPC (42501)');
    end;

    -- Test 8: Auth/MFA flows cannot be simulated truthfully without real JWT
    v_results := v_results || jsonb_build_object(
      'test_id','08_auth_and_mfa_session_rpcs','status','NOT TESTED',
      'details','export_my_data(), open_privileged_session(), approve_publish_request(), restore_content_revision() require live Supabase auth/AAL2 JWT sessions'
    );

    -- Force rollback of all real-table writes inside this subtransaction
    raise exception using errcode = 'PT001', message = '__ROLLBACK_TEST_SUBTX__';
  exception when sqlstate 'PT001' then
    null;
  end;

  for v_item in select * from jsonb_array_elements(v_results) loop
    insert into pg_temp._integration_results(test_id, status, details)
    values (v_item ->> 'test_id', v_item ->> 'status', v_item ->> 'details');
  end loop;
end $$;

select
  r.test_id,
  r.status,
  r.details,
  (select count(*) from public.bookings where full_name = '__Test Trekker__') as leftover_bookings,
  (select count(*) from public.coupons where code = '__TEST_STAGE_1_6__') as leftover_coupons,
  (select count(*) from public.marketing_suppression_list where email = '__test_unsub@example.com') as leftover_suppressions,
  (select count(*) from public.trek_pricing where tier_key = '__test_tier__') as leftover_pricing,
  (select count(*) from public.publish_requests where title = '__test_publish_guard__') as leftover_publish_requests
from pg_temp._integration_results r
order by r.test_id;
