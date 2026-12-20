-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 60_ONLINE_PAYMENT_GATEWAY_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- NEVER RUN ON   : Production without separate owner review, a signed payment-provider agreement
--                  and staging sign-off.
-- DEPENDS ON     : Step 33 (bookings ledger, invoices, booking_status_history), 15–17 (IAM).
--                  Works with or without step 47 (47 adds a cancelled-booking payment block and
--                  credit_due tracking; both are respected automatically).
-- RE-RUNNABLE    : yes. Rollback: 60R. Verification: 61.
-- DATA SAFETY    : Additive only. No existing booking, payment or invoice row is changed.
--
-- WHAT THIS PROVIDES (architecture only — online payments stay OFF):
--   * payment_gateway_settings: a single switch, OFF by default. Turning it on needs a super admin
--     with step-up. The Edge Function also needs PAYMENTS_ENABLED=true and provider secrets.
--   * payment_gateway_orders: one row per checkout attempt. The amount is the booking's
--     server-calculated outstanding balance — never a value sent by the browser.
--   * payment_gateway_events: every provider notification, keyed by provider event id (idempotent),
--     with the signature result and a SHA-256 of the raw payload. Rows cannot be deleted; only the
--     one-time "received → outcome" update is allowed.
--   * svc_* functions callable ONLY by the service role (the payment-gateway Edge Function).
--     A payment is applied to the booking ledger only when the provider event is signature-verified
--     AND the amount and currency match the order. A browser redirect never marks anything paid.
--   * The ledger write mirrors admin_record_payment (step 33): booking_payments row (verified,
--     idempotency key "gw:<provider>:<payment id>"), booking totals, receipt invoice, status history,
--     audit log. A second notification for the same payment is a no-op.
--   * customer_payment_status: the signed-in owner of a booking can read its payment state.
--   * admin_payment_gateway_orders: booking staff can list attempts and outcomes.
-- ============================================================================

begin;

do $$
begin
  if to_regclass('public.bookings') is null or to_regclass('public.booking_payments') is null
     or to_regclass('public.invoices') is null or to_regclass('public.booking_status_history') is null
     or to_regprocedure('public.fn_can_view_ticketing()') is null
     or to_regprocedure('public.fn_generate_non_guessable_ref(text)') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 60): needs steps 15–17 and 33.';
  end if;
end
$$;

-- ── 1. Switch (OFF by default) ───────────────────────────────────────────────
create table if not exists public.payment_gateway_settings (
  id boolean primary key default true check (id),
  online_payments_enabled boolean not null default false,
  provider text not null default 'razorpay' check (provider in ('razorpay')),
  order_ttl_minutes integer not null default 30 check (order_ttl_minutes between 5 and 1440),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.payment_gateway_settings (id) values (true) on conflict (id) do nothing;

-- ── 2. Orders ────────────────────────────────────────────────────────────────
create table if not exists public.payment_gateway_orders (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  user_id uuid references auth.users(id) on delete set null,
  provider text not null default 'razorpay' check (provider in ('razorpay')),
  receipt text not null unique,
  provider_order_id text unique,
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'created' check (status in (
    'created', 'attempted', 'paid', 'failed', 'expired', 'cancelled', 'needs_review')),
  status_detail text check (char_length(coalesce(status_detail, '')) <= 300),
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 120),
  provider_payment_id text unique,
  booking_payment_id uuid references public.booking_payments(id) on delete restrict,
  expires_at timestamptz not null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists payment_gateway_orders_booking_idx on public.payment_gateway_orders (booking_id, created_at desc);
create index if not exists payment_gateway_orders_status_idx on public.payment_gateway_orders (status, created_at desc);

-- ── 3. Provider events (append-only, one outcome update) ────────────────────
create table if not exists public.payment_gateway_events (
  id bigint generated always as identity primary key,
  provider text not null check (provider in ('razorpay')),
  provider_event_id text not null check (char_length(provider_event_id) between 3 and 200),
  event_type text not null check (char_length(event_type) between 3 and 80),
  provider_order_id text,
  provider_payment_id text,
  amount_paise integer,
  currency text,
  signature_verified boolean not null,
  payload_sha256 text not null check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  outcome text not null default 'received' check (outcome in (
    'received', 'applied', 'already_applied', 'ignored', 'rejected_signature', 'unknown_order',
    'amount_mismatch', 'needs_review', 'failed_recorded')),
  outcome_detail text check (char_length(coalesce(outcome_detail, '')) <= 300),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, provider_event_id)
);
create index if not exists payment_gateway_events_order_idx on public.payment_gateway_events (provider_order_id);

create or replace function public.fn_payment_gateway_events_guard()
returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Payment provider events cannot be deleted.' using errcode = '42501';
  end if;
  if old.outcome <> 'received'
     or (to_jsonb(new) - array['outcome', 'outcome_detail', 'processed_at'])
        <> (to_jsonb(old) - array['outcome', 'outcome_detail', 'processed_at']) then
    raise exception 'Payment provider events are immutable once processed.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists trg_payment_gateway_events_guard on public.payment_gateway_events;
create trigger trg_payment_gateway_events_guard
  before update or delete on public.payment_gateway_events
  for each row execute procedure public.fn_payment_gateway_events_guard();

-- Paid orders keep their money facts.
create or replace function public.fn_payment_gateway_orders_guard()
returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Payment orders cannot be deleted.' using errcode = '42501';
  end if;
  if old.status = 'paid' and (new.status <> 'paid' or new.amount_paise <> old.amount_paise
       or new.provider_payment_id is distinct from old.provider_payment_id
       or new.booking_payment_id is distinct from old.booking_payment_id) then
    raise exception 'A paid order cannot be changed.' using errcode = '42501';
  end if;
  if new.amount_paise <> old.amount_paise or new.booking_id <> old.booking_id or new.currency <> old.currency then
    raise exception 'Order amount, currency and booking are fixed when the order is created.' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists trg_payment_gateway_orders_guard on public.payment_gateway_orders;
create trigger trg_payment_gateway_orders_guard
  before update or delete on public.payment_gateway_orders
  for each row execute procedure public.fn_payment_gateway_orders_guard();

do $$
declare t text;
begin
  foreach t in array array['payment_gateway_settings', 'payment_gateway_orders', 'payment_gateway_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end
$$;

-- ── 4. Ledger write shared by the gateway (mirrors admin_record_payment) ─────
create or replace function public._payment_apply_to_booking(
  p_order public.payment_gateway_orders, p_provider_payment_id text)
returns uuid language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_b record;
  v_gross integer;
  v_new_paid integer;
  v_new_out integer;
  v_status text;
  v_doc text;
  v_pay uuid;
  v_inv uuid;
  v_inv_no text;
  v_key text := 'gw:' || p_order.provider || ':' || p_provider_payment_id;
begin
  select id into v_pay from public.booking_payments where idempotency_key = v_key;
  if found then
    return v_pay;
  end if;
  select * into v_b from public.bookings where id = p_order.booking_id for update;
  v_gross := coalesce(v_b.total_amount_paise, v_b.final_amount_paise, 0) + coalesce(v_b.tax_amount_paise, 0);
  v_new_paid := coalesce(v_b.total_paid_paise, 0) + p_order.amount_paise;
  v_new_out := greatest(0, v_gross - v_new_paid);
  if v_new_out = 0 and v_gross > 0 then
    v_status := 'fully_paid'; v_doc := 'final_receipt';
  elsif coalesce(v_b.total_paid_paise, 0) = 0 then
    v_status := 'advance_partial'; v_doc := 'advance_receipt';
  else
    v_status := 'partially_paid'; v_doc := 'advance_receipt';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  insert into public.booking_payments (
    booking_id, amount_paise, currency, payment_stage, payment_method, payment_reference,
    payment_date, verification_status, verified_by, verified_at, notes, idempotency_key, created_by)
  values (
    p_order.booking_id, p_order.amount_paise, p_order.currency,
    case when v_new_out = 0 then 'final' when coalesce(v_b.total_paid_paise, 0) = 0 then 'advance' else 'installment' end,
    'online:' || p_order.provider, p_provider_payment_id, (now() at time zone 'Asia/Kolkata')::date, 'verified', null, now(),
    'Confirmed by signed ' || p_order.provider || ' notification; order ' || coalesce(p_order.provider_order_id, p_order.receipt)
      || case when v_new_paid > v_gross then '. Paid more than the balance: refund or credit required.' else '' end,
    v_key, null)
  returning id into v_pay;

  update public.bookings
     set total_paid_paise = v_new_paid, outstanding_paise = v_new_out, payment_status = v_status
   where id = p_order.booking_id;

  v_inv_no := public.fn_generate_non_guessable_ref('AT-INV-' || to_char(now() at time zone 'UTC', 'YYYYMM'));
  insert into public.invoices (
    invoice_number, booking_id, document_kind, total_amount_paise, paid_amount_paise, pending_amount_paise,
    tax_amount_paise, tax_label, currency, payment_status_snapshot, issued_by, snapshot)
  values (
    v_inv_no, p_order.booking_id, v_doc, v_gross, v_new_paid, v_new_out,
    coalesce(v_b.tax_amount_paise, 0), v_b.tax_label, p_order.currency, v_status, null,
    jsonb_build_object('booking_code', coalesce(v_b.booking_code, v_b.booking_ref), 'payment_reference', p_provider_payment_id,
                       'new_payment_paise', p_order.amount_paise, 'channel', 'online', 'provider', p_order.provider))
  returning id into v_inv;

  insert into public.booking_status_history (
    booking_id, from_status, to_status, from_payment_status, to_payment_status, actor_id, reason, metadata)
  values (
    p_order.booking_id, v_b.status, v_b.status, v_b.payment_status, v_status, null, 'Online payment confirmed by provider',
    jsonb_build_object('amount_paise', p_order.amount_paise, 'invoice_number', v_inv_no, 'order_id', p_order.id));

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (null, 'gateway_payment_applied', 'booking_payments', v_pay::text,
          jsonb_build_object('booking_id', p_order.booking_id, 'amount_paise', p_order.amount_paise,
                             'invoice_number', v_inv_no, 'order_id', p_order.id, 'overpaid', v_new_paid > v_gross));
  return v_pay;
end $$;

-- ── 5. Service-role functions (Edge Function only) ───────────────────────────
-- Prepare (or reuse) an order for the caller's own ticketed booking. Amount = outstanding balance.
create or replace function public.svc_payment_prepare_order(p_user_id uuid, p_booking_id uuid, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  s public.payment_gateway_settings%rowtype;
  v_b record;
  o public.payment_gateway_orders%rowtype;
begin
  select * into s from public.payment_gateway_settings where id;
  if not coalesce(s.online_payments_enabled, false) then
    return jsonb_build_object('ok', false, 'code', 'payments_disabled');
  end if;
  if p_user_id is null or p_booking_id is null or char_length(coalesce(p_idempotency_key, '')) not between 8 and 120 then
    raise exception 'Booking, account and request id are required.' using errcode = '22023';
  end if;

  select * into o from public.payment_gateway_orders where idempotency_key = p_idempotency_key;
  if found then
    if o.user_id is distinct from p_user_id or o.booking_id <> p_booking_id then
      raise exception 'Request id already used.' using errcode = '22023';
    end if;
    return jsonb_build_object('ok', true, 'reused', true, 'order_id', o.id, 'receipt', o.receipt, 'amount_paise', o.amount_paise,
                              'currency', o.currency, 'provider', o.provider, 'provider_order_id', o.provider_order_id, 'status', o.status);
  end if;

  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found or v_b.user_id is distinct from p_user_id then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if v_b.booking_code is null or v_b.status <> 'confirmed' then
    return jsonb_build_object('ok', false, 'code', 'not_payable', 'message', 'This booking is not ready for online payment yet.');
  end if;
  if coalesce(v_b.outstanding_paise, 0) <= 0 then
    return jsonb_build_object('ok', false, 'code', 'nothing_due');
  end if;
  if coalesce(v_b.currency, 'INR') <> 'INR' then
    return jsonb_build_object('ok', false, 'code', 'currency_not_supported');
  end if;

  -- Reuse a live order for the same amount instead of creating duplicates.
  select * into o from public.payment_gateway_orders
   where booking_id = p_booking_id and status in ('created', 'attempted') and expires_at > now()
     and amount_paise = v_b.outstanding_paise
   order by created_at desc limit 1;
  if found then
    return jsonb_build_object('ok', true, 'reused', true, 'order_id', o.id, 'receipt', o.receipt, 'amount_paise', o.amount_paise,
                              'currency', o.currency, 'provider', o.provider, 'provider_order_id', o.provider_order_id, 'status', o.status);
  end if;
  -- Older open orders for a different amount are cancelled so only one can be paid.
  update public.payment_gateway_orders
     set status = 'cancelled', status_detail = 'Superseded by a new checkout for the current balance.'
   where booking_id = p_booking_id and status in ('created', 'attempted') and provider_payment_id is null;

  insert into public.payment_gateway_orders (booking_id, user_id, provider, receipt, amount_paise, currency, idempotency_key, expires_at)
  values (p_booking_id, p_user_id, s.provider, public.fn_generate_non_guessable_ref('AT-PAY'), v_b.outstanding_paise, 'INR',
          p_idempotency_key, now() + make_interval(mins => s.order_ttl_minutes))
  returning * into o;
  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (p_user_id, 'gateway_order_prepared', 'payment_gateway_orders', o.id::text,
          jsonb_build_object('booking_id', p_booking_id, 'amount_paise', o.amount_paise));
  return jsonb_build_object('ok', true, 'reused', false, 'order_id', o.id, 'receipt', o.receipt, 'amount_paise', o.amount_paise,
                            'currency', o.currency, 'provider', o.provider, 'provider_order_id', null, 'status', o.status);
end $$;

-- Store the provider's order id after the provider confirms the same amount and currency.
create or replace function public.svc_payment_attach_provider_order(
  p_order_id uuid, p_provider_order_id text, p_amount_paise integer, p_currency text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  o public.payment_gateway_orders%rowtype;
begin
  select * into o from public.payment_gateway_orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if o.provider_order_id is not null then
    if o.provider_order_id = p_provider_order_id then
      return jsonb_build_object('ok', true, 'idempotent', true);
    end if;
    raise exception 'Order already linked to a different provider order.' using errcode = '22023';
  end if;
  if p_amount_paise is distinct from o.amount_paise or p_currency is distinct from o.currency then
    update public.payment_gateway_orders set status = 'needs_review', status_detail = 'Provider order amount or currency differs.'
     where id = o.id;
    return jsonb_build_object('ok', false, 'code', 'amount_mismatch');
  end if;
  if coalesce(p_provider_order_id, '') !~ '^[A-Za-z0-9_]{6,64}$' then
    raise exception 'Invalid provider order id.' using errcode = '22023';
  end if;
  update public.payment_gateway_orders set provider_order_id = p_provider_order_id, status = 'attempted' where id = o.id;
  return jsonb_build_object('ok', true, 'idempotent', false);
end $$;

-- Record one provider notification (webhook or server-side checkout confirmation). Idempotent.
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
  -- Unsigned notifications are refused WITHOUT storing their event id, so a forged message can
  -- never pre-claim the id of a genuine notification (which would then be skipped as a duplicate).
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

  if not coalesce(p_signature_verified, false) then
    v_outcome := 'rejected_signature'; v_detail := 'Signature not verified; nothing applied.';
  else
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

-- Mark unpaid orders past their expiry as expired (scheduled job or on demand).
create or replace function public.svc_payment_expire_orders()
returns integer language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n integer;
begin
  update public.payment_gateway_orders set status = 'expired'
   where status in ('created', 'attempted') and expires_at <= now() and provider_payment_id is null;
  get diagnostics n = row_count;
  return n;
end $$;

-- ── 6. Customer and staff read functions ─────────────────────────────────────
create or replace function public.customer_payment_status(p_booking_id uuid)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare
  v_b record;
begin
  select b.id, b.user_id, b.booking_code, b.status, b.payment_status, b.currency,
         coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0) as gross_paise,
         b.total_paid_paise, b.outstanding_paise
    into v_b from public.bookings b where b.id = p_booking_id;
  if not found or auth.uid() is null or v_b.user_id is distinct from auth.uid() then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'booking_code', v_b.booking_code, 'status', v_b.status, 'payment_status', v_b.payment_status, 'currency', v_b.currency,
    'total_paise', v_b.gross_paise, 'paid_paise', v_b.total_paid_paise, 'outstanding_paise', v_b.outstanding_paise,
    'online_payments_enabled', coalesce((select online_payments_enabled from public.payment_gateway_settings where id), false),
    'latest_order', (select jsonb_build_object('status', o.status, 'amount_paise', o.amount_paise, 'created_at', o.created_at, 'paid_at', o.paid_at)
                       from public.payment_gateway_orders o where o.booking_id = v_b.id order by o.created_at desc limit 1));
end $$;

create or replace function public.admin_payment_gateway_orders(
  p_status text default null, p_from date default null, p_to date default null, p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Booking view permission required.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(x order by x.created_at desc) from (
      select o.id, o.booking_id, b.booking_code, o.provider, o.receipt, o.provider_order_id, o.provider_payment_id,
             o.amount_paise, o.currency, o.status, o.status_detail, o.created_at, o.paid_at, o.expires_at,
             (select count(*) from public.payment_gateway_events e where e.provider_order_id = o.provider_order_id) as events
        from public.payment_gateway_orders o join public.bookings b on b.id = o.booking_id
       where (p_status is null or o.status = p_status)
         and (p_from is null or o.created_at >= p_from) and (p_to is null or o.created_at < p_to + 1)
       order by o.created_at desc
       limit least(greatest(coalesce(p_limit, 100), 1), 500)) x), '[]'::jsonb);
end $$;

-- Turning online payments on or off: super admin with step-up only.
create or replace function public.admin_set_online_payments(p_enabled boolean, p_reason text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not public.has_admin_role(array['super_admin']) then
    raise exception 'Only a super admin can change online payments.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Give a reason (at least 5 characters).' using errcode = '22023';
  end if;
  update public.payment_gateway_settings set online_payments_enabled = coalesce(p_enabled, false),
         updated_by = auth.uid(), updated_at = now() where id;
  perform public._audit('payments.online_switch', 'payment_gateway_settings', 'singleton', 'success',
                        jsonb_build_object('enabled', coalesce(p_enabled, false), 'reason', left(p_reason, 300)));
  return jsonb_build_object('ok', true, 'online_payments_enabled', coalesce(p_enabled, false));
end $$;

-- ── 7. Grants ────────────────────────────────────────────────────────────────
revoke all on function public._payment_apply_to_booking(public.payment_gateway_orders, text) from public, anon, authenticated;
revoke all on function public.svc_payment_prepare_order(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.svc_payment_attach_provider_order(uuid, text, integer, text) from public, anon, authenticated;
revoke all on function public.svc_payment_record_event(text, text, text, text, text, integer, text, text, boolean, text) from public, anon, authenticated;
revoke all on function public.svc_payment_expire_orders() from public, anon, authenticated;
revoke all on function public.fn_payment_gateway_events_guard() from public, anon, authenticated;
revoke all on function public.fn_payment_gateway_orders_guard() from public, anon, authenticated;
grant execute on function public.svc_payment_prepare_order(uuid, uuid, text) to service_role;
grant execute on function public.svc_payment_attach_provider_order(uuid, text, integer, text) to service_role;
grant execute on function public.svc_payment_record_event(text, text, text, text, text, integer, text, text, boolean, text) to service_role;
grant execute on function public.svc_payment_expire_orders() to service_role;

revoke all on function public.customer_payment_status(uuid) from public, anon;
revoke all on function public.admin_payment_gateway_orders(text, date, date, integer) from public, anon;
revoke all on function public.admin_set_online_payments(boolean, text) from public, anon;
grant execute on function public.customer_payment_status(uuid) to authenticated;
grant execute on function public.admin_payment_gateway_orders(text, date, date, integer) to authenticated;
grant execute on function public.admin_set_online_payments(boolean, text) to authenticated;

-- ── 8. Post-checks ───────────────────────────────────────────────────────────
do $$
begin
  if (select online_payments_enabled from public.payment_gateway_settings where id) then
    raise notice 'STEP60_NOTE: online payments were already switched on before this run; left unchanged.';
  end if;
  if has_function_privilege('authenticated', 'public.svc_payment_record_event(text,text,text,text,text,integer,text,text,boolean,text)', 'execute')
     or has_function_privilege('anon', 'public.svc_payment_prepare_order(uuid,uuid,text)', 'execute') then
    raise exception 'ABORTED (step 60): service-only payment functions are callable from the browser.';
  end if;
  if has_table_privilege('authenticated', 'public.payment_gateway_orders', 'select,insert,update,delete') then
    raise exception 'ABORTED (step 60): payment tables are reachable from the browser.';
  end if;
  raise notice 'STEP60_OK: online payment architecture installed. Online payments are OFF until a super admin switches them on and the Edge Function is configured.';
end
$$;

commit;
