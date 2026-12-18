-- =============================================================================
-- STEP 70R — Roll back step 70 (STAGING ONLY)
-- =============================================================================
-- Target:   STAGING (project uygidabjpzbcmmgwnrku).
-- Requires: steps 72 and 74 rolled back first (72R, 74R).
-- Effect:   removes the step 70 functions and triggers. Data-preserving: ticket rows, ticket
--           history and enquiry history are KEPT when they hold rows (with their
--           append-only guards); empty tables are dropped. The settings row is kept if an
--           administrator changed it. Enquiry workflow columns are dropped only if unused.
--           Bookings, enquiries, payments, invoices, cancellations and refunds are not touched.
-- Destructive: no (only empty objects are dropped).
-- =============================================================================

begin;

do $$
begin
  if to_regclass('public.booking_process_settings') is null then
    raise exception 'STEP70R: step 70 is not installed. Nothing to roll back.';
  end if;
  -- Steps 72 and 74 call step 70 functions. Their rollbacks keep tables that hold rows, so
  -- check for their functions, not their tables.
  if to_regprocedure('public.admin_departure_overview(date, date)') is not null
     or to_regprocedure('public.customer_submit_grievance(jsonb)') is not null then
    raise exception 'STEP70R: roll back steps 74 and 72 first (74R, then 72R).';
  end if;
  -- Step 78 replaces admin_create_ticket again; restoring the step 33 text over it would bring back
  -- the 'custom' placeholder while bookings.trek_id accepts NULL.
  if exists (select 1 from pg_constraint where conrelid = 'public.bookings'::regclass and conname = 'bookings_trip_identified') then
    raise exception 'STEP70R: roll back step 78 first (78R).';
  end if;
end $$;

drop trigger if exists trg_booking_enquiries_created on public.booking_enquiries;
drop trigger if exists trg_booking_enquiries_zz_notify_new on public.booking_enquiries;
drop trigger if exists trg_bookings_zz_workflow on public.bookings;
drop trigger if exists trg_bookings_cancel_ticket on public.bookings;
drop trigger if exists trg_booking_payments_zz_notify on public.booking_payments;
drop trigger if exists trg_cancellations_zz_notify on public.cancellations;
drop trigger if exists trg_refunds_zz_notify on public.refunds;

drop function if exists public.admin_save_booking_process_settings(jsonb);
drop function if exists public.admin_get_booking_process_settings();
drop function if exists public.admin_booking_timeline(uuid, uuid);
drop function if exists public.staff_verify_ticket(text);
drop function if exists public.admin_get_ticket(uuid);
drop function if exists public.admin_attach_ticket_document(uuid, uuid);
drop function if exists public.admin_cancel_ticket(uuid, text);
drop function if exists public.admin_reissue_ticket(uuid, text);
drop function if exists public.admin_issue_ticket(uuid, text);
drop function if exists public.admin_confirm_booking_request(uuid, jsonb);
drop function if exists public.admin_set_enquiry_status(uuid, text, text, boolean);
drop function if exists public.admin_record_enquiry_contact(uuid, text, text);
drop function if exists public.admin_add_enquiry_note(uuid, text, timestamptz);
drop function if exists public.admin_assign_enquiry(uuid, uuid);
drop function if exists public.admin_enquiry_queue(text, integer);
drop function if exists public.customer_get_ticket(uuid);
drop function if exists public.customer_get_booking_timeline(uuid, uuid);
drop function if exists public.customer_booking_overview();
drop function if exists public.customer_submit_booking_request(jsonb);
drop function if exists public.fn_refunds_notify();
drop function if exists public.fn_cancellations_notify();
drop function if exists public.fn_booking_payments_notify();
drop function if exists public.fn_bookings_cancel_ticket();
drop function if exists public.fn_bookings_workflow_deferred();
drop function if exists public.fn_booking_enquiries_notify_new();
drop function if exists public.fn_booking_enquiries_created();
drop function if exists public._maybe_auto_ticket(uuid);
drop function if exists public._issue_ticket(uuid, text, text);
drop function if exists public._ticket_json(uuid);
drop function if exists public._ticket_qr_payload(text);
drop function if exists public._ticket_snapshot(uuid);
drop function if exists public._ticket_rule_met(uuid);
drop function if exists public._booking_whatsapp_number(uuid);
drop function if exists public.enquiry_stage(public.booking_enquiries);
drop function if exists public.booking_stage(public.bookings);
drop function if exists public._enquiry_stage(uuid);
drop function if exists public._booking_stage(uuid);
drop function if exists public._stage_label(text);
drop function if exists public._ticket_event(uuid, uuid, text, text, jsonb);
drop function if exists public._enquiry_event(uuid, text, text, text, text, text, text, jsonb);

-- admin_create_ticket(): back to the step 33 text exactly (this brings back the step 33
-- retry-check defect that step 70 fixed; see the step 70 header).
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
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking admin permission required.' using errcode = '42501';
  end if;

  if v_idemp is not null then
    select id, booking_code, status, payment_status, total_amount_paise, total_paid_paise, outstanding_paise
    into v_booking_id, v_booking_code, v_status, v_pay_status, v_total_paise, v_total_init_paid, v_tax_paise
    from public.bookings where client_request_id = v_idemp;
    if found then
      return jsonb_build_object('ok', true, 'idempotent', true, 'booking_id', v_booking_id, 'booking_code', v_booking_code, 'status', v_status, 'payment_status', v_pay_status);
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

do $$
declare
  v_n bigint;
  t text;
  v_kept text[] := '{}';
begin
  -- Dependent order: ticket events -> tickets.
  foreach t in array array['booking_ticket_events', 'booking_tickets', 'booking_enquiry_events'] loop
    execute format('select count(*) from public.%I', t) into v_n;
    if v_n = 0 then
      execute format('drop table public.%I', t);
    else
      v_kept := array_append(v_kept, t || '=' || v_n);
    end if;
  end loop;
  -- Also used by the step 72 operations log and the step 74 grievance history and notes when
  -- their rollbacks kept them.
  if to_regclass('public.booking_ticket_events') is null and to_regclass('public.booking_enquiry_events') is null
     and to_regclass('public.departure_operation_events') is null and to_regclass('public.grievance_events') is null
     and to_regclass('public.customer_support_notes') is null then
    drop function if exists public.fn_booking_workflow_append_only();
  end if;
  if to_regclass('public.booking_tickets') is null then
    drop function if exists public.fn_booking_tickets_guard();
  end if;

  if not exists (select 1 from public.booking_process_settings
                  where updated_by is not null or ticket_requires <> 'staff_confirmation' or not auto_issue_tickets
                     or ticket_footer_note is not null) then
    drop table public.booking_process_settings;
  else
    v_kept := array_append(v_kept, 'booking_process_settings (changed by an administrator)');
  end if;

  if not exists (select 1 from public.booking_enquiries
                  where request_kind <> 'enquiry' or assigned_to is not null or assigned_at is not null
                     or follow_up_at is not null or last_contacted_at is not null or closed_reason is not null) then
    alter table public.booking_enquiries
      drop column request_kind, drop column assigned_to, drop column assigned_at, drop column follow_up_at,
      drop column last_contacted_at, drop column closed_reason;
  else
    v_kept := array_append(v_kept, 'booking_enquiries workflow columns');
  end if;

  if cardinality(v_kept) > 0 then
    raise notice 'STEP70R: kept (holds data): %', array_to_string(v_kept, ', ');
  end if;
end $$;

do $$ begin raise notice 'STEP70R_OK'; end $$;

commit;
