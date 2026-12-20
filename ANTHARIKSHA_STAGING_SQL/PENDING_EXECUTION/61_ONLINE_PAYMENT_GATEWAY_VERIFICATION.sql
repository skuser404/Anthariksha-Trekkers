-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION (no changes)
-- SCRIPT         : 61_ONLINE_PAYMENT_GATEWAY_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING (<staging-ref>), after step 60.
-- Every row must say PASS.
-- ============================================================================

with checks(check_name, ok) as (
  select 'P-01 payment gateway tables exist',
         (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
            and c.relname in ('payment_gateway_settings', 'payment_gateway_orders', 'payment_gateway_events')) = 3
  union all
  select 'P-02 row level security is on and the browser has no table access',
         not exists (select 1 from pg_class c, unnest(array['anon', 'authenticated']) r
                      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
                        and c.relname like 'payment\_gateway\_%'
                        and (not c.relrowsecurity or has_table_privilege(r, c.oid, 'select,insert,update,delete')))
  union all
  select 'P-03 service-only payment functions cannot be called from the browser',
         not exists (select 1 from pg_proc p, unnest(array['anon', 'authenticated']) r
                      where p.pronamespace = 'public'::regnamespace
                        and (p.proname like 'svc\_payment\_%' or p.proname = '_payment_apply_to_booking')
                        and has_function_privilege(r, p.oid, 'execute'))
  union all
  select 'P-04 the payment service role can call the service functions',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'svc\_payment\_%'
             and has_function_privilege('service_role', p.oid, 'execute')) = 4
  union all
  select 'P-05 payment functions are security definer with a fixed search path',
         not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
                        and (p.proname like 'svc\_payment\_%' or p.proname in ('_payment_apply_to_booking', 'customer_payment_status',
                             'admin_payment_gateway_orders', 'admin_set_online_payments'))
                        and (not p.prosecdef or array_to_string(p.proconfig, ',') not like '%search_path=pg_catalog, pg_temp%'))
  union all
  select 'P-06 provider events cannot be deleted or rewritten',
         exists (select 1 from pg_trigger t where t.tgrelid = 'public.payment_gateway_events'::regclass
                   and t.tgname = 'trg_payment_gateway_events_guard' and t.tgenabled <> 'D')
  union all
  select 'P-07 paid orders cannot be changed or deleted',
         exists (select 1 from pg_trigger t where t.tgrelid = 'public.payment_gateway_orders'::regclass
                   and t.tgname = 'trg_payment_gateway_orders_guard' and t.tgenabled <> 'D')
  union all
  select 'P-08 one ledger row per provider payment (idempotency key is unique)',
         exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'booking_payments'
                   and indexdef ilike '%unique%idempotency_key%')
  union all
  select 'P-09 every paid order has exactly one verified ledger row with the same amount',
         not exists (select 1 from public.payment_gateway_orders o
                      left join public.booking_payments bp on bp.id = o.booking_payment_id
                     where o.status = 'paid'
                       and (bp.id is null or bp.amount_paise <> o.amount_paise or bp.verification_status <> 'verified'
                            or bp.idempotency_key <> 'gw:' || o.provider || ':' || o.provider_payment_id))
  union all
  select 'P-10 no order was applied without a signature-verified provider event',
         not exists (select 1 from public.payment_gateway_orders o
                     where o.status = 'paid'
                       and not exists (select 1 from public.payment_gateway_events e
                                        where e.provider_order_id = o.provider_order_id and e.signature_verified
                                          and e.outcome = 'applied'))
  union all
  select 'P-11 online payments switch exists (state reported below; OFF until the owner enables it)',
         (select count(*) from public.payment_gateway_settings) = 1
)
select check_name, case when ok then 'PASS' else 'FAIL' end as result from checks
union all
select 'INFO online payments enabled = ' || coalesce((select online_payments_enabled::text from public.payment_gateway_settings where id), 'n/a'), 'INFO'
order by 1;
