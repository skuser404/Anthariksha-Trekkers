-- =============================================================================
-- STEP 112 — Booking Lifecycle Guards, Payment Late-Capture Protection,
--            Cancellation Idempotency, Operations MFA Hardening (SEC-O1)
--            & Single-Use Trek Lead Assignment Tokens
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- DEPENDS ON    : Steps 11, 15, 33, 60, 99 committed.
-- VERIFY        : 112V_BOOKING_LIFECYCLE_AND_SECURITY_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/112R_BOOKING_LIFECYCLE_AND_SECURITY_ROLLBACK.sql
--
-- OPERATIONAL NOTE (SEC-O1):
--   After applying Step 112, any trek_lead_profiles row with
--   role_tier = 'operations_manager' MUST hold an AAL2 (MFA-verified) session
--   to satisfy fn_can_manage_trek_operations(). Enroll MFA on Staging
--   operations_manager accounts before running Step 112.
-- =============================================================================

begin;

-- ── 0. STAGING IDENTITY & PREREQUISITE GATE (7-marker Production abort) ──────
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
    raise exception 'ABORTED (step 112, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;

  if pg_catalog.to_regclass('public.bookings') is null
     or pg_catalog.to_regclass('public.cancellations') is null
     or pg_catalog.to_regclass('public.refunds') is null
     or pg_catalog.to_regclass('public.booking_status_history') is null
     or pg_catalog.to_regclass('public.invoices') is null
     or pg_catalog.to_regclass('public.audit_log') is null
     or pg_catalog.to_regclass('public.payment_gateway_orders') is null
     or pg_catalog.to_regclass('public.payment_gateway_events') is null
     or pg_catalog.to_regclass('public.trek_lead_profiles') is null
     or pg_catalog.to_regclass('public.trek_lead_plan_tokens') is null then
    raise exception 'ABORTED (step 112, zero changes): required booking, payment, audit or trek-lead tables are missing.';
  end if;

  if pg_catalog.to_regprocedure('public.admin_session_valid()') is null
     or pg_catalog.to_regprocedure('public.admin_mfa_satisfied()') is null
     or pg_catalog.to_regprocedure('public.has_admin_permission(text,text)') is null
     or pg_catalog.to_regprocedure('public.has_admin_role(text[])') is null
     or pg_catalog.to_regprocedure('public.fn_can_manage_ticketing()') is null
     or pg_catalog.to_regprocedure('public.fn_generate_non_guessable_ref(text)') is null
     or pg_catalog.to_regprocedure('public._payment_apply_to_booking(public.payment_gateway_orders,text)') is null then
    raise exception 'ABORTED (step 112, zero changes): required prerequisite helper functions are missing.';
  end if;
end $$;

-- ── 1. SEC-O1: MFA + VALID SESSION REQUIREMENT IN fn_can_manage_trek_operations()
-- Closes the Step-99 bypass where has_admin_role(...) and operations_manager
-- could satisfy trek-operations authorization without MFA / session checks.
create or replace function public.fn_can_manage_trek_operations()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null and (
    (public.admin_session_valid() and public.admin_mfa_satisfied() and (
      public.has_admin_permission('bookings', 'update')
      or public.has_admin_permission('bookings', 'approve')
      or public.has_admin_permission('treks', 'edit')
    ))
    or (public.admin_session_valid() and public.admin_mfa_satisfied() and (
      public.has_admin_role(array['super_admin', 'admin', 'booking_admin', 'support_admin'])
    ))
    or (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      and exists (
        select 1
        from public.trek_lead_profiles lp
        where lp.user_id = auth.uid()
          and lp.is_active = true
          and lp.role_tier = 'operations_manager'
          and (lp.access_expires_at is null or lp.access_expires_at > now())
      )
    )
  );
$$;

revoke all on function public.fn_can_manage_trek_operations() from public, anon;
grant execute on function public.fn_can_manage_trek_operations() to authenticated;

-- ── 2. PAYMENT LATE-CAPTURE GUARD IN svc_payment_record_event(...) ───────────
-- Routes late captures arriving for cancelled, expired or needs_review orders
-- straight to needs_review + audit_log without applying a payment to bookings.
-- Note: status = 'failed' remains eligible for retry capture on the same order
-- unless the booking itself is cancelled.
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
    elsif o.status in ('cancelled', 'expired', 'needs_review') then
      v_outcome := 'needs_review';
      v_detail := format('Payment captured for order in status %s: manual refund/reconciliation required.', o.status);
      update public.payment_gateway_orders
         set status = 'needs_review',
             status_detail = v_detail,
             provider_payment_id = coalesce(provider_payment_id, p_provider_payment_id)
       where id = o.id;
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
                               'order_status', o.status, 'amount_paise', p_amount_paise, 'detail', v_detail));
  end if;
  return jsonb_build_object('ok', true, 'duplicate_event', false, 'outcome', v_outcome, 'booking_payment_id', v_pay);
end $$;

revoke all on function public.svc_payment_record_event(text, text, text, text, text, integer, text, text, boolean, text) from public, anon, authenticated;
grant execute on function public.svc_payment_record_event(text, text, text, text, text, integer, text, text, boolean, text) to service_role;

-- ── 3. CANCELLATION IDEMPOTENCY, DECISION GUARD & HISTORY ────────────────────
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
  v_to_status text;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking admin permission required.' using errcode = '42501';
  end if;
  if p_decision not in ('under_review', 'approved', 'rejected') then
    raise exception 'Invalid cancellation decision.' using errcode = '22023';
  end if;
  if p_refund_status not in ('requested', 'under_review', 'approved', 'rejected', 'refund_processing', 'partially_refunded', 'refunded') then
    raise exception 'Invalid refund status.' using errcode = '22023';
  end if;
  if coalesce(p_refund_amount_paise, 0) < 0 then
    raise exception 'Refund amount cannot be negative.' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and p_refund_status in ('approved', 'refund_processing', 'partially_refunded', 'refunded') then
    raise exception 'Rejected cancellation cannot carry refund status %.', p_refund_status using errcode = '22023';
  end if;
  if p_decision = 'rejected' and coalesce(p_refund_amount_paise, 0) > 0 then
    raise exception 'Rejected cancellation must have zero refund amount.' using errcode = '22023';
  end if;
  if p_refund_status in ('partially_refunded', 'refunded') and char_length(btrim(coalesce(p_refund_reference, ''))) < 2 then
    raise exception 'Actual refund transaction reference is required before marking refund complete.' using errcode = '22023';
  end if;

  select * into v_c from public.cancellations where id = p_cancellation_id for update;
  if not found then
    raise exception 'Cancellation request not found.' using errcode = 'P0002';
  end if;
  if v_c.status in ('approved', 'rejected') then
    raise exception 'Cancellation request has already been finalized with status %.', v_c.status using errcode = '22023';
  end if;

  select * into v_b from public.bookings where id = v_c.booking_id for update;
  if not found then
    raise exception 'Associated booking not found.' using errcode = 'P0002';
  end if;
  if p_decision = 'approved' and v_b.status = 'cancelled' then
    raise exception 'Booking is already cancelled; resolve this duplicate request as rejected.' using errcode = '22023';
  end if;
  if coalesce(p_refund_amount_paise, 0) > coalesce(v_b.total_paid_paise, 0) then
    raise exception 'Refund amount cannot exceed verified amount paid.' using errcode = '22023';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);

  update public.cancellations
  set status = p_decision,
      policy_tier_key = coalesce(p_policy_tier_key, policy_tier_key),
      proposed_refund_paise = coalesce(p_refund_amount_paise, 0),
      admin_notes = nullif(btrim(p_notes), ''),
      reviewed_by = v_uid,
      reviewed_at = now(),
      updated_at = now()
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
    when p_decision <> 'approved' then v_b.payment_status
    when p_refund_status = 'refunded' then 'fully_refunded'
    when p_refund_status = 'partially_refunded' then 'partially_refunded'
    when p_refund_status in ('approved', 'refund_processing') then 'refund_pending'
    else v_b.payment_status
  end;
  v_to_status := case when p_decision = 'approved' then 'cancelled' else v_b.status end;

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
      jsonb_build_object('cancellation_id', p_cancellation_id, 'refund_id', v_rid, 'refund_amount_paise', coalesce(p_refund_amount_paise, 0), 'refund_status', p_refund_status)
    );
  end if;

  insert into public.booking_status_history (
    booking_id, from_status, to_status, from_payment_status, to_payment_status, actor_id, reason, metadata
  ) values (
    v_b.id,
    v_b.status,
    v_to_status,
    v_b.payment_status,
    v_new_pay_status,
    v_uid,
    format('Admin cancellation decision: %s (refund_status=%s)', p_decision, p_refund_status),
    jsonb_build_object(
      'cancellation_id', p_cancellation_id,
      'refund_id', v_rid,
      'refund_amount_paise', coalesce(p_refund_amount_paise, 0),
      'invoice_number', v_inv_no
    )
  );

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'admin_process_cancellation_refund', 'cancellations', p_cancellation_id::text,
          jsonb_build_object('decision', p_decision, 'refund_status', p_refund_status, 'refund_amount_paise', coalesce(p_refund_amount_paise, 0), 'invoice_number', v_inv_no));

  return jsonb_build_object('ok', true, 'cancellation_id', p_cancellation_id, 'refund_id', v_rid, 'invoice_number', v_inv_no, 'refund_status', p_refund_status);
end;
$$;

revoke all on function public.admin_process_cancellation_refund(uuid,text,text,integer,text,text,text,text) from public, anon;
grant execute on function public.admin_process_cancellation_refund(uuid,text,text,integer,text,text,text,text) to authenticated;

-- ── 4. BOOKING STATUS TRANSITION GUARD TRIGGER ───────────────────────────────
-- Enforces irreversible terminal lifecycle states at the database layer:
--   cancelled -> new|contacted|confirmed|completed  (blocked)
--   completed -> new|contacted|confirmed            (blocked)
-- Allows same-status updates, normal forward progression, and service_role
-- server-side recovery scripts.
create or replace function public.fn_bookings_status_transition_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role' then
    return new;
  end if;
  if old.status = 'cancelled' and new.status in ('new', 'contacted', 'confirmed', 'completed') then
    raise exception 'Invalid booking status transition: cannot move cancelled booking back to %.', new.status
      using errcode = '22023';
  end if;
  if old.status = 'completed' and new.status in ('new', 'contacted', 'confirmed') then
    raise exception 'Invalid booking status transition: cannot revert completed booking to %.', new.status
      using errcode = '22023';
  end if;
  return new;
end;
$$;

revoke all on function public.fn_bookings_status_transition_guard() from public, anon, authenticated;

drop trigger if exists trg_bookings_status_transition_guard on public.bookings;
create trigger trg_bookings_status_transition_guard
  before update of status on public.bookings
  for each row execute procedure public.fn_bookings_status_transition_guard();

-- ── 5. SINGLE-USE TREK LEAD ASSIGNMENT LINK TOKENS ───────────────────────────
alter table public.trek_lead_plan_tokens
  add column if not exists used_at timestamptz;

create or replace function public.resolve_lead_plan_token(p_token text)
returns jsonb
language plpgsql
volatile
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
  select t.id, t.plan_id, t.expires_at, t.revoked_at, t.used_at, lp.user_id
  into v_row
  from public.trek_lead_plan_tokens t
  join public.trek_lead_profiles lp on lp.id = t.lead_id
  where t.token_hash = v_hash
  limit 1
  for update of t;

  if not found or v_row.revoked_at is not null or v_row.expires_at <= now() then
    return jsonb_build_object('valid', false, 'reason', 'expired_or_revoked');
  end if;
  if v_row.user_id <> auth.uid() and not public.fn_can_manage_trek_operations() then
    return jsonb_build_object('valid', false, 'reason', 'not_assigned_recipient');
  end if;
  if v_row.used_at is not null then
    return jsonb_build_object('valid', false, 'reason', 'token_already_used');
  end if;

  if v_row.user_id = auth.uid() then
    update public.trek_lead_plan_tokens
    set used_at = now()
    where id = v_row.id;
  end if;

  return jsonb_build_object(
    'valid', true,
    'plan_id', v_row.plan_id,
    'expires_at', v_row.expires_at,
    'single_use_consumed', (v_row.user_id = auth.uid())
  );
end;
$$;

revoke all on function public.resolve_lead_plan_token(text) from public, anon;
grant execute on function public.resolve_lead_plan_token(text) to authenticated;

notify pgrst, 'reload schema';

commit;
