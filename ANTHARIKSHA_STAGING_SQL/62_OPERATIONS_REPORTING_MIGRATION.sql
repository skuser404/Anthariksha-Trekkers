-- ============================================================================
-- CLASSIFICATION : MIGRATION — adds read-only reporting functions (BEGIN..COMMIT)
-- SCRIPT         : 62_OPERATIONS_REPORTING_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- DEPENDS ON     : Steps 33 (bookings ledger), 35 (departures, collections), stage 3 + 50 (coupon redemptions).
--                  Optional: 52 (trip lifecycle) and 60 (online payments) — included when present.
-- RE-RUNNABLE    : yes. Rollback: 62R. Verification: 63.
-- DATA SAFETY    : Creates two functions. Reads only; writes nothing; changes no table.
--
-- admin_dashboard_summary(from, to)  → one JSON object for the admin dashboard cards.
-- admin_report(report, from, to)     → rows for one named report (the admin screen exports CSV).
--   Reports: revenue_by_trip, payments, outstanding, refunds, cancellations, coupons, departures,
--            collections, enquiry_funnel.
-- Access: staff who can view bookings (fn_can_view_ticketing). All money values are in paise (INR).
-- Dates are India Standard Time calendar dates. Default range: the last 30 days.
-- ============================================================================

begin;

do $$
begin
  if to_regprocedure('public.fn_can_view_ticketing()') is null or to_regclass('public.booking_payments') is null
     or to_regclass('public.trek_departures') is null or to_regclass('public.collection_reports') is null
     or to_regclass('public.coupon_redemptions') is null then
    raise exception 'ABORTED (step 62): needs steps 33, 35 and the coupon tables.';
  end if;
end
$$;

create or replace function public._report_range(p_from date, p_to date, out d_from date, out d_to date)
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
begin
  d_to := coalesce(p_to, (now() at time zone 'Asia/Kolkata')::date);
  d_from := coalesce(p_from, d_to - 30);
  if d_from > d_to then
    raise exception 'The start date must be on or before the end date.' using errcode = '22023';
  end if;
  if d_to - d_from > 731 then
    raise exception 'Choose a range of two years or less.' using errcode = '22023';
  end if;
end $$;

create or replace function public.admin_dashboard_summary(p_from date default null, p_to date default null)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare
  r record;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v jsonb;
  v_online jsonb := null;
  v_trips jsonb := null;
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Booking view permission required.' using errcode = '42501';
  end if;
  select * into r from public._report_range(p_from, p_to);

  v := jsonb_build_object(
    'range', jsonb_build_object('from', r.d_from, 'to', r.d_to, 'timezone', 'Asia/Kolkata', 'currency', 'INR', 'unit', 'paise'),
    'enquiries', (
      select jsonb_build_object('total', coalesce(sum(n), 0),
               'by_status', coalesce(jsonb_object_agg(s, n) filter (where s is not null), '{}'::jsonb))
        from (select e.status s, count(*) n from public.booking_enquiries e
               where (e.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to group by e.status) x),
    'bookings', (
      select jsonb_build_object('total', coalesce(sum(n), 0), 'travellers', coalesce(sum(t), 0),
               'by_status', coalesce(jsonb_object_agg(s, n) filter (where s is not null), '{}'::jsonb))
        from (select b.status s, count(*) n, sum(b.party_size) t from public.bookings b
               where (b.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to group by b.status) x),
    'payments_received', (
      select jsonb_build_object(
               'total_paise', coalesce(sum(p.amount_paise), 0),
               'online_paise', coalesce(sum(p.amount_paise) filter (where p.payment_method like 'online:%'), 0),
               'manual_paise', coalesce(sum(p.amount_paise) filter (where p.payment_method not like 'online:%'), 0),
               'count', count(*))
        from public.booking_payments p
       where p.verification_status = 'verified' and p.payment_date between r.d_from and r.d_to),
    'receivables', (
      select jsonb_build_object('outstanding_paise', coalesce(sum(b.outstanding_paise), 0), 'bookings', count(*))
        from public.bookings b
       where b.status = 'confirmed' and b.outstanding_paise > 0 and (b.trek_date is null or b.trek_date >= v_today)),
    'refunds', (
      select jsonb_build_object(
               'refunded_paise', coalesce(sum(f.refund_amount_paise) filter (where f.refund_status in ('partially_refunded', 'refunded')
                                   and (f.updated_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to), 0),
               'open_count', count(*) filter (where f.refund_status in ('requested', 'under_review', 'approved', 'refund_processing')),
               'open_paise', coalesce(sum(f.refund_amount_paise) filter (where f.refund_status in ('requested', 'under_review', 'approved', 'refund_processing')), 0))
        from public.refunds f),
    'cancellations', (
      select jsonb_build_object('requested_in_range', count(*) filter (where (c.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to),
                                'awaiting_review', count(*) filter (where c.status in ('requested', 'under_review')))
        from public.cancellations c),
    'coupons', (
      select jsonb_build_object('redemptions', count(*), 'discount_paise', coalesce(sum(cr.discount_paise), 0))
        from public.coupon_redemptions cr
       where cr.status = 'applied' and (cr.redeemed_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to),
    'departures_next_30_days', (
      select jsonb_build_object('count', count(*),
               'passengers', coalesce(sum((select count(*) from public.departure_passenger_assignments a
                                            where a.departure_id = d.id and a.pickup_status <> 'cancelled')), 0))
        from public.trek_departures d
       where d.status in ('scheduled', 'active') and d.departure_date between v_today and v_today + 30),
    'collections_awaiting_verification', (
      select jsonb_build_object('count', count(*), 'amount_paise', coalesce(sum(cr.amount_paise), 0))
        from public.collection_reports cr
       where cr.verification_status in ('submitted', 'awaiting_verification', 'correction_required'))
  );

  if to_regclass('public.payment_gateway_orders') is not null then
    execute $q$
      select jsonb_build_object('by_status', coalesce(jsonb_object_agg(s, n), '{}'::jsonb))
        from (select o.status s, count(*) n from public.payment_gateway_orders o
               where (o.created_at at time zone 'Asia/Kolkata')::date between $1 and $2 group by o.status) x
    $q$ into v_online using r.d_from, r.d_to;
  end if;
  if to_regprocedure('public.trek_lifecycle(public.treks)') is not null then
    execute $q$
      select coalesce(jsonb_object_agg(s, n), '{}'::jsonb)
        from (select public.trek_lifecycle(t) s, count(*) n from public.treks t group by 1) x
    $q$ into v_trips;
  end if;
  return v || jsonb_build_object('online_payment_orders', v_online, 'trips_by_status', v_trips);
end $$;

create or replace function public.admin_report(p_report text, p_from date default null, p_to date default null, p_limit integer default 500)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare
  r record;
  v_limit integer := least(greatest(coalesce(p_limit, 500), 1), 5000);
  v_rows jsonb;
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Booking view permission required.' using errcode = '42501';
  end if;
  select * into r from public._report_range(p_from, p_to);

  case p_report
  when 'revenue_by_trip' then
    select jsonb_agg(x order by x.gross_paise desc) into v_rows from (
      select b.trek_id, max(coalesce(b.trek_name, t.name, b.trek_id)) as trek_name,
             count(*) as bookings, sum(b.party_size) as travellers,
             sum(coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0)) as gross_paise,
             sum(coalesce(b.total_paid_paise, 0)) as paid_paise, sum(coalesce(b.outstanding_paise, 0)) as outstanding_paise
        from public.bookings b left join public.treks t on t.id = b.trek_id
       where b.status <> 'cancelled'
         and coalesce(b.trek_date, (b.created_at at time zone 'Asia/Kolkata')::date) between r.d_from and r.d_to
       group by b.trek_id limit v_limit) x;
  when 'payments' then
    select jsonb_agg(x order by x.payment_date, x.created_at) into v_rows from (
      select p.payment_date, p.created_at, coalesce(b.booking_code, b.booking_ref) as booking_code, b.trek_name,
             p.amount_paise, p.currency, p.payment_stage, p.payment_method,
             case when char_length(p.payment_reference) > 4 then '…' || right(p.payment_reference, 4) else p.payment_reference end as reference_last4
        from public.booking_payments p join public.bookings b on b.id = p.booking_id
       where p.verification_status = 'verified' and p.payment_date between r.d_from and r.d_to
       order by p.payment_date, p.created_at limit v_limit) x;
  when 'outstanding' then
    select jsonb_agg(x order by x.trek_date nulls last) into v_rows from (
      select coalesce(b.booking_code, b.booking_ref) as booking_code, b.full_name, b.trek_name, b.trek_date, b.party_size,
             coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0) as gross_paise,
             b.total_paid_paise as paid_paise, b.outstanding_paise, b.payment_status
        from public.bookings b
       where b.status = 'confirmed' and b.outstanding_paise > 0
         and (b.trek_date is null or b.trek_date between r.d_from and r.d_to + 365)
       order by b.trek_date nulls last limit v_limit) x;
  when 'refunds' then
    select jsonb_agg(x order by x.created_at) into v_rows from (
      select f.created_at, coalesce(b.booking_code, b.booking_ref) as booking_code, b.trek_name, f.refund_amount_paise,
             f.refund_status, f.refund_method, f.verified_at
        from public.refunds f join public.bookings b on b.id = f.booking_id
       where (f.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
       order by f.created_at limit v_limit) x;
  when 'cancellations' then
    select jsonb_agg(x order by x.created_at) into v_rows from (
      select c.created_at, coalesce(b.booking_code, b.booking_ref) as booking_code, b.trek_name, b.trek_date, c.status,
             c.policy_tier_key, c.proposed_refund_paise, c.reviewed_at
        from public.cancellations c join public.bookings b on b.id = c.booking_id
       where (c.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
       order by c.created_at limit v_limit) x;
  when 'coupons' then
    select jsonb_agg(x order by x.redemptions desc) into v_rows from (
      select upper(cr.coupon_code) as coupon_code, count(*) as redemptions,
             sum(cr.discount_paise) as discount_paise, sum(cr.final_amount_paise) as final_amount_paise
        from public.coupon_redemptions cr
       where cr.status = 'applied' and (cr.redeemed_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
       group by upper(cr.coupon_code) limit v_limit) x;
  when 'departures' then
    select jsonb_agg(x order by x.departure_date) into v_rows from (
      select d.departure_date, d.trek_id, t.name as trek_name, d.status,
             count(a.id) filter (where a.pickup_status <> 'cancelled') as passengers,
             count(a.id) filter (where a.pickup_status = 'completed') as picked_up,
             count(a.id) filter (where a.pickup_status = 'no_show') as no_show
        from public.trek_departures d
        left join public.treks t on t.id = d.trek_id
        left join public.departure_passenger_assignments a on a.departure_id = d.id
       where d.departure_date between r.d_from and r.d_to
       group by d.id, t.name order by d.departure_date limit v_limit) x;
  when 'collections' then
    select jsonb_agg(x order by x.collected_at) into v_rows from (
      select cr.collected_at, coalesce(b.booking_code, b.booking_ref) as booking_code, cr.amount_paise, cr.collection_method,
             cr.verification_status, (cr.linked_payment_id is not null) as linked_to_ledger
        from public.collection_reports cr join public.bookings b on b.id = cr.booking_id
       where (cr.collected_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
       order by cr.collected_at limit v_limit) x;
  when 'enquiry_funnel' then
    select jsonb_agg(x order by x.enquiries desc) into v_rows from (
      select coalesce(e.trek_id, '(custom)') as trek_id, max(e.trek_name) as trek_name, count(*) as enquiries,
             count(*) filter (where e.status = 'converted') as converted,
             round(100.0 * count(*) filter (where e.status = 'converted') / nullif(count(*), 0), 1) as conversion_pct,
             sum(e.traveller_count) as travellers
        from public.booking_enquiries e
       where (e.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
       group by coalesce(e.trek_id, '(custom)') limit v_limit) x;
  else
    raise exception 'Unknown report. Use one of: revenue_by_trip, payments, outstanding, refunds, cancellations, coupons, departures, collections, enquiry_funnel.'
      using errcode = '22023';
  end case;

  return jsonb_build_object('report', p_report, 'from', r.d_from, 'to', r.d_to, 'currency', 'INR', 'unit', 'paise',
                            'rows', coalesce(v_rows, '[]'::jsonb));
end $$;

revoke all on function public._report_range(date, date) from public, anon, authenticated;
revoke all on function public.admin_dashboard_summary(date, date) from public, anon;
revoke all on function public.admin_report(text, date, date, integer) from public, anon;
grant execute on function public.admin_dashboard_summary(date, date) to authenticated;
grant execute on function public.admin_report(text, date, date, integer) to authenticated;

do $$
begin
  if has_function_privilege('anon', 'public.admin_report(text,date,date,integer)', 'execute') then
    raise exception 'ABORTED (step 62): visitors can run reports.';
  end if;
  raise notice 'STEP62_OK: dashboard summary and reports installed (read-only, booking staff only).';
end
$$;

commit;
