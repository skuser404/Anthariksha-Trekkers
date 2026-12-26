-- =============================================================================
-- STEP 112R — Rollback of Step 112 Booking Lifecycle & Security Hardening
-- =============================================================================
-- TARGET : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- WARNING: Rolling back Step 112 removes SEC-O1 MFA/session checks, late-capture
--          protection on expired/cancelled/needs_review orders, cancellation
--          idempotency guards, trg_bookings_status_transition_guard, and drops
--          trek_lead_plan_tokens.used_at (recorded single-use timestamps lost).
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
    raise exception 'ABORTED (step 112R, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
end $$;

-- 1. Drop booking status transition guard trigger & function
drop trigger if exists trg_bookings_status_transition_guard on public.bookings;
drop function if exists public.fn_bookings_status_transition_guard();

-- 2. Restore Step 99 fn_can_manage_trek_operations()
create or replace function public.fn_can_manage_trek_operations()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null and (
    (public.admin_session_valid() and (
      public.has_admin_permission('bookings', 'update')
      or public.has_admin_permission('bookings', 'approve')
      or public.has_admin_permission('treks', 'edit')
    ))
    or public.has_admin_role(array['super_admin', 'admin', 'booking_admin', 'support_admin'])
    or exists (
      select 1
      from public.trek_lead_profiles lp
      where lp.user_id = auth.uid()
        and lp.is_active = true
        and lp.role_tier = 'operations_manager'
        and (lp.access_expires_at is null or lp.access_expires_at > now())
    )
  );
$$;

revoke all on function public.fn_can_manage_trek_operations() from public;
grant execute on function public.fn_can_manage_trek_operations() to authenticated;

-- 3. Restore Step 60 svc_payment_record_event(...)
create or replace function public.svc_payment_record_event(
  p_provider text, p_event_id text, p_event_type text, p_provider_order_id text, p_provider_payment_id text,
  p_amount_paise integer, p_currency text, p_payment_status text, p_signature_verified boolean, p_payload_sha256 text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_ev bigint;
  v_prev text;
  o public.payment_gateway_orders%rowtype;
  v_bstatus text;
  v_pay uuid;
  v_outcome text;
  v_detail text;
begin
  if not coalesce(p_signature_verified, false) then
    insert into public.audit_log (actor, action, entity, entity_id, meta)
    values (null, 'gateway_event_rejected_signature', 'payment_gateway_events', left(coalesce(p_event_id, '-'), 200),
            jsonb_build_object('provider', p_provider, 'event_type', left(p_event_type, 80), 'payload_sha256', p_payload_sha256));
    return jsonb_build_object('ok', false, 'duplicate_event', false, 'outcome', 'rejected_signature');
  end if;

  insert into public.payment_gateway_events (provider, provider_event_id, event_type, provider_order_id, provider_payment_id,
                                             amount_paise, currency, signature_verified, payload_sha256)
  values (p_provider, p_event_id, p_event_type, p_provider_order_id, p_provider_payment_id,
          p_amount_paise, p_currency, coalesce(p_signature_verified, false), lower(p_payload_sha256))
  on conflict (provider, provider_event_id) do nothing
  returning id into v_ev;
  if v_ev is null then
    select outcome into v_prev from public.payment_gateway_events where provider = p_provider and provider_event_id = p_event_id;
    return jsonb_build_object('ok', true, 'duplicate_event', true, 'outcome', v_prev);
  end if;

  select * into o from public.payment_gateway_orders
   where provider = p_provider and provider_order_id = p_provider_order_id for update;
  if not found then
    v_outcome := 'unknown_order'; v_detail := 'No matching order.';
  elsif p_event_type in ('payment.captured', 'order.paid', 'checkout.verified') and p_payment_status = 'captured' then
    if p_amount_paise is distinct from o.amount_paise or p_currency is distinct from o.currency then
      v_outcome := 'amount_mismatch'; v_detail := 'Captured amount or currency differs from the order. Manual review required.';
      if o.status <> 'paid' then
        update public.payment_gateway_orders set status = 'needs_review', status_detail = v_detail where id = o.id;
      end if;
    elsif o.status = 'paid' then
      v_outcome := case when o.provider_payment_id = p_provider_payment_id then 'already_applied' else 'needs_review' end;
      v_detail := case when v_outcome = 'needs_review' then 'A second payment was captured for an already paid order: refund required.' end;
    else
      select status into v_bstatus from public.bookings where id = o.booking_id;
      if v_bstatus = 'cancelled' then
        v_outcome := 'needs_review'; v_detail := 'Payment captured for a cancelled booking: refund required.';
        update public.payment_gateway_orders set status = 'needs_review', status_detail = v_detail,
               provider_payment_id = p_provider_payment_id where id = o.id;
      else
        v_pay := public._payment_apply_to_booking(o, p_provider_payment_id);
        update public.payment_gateway_orders
           set status = 'paid', provider_payment_id = p_provider_payment_id, booking_payment_id = v_pay, paid_at = now(),
               status_detail = null
         where id = o.id;
        v_outcome := 'applied';
      end if;
    end if;
  elsif p_event_type = 'payment.failed' then
    if o.status in ('created', 'attempted') then
      update public.payment_gateway_orders set status = 'failed', status_detail = 'Provider reported the payment failed.' where id = o.id;
    end if;
    v_outcome := 'failed_recorded';
  else
    v_outcome := 'ignored';
  end if;

  update public.payment_gateway_events set outcome = v_outcome, outcome_detail = v_detail, processed_at = now() where id = v_ev;
  if v_outcome in ('amount_mismatch', 'needs_review', 'rejected_signature') then
    insert into public.audit_log (actor, action, entity, entity_id, meta)
    values (null, 'gateway_event_' || v_outcome, 'payment_gateway_events', v_ev::text,
            jsonb_build_object('provider_order_id', p_provider_order_id, 'provider_payment_id', p_provider_payment_id,
                               'amount_paise', p_amount_paise, 'detail', v_detail));
  end if;
  return jsonb_build_object('ok', true, 'duplicate_event', false, 'outcome', v_outcome, 'booking_payment_id', v_pay);
end $$;

revoke all on function public.svc_payment_record_event(text, text, text, text, text, integer, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.svc_payment_record_event(text, text, text, text, text, integer, text, text, boolean, text) to service_role;

-- 4. Restore Step 33 admin_process_cancellation_refund(...)
create or replace function public.admin_process_cancellation_refund(
  p_cancellation_id uuid,
  p_decision text,
  p_refund_status text default 'under_review',
  p_refund_amount_paise integer default 0,
  p_refund_reference text default null,
  p_refund_method text default null,
  p_policy_tier_key text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_c record;
  v_b record;
  v_rid uuid;
  v_inv_no text;
  v_new_pay_status text;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking admin permission required.' using errcode = '42501';
  end if;
  if p_decision not in ('under_review', 'approved', 'rejected') then
    raise exception 'Invalid cancellation decision.';
  end if;
  if coalesce(p_refund_amount_paise, 0) < 0 then
    raise exception 'Refund amount cannot be negative.';
  end if;
  if p_refund_status in ('partially_refunded', 'refunded') and char_length(btrim(coalesce(p_refund_reference, ''))) < 2 then
    raise exception 'Actual refund transaction reference is required before marking refund complete.';
  end if;

  select * into v_c from public.cancellations where id = p_cancellation_id for update;
  if not found then raise exception 'Cancellation request not found.' using errcode = 'P0002'; end if;
  select * into v_b from public.bookings where id = v_c.booking_id for update;

  if coalesce(p_refund_amount_paise, 0) > coalesce(v_b.total_paid_paise, 0) then
    raise exception 'Refund amount cannot exceed verified amount paid.';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);

  update public.cancellations
  set status = p_decision, policy_tier_key = coalesce(p_policy_tier_key, policy_tier_key),
      proposed_refund_paise = coalesce(p_refund_amount_paise, 0), admin_notes = nullif(btrim(p_notes), ''),
      reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
  where id = p_cancellation_id;

  insert into public.refunds (
    cancellation_id, booking_id, refund_amount_paise, refund_status, refund_reference,
    refund_method, verified_by, verified_at, notes
  ) values (
    p_cancellation_id, v_b.id, coalesce(p_refund_amount_paise, 0), p_refund_status,
    nullif(btrim(p_refund_reference), ''), nullif(btrim(p_refund_method), ''),
    case when p_refund_status in ('partially_refunded', 'refunded') then v_uid else null end,
    case when p_refund_status in ('partially_refunded', 'refunded') then now() else null end,
    nullif(btrim(p_notes), '')
  )
  returning id into v_rid;

  v_new_pay_status := case
    when p_refund_status = 'refunded' then 'fully_refunded'
    when p_refund_status = 'partially_refunded' then 'partially_refunded'
    when p_refund_status in ('approved', 'refund_processing') then 'refund_pending'
    else v_b.payment_status
  end;

  if p_decision = 'approved' then
    update public.bookings
    set status = 'cancelled', payment_status = v_new_pay_status, updated_by = v_uid
    where id = v_b.id;

    v_inv_no := public.fn_generate_non_guessable_ref('AT-INV-' || to_char(now() at time zone 'UTC', 'YYYYMM'));
    insert into public.invoices (
      invoice_number, booking_id, document_kind, total_amount_paise, paid_amount_paise,
      pending_amount_paise, tax_amount_paise, currency, payment_status_snapshot, issued_by, snapshot
    ) values (
      v_inv_no, v_b.id, 'cancellation_refund', coalesce(v_b.total_amount_paise, 0), coalesce(v_b.total_paid_paise, 0),
      0, coalesce(v_b.tax_amount_paise, 0), coalesce(v_b.currency, 'INR'), v_new_pay_status, v_uid,
      jsonb_build_object('cancellation_id', p_cancellation_id, 'refund_id', v_rid, 'refund_amount_paise', p_refund_amount_paise, 'refund_status', p_refund_status)
    );
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'admin_process_cancellation_refund', 'cancellations', p_cancellation_id::text, jsonb_build_object('decision', p_decision, 'refund_status', p_refund_status, 'refund_amount_paise', p_refund_amount_paise));

  return jsonb_build_object('ok', true, 'cancellation_id', p_cancellation_id, 'refund_id', v_rid, 'invoice_number', v_inv_no, 'refund_status', p_refund_status);
end;
$$;

revoke all on function public.admin_process_cancellation_refund(uuid,text,text,integer,text,text,text,text) from public, anon;
grant execute on function public.admin_process_cancellation_refund(uuid,text,text,integer,text,text,text,text) to authenticated;

-- 5. Restore Step 99 STABLE resolve_lead_plan_token(text) and drop used_at
create or replace function public.resolve_lead_plan_token(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_hash text;
  v_row record;
begin
  if auth.uid() is null then
    return jsonb_build_object('valid', false, 'reason', 'sign_in_required');
  end if;
  v_hash := encode(extensions.digest(convert_to(btrim(coalesce(p_token, '')), 'UTF8'), 'sha256'), 'hex');
  select t.plan_id, t.expires_at, t.revoked_at, lp.user_id
  into v_row
  from public.trek_lead_plan_tokens t
  join public.trek_lead_profiles lp on lp.id = t.lead_id
  where t.token_hash = v_hash
  limit 1;

  if not found or v_row.revoked_at is not null or v_row.expires_at <= now() then
    return jsonb_build_object('valid', false, 'reason', 'expired_or_revoked');
  end if;
  if v_row.user_id <> auth.uid() and not public.fn_can_manage_trek_operations() then
    return jsonb_build_object('valid', false, 'reason', 'not_assigned_recipient');
  end if;
  return jsonb_build_object('valid', true, 'plan_id', v_row.plan_id, 'expires_at', v_row.expires_at);
end;
$$;

revoke all on function public.resolve_lead_plan_token(text) from public, anon;
grant execute on function public.resolve_lead_plan_token(text) to authenticated;

alter table public.trek_lead_plan_tokens
  drop column if exists used_at;

notify pgrst, 'reload schema';

commit;
