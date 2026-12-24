-- ============================================================================
-- 108V_COUPON_DIAGNOSTICS_VERIFICATION.sql  (READ-ONLY — STAGING ONLY)
-- Verifies Step 108 constraints, index, and admin_diagnose_coupon RPC security.
-- ============================================================================

with checks as (
  select
    '01_discount_le_subtotal_chk' as check_name,
    'constraint exists on public.coupon_redemptions' as expected,
    case when exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = 'public.coupon_redemptions'::regclass
        and conname = 'coupon_redemptions_discount_le_subtotal_chk'
    ) then 'present' else 'missing' end as actual,
    exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = 'public.coupon_redemptions'::regclass
        and conname = 'coupon_redemptions_discount_le_subtotal_chk'
    ) as ok

  union all

  select
    '02_final_math_chk',
    'constraint exists on public.coupon_redemptions',
    case when exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = 'public.coupon_redemptions'::regclass
        and conname = 'coupon_redemptions_final_math_chk'
    ) then 'present' else 'missing' end,
    exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = 'public.coupon_redemptions'::regclass
        and conname = 'coupon_redemptions_final_math_chk'
    )

  union all

  select
    '03_user_active_partial_idx',
    'index idx_coupon_redemptions_coupon_user_active exists',
    case when exists (
      select 1 from pg_catalog.pg_indexes
      where schemaname = 'public'
        and tablename = 'coupon_redemptions'
        and indexname = 'idx_coupon_redemptions_coupon_user_active'
    ) then 'present' else 'missing' end,
    exists (
      select 1 from pg_catalog.pg_indexes
      where schemaname = 'public'
        and tablename = 'coupon_redemptions'
        and indexname = 'idx_coupon_redemptions_coupon_user_active'
    )

  union all

  select
    '04_admin_diagnose_coupon_security',
    'secdef=true, search_path=pg_catalog, pg_temp, anon=false, auth=true',
    coalesce((
      select format(
        'secdef=%s, cfg=%s, anon=%s, auth=%s',
        p.prosecdef::text,
        coalesce(array_to_string(p.proconfig, ','), 'none'),
        has_function_privilege('anon', p.oid, 'execute')::text,
        has_function_privilege('authenticated', p.oid, 'execute')::text
      )
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'admin_diagnose_coupon'
    ), 'missing'),
    exists (
      select 1
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname = 'admin_diagnose_coupon'
        and p.prosecdef = true
        and 'search_path=pg_catalog, pg_temp' = any(coalesce(p.proconfig, array[]::text[]))
        and not has_function_privilege('anon', p.oid, 'execute')
        and has_function_privilege('authenticated', p.oid, 'execute')
    )
)
select check_name, expected, actual, ok
from checks
order by check_name;
