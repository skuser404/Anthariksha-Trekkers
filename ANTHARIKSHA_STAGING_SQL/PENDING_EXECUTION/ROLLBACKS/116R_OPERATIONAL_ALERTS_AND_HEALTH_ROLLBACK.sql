-- =============================================================================
-- STEP 116R — Rollback for Operational Alerts Deduplication & Health Snapshot
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- Preserves all existing public.staff_notifications rows (only removes Step 116
-- triggers, functions, index, constraint, and nullable dedup_key column).
-- =============================================================================

begin;

do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 116R, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
end $$;

do $$
begin
  if pg_catalog.to_regclass('public.testimonials') is not null then
    drop trigger if exists trg_testimonials_notify_pending on public.testimonials;
  end if;
  if pg_catalog.to_regclass('public.trek_group_pictures') is not null then
    drop trigger if exists trg_group_pictures_notify_new on public.trek_group_pictures;
  end if;
  if pg_catalog.to_regclass('public.payment_gateway_orders') is not null then
    drop trigger if exists trg_payment_orders_notify_failure on public.payment_gateway_orders;
  end if;
end $$;

drop function if exists public.admin_system_health_snapshot();
drop function if exists public.fn_payment_orders_notify_failure();
drop function if exists public.fn_group_pictures_notify_new();
drop function if exists public.fn_testimonials_notify_pending();
drop function if exists public._notify_staff_dedup(text, text, text, text, text, text, text, text, text);

drop index if exists public.staff_notifications_dedup_uidx;

do $$
begin
  if pg_catalog.to_regclass('public.staff_notifications') is not null then
    alter table public.staff_notifications drop constraint if exists staff_notifications_dedup_key_chk;
    alter table public.staff_notifications drop column if exists dedup_key;
  end if;
end $$;

notify pgrst, 'reload schema';

commit;
