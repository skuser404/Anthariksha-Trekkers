-- =============================================================================
-- STEP 83 — Verify step 82 (READ-ONLY; STAGING)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with pol as (
  select tablename, policyname, cmd, roles from pg_policies where schemaname = 'public' and tablename in ('coupons', 'coupon_redemptions')
), checks as (
  select 'CW-01' id, 'Row level security is on for coupons and coupon_redemptions' item,
    case when (select relrowsecurity from pg_class where oid = 'public.coupons'::regclass)
          and (select relrowsecurity from pg_class where oid = 'public.coupon_redemptions'::regclass)
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'CW-02', 'No direct write policy for signed-in users on coupons or coupon_redemptions',
    case when not exists (select 1 from pol where cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL') and 'authenticated' = any(roles))
         then 'PASS' else 'FAIL' end,
    coalesce((select string_agg(tablename || '.' || policyname || ':' || cmd, ', ') from pol), '')
  union all
  select 'CW-03', 'Coupon functions used by the admin app are present',
    case when to_regprocedure('public.admin_save_coupon(jsonb)') is not null
          and to_regprocedure('public.admin_set_coupon_active(uuid, boolean)') is not null
          and to_regprocedure('public.admin_delete_coupon(uuid, text)') is not null
          and to_regprocedure('public.admin_save_coupon_rules(uuid, jsonb)') is not null
          and to_regprocedure('public.admin_release_coupon_reservation(uuid, text)') is not null
          and to_regprocedure('public.admin_void_coupon_redemption(uuid, text)') is not null
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'CW-04', 'ATNEWYEAR2027 (INFO: unchanged by step 82)', 'INFO',
    coalesce((select format('active=%s type=%s value=%s used=%s', is_active, discount_type, discount_value, usage_count)
                from public.coupons where code = 'ATNEWYEAR2027'), 'not present')
)
select id, item, status, detail from checks order by id;
