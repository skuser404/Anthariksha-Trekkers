-- ============================================================================
-- CLASSIFICATION : ROLLBACK — reverses step 60 (BEGIN..COMMIT)
-- SCRIPT         : 60R_ONLINE_PAYMENT_GATEWAY_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- WHAT IT DOES   : Switches online payments off and removes the gateway functions.
--                  Gateway tables are dropped ONLY if no order or provider event was ever recorded.
--                  If any exist they are KEPT (locked) because they are financial history.
--                  Payments already applied to bookings (booking_payments, invoices) are never touched.
-- RE-RUNNABLE    : yes.
-- ============================================================================

begin;

do $$
begin
  if to_regclass('public.payment_gateway_settings') is not null then
    update public.payment_gateway_settings set online_payments_enabled = false, updated_at = now() where id;
  end if;
end
$$;

drop function if exists public.svc_payment_prepare_order(uuid, uuid, text);
drop function if exists public.svc_payment_attach_provider_order(uuid, text, integer, text);
drop function if exists public.svc_payment_record_event(text, text, text, text, text, integer, text, text, boolean, text);
drop function if exists public.svc_payment_expire_orders();
drop function if exists public.customer_payment_status(uuid);
drop function if exists public.admin_payment_gateway_orders(text, date, date, integer);
drop function if exists public.admin_set_online_payments(boolean, text);

do $$
declare
  v_rows bigint := 0;
begin
  if to_regclass('public.payment_gateway_orders') is not null then
    v_rows := v_rows + (select count(*) from public.payment_gateway_orders);
  end if;
  if to_regclass('public.payment_gateway_events') is not null then
    v_rows := v_rows + (select count(*) from public.payment_gateway_events);
  end if;

  if v_rows = 0 then
    drop function if exists public._payment_apply_to_booking(public.payment_gateway_orders, text);
    drop table if exists public.payment_gateway_events;
    drop table if exists public.payment_gateway_orders;
    drop table if exists public.payment_gateway_settings;
    drop function if exists public.fn_payment_gateway_events_guard();
    drop function if exists public.fn_payment_gateway_orders_guard();
    raise notice 'STEP60R_OK: online payment architecture removed (no orders or events existed).';
  else
    drop function if exists public._payment_apply_to_booking(public.payment_gateway_orders, text);
    raise notice 'STEP60R_OK: online payments OFF and functions removed. % gateway rows exist, so the tables were KEPT as financial history.', v_rows;
  end if;
end
$$;

commit;
