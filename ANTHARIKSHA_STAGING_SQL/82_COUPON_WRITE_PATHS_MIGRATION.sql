-- =============================================================================
-- STEP 82 — Coupons change only through the audited functions (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:   STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Requires: 05 (policies below), 50 (admin_save_coupon & co.), 66 (rules, history, void).
-- Kind:     two write policies removed. No table, column, function, grant or data is changed.
--
-- SF-07 Step 05 policies still allow direct writes through the REST API:
--         coupons_admin_write            FOR ALL  has_admin_role(super_admin, finance_admin, booking_admin)
--         coupon_redemptions_admin_write FOR ALL  has_admin_role(super_admin, finance_admin, booking_admin)
--       With them a booking admin can change a coupon's discount, dates, usage limit or usage count,
--       or edit/delete a redemption, without step-up verification, without the checks in
--       admin_save_coupon / admin_save_coupon_rules and without an audit row. The admin app does not
--       use these policies: it writes coupons only through admin_save_coupon, admin_set_coupon_active,
--       admin_delete_coupon, admin_save_coupon_rules, admin_release_coupon_reservation and
--       admin_void_coupon_redemption. Customer quotes, reservations and releases run inside
--       SECURITY DEFINER functions (steps 50, 66, 70), which RLS does not restrict.
--       Fix: drop both write policies. Reading is unchanged (coupons_admin_select,
--       coupon_redemptions_admin_select, coupon_redemptions_self_select).
--       ATNEWYEAR2027 and every other coupon row are not touched.
--
-- Rollback: 82R (recreates both step 05 policies exactly). Verify: 83 (read-only).
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('public.admin_save_coupon(jsonb)') is null
     or to_regprocedure('public.admin_save_coupon_rules(uuid, jsonb)') is null
     or to_regprocedure('public.admin_void_coupon_redemption(uuid, text)') is null then
    raise exception 'STEP82 PREFLIGHT: steps 50 and 66 (coupon functions) are needed; coupons could not be managed without these policies.';
  end if;
end $$;

drop policy if exists coupons_admin_write on public.coupons;
drop policy if exists coupon_redemptions_admin_write on public.coupon_redemptions;

do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('coupons', 'coupon_redemptions')
               and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL') and 'authenticated' = any(roles)) then
    raise exception 'STEP82 POST-CHECK: a write policy for signed-in users remains on coupons or coupon_redemptions.';
  end if;
  raise notice 'STEP82_OK';
end $$;

commit;
