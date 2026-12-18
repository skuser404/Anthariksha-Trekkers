-- =============================================================================
-- STEP 76 — Operations reports, dashboard counts and audited exports (STAGING ONLY)
-- =============================================================================
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Requires:    62 (admin_report, admin_dashboard_summary), 66 (coupon history), 68 (messages),
--              70 (booking stages), 72 (departure operations), 74 (grievances).
-- Kind:        functions only. Reads data; writes only an audit row when a report is exported.
--              No table, column, policy or grant on a table is changed.
--
-- What this adds
--   * admin_operations_report(report, from, to, limit): the 9 step 62 reports (unchanged, passed
--     through to admin_report) plus 11 new ones:
--       bookings_daily, bookings_weekly, revenue_monthly, booking_stages, customers (masked contact
--       details), trek_leads, pickup_transport, incidents, communications, campaign_performance,
--       grievances.
--   * admin_report_catalogue(): every report's title, columns and whether it holds personal data,
--     for the admin screen.
--   * admin_export_report(report, from, to): CSV text (opens in Excel; UTF-8 with BOM), money in
--     rupees, cells protected against spreadsheet formula injection, and an audit row per export.
--     Needs the bookings.export or analytics.export permission and MFA; reports with personal data
--     need bookings.export. By default only super_admin and finance_admin hold these permissions.
--   * admin_dashboard_operations_summary(): counts for the dashboard cards (booking stages, requests
--     awaiting action, follow-ups due, grievances overdue, open incidents, messages needing attention).
--
-- Not invented here: GST, advance percentage, cancellation fees. Revenue figures are what the
-- ledger holds; tax is shown only where bookings already carry tax_amount_paise.
-- Campaign popup views are not tracked anywhere, so the campaign report counts coupon activity and
-- bookings only.
--
-- Rollback: 76R (drops these functions only). Verify: 77 (read-only).
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('public.admin_report(text, date, date, integer)') is null then
    raise exception 'STEP76 PREFLIGHT: step 62 (reports) is not installed.';
  end if;
  if to_regclass('public.coupon_validation_events') is null then
    raise exception 'STEP76 PREFLIGHT: step 66 is not installed.';
  end if;
  if to_regclass('public.communication_messages') is null then
    raise exception 'STEP76 PREFLIGHT: step 68 is not installed.';
  end if;
  if to_regprocedure('public._booking_stage(uuid)') is null then
    raise exception 'STEP76 PREFLIGHT: step 70 is not installed.';
  end if;
  if to_regclass('public.departure_incidents') is null then
    raise exception 'STEP76 PREFLIGHT: step 72 is not installed.';
  end if;
  if to_regclass('public.customer_grievances') is null then
    raise exception 'STEP76 PREFLIGHT: step 74 is not installed.';
  end if;
end $$;

-- ── 1. CATALOGUE ────────────────────────────────────────────────────────────────
create or replace function public._report_catalogue()
returns jsonb
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_agg(jsonb_build_object('key', k, 'title', t, 'group', g, 'personal_data', pd, 'columns', to_jsonb(c), 'note', n) order by o)
    from (values
      (1, 'bookings_daily', 'Bookings by day', 'bookings', false,
          array['day', 'enquiries', 'booking_requests', 'bookings_created', 'travellers', 'booked_value_paise', 'cancelled', 'payments_received_paise'],
          'Booked value is the price on bookings created that day (cancelled bookings excluded).'),
      (2, 'bookings_weekly', 'Bookings by week', 'bookings', false,
          array['week_starting', 'enquiries', 'booking_requests', 'bookings_created', 'travellers', 'booked_value_paise', 'cancelled', 'payments_received_paise'],
          'Weeks start on Monday (India Standard Time).'),
      (3, 'revenue_monthly', 'Revenue by month', 'finance', false,
          array['month', 'bookings_created', 'booked_value_paise', 'payments_received_paise', 'refunds_paid_paise', 'net_received_paise', 'tax_recorded_paise'],
          'Cash view from the payment ledger. Tax is only what bookings already record; GST is not calculated here.'),
      (4, 'booking_stages', 'Enquiries and bookings by stage', 'bookings', false,
          array['record', 'stage', 'stage_label', 'count', 'travellers'],
          'Bookings are those departing in the range; enquiries are open ones created in the range.'),
      (5, 'customers', 'Customers', 'customers', true,
          array['customer', 'email_masked', 'phone_masked', 'bookings', 'travellers', 'paid_paise', 'outstanding_paise', 'last_trek_date', 'open_grievances'],
          'Contact details are masked. Open the customer record in the admin panel for full details (audited).'),
      (6, 'trek_leads', 'Trek Lead activity', 'operations', false,
          array['lead_name', 'departures', 'as_primary', 'passengers', 'attendance_recorded', 'no_shows', 'incidents_reported', 'completions_reported'],
          'Passengers are those on the Trek Lead''s assigned pickup points (all points when none are assigned).'),
      (7, 'pickup_transport', 'Pickups and transport', 'operations', false,
          array['departure_date', 'trek_name', 'pickup_point', 'reporting_time', 'passengers', 'arrived', 'no_show', 'pending', 'vehicles', 'transport_status'],
          ''),
      (8, 'incidents', 'Incidents', 'operations', false,
          array['incident_ref', 'occurred_at', 'departure_date', 'trek_name', 'category', 'severity', 'status', 'resolved_at', 'hours_to_resolve'],
          'Descriptions are not exported; open the incident in the admin panel.'),
      (9, 'communications', 'WhatsApp messages', 'communications', false,
          array['audience', 'template_key', 'purpose', 'delivery_mode', 'status', 'messages'],
          'Counts only; no phone numbers or message text. held_disabled means automated sending is not configured.'),
      (10, 'campaign_performance', 'Campaigns and coupons', 'marketing', false,
          array['campaign', 'status', 'enabled', 'starts_at', 'ends_at', 'coupon_code', 'reserved', 'applied', 'released', 'discount_paise', 'bookings', 'booked_value_paise'],
          'Popup views are not tracked. Reserved = applied to an enquiry; applied = used on a booking; released = given back.'),
      (11, 'grievances', 'Grievances (redressal timelines)', 'compliance', false,
          array['category', 'received', 'acknowledged_within_48h', 'acknowledged_late', 'not_acknowledged', 'resolved_within_1_month', 'resolved_late', 'open', 'overdue_now'],
          'Timelines follow the Consumer Protection (E-Commerce) Rules, 2020: acknowledge within 48 hours, resolve within one month.'),
      (12, 'revenue_by_trip', 'Revenue by trip', 'finance', false,
          array['trek_id', 'trek_name', 'bookings', 'travellers', 'gross_paise', 'paid_paise', 'outstanding_paise'], ''),
      (13, 'payments', 'Payments received', 'finance', false,
          array['payment_date', 'created_at', 'booking_code', 'trek_name', 'amount_paise', 'currency', 'payment_stage', 'payment_method', 'reference_last4'], ''),
      (14, 'outstanding', 'Balances due', 'finance', true,
          array['booking_code', 'full_name', 'trek_name', 'trek_date', 'party_size', 'gross_paise', 'paid_paise', 'outstanding_paise', 'payment_status'], ''),
      (15, 'refunds', 'Refunds', 'finance', false,
          array['created_at', 'booking_code', 'trek_name', 'refund_amount_paise', 'refund_status', 'refund_method', 'verified_at'], ''),
      (16, 'cancellations', 'Cancellations', 'bookings', false,
          array['created_at', 'booking_code', 'trek_name', 'trek_date', 'status', 'policy_tier_key', 'proposed_refund_paise', 'reviewed_at'], ''),
      (17, 'coupons', 'Coupon redemptions', 'marketing', false,
          array['coupon_code', 'redemptions', 'discount_paise', 'final_amount_paise'], ''),
      (18, 'departures', 'Departures', 'operations', false,
          array['departure_date', 'trek_id', 'trek_name', 'status', 'passengers', 'picked_up', 'no_show'], ''),
      (19, 'collections', 'Cash collections by Trek Leads', 'finance', false,
          array['collected_at', 'booking_code', 'amount_paise', 'collection_method', 'verification_status', 'linked_to_ledger'], ''),
      (20, 'enquiry_funnel', 'Enquiry conversion by trip', 'bookings', false,
          array['trek_id', 'trek_name', 'enquiries', 'converted', 'conversion_pct', 'travellers'], '')
    ) as x(o, k, t, g, pd, c, n);
$$;

create or replace function public.admin_report_catalogue()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not (public.fn_can_view_ticketing() or public._can_view_grievances()) then
    raise exception 'Booking view permission required.' using errcode = '42501';
  end if;
  return jsonb_build_object('reports', public._report_catalogue(),
    'can_export', public.admin_mfa_satisfied()
                  and (public.has_admin_permission('bookings', 'export') or public.has_admin_permission('analytics', 'export')),
    'can_export_personal_data', public.admin_mfa_satisfied() and public.has_admin_permission('bookings', 'export'),
    'currency', 'INR', 'unit', 'paise', 'timezone', 'Asia/Kolkata');
end;
$$;

-- ── 2. REPORTS ──────────────────────────────────────────────────────────────────
create or replace function public.admin_operations_report(p_report text, p_from date default null, p_to date default null,
                                                          p_limit integer default 500)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r record;
  v_key text := lower(btrim(coalesce(p_report, '')));
  v_limit integer := least(greatest(coalesce(p_limit, 500), 1), 5000);
  v_rows jsonb;
begin
  if v_key in ('revenue_by_trip', 'payments', 'outstanding', 'refunds', 'cancellations', 'coupons', 'departures',
               'collections', 'enquiry_funnel') then
    return public.admin_report(v_key, p_from, p_to, p_limit);   -- step 62, unchanged
  end if;
  if not (public.fn_can_view_ticketing() or (v_key = 'grievances' and public._can_view_grievances())) then
    raise exception 'Booking view permission required.' using errcode = '42501';
  end if;
  select * into r from public._report_range(p_from, p_to);

  if v_key in ('bookings_daily', 'bookings_weekly') then
    with days as (
      select gs::date d from generate_series(r.d_from::timestamp, r.d_to::timestamp, interval '1 day') gs
    ), enq as (
      select (e.created_at at time zone 'Asia/Kolkata')::date d, count(*) n,
             count(*) filter (where e.request_kind = 'booking_request') br
        from public.booking_enquiries e
       where (e.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to group by 1
    ), bk as (
      select (b.created_at at time zone 'Asia/Kolkata')::date d, count(*) filter (where b.status <> 'cancelled') n,
             coalesce(sum(b.party_size) filter (where b.status <> 'cancelled'), 0) t,
             coalesce(sum(coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0))
                        filter (where b.status <> 'cancelled'), 0) v,
             count(*) filter (where b.status = 'cancelled') c
        from public.bookings b
       where (b.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to group by 1
    ), pay as (
      select p.payment_date d, sum(p.amount_paise) s from public.booking_payments p
       where p.verification_status = 'verified' and p.payment_date between r.d_from and r.d_to group by 1
    ), per_day as (
      select days.d, coalesce(enq.n, 0) enquiries, coalesce(enq.br, 0) booking_requests, coalesce(bk.n, 0) bookings_created,
             coalesce(bk.t, 0) travellers, coalesce(bk.v, 0) booked_value_paise, coalesce(bk.c, 0) cancelled,
             coalesce(pay.s, 0) payments_received_paise
        from days left join enq on enq.d = days.d left join bk on bk.d = days.d left join pay on pay.d = days.d
    )
    select case when v_key = 'bookings_daily' then
             (select jsonb_agg(jsonb_build_object('day', d, 'enquiries', enquiries, 'booking_requests', booking_requests,
                       'bookings_created', bookings_created, 'travellers', travellers, 'booked_value_paise', booked_value_paise,
                       'cancelled', cancelled, 'payments_received_paise', payments_received_paise) order by d) from per_day)
           else
             (select jsonb_agg(jsonb_build_object('week_starting', w, 'enquiries', e, 'booking_requests', br, 'bookings_created', bc,
                       'travellers', t, 'booked_value_paise', v, 'cancelled', c, 'payments_received_paise', p) order by w)
                from (select date_trunc('week', d)::date w, sum(enquiries) e, sum(booking_requests) br, sum(bookings_created) bc,
                             sum(travellers) t, sum(booked_value_paise) v, sum(cancelled) c, sum(payments_received_paise) p
                        from per_day group by 1) x)
           end
      into v_rows;

  elsif v_key = 'revenue_monthly' then
    select jsonb_agg(jsonb_build_object('month', to_char(m, 'YYYY-MM'), 'bookings_created', bc, 'booked_value_paise', bv,
             'payments_received_paise', pr, 'refunds_paid_paise', rf, 'net_received_paise', pr - rf, 'tax_recorded_paise', tx) order by m)
      into v_rows
      from (
        select m,
               (select count(*) from public.bookings b where b.status <> 'cancelled'
                  and date_trunc('month', (b.created_at at time zone 'Asia/Kolkata')::date) = m
                  and (b.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to) bc,
               (select coalesce(sum(coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0)), 0)
                  from public.bookings b where b.status <> 'cancelled'
                  and date_trunc('month', (b.created_at at time zone 'Asia/Kolkata')::date) = m
                  and (b.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to) bv,
               (select coalesce(sum(b.tax_amount_paise), 0) from public.bookings b where b.status <> 'cancelled'
                  and date_trunc('month', (b.created_at at time zone 'Asia/Kolkata')::date) = m
                  and (b.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to) tx,
               (select coalesce(sum(p.amount_paise), 0) from public.booking_payments p where p.verification_status = 'verified'
                  and date_trunc('month', p.payment_date) = m and p.payment_date between r.d_from and r.d_to) pr,
               (select coalesce(sum(f.refund_amount_paise), 0) from public.refunds f where f.refund_status in ('partially_refunded', 'refunded')
                  and date_trunc('month', (f.updated_at at time zone 'Asia/Kolkata')::date) = m
                  and (f.updated_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to) rf
          from generate_series(date_trunc('month', r.d_from::timestamp), date_trunc('month', r.d_to::timestamp), interval '1 month') m
      ) x;

  elsif v_key = 'booking_stages' then
    select jsonb_agg(jsonb_build_object('record', rec, 'stage', st, 'stage_label', public._stage_label(st), 'count', n, 'travellers', t)
                     order by rec, n desc)
      into v_rows
      from (
        select 'booking' rec, public._booking_stage(b.id) st, count(*) n, coalesce(sum(b.party_size), 0) t
          from public.bookings b
         where coalesce(b.trek_date, (b.created_at at time zone 'Asia/Kolkata')::date) between r.d_from and r.d_to
         group by 2
        union all
        select 'enquiry', public._enquiry_stage(e.id), count(*), coalesce(sum(e.traveller_count), 0)
          from public.booking_enquiries e
         where e.status <> 'converted' and (e.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
         group by 2
      ) x;

  elsif v_key = 'customers' then
    select jsonb_agg(x.j order by x.last_activity desc)
      into v_rows
      from (
        select max(b.created_at) last_activity, jsonb_build_object(
                 'customer', coalesce(max(p.full_name), max(b.full_name), 'Customer'),
                 'email_masked', public._mask_email_safe(coalesce(max(u.email), max(p.email))),
                 'phone_masked', public._mask_phone(public._e164(coalesce(max(p.phone), max(b.phone)))),
                 'bookings', count(*) filter (where b.status <> 'cancelled'),
                 'travellers', coalesce(sum(b.party_size) filter (where b.status <> 'cancelled'), 0),
                 'paid_paise', coalesce(sum(b.total_paid_paise), 0),
                 'outstanding_paise', coalesce(sum(b.outstanding_paise) filter (where b.status = 'confirmed'), 0),
                 'last_trek_date', max(b.trek_date),
                 'open_grievances', (select count(*) from public.customer_grievances g where g.user_id = b.user_id
                                        and g.status not in ('resolved', 'closed'))) j
          from public.bookings b
          left join public.profiles p on p.id = b.user_id
          left join auth.users u on u.id = b.user_id
         where b.user_id is not null
           and ((b.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
                or b.trek_date between r.d_from and r.d_to)
         group by b.user_id
         order by max(b.created_at) desc
         limit v_limit
      ) x;

  elsif v_key = 'trek_leads' then
    select jsonb_agg(x.j order by x.lead_name)
      into v_rows
      from (
        select l.lead_name, jsonb_build_object(
                 'lead_name', l.lead_name,
                 'departures', count(distinct a.departure_id),
                 'as_primary', count(distinct a.departure_id) filter (where a.role_type = 'primary'),
                 'passengers', (select count(*) from public.departure_passenger_assignments pa
                                  join public.trek_lead_assignments a2 on a2.departure_id = pa.departure_id and a2.lead_id = l.id
                                  join public.trek_departures d2 on d2.id = pa.departure_id
                                 where d2.departure_date between r.d_from and r.d_to and pa.pickup_status <> 'cancelled'
                                   and (coalesce(cardinality(a2.assigned_pickup_ids), 0) = 0 or pa.pickup_point_id = any(a2.assigned_pickup_ids))),
                 'attendance_recorded', (select count(*) from public.departure_passenger_assignments pa
                                  join public.trek_lead_assignments a2 on a2.departure_id = pa.departure_id and a2.lead_id = l.id
                                  join public.trek_departures d2 on d2.id = pa.departure_id
                                 where d2.departure_date between r.d_from and r.d_to and pa.pickup_status in ('arrived', 'completed', 'no_show')
                                   and (coalesce(cardinality(a2.assigned_pickup_ids), 0) = 0 or pa.pickup_point_id = any(a2.assigned_pickup_ids))),
                 'no_shows', (select count(*) from public.departure_passenger_assignments pa
                                  join public.trek_lead_assignments a2 on a2.departure_id = pa.departure_id and a2.lead_id = l.id
                                  join public.trek_departures d2 on d2.id = pa.departure_id
                                 where d2.departure_date between r.d_from and r.d_to and pa.pickup_status = 'no_show'
                                   and (coalesce(cardinality(a2.assigned_pickup_ids), 0) = 0 or pa.pickup_point_id = any(a2.assigned_pickup_ids))),
                 'incidents_reported', (select count(*) from public.departure_incidents i join public.trek_departures d3 on d3.id = i.departure_id
                                         where i.reported_by_lead_id = l.id and d3.departure_date between r.d_from and r.d_to),
                 'completions_reported', (select count(*) from public.departure_operation_events oe join public.trek_departures d4 on d4.id = oe.departure_id
                                           where oe.event_type = 'completion_reported' and oe.actor_id = l.user_id
                                             and d4.departure_date between r.d_from and r.d_to)) j
          from public.trek_lead_profiles l
          join public.trek_lead_assignments a on a.lead_id = l.id
          join public.trek_departures d on d.id = a.departure_id
         where d.departure_date between r.d_from and r.d_to
         group by l.id, l.lead_name, l.user_id
         limit v_limit
      ) x;

  elsif v_key = 'pickup_transport' then
    select jsonb_agg(x.j order by x.dd, x.pp)
      into v_rows
      from (
        select d.departure_date dd, coalesce(pp.location_name, '(no pickup point)') pp, jsonb_build_object(
                 'departure_date', d.departure_date, 'trek_name', t.name,
                 'pickup_point', coalesce(pp.location_name, '(no pickup point)'),
                 'reporting_time', coalesce(pp.reporting_time, d.reporting_time),
                 'passengers', count(*) filter (where pa.pickup_status <> 'cancelled'),
                 'arrived', count(*) filter (where pa.pickup_status in ('arrived', 'completed')),
                 'no_show', count(*) filter (where pa.pickup_status = 'no_show'),
                 'pending', count(*) filter (where pa.pickup_status = 'pending'),
                 'vehicles', string_agg(distinct ba.bus_name, ', '),
                 'transport_status', string_agg(distinct ba.transport_status, ', ')) j
          from public.departure_passenger_assignments pa
          join public.trek_departures d on d.id = pa.departure_id
          left join public.treks t on t.id = d.trek_id
          left join public.departure_pickup_points pp on pp.id = pa.pickup_point_id
          left join public.bus_assignments ba on ba.id = pa.bus_id
         where d.departure_date between r.d_from and r.d_to
         group by d.id, d.departure_date, d.reporting_time, t.name, pp.id, pp.location_name, pp.reporting_time
         limit v_limit
      ) x;

  elsif v_key = 'incidents' then
    select jsonb_agg(jsonb_build_object('incident_ref', i.incident_ref, 'occurred_at', i.occurred_at, 'departure_date', d.departure_date,
             'trek_name', t.name, 'category', i.category, 'severity', i.severity, 'status', i.status, 'resolved_at', i.resolved_at,
             'hours_to_resolve', case when i.resolved_at is not null
                                      then round(extract(epoch from i.resolved_at - i.occurred_at) / 3600.0, 1) end)
             order by i.occurred_at)
      into v_rows
      from (select * from public.departure_incidents
             where (occurred_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
             order by occurred_at limit v_limit) i
      join public.trek_departures d on d.id = i.departure_id
      left join public.treks t on t.id = d.trek_id;

  elsif v_key = 'communications' then
    select jsonb_agg(jsonb_build_object('audience', audience, 'template_key', template_key, 'purpose', purpose,
             'delivery_mode', delivery_mode, 'status', status, 'messages', n) order by audience, template_key, status)
      into v_rows
      from (select m.audience, m.template_key, m.purpose, m.delivery_mode, m.status, count(*) n
              from public.communication_messages m
             where (m.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
             group by 1, 2, 3, 4, 5 limit v_limit) x;

  elsif v_key = 'campaign_performance' then
    select jsonb_agg(x.j order by x.starts_at nulls last)
      into v_rows
      from (
        select sc.starts_at, jsonb_build_object(
                 'campaign', sc.title, 'status', sc.status, 'enabled', sc.is_enabled, 'starts_at', sc.starts_at, 'ends_at', sc.ends_at,
                 'coupon_code', upper(c.code),
                 'reserved', (select count(*) from public.coupon_validation_events v where v.coupon_id = sc.coupon_id
                                and v.context = 'reserved_on_enquiry' and (v.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to),
                 'applied', (select count(*) from public.coupon_validation_events v where v.coupon_id = sc.coupon_id
                                and v.context in ('applied_on_ticket', 'applied_direct') and (v.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to),
                 'released', (select count(*) from public.coupon_validation_events v where v.coupon_id = sc.coupon_id
                                and v.context in ('released', 'voided') and (v.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to),
                 'discount_paise', (select coalesce(sum(v.discount_paise), 0) from public.coupon_validation_events v where v.coupon_id = sc.coupon_id
                                and v.context in ('applied_on_ticket', 'applied_direct') and (v.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to),
                 'bookings', (select count(*) from public.bookings b where c.code is not null and upper(b.coupon_code) = upper(c.code)
                                and b.status <> 'cancelled' and (b.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to),
                 'booked_value_paise', (select coalesce(sum(coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0)), 0)
                                from public.bookings b where c.code is not null and upper(b.coupon_code) = upper(c.code)
                                and b.status <> 'cancelled' and (b.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to)) j
          from public.seasonal_campaigns sc
          left join public.coupons c on c.id = sc.coupon_id
         where (sc.starts_at is null or (sc.starts_at at time zone 'Asia/Kolkata')::date <= r.d_to)
           and (sc.ends_at is null or (sc.ends_at at time zone 'Asia/Kolkata')::date >= r.d_from)
         limit v_limit
      ) x;

  elsif v_key = 'grievances' then
    select jsonb_agg(jsonb_build_object('category', category, 'received', received, 'acknowledged_within_48h', ack_ok,
             'acknowledged_late', ack_late, 'not_acknowledged', ack_none, 'resolved_within_1_month', res_ok, 'resolved_late', res_late,
             'open', open_n, 'overdue_now', overdue) order by category)
      into v_rows
      from (select g.category, count(*) received,
                   count(*) filter (where g.acknowledged_at is not null and g.acknowledged_at <= g.ack_due_at) ack_ok,
                   count(*) filter (where g.acknowledged_at > g.ack_due_at) ack_late,
                   count(*) filter (where g.acknowledged_at is null) ack_none,
                   count(*) filter (where g.resolved_at is not null and g.resolved_at <= g.resolution_due_at) res_ok,
                   count(*) filter (where g.resolved_at > g.resolution_due_at) res_late,
                   count(*) filter (where g.status not in ('resolved', 'closed')) open_n,
                   count(*) filter (where g.status not in ('resolved', 'closed')
                                      and ((g.acknowledged_at is null and now() > g.ack_due_at) or now() > g.resolution_due_at)) overdue
              from public.customer_grievances g
             where (g.created_at at time zone 'Asia/Kolkata')::date between r.d_from and r.d_to
             group by g.category) x;

  else
    raise exception 'Unknown report %. See admin_report_catalogue() for the list.', v_key using errcode = '22023';
  end if;

  return jsonb_build_object('report', v_key, 'from', r.d_from, 'to', r.d_to, 'currency', 'INR', 'unit', 'paise',
                            'rows', coalesce(v_rows, '[]'::jsonb));
end;
$$;

-- ── 3. EXPORT (CSV for Excel), AUDITED ──────────────────────────────────────────
-- One CSV cell. Text is always quoted; text starting with = + - @ or a tab/return gets a leading
-- apostrophe so a spreadsheet does not run it as a formula.
create or replace function public._csv_cell(p jsonb)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case
    when p is null or jsonb_typeof(p) = 'null' then ''
    when jsonb_typeof(p) = 'string' then
      '"' || replace(case when (p #>> '{}') ~ E'^[=+\\-@\\t\\r]' then '''' || (p #>> '{}') else (p #>> '{}') end, '"', '""') || '"'
    when jsonb_typeof(p) in ('object', 'array') then '"' || replace(p::text, '"', '""') || '"'
    else p #>> '{}'
  end;
$$;

create or replace function public.admin_export_report(p_report text, p_from date default null, p_to date default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_key text := lower(btrim(coalesce(p_report, '')));
  v_cat jsonb;
  v_res jsonb;
  v_cols text[];
  v_lines text[] := '{}';
  v_row jsonb;
  v_cells text[];
  c text;
  v_n integer;
begin
  select e into v_cat from jsonb_array_elements(public._report_catalogue()) e where e ->> 'key' = v_key;
  if v_cat is null then
    raise exception 'Unknown report %. See admin_report_catalogue() for the list.', v_key using errcode = '22023';
  end if;
  if not public.admin_mfa_satisfied()
     or not (public.has_admin_permission('bookings', 'export') or public.has_admin_permission('analytics', 'export')) then
    raise exception 'Permission denied: exporting needs the bookings.export or analytics.export permission and MFA.' using errcode = '42501';
  end if;
  if (v_cat ->> 'personal_data')::boolean and not public.has_admin_permission('bookings', 'export') then
    raise exception 'Permission denied: this report holds personal data and needs the bookings.export permission.' using errcode = '42501';
  end if;
  v_res := public.admin_operations_report(v_key, p_from, p_to, 5000);
  select array_agg(x order by o) into v_cols from jsonb_array_elements_text(v_cat -> 'columns') with ordinality t(x, o);

  -- header: money columns are shown in rupees
  v_lines := array_append(v_lines, array_to_string(
    array(select '"' || regexp_replace(col, '_paise$', '_inr') || '"' from unnest(v_cols) with ordinality u(col, o) order by o), ','));
  for v_row in select e from jsonb_array_elements(v_res -> 'rows') e loop
    v_cells := '{}';
    foreach c in array v_cols loop
      if c like '%\_paise' and jsonb_typeof(v_row -> c) = 'number' then
        v_cells := array_append(v_cells, to_char(round((v_row ->> c)::numeric / 100, 2), 'FM999999999990.00'));
      else
        v_cells := array_append(v_cells, public._csv_cell(v_row -> c));
      end if;
    end loop;
    v_lines := array_append(v_lines, array_to_string(v_cells, ','));
  end loop;
  v_n := jsonb_array_length(v_res -> 'rows');

  perform public._audit('report.exported', 'reports', v_key, 'success',
    jsonb_build_object('report', v_key, 'from', v_res ->> 'from', 'to', v_res ->> 'to', 'rows', v_n,
                       'personal_data', (v_cat ->> 'personal_data')::boolean));
  return jsonb_build_object(
    'report', v_key, 'title', v_cat ->> 'title', 'from', v_res ->> 'from', 'to', v_res ->> 'to', 'row_count', v_n,
    'filename', format('anthariksha-%s-%s-to-%s.csv', replace(v_key, '_', '-'), v_res ->> 'from', v_res ->> 'to'),
    'mime_type', 'text/csv;charset=utf-8',
    'csv', chr(65279) || array_to_string(v_lines, E'\r\n') || E'\r\n',
    'columns', to_jsonb(v_cols), 'rows', v_res -> 'rows', 'truncated', v_n >= 5000);
end;
$$;

-- ── 4. DASHBOARD COUNTS ─────────────────────────────────────────────────────────
create or replace function public.admin_dashboard_operations_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Booking view permission required.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'as_of', now(),
    'requests', jsonb_build_object(
      'booking_requests_new', (select count(*) from public.booking_enquiries where request_kind = 'booking_request' and status = 'new'),
      'enquiries_open', (select count(*) from public.booking_enquiries where status in ('new', 'in_review', 'quoted')),
      'unassigned_open', (select count(*) from public.booking_enquiries where status in ('new', 'in_review', 'quoted') and assigned_to is null),
      'follow_ups_due', (select count(*) from public.booking_enquiries where status in ('new', 'in_review', 'quoted')
                           and follow_up_at is not null and follow_up_at <= now())),
    'bookings_by_stage', coalesce((select jsonb_object_agg(st, n) from (
        select public._booking_stage(b.id) st, count(*) n from public.bookings b
         where b.trek_date is null or b.trek_date >= v_today - 30 group by 1) x), '{}'::jsonb),
    'departures_next_14_days', jsonb_build_object(
      'count', (select count(*) from public.trek_departures where status in ('scheduled', 'active')
                  and departure_date between v_today and v_today + 14),
      'without_lead', (select count(*) from public.trek_departures d where d.status in ('scheduled', 'active')
                  and d.departure_date between v_today and v_today + 14
                  and not exists (select 1 from public.trek_lead_assignments a where a.departure_id = d.id)),
      'cancelled_with_bookings', (select count(*) from public.trek_departures d where d.status = 'cancelled' and d.departure_date >= v_today
                  and exists (select 1 from public.departure_passenger_assignments pa join public.bookings b on b.id = pa.booking_id
                               where pa.departure_id = d.id and b.status = 'confirmed'))),
    'incidents_open', coalesce((select jsonb_object_agg(severity, n) from (
        select severity, count(*) n from public.departure_incidents where status in ('open', 'in_progress') group by 1) x), '{}'::jsonb),
    'grievances', case when public._can_view_grievances() or public.fn_can_view_ticketing() then jsonb_build_object(
      'open', (select count(*) from public.customer_grievances where status not in ('resolved', 'closed')),
      'ack_overdue', (select count(*) from public.customer_grievances where status not in ('resolved', 'closed')
                        and acknowledged_at is null and now() > ack_due_at),
      'resolution_overdue', (select count(*) from public.customer_grievances where status not in ('resolved', 'closed')
                        and now() > resolution_due_at)) end,
    'messages_needing_attention', jsonb_build_object(
      'failed_7_days', (select count(*) from public.communication_messages where status = 'failed' and created_at > now() - interval '7 days'),
      'held_not_configured_7_days', (select count(*) from public.communication_messages where status = 'held_disabled'
                                       and created_at > now() - interval '7 days')),
    'refunds_open', (select count(*) from public.refunds where refund_status in ('requested', 'under_review', 'approved', 'refund_processing')),
    'cancellations_awaiting_review', (select count(*) from public.cancellations where status in ('requested', 'under_review')));
end;
$$;

-- ── 5. PRIVILEGES ───────────────────────────────────────────────────────────────
revoke all on function public._report_catalogue(), public._csv_cell(jsonb) from public, anon, authenticated;
revoke all on function
  public.admin_report_catalogue(), public.admin_operations_report(text, date, date, integer),
  public.admin_export_report(text, date, date), public.admin_dashboard_operations_summary()
  from public, anon;
grant execute on function
  public.admin_report_catalogue(), public.admin_operations_report(text, date, date, integer),
  public.admin_export_report(text, date, date), public.admin_dashboard_operations_summary()
  to authenticated, service_role;

-- ── 6. POST-CHECKS ──────────────────────────────────────────────────────────────
do $$
begin
  if has_function_privilege('anon', 'public.admin_export_report(text, date, date)', 'execute')
     or has_function_privilege('anon', 'public.admin_operations_report(text, date, date, integer)', 'execute')
     or has_function_privilege('authenticated', 'public._csv_cell(jsonb)', 'execute') then
    raise exception 'STEP76 POST-CHECK: a report function is exposed to the wrong role.';
  end if;
  if jsonb_array_length(public._report_catalogue()) <> 20 then
    raise exception 'STEP76 POST-CHECK: the report catalogue should list 20 reports.';
  end if;
  raise notice 'STEP76_OK';
end $$;

commit;
