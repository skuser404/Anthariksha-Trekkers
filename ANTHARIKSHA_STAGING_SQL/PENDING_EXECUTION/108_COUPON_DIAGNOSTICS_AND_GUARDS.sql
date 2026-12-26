-- ============================================================================
-- 108_COUPON_DIAGNOSTICS_AND_GUARDS.sql  (STAGING ONLY — NOT FOR PRODUCTION)
-- Purpose:
--   1. Add defensive database-level integrity guards on public.coupon_redemptions
--      (discount_paise <= subtotal_paise; final_amount_paise = subtotal - discount).
--      Added NOT VALID first so any unforeseen legacy row never aborts, then
--      validated safely inside a guarded DO block.
--   2. Add covering partial index for per-user reserved/applied coupon lookups
--      to keep concurrent per-user limit enforcement fast under load.
--   3. Add an admin-only read-only diagnostic RPC public.admin_diagnose_coupon(text)
--      returning exact coupon lifecycle state, window, limits, and active
--      redemption counts WITHOUT weakening public anti-enumeration rules.
--   4. Strictly idempotent, additive, and Production-refusing (7-marker gate).
--      Does NOT modify existing coupons, redemptions, or bookings.
-- ============================================================================

begin;

do $$
declare
  v_prod_markers int := 0;
begin
  select count(*) into v_prod_markers
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in (
      'attendance_audit',
      'attendance_logs',
      'extension_completion_logs',
      'institution_holidays',
      'rotation_extensions',
      'rotation_schedule_import_rows',
      'rotation_schedule_imports'
    );
  if v_prod_markers > 0 then
    raise exception 'ABORTED (step 108, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_markers;
  end if;
end $$;

-- 1. Defensive arithmetic guards on public.coupon_redemptions
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.coupon_redemptions'::regclass
      and conname = 'coupon_redemptions_discount_le_subtotal_chk'
  ) then
    alter table public.coupon_redemptions
      add constraint coupon_redemptions_discount_le_subtotal_chk
      check (discount_paise <= subtotal_paise) not valid;
  end if;

  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'public.coupon_redemptions'::regclass
      and conname = 'coupon_redemptions_final_math_chk'
  ) then
    alter table public.coupon_redemptions
      add constraint coupon_redemptions_final_math_chk
      check (final_amount_paise = greatest(0, subtotal_paise - discount_paise)) not valid;
  end if;
end $$;

-- Validate newly added constraints only when existing rows satisfy them cleanly
do $$
declare
  v_bad_le int := 0;
  v_bad_math int := 0;
begin
  select count(*) into v_bad_le
  from public.coupon_redemptions
  where discount_paise > subtotal_paise;

  if v_bad_le = 0 then
    alter table public.coupon_redemptions
      validate constraint coupon_redemptions_discount_le_subtotal_chk;
  else
    raise notice 'NOTICE (step 108): % legacy row(s) have discount_paise > subtotal_paise; constraint kept NOT VALID for new writes only.', v_bad_le;
  end if;

  select count(*) into v_bad_math
  from public.coupon_redemptions
  where final_amount_paise <> greatest(0, subtotal_paise - discount_paise);

  if v_bad_math = 0 then
    alter table public.coupon_redemptions
      validate constraint coupon_redemptions_final_math_chk;
  else
    raise notice 'NOTICE (step 108): % legacy row(s) have non-matching final_amount_paise; constraint kept NOT VALID for new writes only.', v_bad_math;
  end if;
end $$;

-- 2. Partial index for fast per-user active/reserved coupon limit checks
create index if not exists idx_coupon_redemptions_coupon_user_active
  on public.coupon_redemptions (coupon_id, user_id)
  where user_id is not null and status in ('applied', 'reserved');

-- 3. Admin-only diagnostic RPC (never exposed to anon/public)
create or replace function public.admin_diagnose_coupon(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_coupon public.coupons%rowtype;
  v_applied integer := 0;
  v_reserved integer := 0;
  v_voided integer := 0;
  v_released integer := 0;
  v_status text;
begin
  if not public._can_manage_coupons() then
    raise exception 'permission denied: coupon diagnostics require coupon manager role'
      using errcode = '42501';
  end if;

  if v_code = '' then
    return jsonb_build_object('found', false, 'reason', 'empty_code');
  end if;

  select * into v_coupon from public.coupons where code = v_code;
  if not found then
    return jsonb_build_object('found', false, 'code', v_code, 'reason', 'not_found');
  end if;

  select
    count(*) filter (where status = 'applied')::integer,
    count(*) filter (where status = 'reserved')::integer,
    count(*) filter (where status = 'voided')::integer,
    count(*) filter (where status = 'released')::integer
  into v_applied, v_reserved, v_voided, v_released
  from public.coupon_redemptions
  where coupon_id = v_coupon.id;

  v_status := case
    when v_coupon.archived_at is not null then 'archived'
    when v_coupon.expires_at is not null and now() >= v_coupon.expires_at then 'expired'
    when v_coupon.usage_limit is not null and v_coupon.usage_count >= v_coupon.usage_limit then 'used_up'
    when not v_coupon.is_active then 'paused'
    when v_coupon.starts_at is not null and now() < v_coupon.starts_at then 'scheduled'
    else 'active'
  end;

  return jsonb_build_object(
    'found', true,
    'id', v_coupon.id,
    'code', v_coupon.code,
    'derived_status', v_status,
    'is_active', v_coupon.is_active,
    'archived_at', v_coupon.archived_at,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'discount_per_person', v_coupon.discount_per_person,
    'min_booking_paise', v_coupon.min_booking_paise,
    'max_discount_paise', v_coupon.max_discount_paise,
    'starts_at', v_coupon.starts_at,
    'expires_at', v_coupon.expires_at,
    'usage_count', v_coupon.usage_count,
    'usage_limit', v_coupon.usage_limit,
    'per_user_limit', v_coupon.per_user_limit,
    'redemption_counts', jsonb_build_object(
      'applied', v_applied,
      'reserved', v_reserved,
      'voided', v_voided,
      'released', v_released
    )
  );
end;
$$;

revoke all on function public.admin_diagnose_coupon(text) from public, anon;
grant execute on function public.admin_diagnose_coupon(text) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
