-- =============================================================================
-- STEP 78R — Roll back step 78 (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:   STAGING (project uygidabjpzbcmmgwnrku).
-- Effect:   restores admin_create_ticket() to the step 70 text and admin_report() to the step 62
--           text, removes the custom-trip trigger and CHECK, and makes bookings.trek_id NOT NULL
--           again.
-- Refuses:  when any booking has no catalogue trek (a custom trip created after step 78). Those
--           bookings cannot be given a placeholder trek, and NOT NULL cannot be restored while they
--           exist. Keep step 78, or decide with the owner what those bookings should reference.
-- Destructive: no. No row is changed or deleted.
-- =============================================================================

begin;

do $$
declare
  v_custom integer;
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.bookings'::regclass and conname = 'bookings_trip_identified') then
    raise exception 'STEP78R: step 78 is not installed. Nothing to roll back.';
  end if;
  select count(*) into v_custom from public.bookings where trek_id is null;
  if v_custom > 0 then
    raise exception 'STEP78R: % booking(s) are custom trips with no catalogue trek. Rolling back would need a placeholder trek, which is not allowed. Keep step 78 or review these bookings with the owner.', v_custom;
  end if;
end $$;

-- ── admin_create_ticket(): step 70 text, verbatim ──────────────────────────────
create or replace function public.admin_create_ticket(
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_trek_id text := nullif(btrim(coalesce(p_payload ->> 'trek_id', '')), '');
  v_trek_name text;
  v_cust_name text := btrim(coalesce(p_payload ->> 'customer_name', ''));
  v_cust_email text := lower(btrim(coalesce(p_payload ->> 'customer_email', '')));
  v_cust_phone text := btrim(coalesce(p_payload ->> 'contact_phone', ''));
  v_user_id uuid := nullif(btrim(coalesce(p_payload ->> 'user_id', '')), '')::uuid;
  v_enq_id uuid := nullif(btrim(coalesce(p_payload ->> 'source_enquiry_id', '')), '')::uuid;
  v_dep_date date := nullif(btrim(coalesce(p_payload ->> 'departure_date', '')), '')::date;
  v_ret_date date := nullif(btrim(coalesce(p_payload ->> 'return_date', '')), '')::date;
  v_party integer := coalesce(nullif(p_payload ->> 'party_size', '')::integer, 1);
  v_total_paise integer := coalesce(nullif(p_payload ->> 'total_amount_paise', '')::integer, 0);
  v_adv_paise integer := coalesce(nullif(p_payload ->> 'advance_amount_paise', '')::integer, 0);
  v_add_paise integer := coalesce(nullif(p_payload ->> 'additional_paid_paise', '')::integer, 0);
  v_total_init_paid integer := 0;
  v_tax_bps integer := 0;
  v_tax_paise integer := 0;
  v_tax_label text := null;
  v_biz record;
  v_status text := coalesce(nullif(btrim(p_payload ->> 'trip_status'), ''), 'confirmed');
  v_pay_status text := 'unpaid';
  v_pay_method text := btrim(coalesce(p_payload ->> 'payment_method', 'Bank Transfer / UPI'));
  v_pay_ref text := btrim(coalesce(p_payload ->> 'payment_reference', ''));
  v_pay_date date := coalesce(nullif(btrim(p_payload ->> 'payment_date'), '')::date, current_date);
  v_booking_id uuid;
  v_booking_code text;
  v_inv_id uuid;
  v_inv_no text;
  v_doc_kind text;
  v_idemp uuid := nullif(btrim(coalesce(p_payload ->> 'client_request_id', '')), '')::uuid;
  v_prior record;  -- step 70
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking admin permission required.' using errcode = '42501';
  end if;

  if v_idemp is not null then
    select id, booking_code, status, payment_status into v_prior  -- step 70
    from public.bookings where client_request_id = v_idemp;
    if found then
      return jsonb_build_object('ok', true, 'idempotent', true, 'booking_id', v_prior.id, 'booking_code', v_prior.booking_code, 'status', v_prior.status, 'payment_status', v_prior.payment_status);
    end if;
  end if;

  if char_length(v_cust_name) < 2 then raise exception 'Customer name is required.'; end if;
  if v_party < 1 or v_party > 60 then raise exception 'Traveller count must be between 1 and 60.'; end if;
  if v_total_paise < 0 or v_adv_paise < 0 or v_add_paise < 0 then
    raise exception 'Financial amounts cannot be negative.';
  end if;
  if v_ret_date is not null and v_dep_date is not null and v_ret_date < v_dep_date then
    raise exception 'Return date cannot precede departure date.';
  end if;

  v_total_init_paid := v_adv_paise + v_add_paise;
  if v_total_init_paid > 0 and char_length(v_pay_ref) < 2 then
    raise exception 'Payment reference or evidence is mandatory when recording received payment.';
  end if;

  select * into v_biz from public.business_invoice_settings where id = 1;
  if coalesce(v_biz.tax_enabled, false) and coalesce(v_biz.tax_rate_bps, 0) > 0 then
    v_tax_bps := v_biz.tax_rate_bps;
    v_tax_label := coalesce(v_biz.tax_label, 'Tax');
    v_tax_paise := round((v_total_paise::numeric * v_tax_bps::numeric) / 10000)::integer;
  end if;

  if v_total_init_paid > (v_total_paise + v_tax_paise) and coalesce((p_payload ->> 'allow_overpayment_adjustment')::boolean, false) = false then
    raise exception 'Verified payments received cannot exceed total booking amount without recorded adjustment.';
  end if;

  if v_trek_id is not null then
    select name into v_trek_name from public.treks where id = v_trek_id;
  end if;
  v_trek_name := coalesce(nullif(btrim(p_payload ->> 'trek_name'), ''), v_trek_name, v_trek_id, 'Custom Trek');

  if v_total_init_paid >= (v_total_paise + v_tax_paise) and (v_total_paise + v_tax_paise) > 0 then
    v_pay_status := 'fully_paid';
    v_doc_kind := 'final_receipt';
  elsif v_adv_paise > 0 and v_add_paise > 0 then
    v_pay_status := 'partially_paid';
    v_doc_kind := 'advance_receipt';
  elsif v_total_init_paid > 0 then
    v_pay_status := 'advance_partial';
    v_doc_kind := 'advance_receipt';
  else
    v_pay_status := 'unpaid';
    v_doc_kind := 'booking_confirmation';
  end if;

  if v_status not in ('new', 'contacted', 'confirmed', 'cancelled') then
    v_status := 'confirmed';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  v_booking_code := public.fn_generate_non_guessable_ref('AT-BK');
  v_inv_no := public.fn_generate_non_guessable_ref('AT-INV-' || to_char(now() at time zone 'UTC', 'YYYYMM'));

  insert into public.bookings (
    user_id, booking_ref, booking_code, source_enquiry_id, trek_id, trek_name,
    full_name, customer_email, phone, trek_date, return_date, party_size,
    pickup_location, accommodation_pref, transport_pref, emergency_contact, notes,
    status, payment_status, currency, subtotal_paise, final_amount_paise,
    total_amount_paise, total_paid_paise, tax_rate_bps, tax_amount_paise, tax_label,
    admin_notes, created_by_admin, updated_by, client_request_id
  ) values (
    v_user_id, v_booking_code, v_booking_code, v_enq_id, coalesce(v_trek_id, 'custom'), v_trek_name,
    v_cust_name, nullif(v_cust_email, ''), v_cust_phone, v_dep_date, v_ret_date, v_party,
    nullif(btrim(p_payload ->> 'pickup_location'), ''),
    nullif(btrim(p_payload ->> 'accommodation_pref'), ''),
    nullif(btrim(p_payload ->> 'transport_pref'), ''),
    nullif(btrim(p_payload ->> 'emergency_contact'), ''),
    nullif(btrim(p_payload ->> 'special_instructions'), ''),
    v_status, v_pay_status, coalesce(nullif(btrim(p_payload ->> 'currency'), ''), 'INR'),
    v_total_paise, v_total_paise, v_total_paise, v_total_init_paid, v_tax_bps, v_tax_paise, v_tax_label,
    nullif(btrim(p_payload ->> 'admin_notes'), ''), v_uid, v_uid, v_idemp
  )
  returning id into v_booking_id;

  if v_enq_id is not null then
    update public.booking_enquiries
    set status = 'converted', converted_booking_id = v_booking_id, reviewed_by = v_uid
    where id = v_enq_id;
  end if;

  if v_total_init_paid > 0 then
    insert into public.booking_payments (
      booking_id, amount_paise, currency, payment_stage, payment_method, payment_reference,
      payment_date, verification_status, verified_by, verified_at, notes, idempotency_key, created_by
    ) values (
      v_booking_id, v_total_init_paid, coalesce(nullif(btrim(p_payload ->> 'currency'), ''), 'INR'),
      case when v_pay_status = 'fully_paid' then 'final' else 'advance' end,
      v_pay_method, v_pay_ref, v_pay_date, 'verified', v_uid, now(),
      'Verified at admin ticket creation',
      v_booking_id::text || ':init:' || lower(v_pay_ref), v_uid
    );
  end if;

  insert into public.invoices (
    invoice_number, booking_id, document_kind, total_amount_paise, paid_amount_paise,
    pending_amount_paise, tax_amount_paise, tax_label, currency, payment_status_snapshot,
    terms_version, issued_by, snapshot
  ) values (
    v_inv_no, v_booking_id, v_doc_kind, v_total_paise + v_tax_paise, v_total_init_paid,
    greatest(0, (v_total_paise + v_tax_paise) - v_total_init_paid), v_tax_paise, v_tax_label,
    coalesce(nullif(btrim(p_payload ->> 'currency'), ''), 'INR'), v_pay_status,
    coalesce(nullif(btrim(p_payload ->> 'terms_version'), ''), '2026-11-30.v2'),
    v_uid,
    jsonb_build_object(
      'booking_code', v_booking_code, 'customer_name', v_cust_name, 'customer_email', v_cust_email,
      'contact_phone', v_cust_phone, 'trek_name', v_trek_name, 'departure_date', v_dep_date,
      'return_date', v_ret_date, 'party_size', v_party
    )
  )
  returning id into v_inv_id;

  insert into public.booking_status_history (
    booking_id, from_status, to_status, from_payment_status, to_payment_status, actor_id, reason
  ) values (
    v_booking_id, null, v_status, null, v_pay_status, v_uid, 'Admin ticket created'
  );

  insert into public.spreadsheet_sync_jobs (booking_id, sheet_row_key, action, payload, status)
  values (
    v_booking_id, v_booking_code, 'upsert_row',
    jsonb_build_object('booking_code', v_booking_code, 'invoice_number', v_inv_no, 'customer_name', v_cust_name, 'trek_name', v_trek_name, 'status', v_status, 'payment_status', v_pay_status),
    case when coalesce(v_biz.google_sheets_enabled, false) and coalesce(v_biz.google_sheet_id, '') <> '' then 'pending' else 'disabled_unconfigured' end
  )
  on conflict (sheet_row_key) do update set payload = excluded.payload, updated_at = now();

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'admin_create_ticket', 'bookings', v_booking_id::text, jsonb_build_object('booking_code', v_booking_code, 'invoice_number', v_inv_no, 'total_paise', v_total_paise));

  return jsonb_build_object(
    'ok', true, 'idempotent', false,
    'booking_id', v_booking_id, 'booking_code', v_booking_code,
    'invoice_id', v_inv_id, 'invoice_number', v_inv_no,
    'document_kind', v_doc_kind,
    'status', v_status, 'payment_status', v_pay_status,
    'total_amount_paise', v_total_paise + v_tax_paise,
    'total_paid_paise', v_total_init_paid,
    'outstanding_paise', greatest(0, (v_total_paise + v_tax_paise) - v_total_init_paid)
  );
end;
$$;

revoke all on function public.admin_create_ticket(jsonb) from public, anon;
grant execute on function public.admin_create_ticket(jsonb) to authenticated;

-- ── admin_report(): step 62 text, verbatim ─────────────────────────────────────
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
    raise exception 'STEP78R ABORTED: visitors can run reports.';
  end if;
  raise notice 'STEP78R: step 62 reports restored; visitors still cannot run them.';
end
$$;

revoke all on function public.admin_report(text, date, date, integer) from public, anon;
grant execute on function public.admin_report(text, date, date, integer) to authenticated;

drop trigger if exists trg_bookings_custom_trip_guard on public.bookings;
drop function if exists public.fn_bookings_custom_trip_guard();
alter table public.bookings drop constraint if exists bookings_trip_identified;
alter table public.bookings alter column trek_id set not null;
comment on column public.bookings.trek_id is null;

do $$ begin raise notice 'STEP78R_OK: step 78 removed. No row was changed.'; end $$;

commit;
