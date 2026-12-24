-- ============================================================================
-- 108R_COUPON_DIAGNOSTICS_ROLLBACK.sql  (STAGING ONLY — NOT FOR PRODUCTION)
-- Reverts ONLY the additive objects introduced by Step 108.
-- Preserves all existing coupons, redemptions, bookings, and prior migrations.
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
    raise exception 'ABORTED (step 108R, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_markers;
  end if;
end $$;

drop function if exists public.admin_diagnose_coupon(text);
drop index if exists public.idx_coupon_redemptions_coupon_user_active;
alter table public.coupon_redemptions
  drop constraint if exists coupon_redemptions_final_math_chk,
  drop constraint if exists coupon_redemptions_discount_le_subtotal_chk;

notify pgrst, 'reload schema';

commit;
