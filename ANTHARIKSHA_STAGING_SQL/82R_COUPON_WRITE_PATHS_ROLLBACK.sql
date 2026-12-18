-- =============================================================================
-- STEP 82R — Roll back step 82 (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku).
-- Effect: recreates coupons_admin_write and coupon_redemptions_admin_write exactly as step 05
--         created them (direct writes without step-up or audit become possible again).
-- =============================================================================

begin;

drop policy if exists coupons_admin_write on public.coupons;
create policy coupons_admin_write on public.coupons
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']))
  with check (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']));

drop policy if exists coupon_redemptions_admin_write on public.coupon_redemptions;
create policy coupon_redemptions_admin_write on public.coupon_redemptions
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']))
  with check (public.has_admin_role(array['super_admin', 'finance_admin', 'booking_admin']));

do $$ begin raise notice 'STEP82R_OK: step 05 coupon write policies restored. No data was changed.'; end $$;

commit;
