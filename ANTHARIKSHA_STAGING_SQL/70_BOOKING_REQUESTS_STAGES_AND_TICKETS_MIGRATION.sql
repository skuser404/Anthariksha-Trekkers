-- =============================================================================
-- STEP 70 — Booking requests, booking stages, enquiry management and tickets (STAGING ONLY)
-- =============================================================================
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Requires:    33 (bookings, enquiries, invoices, admin_create_ticket), 35 (departures,
--              pickups, Trek Leads), 47 (booking hardening), 50 + 66 (server quote, coupon
--              reservation and the reserved-to-applied trigger), 68 (notifications and the
--              WhatsApp outbox).
-- Kind:        schema + functions + one settings row in a NEW table. No existing row is
--              changed. New enquiry columns are nullable or default to today's behaviour.
--
-- What this adds
--   * One booking stage, computed on the server from data that already exists:
--     enquiry, booking_request, awaiting_admin_confirmation, awaiting_payment,
--     partially_paid, confirmed, ticket_issued, completed, cancellation_requested,
--     cancelled, refund_pending, refunded (and "closed" for an enquiry that ended
--     without a booking). Nothing is marked paid or confirmed by a customer action.
--   * customer_submit_booking_request(): enquiry + server quote + coupon reservation +
--     contact channel (WhatsApp or email) in ONE transaction. The request is saved before
--     the customer is handed to WhatsApp. Staff are notified once, after it is saved.
--   * Staff enquiry workflow: queue, assignment, notes, follow-up dates, contact log,
--     validated status changes (closing releases a reserved coupon).
--   * admin_confirm_booking_request(): creates the booking through the existing
--     admin_create_ticket() with the stored SERVER quote as the amount. A different amount
--     needs a reason and a fresh step-up, and is audited.
--   * Tickets: versioned, with an unguessable verification code for the QR image (the QR
--     holds no personal data), reissue and cancel controls, history, and verification by
--     staff or the departure's Trek Lead. Ticket rule (owner setting): staff confirmation
--     (today's behaviour, default), advance payment, or full payment.
--   * Notifications for new enquiries, confirmations, tickets, payments, cancellations and
--     refunds: in-app for staff and customers, WhatsApp queued through step 68 (held until
--     the API is configured; consent always checked). E-mail stays with the existing
--     admin-secure-ops actions.
--
--   * FIX (existing defect): admin_create_ticket() from step 33 failed whenever a
--     client_request_id was sent (the admin ticket form always sends one). Only its retry
--     check is changed; see section 7b.
--
-- Not changed: admin_record_payment, customer_request_cancellation,
-- admin_process_cancellation_refund, prices, payment rules, the manual payment ledger.
--
-- Rollback: 70R (data-preserving). Verify: 71 (read-only).
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.admin_create_ticket(jsonb)') is null or to_regclass('public.booking_status_history') is null
     or to_regclass('public.invoices') is null or to_regclass('public.booking_documents') is null
     or to_regclass('public.refunds') is null or to_regclass('public.cancellations') is null then
    raise exception 'STEP70 PREFLIGHT: step 33 (booking and ticketing) is not installed.';
  end if;
  if to_regclass('public.trek_departures') is null or to_regclass('public.departure_passenger_assignments') is null
     or to_regclass('public.departure_pickup_points') is null
     or to_regprocedure('public.fn_lead_can_access_booking(uuid)') is null or to_regprocedure('public.fn_current_lead_id()') is null then
    raise exception 'STEP70 PREFLIGHT: step 35 (operations) is not installed.';
  end if;
  if to_regprocedure('public.fn_bookings_owner_consistency()') is null then
    raise exception 'STEP70 PREFLIGHT: step 47 (booking hardening) is not installed.';
  end if;
  if to_regprocedure('public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text)') is null
     or to_regprocedure('public.fn_bookings_apply_reserved_coupon()') is null then
    raise exception 'STEP70 PREFLIGHT: steps 50 and 66 (server quote, coupon reservation) are not installed.';
  end if;
  if to_regprocedure('public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean)') is null
     or to_regprocedure('public._notify_staff(text, text, text, text, text, text, text, text, uuid)') is null
     or to_regprocedure('public._queue_whatsapp(text, text, jsonb, jsonb, text)') is null then
    raise exception 'STEP70 PREFLIGHT: step 68 (communications) is not installed.';
  end if;
  if to_regprocedure('public._require_admin_step_up()') is null or to_regprocedure('public._audit(text, text, text, text, jsonb, uuid)') is null
     or to_regprocedure('public._admin_effective_permissions(uuid)') is null then
    raise exception 'STEP70 PREFLIGHT: admin helpers from steps 15 and 16 are missing.';
  end if;
end $$;

-- ── 1. OWNER SETTING: WHEN A TICKET MAY BE ISSUED ────────────────────────────────
-- staff_confirmation = today's behaviour (a confirmed booking gets its ticket).
-- advance_payment / full_payment are commercial choices for the owner; nothing here
-- invents an advance percentage, a fee or a tax rate.
create table if not exists public.booking_process_settings (
  id smallint primary key default 1 check (id = 1),
  ticket_requires text not null default 'staff_confirmation'
    check (ticket_requires in ('staff_confirmation', 'advance_payment', 'full_payment')),
  auto_issue_tickets boolean not null default true,
  tickets_tracked_from timestamptz not null default now(),
  ticket_footer_note text check (ticket_footer_note is null or char_length(ticket_footer_note) <= 600),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.booking_process_settings (id) values (1) on conflict (id) do nothing;
alter table public.booking_process_settings enable row level security;
revoke all on table public.booking_process_settings from public, anon, authenticated;
grant select on table public.booking_process_settings to authenticated;
grant all on table public.booking_process_settings to service_role;
drop policy if exists booking_process_settings_staff_read on public.booking_process_settings;
create policy booking_process_settings_staff_read on public.booking_process_settings
  for select to authenticated using (public.fn_can_view_ticketing());

-- ── 2. ENQUIRY WORKFLOW COLUMNS ──────────────────────────────────────────────────
-- Clients have no write grant on booking_enquiries (step 47); these change only through
-- the functions below.
alter table public.booking_enquiries
  add column if not exists request_kind text not null default 'enquiry'
    constraint booking_enquiries_request_kind_chk check (request_kind in ('enquiry', 'booking_request')),
  add column if not exists assigned_to uuid references auth.users(id) on delete set null,
  add column if not exists assigned_at timestamptz,
  add column if not exists follow_up_at timestamptz,
  add column if not exists last_contacted_at timestamptz,
  add column if not exists closed_reason text
    constraint booking_enquiries_closed_reason_chk check (closed_reason is null or char_length(closed_reason) <= 300);

create index if not exists booking_enquiries_assigned_idx on public.booking_enquiries (assigned_to, status);
create index if not exists booking_enquiries_follow_up_idx on public.booking_enquiries (follow_up_at) where follow_up_at is not null;

-- ── 3. HISTORY TABLES (append-only) ─────────────────────────────────────────────
create table if not exists public.booking_enquiry_events (
  id uuid primary key default gen_random_uuid(),
  enquiry_id uuid not null references public.booking_enquiries(id) on delete cascade,
  event_type text not null check (event_type in (
    'created', 'request_submitted', 'channel_selected', 'status_changed', 'assigned', 'note', 'follow_up_set',
    'contacted', 'converted', 'coupon_released', 'price_override')),
  from_status text,
  to_status text,
  visibility text not null default 'internal' check (visibility in ('internal', 'customer')),
  summary text check (summary is null or char_length(summary) <= 300),
  note text check (note is null or char_length(note) <= 2000),
  meta jsonb not null default '{}'::jsonb,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists booking_enquiry_events_enquiry_idx on public.booking_enquiry_events (enquiry_id, created_at);

create table if not exists public.booking_tickets (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  ticket_ref text not null unique,
  version integer not null check (version >= 1),
  status text not null default 'issued' check (status in ('issued', 'superseded', 'cancelled')),
  verification_code text not null unique check (verification_code ~ '^[0-9a-f]{32}$'),
  snapshot jsonb not null,
  document_id uuid references public.booking_documents(id) on delete set null,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  status_changed_at timestamptz,
  status_reason text check (status_reason is null or char_length(status_reason) <= 300),
  unique (booking_id, version)
);
create unique index if not exists booking_tickets_one_issued_uidx on public.booking_tickets (booking_id) where status = 'issued';

create table if not exists public.booking_ticket_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.booking_tickets(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  event_type text not null check (event_type in ('issued', 'reissued', 'superseded', 'cancelled', 'auto_cancelled',
                                                  'verified', 'document_attached')),
  reason text check (reason is null or char_length(reason) <= 300),
  meta jsonb not null default '{}'::jsonb,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists booking_ticket_events_booking_idx on public.booking_ticket_events (booking_id, created_at);

alter table public.booking_enquiry_events enable row level security;
alter table public.booking_tickets enable row level security;
alter table public.booking_ticket_events enable row level security;
revoke all on table public.booking_enquiry_events, public.booking_tickets, public.booking_ticket_events
  from public, anon, authenticated;
grant select on table public.booking_enquiry_events, public.booking_tickets, public.booking_ticket_events to authenticated;
grant all on table public.booking_enquiry_events, public.booking_tickets, public.booking_ticket_events to service_role;

drop policy if exists booking_enquiry_events_staff_read on public.booking_enquiry_events;
create policy booking_enquiry_events_staff_read on public.booking_enquiry_events
  for select to authenticated using (public.fn_can_view_ticketing());
-- Customers read their own history through customer_get_booking_timeline() (no internal notes).

drop policy if exists booking_tickets_read on public.booking_tickets;
create policy booking_tickets_read on public.booking_tickets
  for select to authenticated using (
    public.fn_can_view_ticketing()
    or exists (select 1 from public.bookings b where b.id = booking_tickets.booking_id and b.user_id = (select auth.uid())));

drop policy if exists booking_ticket_events_staff_read on public.booking_ticket_events;
create policy booking_ticket_events_staff_read on public.booking_ticket_events
  for select to authenticated using (public.fn_can_view_ticketing());

-- History rows are never edited or deleted (a cascade from a deleted parent is allowed).
create or replace function public.fn_booking_workflow_append_only()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'History records cannot be changed or deleted.' using errcode = '42501';
end;
$$;
drop trigger if exists trg_booking_enquiry_events_append_only on public.booking_enquiry_events;
create trigger trg_booking_enquiry_events_append_only
  before update or delete on public.booking_enquiry_events
  for each row execute procedure public.fn_booking_workflow_append_only();
drop trigger if exists trg_booking_ticket_events_append_only on public.booking_ticket_events;
create trigger trg_booking_ticket_events_append_only
  before update or delete on public.booking_ticket_events
  for each row execute procedure public.fn_booking_workflow_append_only();

-- Tickets: identity fields never change; issued -> superseded or cancelled only (final).
create or replace function public.fn_booking_tickets_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then
      return old;
    end if;
    raise exception 'Tickets are never deleted; cancel the ticket instead.' using errcode = '42501';
  end if;
  if new.booking_id is distinct from old.booking_id or new.ticket_ref is distinct from old.ticket_ref
     or new.version is distinct from old.version or new.verification_code is distinct from old.verification_code
     or new.snapshot is distinct from old.snapshot or new.issued_at is distinct from old.issued_at then
    raise exception 'A ticket cannot be edited; reissue it instead.' using errcode = '42501';
  end if;
  if new.status is distinct from old.status and old.status <> 'issued' then
    raise exception 'This ticket is already % and cannot change again.', old.status using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_booking_tickets_guard on public.booking_tickets;
create trigger trg_booking_tickets_guard
  before update or delete on public.booking_tickets
  for each row execute procedure public.fn_booking_tickets_guard();

-- ── 4. INTERNAL HELPERS ─────────────────────────────────────────────────────────
create or replace function public._enquiry_event(
  p_enquiry_id uuid, p_type text, p_from text default null, p_to text default null,
  p_visibility text default 'internal', p_summary text default null, p_note text default null,
  p_meta jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.booking_enquiry_events (enquiry_id, event_type, from_status, to_status, visibility, summary, note, meta, actor_id)
  values (p_enquiry_id, p_type, p_from, p_to, p_visibility, left(p_summary, 300), left(p_note, 2000),
          coalesce(p_meta, '{}'::jsonb), auth.uid());
$$;

create or replace function public._ticket_event(
  p_ticket_id uuid, p_booking_id uuid, p_type text, p_reason text default null, p_meta jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.booking_ticket_events (ticket_id, booking_id, event_type, reason, meta, actor_id)
  values (p_ticket_id, p_booking_id, p_type, left(p_reason, 300), coalesce(p_meta, '{}'::jsonb), auth.uid());
$$;

create or replace function public._stage_label(p_stage text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case p_stage
    when 'enquiry' then 'Enquiry'
    when 'booking_request' then 'Booking request'
    when 'awaiting_admin_confirmation' then 'Awaiting confirmation'
    when 'awaiting_payment' then 'Awaiting payment'
    when 'partially_paid' then 'Partially paid'
    when 'confirmed' then 'Confirmed'
    when 'ticket_issued' then 'Ticket issued'
    when 'completed' then 'Completed'
    when 'cancellation_requested' then 'Cancellation requested'
    when 'cancelled' then 'Cancelled'
    when 'refund_pending' then 'Refund pending'
    when 'refunded' then 'Refunded'
    when 'closed' then 'Closed'
    else null end;
$$;

-- The stage of a booking, derived from its status, payment status, ticket, cancellation
-- and refund records. Bookings created before this step that already have a booking code
-- count as "ticket issued" (that code was their ticket), unless a ticket row exists.
create or replace function public._booking_stage(p_booking_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case
    when b.status = 'cancelled' then
      case when b.payment_status = 'refund_pending'
                or exists (select 1 from public.refunds r where r.booking_id = b.id
                            and r.refund_status in ('requested', 'under_review', 'approved', 'refund_processing'))
             then 'refund_pending'
           when b.payment_status in ('fully_refunded', 'refunded', 'partially_refunded')
                or exists (select 1 from public.refunds r where r.booking_id = b.id and r.refund_status in ('refunded', 'partially_refunded'))
             then 'refunded'
           else 'cancelled' end
    when exists (select 1 from public.cancellations c where c.booking_id = b.id and c.status in ('requested', 'under_review'))
      then 'cancellation_requested'
    when b.status = 'completed' then 'completed'
    when b.status = 'confirmed'
         and (exists (select 1 from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued')
              or (b.booking_code is not null and b.created_at < coalesce(s.tickets_tracked_from, now())
                  and not exists (select 1 from public.booking_tickets t where t.booking_id = b.id)))
      then 'ticket_issued'
    when b.status = 'confirmed' and b.payment_status in ('fully_paid', 'paid') then 'confirmed'
    when b.status = 'confirmed' and b.payment_status in ('advance_partial', 'partially_paid') then 'partially_paid'
    when b.status = 'confirmed' then 'awaiting_payment'
    when b.status = 'new' and b.payment_status = 'enquiry' then 'booking_request'
    else 'awaiting_admin_confirmation'
  end
  from public.bookings b
  left join public.booking_process_settings s on s.id = 1
  where b.id = p_booking_id;
$$;

create or replace function public._enquiry_stage(p_enquiry_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case
    when e.status = 'converted' and e.converted_booking_id is not null
      then coalesce(public._booking_stage(e.converted_booking_id), 'closed')
    when e.status in ('converted', 'closed') then 'closed'
    when e.request_kind = 'booking_request' and e.status = 'new' then 'booking_request'
    when e.request_kind = 'booking_request' then 'awaiting_admin_confirmation'
    else 'enquiry'
  end
  from public.booking_enquiries e
  where e.id = p_enquiry_id;
$$;

-- Computed columns for PostgREST (select=*,booking_stage). Null for rows the caller
-- cannot see.
create or replace function public.booking_stage(b public.bookings)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case when b.user_id = auth.uid() or public.fn_can_view_ticketing() or public.fn_lead_can_access_booking(b.id)
              then public._booking_stage(b.id) else null end;
$$;

create or replace function public.enquiry_stage(e public.booking_enquiries)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case when e.user_id = auth.uid() or public.fn_can_view_ticketing()
              then public._enquiry_stage(e.id) else null end;
$$;

-- The customer's WhatsApp number for a booking (consent is re-checked by _queue_whatsapp).
create or replace function public._booking_whatsapp_number(p_booking_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(
    (select e.whatsapp_e164 from public.bookings b join public.booking_enquiries e on e.id = b.source_enquiry_id
      where b.id = p_booking_id and e.whatsapp_service_consent),
    (select p.whatsapp_e164 from public.bookings b join public.customer_contact_preferences p on p.user_id = b.user_id
      where b.id = p_booking_id and p.whatsapp_service_opt_in));
$$;

create or replace function public._ticket_rule_met(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((
    select b.status = 'confirmed' and b.booking_code is not null
       and case coalesce(s.ticket_requires, 'staff_confirmation')
             when 'staff_confirmation' then true
             when 'advance_payment' then coalesce(b.total_paid_paise, 0) > 0
             when 'full_payment' then coalesce(b.outstanding_paise, 0) = 0
             else false end
      from public.bookings b left join public.booking_process_settings s on s.id = 1
     where b.id = p_booking_id), false);
$$;

-- What the ticket shows, frozen at issue time. No full phone number or e-mail.
create or replace function public._ticket_snapshot(p_booking_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_names jsonb;
  v_pickup jsonb;
  v_reporting text;
  v_support text;
begin
  select * into b from public.bookings where id = p_booking_id;
  select coalesce(jsonb_agg(t.full_name order by t.created_at), '[]'::jsonb) into v_names
    from public.booking_travellers t where t.booking_id = b.id;
  if v_names = '[]'::jsonb and b.source_enquiry_id is not null then
    select coalesce(jsonb_agg(t.full_name order by t.created_at), '[]'::jsonb) into v_names
      from public.booking_travellers t where t.enquiry_id = b.source_enquiry_id;
    if v_names = '[]'::jsonb then
      select coalesce(jsonb_agg(left(btrim(coalesce(x ->> 'full_name', x ->> 'name')), 120)) filter (
               where char_length(btrim(coalesce(x ->> 'full_name', x ->> 'name', ''))) >= 2), '[]'::jsonb)
        into v_names
        from public.booking_enquiries e, jsonb_array_elements(case when jsonb_typeof(e.traveller_details) = 'array'
                                                                   then e.traveller_details else '[]'::jsonb end) x
       where e.id = b.source_enquiry_id;
    end if;
  end if;
  select jsonb_build_object('location', pp.location_name, 'reporting_time', pp.reporting_time, 'landmark', pp.landmark),
         d.reporting_time
    into v_pickup, v_reporting
    from public.departure_passenger_assignments a
    join public.trek_departures d on d.id = a.departure_id
    left join public.departure_pickup_points pp on pp.id = a.pickup_point_id
   where a.booking_id = b.id
   order by a.created_at desc
   limit 1;
  if v_pickup is null or v_pickup ->> 'location' is null then
    v_pickup := jsonb_strip_nulls(jsonb_build_object('location', b.pickup_location));
  end if;
  select support_phone into v_support from public.site_settings where id = 1;
  return jsonb_strip_nulls(jsonb_build_object(
    'booking_reference', b.booking_code,
    'trek_id', b.trek_id,
    'trek_name', b.trek_name,
    'departure_date', b.trek_date,
    'return_date', b.return_date,
    'reporting_time', v_reporting,
    'participant_count', b.party_size,
    'participants', v_names,
    'lead_traveller', b.full_name,
    'contact_phone_masked', public._mask_phone(public._e164(b.phone)),
    'pickup', v_pickup,
    'support_contact', v_support,
    'payment_status', b.payment_status,
    'amount_due_paise', b.outstanding_paise,
    'footer_note', (select s.ticket_footer_note from public.booking_process_settings s where s.id = 1)));
end;
$$;

create or replace function public._ticket_qr_payload(p_code text)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  -- The code is in the URL fragment, which browsers do not send to the server.
  select coalesce((select w.public_site_url from public.whatsapp_settings w where w.id = 1),
                  'https://antharikshatrekkers.com') || '/verify-ticket#' || p_code;
$$;

create or replace function public._ticket_json(p_ticket_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object('ticket_id', t.id, 'ticket_ref', t.ticket_ref, 'version', t.version, 'status', t.status,
                            'issued_at', t.issued_at, 'status_changed_at', t.status_changed_at,
                            'qr_payload', case when t.status = 'issued' then public._ticket_qr_payload(t.verification_code) end,
                            'document_id', t.document_id, 'snapshot', t.snapshot)
    from public.booking_tickets t where t.id = p_ticket_id;
$$;

-- Issues (or reissues) a ticket. Callers check permissions and the ticket rule.
create or replace function public._issue_ticket(p_booking_id uuid, p_reason text, p_kind text default 'issued')
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_prev public.booking_tickets%rowtype;
  v_ver integer;
  v_id uuid;
  v_to text;
begin
  select * into b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  select * into v_prev from public.booking_tickets where booking_id = b.id and status = 'issued' for update;
  if found then
    if p_kind <> 'reissued' then
      return v_prev.id;
    end if;
    update public.booking_tickets set status = 'superseded', status_changed_at = now(), status_reason = left(p_reason, 300)
     where id = v_prev.id;
    perform public._ticket_event(v_prev.id, b.id, 'superseded', p_reason);
  end if;
  select coalesce(max(version), 0) + 1 into v_ver from public.booking_tickets where booking_id = b.id;
  insert into public.booking_tickets (booking_id, ticket_ref, version, status, verification_code, snapshot, issued_by)
  values (b.id, public.fn_generate_non_guessable_ref('AT-TKT'), v_ver, 'issued',
          encode(extensions.gen_random_bytes(16), 'hex'), public._ticket_snapshot(b.id), auth.uid())
  returning id into v_id;
  perform public._ticket_event(v_id, b.id, case when p_kind = 'reissued' then 'reissued' else 'issued' end, p_reason,
                               jsonb_build_object('version', v_ver));
  perform public._notify_customer(b.user_id, 'ticket_issued',
    format('Your ticket for %s is ready', coalesce(b.trek_name, 'your trip')),
    format('Booking %s. Open My bookings to view or download it.', b.booking_code), b.source_enquiry_id, b.id);
  begin
    v_to := public._booking_whatsapp_number(b.id);
    if v_to is not null then
      perform public._queue_whatsapp('customer_ticket_issued', v_to,
        jsonb_build_object('booking_id', b.id, 'user_id', b.user_id), '{}'::jsonb, 'ticket:' || v_id::text);
    end if;
  exception when others then
    raise warning 'Ticket % issued; WhatsApp notice not queued: %', v_id, sqlerrm;
  end;
  return v_id;
end;
$$;

-- Issues the first ticket automatically when the owner's rule is met (bookings created
-- after this step only; staff control every later change).
create or replace function public._maybe_auto_ticket(p_booking_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  s public.booking_process_settings%rowtype;
  v_created timestamptz;
begin
  select * into s from public.booking_process_settings where id = 1;
  if not found or not s.auto_issue_tickets then
    return null;
  end if;
  select created_at into v_created from public.bookings where id = p_booking_id;
  if v_created is null or v_created < s.tickets_tracked_from then
    return null;
  end if;
  if exists (select 1 from public.booking_tickets where booking_id = p_booking_id) then
    return null;
  end if;
  if not public._ticket_rule_met(p_booking_id) then
    return null;
  end if;
  return public._issue_ticket(p_booking_id, 'Issued automatically under the ticket rule', 'issued');
end;
$$;

-- ── 5. TRIGGERS: HISTORY AND NOTIFICATIONS ──────────────────────────────────────
-- Notification work runs at commit (deferred) so it sees the final row values, and it can
-- never stop a booking, payment or enquiry from being saved.
create or replace function public.fn_booking_enquiries_created()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  perform public._enquiry_event(new.id, 'created', null, new.status, 'customer', 'Request received');
  return null;
end;
$$;
drop trigger if exists trg_booking_enquiries_created on public.booking_enquiries;
create trigger trg_booking_enquiries_created
  after insert on public.booking_enquiries
  for each row execute procedure public.fn_booking_enquiries_created();

create or replace function public.fn_booking_enquiries_notify_new()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  e public.booking_enquiries%rowtype;
  v_req boolean;
  v_refs jsonb;
begin
  select * into e from public.booking_enquiries where id = new.id;
  if not found then
    return null;
  end if;
  v_req := e.request_kind = 'booking_request';
  v_refs := jsonb_build_object('enquiry_id', e.id, 'user_id', e.user_id);
  begin
    perform public._notify_staff(case when v_req then 'new_booking_request' else 'new_enquiry' end,
      format('%s %s: %s', case when v_req then 'Booking request' else 'Enquiry' end, e.enquiry_ref, e.trek_name),
      format('%s participant(s)%s. Preferred contact: %s.', e.traveller_count,
             coalesce(', ' || to_char(e.departure_date, 'DD Mon YYYY'), ''), coalesce(e.preferred_contact_channel, 'not selected')),
      'action', 'booking_enquiries', e.id::text);
    perform public._notify_customer(e.user_id, 'enquiry_received',
      format('We received your %s %s', case when v_req then 'booking request' else 'enquiry' end, e.enquiry_ref),
      'This is not a booking confirmation yet. Our team will check availability and contact you.', e.id, null);
  exception when others then
    raise warning 'Enquiry % saved; in-app notification failed: %', e.enquiry_ref, sqlerrm;
  end;
  begin
    perform public._queue_whatsapp_admins(
      case when e.coupon_code is not null and coalesce(e.quote_discount_paise, 0) > 0
           then 'admin_new_enquiry_with_coupon' else 'admin_new_enquiry' end,
      v_refs, 'new:' || e.id::text, jsonb_build_object('departure_date', 'date not chosen'));
  exception when others then
    raise warning 'Enquiry % saved; admin WhatsApp alert not queued: %', e.enquiry_ref, sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists trg_booking_enquiries_zz_notify_new on public.booking_enquiries;
create constraint trigger trg_booking_enquiries_zz_notify_new
  after insert on public.booking_enquiries
  deferrable initially deferred
  for each row execute procedure public.fn_booking_enquiries_notify_new();

-- Booking created or updated: first ticket under the rule, or a confirmation notice.
create or replace function public.fn_bookings_workflow_deferred()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_ticket uuid := null;
  v_to text;
  v_was text := null;
begin
  if tg_op = 'UPDATE' then
    v_was := old.status;
  end if;
  select * into b from public.bookings where id = new.id;
  if not found then
    return null;
  end if;
  begin
    v_ticket := public._maybe_auto_ticket(b.id);
  exception when others then
    raise warning 'Booking % saved; automatic ticket not issued: %', b.booking_code, sqlerrm;
  end;
  -- One notice per event: when a current ticket exists, the ticket notice already told the customer.
  if v_ticket is null and b.status = 'confirmed'
     and v_was is distinct from 'confirmed'
     and not exists (select 1 from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued') then
    begin
      perform public._notify_customer(b.user_id, 'booking_confirmed',
        format('Booking %s is confirmed', coalesce(b.booking_code, '')),
        format('%s, %s participant(s). Payment status: %s.', coalesce(b.trek_name, 'Your trip'), b.party_size,
               replace(b.payment_status, '_', ' ')), b.source_enquiry_id, b.id);
      v_to := public._booking_whatsapp_number(b.id);
      if v_to is not null then
        perform public._queue_whatsapp('customer_booking_confirmed', v_to,
          jsonb_build_object('booking_id', b.id, 'user_id', b.user_id), '{}'::jsonb, 'confirmed:' || b.id::text);
      end if;
    exception when others then
      raise warning 'Booking % saved; confirmation notice not queued: %', b.booking_code, sqlerrm;
    end;
  end if;
  return null;
end;
$$;
drop trigger if exists trg_bookings_zz_workflow on public.bookings;
create constraint trigger trg_bookings_zz_workflow
  after insert or update of status, total_paid_paise on public.bookings
  deferrable initially deferred
  for each row execute procedure public.fn_bookings_workflow_deferred();

-- A cancelled booking cancels its ticket at once (the ticket stops verifying).
create or replace function public.fn_bookings_cancel_ticket()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
begin
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    update public.booking_tickets
       set status = 'cancelled', status_changed_at = now(), status_reason = 'Booking cancelled'
     where booking_id = new.id and status = 'issued'
    returning id into v_id;
    if v_id is not null then
      perform public._ticket_event(v_id, new.id, 'auto_cancelled', 'Booking cancelled');
    end if;
    perform public._notify_customer(new.user_id, 'booking_cancelled',
      format('Booking %s is cancelled', coalesce(new.booking_code, '')),
      'Any refund follows the published cancellation policy. We will update you here.', new.source_enquiry_id, new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists trg_bookings_cancel_ticket on public.bookings;
create trigger trg_bookings_cancel_ticket
  after update of status on public.bookings
  for each row execute procedure public.fn_bookings_cancel_ticket();

-- Manual payment recorded (existing ledger): staff and customer notices.
create or replace function public.fn_booking_payments_notify()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_refs jsonb;
  v_to text;
begin
  if new.verification_status <> 'verified' then
    return null;
  end if;
  select * into b from public.bookings where id = new.booking_id;
  if not found then
    return null;
  end if;
  v_refs := jsonb_build_object('booking_id', b.id, 'user_id', b.user_id);
  begin
    perform public._notify_staff('payment_recorded', format('Payment recorded for %s', coalesce(b.booking_code, b.booking_ref)),
      format('%s via %s. Balance due %s.', public._fmt_inr(new.amount_paise), new.payment_method, public._fmt_inr(b.outstanding_paise)),
      'info', 'bookings', b.id::text);
    perform public._notify_customer(b.user_id, 'payment_recorded',
      format('Payment recorded for %s', coalesce(b.booking_code, '')),
      format('We recorded %s. Balance due: %s.', public._fmt_inr(new.amount_paise), public._fmt_inr(b.outstanding_paise)),
      b.source_enquiry_id, b.id);
  exception when others then
    raise warning 'Payment saved; in-app notification failed: %', sqlerrm;
  end;
  begin
    v_to := public._booking_whatsapp_number(b.id);
    if v_to is not null then
      perform public._queue_whatsapp('customer_manual_payment_received', v_to, v_refs, '{}'::jsonb, 'payment:' || new.id::text);
    end if;
    perform public._queue_whatsapp_admins('admin_payment_record_updated', v_refs, 'payment:' || new.id::text);
  exception when others then
    raise warning 'Payment saved; WhatsApp notice not queued: %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists trg_booking_payments_zz_notify on public.booking_payments;
create constraint trigger trg_booking_payments_zz_notify
  after insert on public.booking_payments
  deferrable initially deferred
  for each row execute procedure public.fn_booking_payments_notify();

create or replace function public.fn_cancellations_notify()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_refs jsonb;
  v_to text;
begin
  select * into b from public.bookings where id = new.booking_id;
  if not found then
    return null;
  end if;
  v_refs := jsonb_build_object('booking_id', b.id, 'user_id', b.user_id);
  begin
    perform public._notify_staff('cancellation_requested', format('Cancellation requested: %s', coalesce(b.booking_code, b.booking_ref)),
      format('%s, %s.', coalesce(b.trek_name, 'Trip'), coalesce(to_char(b.trek_date, 'DD Mon YYYY'), 'date not set')),
      'action', 'cancellations', new.id::text);
  exception when others then
    raise warning 'Cancellation saved; in-app notification failed: %', sqlerrm;
  end;
  begin
    perform public._queue_whatsapp_admins('admin_cancellation_requested', v_refs, 'cancel:' || new.id::text,
      jsonb_build_object('departure_date', 'date not set'));
    v_to := public._booking_whatsapp_number(b.id);
    if v_to is not null then
      perform public._queue_whatsapp('customer_cancellation_ack', v_to, v_refs, '{}'::jsonb, 'cancel:' || new.id::text);
    end if;
  exception when others then
    raise warning 'Cancellation saved; WhatsApp notice not queued: %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists trg_cancellations_zz_notify on public.cancellations;
create constraint trigger trg_cancellations_zz_notify
  after insert on public.cancellations
  deferrable initially deferred
  for each row execute procedure public.fn_cancellations_notify();

create or replace function public.fn_refunds_notify()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  r public.refunds%rowtype;
  b public.bookings%rowtype;
  v_label text;
  v_to text;
begin
  select * into r from public.refunds where id = new.id;
  if not found then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    if r.refund_status is not distinct from old.refund_status then
      return null;
    end if;
  end if;
  select * into b from public.bookings where id = r.booking_id;
  v_label := initcap(replace(r.refund_status, '_', ' '));
  begin
    perform public._notify_customer(b.user_id, 'refund_update', format('Refund update for %s', coalesce(b.booking_code, '')),
      format('%s. Amount: %s.', v_label, public._fmt_inr(r.refund_amount_paise)), b.source_enquiry_id, b.id);
    v_to := public._booking_whatsapp_number(b.id);
    if v_to is not null then
      perform public._queue_whatsapp('customer_refund_status', v_to, jsonb_build_object('booking_id', b.id, 'user_id', b.user_id),
        jsonb_build_object('refund_status', v_label, 'refund_amount', public._fmt_inr(r.refund_amount_paise)),
        'refund:' || r.id::text || ':' || r.refund_status);
    end if;
  exception when others then
    raise warning 'Refund saved; notice not queued: %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists trg_refunds_zz_notify on public.refunds;
create constraint trigger trg_refunds_zz_notify
  after insert or update of refund_status on public.refunds
  deferrable initially deferred
  for each row execute procedure public.fn_refunds_notify();

-- ── 6. CUSTOMER: BOOKING REQUEST, OVERVIEW, TIMELINE, TICKET ─────────────────────
-- One call after "Book Now": saves the enquiry with the server quote (and coupon
-- reservation), marks it as a booking request and records the contact channel. If any
-- part fails, nothing is saved. For WhatsApp the result carries the click-to-chat link;
-- the request is already stored when the customer opens it.
create or replace function public.customer_submit_booking_request(p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  p jsonb := coalesce(p_request, '{}'::jsonb);
  v_trek text := nullif(btrim(coalesce(p ->> 'trek_id', '')), '');
  v_channel text := lower(btrim(coalesce(p ->> 'contact_channel', '')));
  v_dep date;
  v_res jsonb;
  v_enq uuid;
  v_contact jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in to send a booking request.' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid booking request.' using errcode = '22023';
  end if;
  if v_trek is null then
    raise exception 'A booking request needs a listed trip. Use the enquiry form for a custom trip.' using errcode = '22023';
  end if;
  begin
    v_dep := nullif(btrim(coalesce(p ->> 'departure_date', '')), '')::date;
  exception when others then
    raise exception 'The departure date is not valid.' using errcode = '22023';
  end;
  if v_dep is null then
    raise exception 'Choose a departure date for your booking request.' using errcode = '22023';
  end if;
  if v_dep < current_date then
    raise exception 'That departure date has passed.' using errcode = '22023';
  end if;
  if v_channel not in ('email', 'whatsapp') then
    raise exception 'Choose how we should contact you: WhatsApp or email.' using errcode = '22023';
  end if;

  v_res := public.customer_submit_booking_enquiry_quoted(
    v_trek,
    coalesce(nullif(btrim(coalesce(p ->> 'trek_name', '')), ''), (select t.name from public.treks t where t.id = v_trek), v_trek),
    p ->> 'customer_name',
    -- The enquiry guard (step 47) stores the account e-mail whatever is sent; default to it.
    coalesce(nullif(btrim(coalesce(p ->> 'customer_email', '')), ''), (select u.email from auth.users u where u.id = v_uid)),
    p ->> 'contact_phone', v_dep,
    coalesce(nullif(p ->> 'traveller_count', '')::integer, 1),
    case when jsonb_typeof(p -> 'traveller_details') = 'array' then p -> 'traveller_details' else '[]'::jsonb end,
    p ->> 'pickup_location', p ->> 'accommodation_pref', p ->> 'transport_pref', p ->> 'emergency_contact', p ->> 'special_requests',
    coalesce(nullif(p ->> 'terms_version', ''), '2026-11-30.v2'), coalesce(nullif(p ->> 'privacy_version', ''), '2026-11-30.v2'),
    nullif(p ->> 'client_request_id', '')::uuid, nullif(btrim(coalesce(p ->> 'coupon_code', '')), ''));
  v_enq := (v_res ->> 'enquiry_id')::uuid;

  if coalesce((v_res ->> 'idempotent')::boolean, false) then
    -- A retried request: return what was saved the first time; nothing is applied twice.
    return v_res || jsonb_build_object('stage', public._enquiry_stage(v_enq),
                                       'stage_label', public._stage_label(public._enquiry_stage(v_enq)));
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  update public.booking_enquiries set request_kind = 'booking_request' where id = v_enq;
  perform set_config('anth.via_ticketing_rpc', '', true);
  perform public._enquiry_event(v_enq, 'request_submitted', null, 'new', 'internal', 'Submitted as a booking request');

  v_contact := public.customer_set_enquiry_contact_channel(
    v_enq, v_channel, p ->> 'whatsapp_number',
    coalesce((p ->> 'whatsapp_service_consent')::boolean, false),
    coalesce((p ->> 'whatsapp_marketing_consent')::boolean, false),
    p ->> 'consent_version', false);  -- staff get one notice for the whole request, at commit
  perform public._enquiry_event(v_enq, 'channel_selected', null, null, 'customer',
    case when v_channel = 'whatsapp' then 'You chose WhatsApp' else 'You chose email' end);

  return v_res || jsonb_build_object(
    'stage', 'booking_request', 'stage_label', public._stage_label('booking_request'),
    'contact', v_contact,
    'notice', 'This is a booking request, not a confirmed booking. Our team will confirm availability and the final amount.');
end;
$$;

-- The signed-in customer's enquiries and bookings with their stages.
create or replace function public.customer_booking_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in to see your bookings.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'enquiries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'trek_name', e.trek_name, 'departure_date', e.departure_date,
               'traveller_count', e.traveller_count, 'request_kind', e.request_kind,
               'stage', public._enquiry_stage(e.id), 'stage_label', public._stage_label(public._enquiry_stage(e.id)),
               'quoted_amount_paise', e.quote_final_paise, 'coupon_code', e.coupon_code,
               'contact_channel', e.preferred_contact_channel, 'created_at', e.created_at)
             order by e.created_at desc)
        from public.booking_enquiries e
       where e.user_id = v_uid and e.status <> 'converted'), '[]'::jsonb),
    'bookings', coalesce((
      select jsonb_agg(jsonb_build_object(
               'booking_id', b.id, 'booking_reference', b.booking_code, 'trek_name', b.trek_name, 'departure_date', b.trek_date,
               'participant_count', b.party_size, 'status', b.status, 'payment_status', b.payment_status,
               'stage', public._booking_stage(b.id), 'stage_label', public._stage_label(public._booking_stage(b.id)),
               'total_amount_paise', coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0),
               'total_paid_paise', b.total_paid_paise, 'outstanding_paise', b.outstanding_paise,
               'ticket', (select jsonb_build_object('ticket_ref', t.ticket_ref, 'version', t.version, 'issued_at', t.issued_at)
                            from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued'),
               'created_at', b.created_at)
             order by b.created_at desc)
        from public.bookings b
       where b.user_id = v_uid), '[]'::jsonb));
end;
$$;

-- Customer-safe history of one enquiry or booking (no internal notes, no staff names).
create or replace function public.customer_get_booking_timeline(p_enquiry_id uuid default null, p_booking_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_enq uuid := p_enquiry_id;
  v_bk uuid := p_booking_id;
  v_events jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in to see this booking.' using errcode = '42501';
  end if;
  if v_bk is not null then
    select source_enquiry_id into v_enq from public.bookings where id = v_bk and user_id = v_uid;
    if not found then
      raise exception 'Booking not found.' using errcode = 'P0002';
    end if;
  elsif v_enq is not null then
    select converted_booking_id into v_bk from public.booking_enquiries where id = v_enq and user_id = v_uid;
    if not found then
      raise exception 'Enquiry not found.' using errcode = 'P0002';
    end if;
  else
    raise exception 'Choose an enquiry or a booking.' using errcode = '22023';
  end if;
  select coalesce(jsonb_agg(x.item order by x.ts), '[]'::jsonb) into v_events from (
    select ev.created_at as ts, jsonb_build_object('at', ev.created_at, 'type', ev.event_type, 'summary', ev.summary) item
      from public.booking_enquiry_events ev where v_enq is not null and ev.enquiry_id = v_enq and ev.visibility = 'customer'
    union all
    select h.created_at, jsonb_build_object('at', h.created_at, 'type', 'booking_status',
             'summary', 'Booking ' || replace(h.to_status, '_', ' ') ||
                        case when h.to_payment_status is distinct from h.from_payment_status and h.to_payment_status is not null
                             then ', payment ' || replace(h.to_payment_status, '_', ' ') else '' end)
      from public.booking_status_history h where v_bk is not null and h.booking_id = v_bk
    union all
    select te.created_at, jsonb_build_object('at', te.created_at, 'type', 'ticket_' || te.event_type,
             'summary', case te.event_type when 'issued' then 'Ticket issued' when 'reissued' then 'Ticket reissued'
                                           when 'cancelled' then 'Ticket withdrawn' when 'auto_cancelled' then 'Ticket cancelled with the booking'
                                           else null end)
      from public.booking_ticket_events te where v_bk is not null and te.booking_id = v_bk
       and te.event_type in ('issued', 'reissued', 'cancelled', 'auto_cancelled')
    union all
    select pm.created_at, jsonb_build_object('at', pm.created_at, 'type', 'payment',
             'summary', 'Payment recorded: ' || public._fmt_inr(pm.amount_paise))
      from public.booking_payments pm where v_bk is not null and pm.booking_id = v_bk and pm.verification_status = 'verified'
    union all
    select c.created_at, jsonb_build_object('at', c.created_at, 'type', 'cancellation', 'summary', 'Cancellation ' || replace(c.status, '_', ' '))
      from public.cancellations c where v_bk is not null and c.booking_id = v_bk
    union all
    select r.updated_at, jsonb_build_object('at', r.updated_at, 'type', 'refund',
             'summary', 'Refund ' || replace(r.refund_status, '_', ' ') || ': ' || public._fmt_inr(r.refund_amount_paise))
      from public.refunds r where v_bk is not null and r.booking_id = v_bk
  ) x;
  return jsonb_build_object(
    'enquiry_id', v_enq, 'booking_id', v_bk,
    'stage', case when v_bk is not null then public._booking_stage(v_bk) else public._enquiry_stage(v_enq) end,
    'stage_label', public._stage_label(case when v_bk is not null then public._booking_stage(v_bk) else public._enquiry_stage(v_enq) end),
    'events', v_events);
end;
$$;

create or replace function public.customer_get_ticket(p_booking_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to see your ticket.' using errcode = '42501';
  end if;
  select * into b from public.bookings where id = p_booking_id and user_id = auth.uid();
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  select id into v_id from public.booking_tickets where booking_id = b.id and status = 'issued';
  return jsonb_build_object(
    'booking_id', b.id, 'booking_reference', b.booking_code,
    'stage', public._booking_stage(b.id), 'stage_label', public._stage_label(public._booking_stage(b.id)),
    'ticket', case when v_id is not null then public._ticket_json(v_id) end,
    'legacy_reference_only', v_id is null and public._booking_stage(b.id) = 'ticket_issued');
end;
$$;

-- ── 7. STAFF: ENQUIRY WORKFLOW ──────────────────────────────────────────────────
create or replace function public.admin_enquiry_queue(p_filter text default 'open', p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_filter text := lower(coalesce(p_filter, 'open'));
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Permission denied: bookings.view is required.' using errcode = '42501';
  end if;
  if v_filter not in ('open', 'booking_requests', 'unassigned', 'mine', 'follow_up_due', 'closed', 'converted', 'all') then
    raise exception 'Unknown filter %.', v_filter using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(row_json order by created_at desc) from (
      select e.created_at, jsonb_build_object(
               'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'trek_id', e.trek_id, 'trek_name', e.trek_name,
               'departure_date', e.departure_date, 'traveller_count', e.traveller_count,
               'customer_name', e.customer_name, 'contact_phone_masked', public._mask_phone(public._e164(e.contact_phone)),
               'contact_channel', e.preferred_contact_channel, 'request_kind', e.request_kind, 'status', e.status,
               'stage', public._enquiry_stage(e.id), 'stage_label', public._stage_label(public._enquiry_stage(e.id)),
               'quoted_amount_paise', e.quote_final_paise, 'coupon_code', e.coupon_code,
               'assigned_to', e.assigned_to, 'assigned_name', (select p.full_name from public.profiles p where p.id = e.assigned_to),
               'follow_up_at', e.follow_up_at, 'follow_up_due', e.follow_up_at is not null and e.follow_up_at <= now(),
               'last_contacted_at', e.last_contacted_at, 'created_at', e.created_at,
               'converted_booking_id', e.converted_booking_id) row_json
        from public.booking_enquiries e
       where case v_filter
               when 'open' then e.status in ('new', 'in_review', 'quoted')
               when 'booking_requests' then e.status in ('new', 'in_review', 'quoted') and e.request_kind = 'booking_request'
               when 'unassigned' then e.status in ('new', 'in_review', 'quoted') and e.assigned_to is null
               when 'mine' then e.status in ('new', 'in_review', 'quoted') and e.assigned_to = auth.uid()
               when 'follow_up_due' then e.status in ('new', 'in_review', 'quoted') and e.follow_up_at <= now()
               when 'closed' then e.status = 'closed'
               when 'converted' then e.status = 'converted'
               else true end
       order by e.created_at desc
       limit greatest(1, least(coalesce(p_limit, 100), 500))) q), '[]'::jsonb);
end;
$$;

create or replace function public.admin_assign_enquiry(p_enquiry_id uuid, p_staff_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  e public.booking_enquiries%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  select * into e from public.booking_enquiries where id = p_enquiry_id for update;
  if not found then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if p_staff_user_id is not null and not ('bookings.view' = any(public._admin_effective_permissions(p_staff_user_id))) then
    raise exception 'That person is not an active staff member with access to bookings.' using errcode = '22023';
  end if;
  perform set_config('anth.via_ticketing_rpc', '1', true);
  update public.booking_enquiries set assigned_to = p_staff_user_id, assigned_at = case when p_staff_user_id is null then null else now() end
   where id = e.id;
  perform set_config('anth.via_ticketing_rpc', '', true);
  perform public._enquiry_event(e.id, 'assigned', null, null, 'internal',
    case when p_staff_user_id is null then 'Unassigned' else 'Assigned' end, null,
    jsonb_build_object('assigned_to', p_staff_user_id, 'previous', e.assigned_to));
  if p_staff_user_id is not null and p_staff_user_id is distinct from auth.uid() then
    perform public._notify_staff('enquiry_assigned', format('Enquiry %s assigned to you', e.enquiry_ref),
      format('%s, %s participant(s).', e.trek_name, e.traveller_count), 'action', 'booking_enquiries', e.id::text,
      'bookings', 'view', p_staff_user_id);
  end if;
  return jsonb_build_object('ok', true, 'enquiry_id', e.id, 'assigned_to', p_staff_user_id);
end;
$$;

create or replace function public.admin_add_enquiry_note(p_enquiry_id uuid, p_note text, p_follow_up_at timestamptz default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  e public.booking_enquiries%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if v_note is null and p_follow_up_at is null then
    raise exception 'Write a note or set a follow-up date.' using errcode = '22023';
  end if;
  if v_note is not null and char_length(v_note) > 2000 then
    raise exception 'Notes are limited to 2000 characters.' using errcode = '22023';
  end if;
  if p_follow_up_at is not null and p_follow_up_at < now() - interval '1 day' then
    raise exception 'The follow-up date is in the past.' using errcode = '22023';
  end if;
  select * into e from public.booking_enquiries where id = p_enquiry_id for update;
  if not found then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if v_note is not null then
    perform public._enquiry_event(e.id, 'note', null, null, 'internal', 'Staff note', v_note);
  end if;
  if p_follow_up_at is not null then
    perform set_config('anth.via_ticketing_rpc', '1', true);
    update public.booking_enquiries set follow_up_at = p_follow_up_at where id = e.id;
    perform set_config('anth.via_ticketing_rpc', '', true);
    perform public._enquiry_event(e.id, 'follow_up_set', null, null, 'internal', 'Follow-up date set', null,
      jsonb_build_object('follow_up_at', p_follow_up_at));
  end if;
  return jsonb_build_object('ok', true, 'enquiry_id', e.id);
end;
$$;

-- Staff contacted the customer (phone, WhatsApp, e-mail, in person). A new enquiry moves
-- to "in review" on first contact.
create or replace function public.admin_record_enquiry_contact(p_enquiry_id uuid, p_channel text, p_summary text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  e public.booking_enquiries%rowtype;
  v_channel text := lower(btrim(coalesce(p_channel, '')));
  v_summary text := nullif(btrim(coalesce(p_summary, '')), '');
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if v_channel not in ('phone', 'whatsapp', 'email', 'in_person') then
    raise exception 'Channel must be phone, whatsapp, email or in_person.' using errcode = '22023';
  end if;
  if v_summary is null or char_length(v_summary) > 300 then
    raise exception 'Give a short summary (up to 300 characters).' using errcode = '22023';
  end if;
  select * into e from public.booking_enquiries where id = p_enquiry_id for update;
  if not found then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  perform set_config('anth.via_ticketing_rpc', '1', true);
  update public.booking_enquiries
     set last_contacted_at = now(),
         status = case when status = 'new' then 'in_review' else status end,
         reviewed_by = coalesce(reviewed_by, auth.uid())
   where id = e.id;
  perform set_config('anth.via_ticketing_rpc', '', true);
  perform public._enquiry_event(e.id, 'contacted', null, null, 'internal', 'Contacted by ' || replace(v_channel, '_', ' '), v_summary);
  if e.status = 'new' then
    perform public._enquiry_event(e.id, 'status_changed', 'new', 'in_review', 'customer', 'Our team is reviewing your request');
  end if;
  return jsonb_build_object('ok', true, 'enquiry_id', e.id, 'status', case when e.status = 'new' then 'in_review' else e.status end);
end;
$$;

-- Validated status changes. "converted" happens only through admin_confirm_booking_request
-- (or the existing ticket form). Closing releases a reserved coupon use by default.
create or replace function public.admin_set_enquiry_status(
  p_enquiry_id uuid, p_status text, p_reason text default null, p_release_coupon boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  e public.booking_enquiries%rowtype;
  v_to text := lower(btrim(coalesce(p_status, '')));
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_released integer := 0;
  r record;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  select * into e from public.booking_enquiries where id = p_enquiry_id for update;
  if not found then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if v_to = 'converted' then
    raise exception 'Use "Confirm booking request" to create the booking.' using errcode = '22023';
  end if;
  if e.status = 'converted' then
    raise exception 'This enquiry already has a booking; change the booking instead.' using errcode = '22023';
  end if;
  if v_to = e.status then
    return jsonb_build_object('ok', true, 'enquiry_id', e.id, 'status', e.status, 'unchanged', true);
  end if;
  if not (
       (e.status = 'new' and v_to in ('in_review', 'quoted', 'closed'))
    or (e.status = 'in_review' and v_to in ('quoted', 'closed'))
    or (e.status = 'quoted' and v_to in ('in_review', 'closed'))
    or (e.status = 'closed' and v_to = 'in_review')) then
    raise exception 'An enquiry cannot move from % to %.', e.status, v_to using errcode = '22023';
  end if;
  if v_to = 'closed' and (v_reason is null or char_length(v_reason) > 300) then
    raise exception 'Give a short reason for closing (up to 300 characters).' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 300 then
    raise exception 'The reason is limited to 300 characters.' using errcode = '22023';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  update public.booking_enquiries
     set status = v_to, reviewed_by = auth.uid(),
         closed_reason = case when v_to = 'closed' then v_reason else null end
   where id = e.id;
  perform set_config('anth.via_ticketing_rpc', '', true);

  if v_to = 'closed' and coalesce(p_release_coupon, true) then
    for r in select id, coupon_id, coupon_code from public.coupon_redemptions
              where enquiry_id = e.id and status = 'reserved' and booking_id is null for update loop
      update public.coupon_redemptions set status = 'released' where id = r.id;
      update public.coupons set usage_count = greatest(usage_count - 1, 0), updated_at = now() where id = r.coupon_id;
      perform public._audit('coupon.release_on_close', 'coupon_redemptions', r.id::text, 'success',
        jsonb_build_object('coupon_code', r.coupon_code, 'enquiry_ref', e.enquiry_ref));
      v_released := v_released + 1;
    end loop;
    if v_released > 0 then
      perform public._enquiry_event(e.id, 'coupon_released', null, null, 'internal', 'Reserved coupon use released', null,
        jsonb_build_object('count', v_released));
    end if;
  end if;

  perform public._enquiry_event(e.id, 'status_changed', e.status, v_to, 'customer',
    case v_to when 'in_review' then 'Our team is reviewing your request'
              when 'quoted' then 'We have shared the details and amount with you'
              when 'closed' then 'Enquiry closed' end, v_reason);
  if v_to = 'closed' then
    perform public._notify_customer(e.user_id, 'enquiry_closed', format('Enquiry %s is closed', e.enquiry_ref),
      'Contact us if you still want to travel; we will be glad to help.', e.id, null);
  end if;
  perform public._audit('booking.enquiry_status', 'booking_enquiries', e.id::text, 'success',
    jsonb_build_object('from', e.status, 'to', v_to, 'coupon_uses_released', v_released));
  return jsonb_build_object('ok', true, 'enquiry_id', e.id, 'status', v_to, 'coupon_uses_released', v_released);
end;
$$;

-- ── 7b. FIX: admin_create_ticket() idempotency (existing step 33 function) ──────────
-- In step 33 the retry check read the existing booking straight into v_status and the amount
-- variables. When no booking had that client_request_id yet, SELECT INTO set them to NULL and
-- the insert failed (status NOT NULL). The admin ticket form always sends a client_request_id,
-- so creating a ticket failed. The only change: the check reads into its own record. Everything
-- else is the step 33 text, unchanged. 70R restores the step 33 text exactly.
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

-- ── 8. STAFF: CONFIRM A BOOKING REQUEST ─────────────────────────────────────────
-- Creates the booking with the existing admin_create_ticket(). The amount is the SERVER
-- quote stored on the enquiry; the browser's number is never used. A different amount
-- (or a custom trip without a quote) needs total_override_paise + override_reason and a
-- fresh step-up, and is audited. Payment received now is optional and needs a reference.
create or replace function public.admin_confirm_booking_request(p_enquiry_id uuid, p_payload jsonb default '{}'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  p jsonb := coalesce(p_payload, '{}'::jsonb);
  e public.booking_enquiries%rowtype;
  v_total integer;
  v_override boolean := false;
  v_reason text := nullif(btrim(coalesce(p ->> 'override_reason', '')), '');
  v_dep date;
  v_dep_id uuid;
  v_pickup_id uuid;
  v_status text;
  v_res jsonb;
  v_bk uuid;
  v_ticket uuid;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  select * into e from public.booking_enquiries where id = p_enquiry_id for update;
  if not found then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if e.status = 'converted' and e.converted_booking_id is not null then
    return jsonb_build_object('ok', true, 'idempotent', true, 'booking_id', e.converted_booking_id,
      'booking_code', (select booking_code from public.bookings where id = e.converted_booking_id),
      'stage', public._booking_stage(e.converted_booking_id));
  end if;
  if e.status = 'closed' then
    raise exception 'This enquiry is closed. Reopen it first.' using errcode = '22023';
  end if;
  if e.user_id is null then
    raise exception 'This enquiry is not linked to a customer account.' using errcode = '22023';
  end if;
  v_dep := e.departure_date;
  if v_dep is null then
    raise exception 'Set the departure date with the customer first (the enquiry has none).' using errcode = '22023';
  end if;

  if p ? 'total_override_paise' and nullif(p ->> 'total_override_paise', '') is not null then
    v_total := (p ->> 'total_override_paise')::integer;
    if v_total < 0 then
      raise exception 'The amount cannot be negative.' using errcode = '22023';
    end if;
    if v_reason is null or char_length(v_reason) < 5 or char_length(v_reason) > 300 then
      raise exception 'Give a reason (5 to 300 characters) for using an amount other than the quote.' using errcode = '22023';
    end if;
    perform public._require_admin_step_up();
    v_override := v_total is distinct from e.quote_final_paise;
  else
    v_total := e.quote_final_paise;
    if v_total is null then
      raise exception 'This enquiry has no server quote (custom trip). Enter the agreed amount with a reason.' using errcode = '22023';
    end if;
  end if;

  -- The departure, when it exists in Operations, must be open.
  v_dep_id := nullif(p ->> 'departure_id', '')::uuid;
  if v_dep_id is null and e.trek_id is not null then
    select id into v_dep_id from public.trek_departures where trek_id = e.trek_id and departure_date = v_dep;
  end if;
  if v_dep_id is not null then
    select status into v_status from public.trek_departures where id = v_dep_id;
    if v_status is null then
      raise exception 'That departure does not exist.' using errcode = 'P0002';
    end if;
    if v_status in ('cancelled', 'completed') then
      raise exception 'That departure is %; choose another date with the customer.', v_status using errcode = '22023';
    end if;
  end if;

  v_res := public.admin_create_ticket(jsonb_strip_nulls(jsonb_build_object(
    'trek_id', e.trek_id, 'trek_name', e.trek_name, 'customer_name', e.customer_name, 'customer_email', e.customer_email,
    'contact_phone', e.contact_phone, 'user_id', e.user_id, 'source_enquiry_id', e.id, 'departure_date', v_dep,
    'return_date', nullif(p ->> 'return_date', ''), 'party_size', e.traveller_count, 'total_amount_paise', v_total,
    'advance_amount_paise', nullif(p ->> 'advance_amount_paise', ''), 'payment_method', nullif(p ->> 'payment_method', ''),
    'payment_reference', nullif(p ->> 'payment_reference', ''), 'payment_date', nullif(p ->> 'payment_date', ''),
    'pickup_location', coalesce(nullif(btrim(coalesce(p ->> 'pickup_location', '')), ''), e.pickup_location),
    'accommodation_pref', e.accommodation_pref, 'transport_pref', e.transport_pref, 'emergency_contact', e.emergency_contact,
    'special_instructions', e.special_requests, 'admin_notes', nullif(btrim(coalesce(p ->> 'admin_notes', '')), ''),
    'trip_status', 'confirmed', 'client_request_id', md5('confirm-request:' || e.id::text)::uuid)));
  v_bk := (v_res ->> 'booking_id')::uuid;

  -- Price breakdown and coupon from the server quote (not when staff changed the amount).
  if not v_override and e.quote_snapshot is not null then
    perform set_config('anth.via_ticketing_rpc', '1', true);
    update public.bookings
       set coupon_id = e.coupon_id, coupon_code = e.coupon_code, discount_paise = coalesce(e.quote_discount_paise, 0),
           unit_price_paise = e.quote_unit_price_paise, subtotal_paise = e.quote_subtotal_paise
     where id = v_bk;
    perform set_config('anth.via_ticketing_rpc', '', true);
  end if;

  if v_dep_id is not null then
    select id into v_pickup_id from public.departure_pickup_points
     where departure_id = v_dep_id and lower(btrim(location_name)) = lower(btrim(coalesce(e.pickup_location, '')))
     limit 1;
    insert into public.departure_passenger_assignments (departure_id, booking_id, pickup_point_id)
    values (v_dep_id, v_bk, v_pickup_id)
    on conflict (departure_id, booking_id) do nothing;
  end if;

  perform public._enquiry_event(e.id, 'converted', e.status, 'converted', 'customer', 'Booking confirmed by our team', null,
    jsonb_build_object('booking_id', v_bk, 'price_source', case when v_override then 'staff_override' else 'server_quote' end));
  if v_override then
    perform public._enquiry_event(e.id, 'price_override', null, null, 'internal', 'Amount changed from the quote', v_reason,
      jsonb_build_object('quoted_paise', e.quote_final_paise, 'used_paise', v_total));
    perform public._audit('booking.price_override', 'bookings', v_bk::text, 'success',
      jsonb_build_object('enquiry_ref', e.enquiry_ref, 'quoted_paise', e.quote_final_paise, 'used_paise', v_total, 'reason', v_reason));
  end if;
  perform public._audit('booking.request_confirmed', 'bookings', v_bk::text, 'success',
    jsonb_build_object('enquiry_ref', e.enquiry_ref, 'booking_code', v_res ->> 'booking_code', 'departure_id', v_dep_id));

  v_ticket := public._maybe_auto_ticket(v_bk);
  return v_res || jsonb_build_object(
    'price_source', case when v_override then 'staff_override' else 'server_quote' end,
    'departure_id', v_dep_id,
    'stage', public._booking_stage(v_bk), 'stage_label', public._stage_label(public._booking_stage(v_bk)),
    'ticket', case when v_ticket is not null then public._ticket_json(v_ticket) end,
    'email_hint', 'Send the confirmation e-mail with the existing admin-secure-ops action send_booking_email.');
end;
$$;

-- ── 9. STAFF: TICKETS ───────────────────────────────────────────────────────────
create or replace function public.admin_issue_ticket(p_booking_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_id uuid;
  s public.booking_process_settings%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  select * into b from public.bookings where id = p_booking_id;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  select id into v_id from public.booking_tickets where booking_id = b.id and status = 'issued';
  if found then
    return jsonb_build_object('ok', true, 'idempotent', true, 'ticket', public._ticket_json(v_id));
  end if;
  if b.status <> 'confirmed' or b.booking_code is null then
    raise exception 'Only a confirmed booking can have a ticket (this one is %).', b.status using errcode = '22023';
  end if;
  if not public._ticket_rule_met(b.id) then
    select * into s from public.booking_process_settings where id = 1;
    raise exception 'The ticket rule (%) is not met yet for this booking.', replace(s.ticket_requires, '_', ' ') using errcode = '22023';
  end if;
  v_id := public._issue_ticket(b.id, coalesce(nullif(btrim(coalesce(p_reason, '')), ''), 'Issued by staff'), 'issued');
  perform public._audit('ticket.issued', 'booking_tickets', v_id::text, 'success', jsonb_build_object('booking_code', b.booking_code));
  return jsonb_build_object('ok', true, 'idempotent', false, 'ticket', public._ticket_json(v_id));
end;
$$;

-- New version with a new verification code (the old QR stops working). Use after a
-- change of date, pickup or participants.
create or replace function public.admin_reissue_ticket(p_booking_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_id uuid;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) > 300 then
    raise exception 'Give a short reason for reissuing (up to 300 characters).' using errcode = '22023';
  end if;
  select * into b from public.bookings where id = p_booking_id;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if b.status <> 'confirmed' then
    raise exception 'Only a confirmed booking can have a ticket (this one is %).', b.status using errcode = '22023';
  end if;
  if not exists (select 1 from public.booking_tickets where booking_id = b.id and status = 'issued') then
    raise exception 'There is no current ticket to reissue; issue one instead.' using errcode = '22023';
  end if;
  v_id := public._issue_ticket(b.id, v_reason, 'reissued');
  perform public._audit('ticket.reissued', 'booking_tickets', v_id::text, 'success',
    jsonb_build_object('booking_code', b.booking_code, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'ticket', public._ticket_json(v_id));
end;
$$;

create or replace function public.admin_cancel_ticket(p_booking_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  t public.booking_tickets%rowtype;
  b public.bookings%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) > 300 then
    raise exception 'Give a short reason for cancelling the ticket (up to 300 characters).' using errcode = '22023';
  end if;
  select * into t from public.booking_tickets where booking_id = p_booking_id and status = 'issued' for update;
  if not found then
    raise exception 'There is no current ticket for this booking.' using errcode = 'P0002';
  end if;
  select * into b from public.bookings where id = p_booking_id;
  update public.booking_tickets set status = 'cancelled', status_changed_at = now(), status_reason = v_reason where id = t.id;
  perform public._ticket_event(t.id, p_booking_id, 'cancelled', v_reason);
  perform public._notify_customer(b.user_id, 'ticket_withdrawn', format('Your ticket for %s was withdrawn', coalesce(b.trek_name, 'your trip')),
    'Our team will contact you. Your booking itself has not been cancelled.', b.source_enquiry_id, b.id);
  perform public._audit('ticket.cancelled', 'booking_tickets', t.id::text, 'success',
    jsonb_build_object('booking_code', b.booking_code, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'ticket_id', t.id, 'status', 'cancelled');
end;
$$;

-- Links the PDF uploaded through the existing ticket form (booking_documents) to the
-- current ticket.
create or replace function public.admin_attach_ticket_document(p_ticket_id uuid, p_document_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  t public.booking_tickets%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  select * into t from public.booking_tickets where id = p_ticket_id for update;
  if not found then
    raise exception 'Ticket not found.' using errcode = 'P0002';
  end if;
  if t.status <> 'issued' then
    raise exception 'Attach documents to the current ticket only.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.booking_documents d where d.id = p_document_id and d.booking_id = t.booking_id) then
    raise exception 'That document does not belong to this booking.' using errcode = '22023';
  end if;
  update public.booking_tickets set document_id = p_document_id where id = t.id;
  perform public._ticket_event(t.id, t.booking_id, 'document_attached', null, jsonb_build_object('document_id', p_document_id));
  return jsonb_build_object('ok', true, 'ticket_id', t.id, 'document_id', p_document_id);
end;
$$;

create or replace function public.admin_get_ticket(p_booking_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Permission denied: bookings.view is required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.bookings where id = p_booking_id) then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'booking_id', p_booking_id,
    'stage', public._booking_stage(p_booking_id), 'stage_label', public._stage_label(public._booking_stage(p_booking_id)),
    'rule_met', public._ticket_rule_met(p_booking_id),
    'current', (select public._ticket_json(t.id) from public.booking_tickets t where t.booking_id = p_booking_id and t.status = 'issued'),
    'versions', coalesce((select jsonb_agg(jsonb_build_object('ticket_id', t.id, 'ticket_ref', t.ticket_ref, 'version', t.version,
                                   'status', t.status, 'issued_at', t.issued_at, 'status_changed_at', t.status_changed_at,
                                   'status_reason', t.status_reason) order by t.version)
                          from public.booking_tickets t where t.booking_id = p_booking_id), '[]'::jsonb),
    'events', coalesce((select jsonb_agg(jsonb_build_object('at', ev.created_at, 'type', ev.event_type, 'reason', ev.reason,
                                 'actor', (select pr.full_name from public.profiles pr where pr.id = ev.actor_id)) order by ev.created_at)
                        from public.booking_ticket_events ev where ev.booking_id = p_booking_id), '[]'::jsonb));
end;
$$;

-- QR check at pickup: staff with bookings.view, or a Trek Lead assigned to that
-- departure. Returns only what is needed to admit the participants.
create or replace function public.staff_verify_ticket(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_code, '')));
  v_staff boolean := public.fn_can_view_ticketing();
  t public.booking_tickets%rowtype;
  b public.bookings%rowtype;
begin
  if not v_staff and public.fn_current_lead_id() is null then
    raise exception 'Only staff and Trek Leads can verify tickets.' using errcode = '42501';
  end if;
  if v_code ~ '#' then
    v_code := split_part(v_code, '#', 2);  -- a scanned URL
  end if;
  if v_code !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('valid', false, 'reason', 'not_a_ticket_code');
  end if;
  select * into t from public.booking_tickets where verification_code = v_code;
  if not found then
    return jsonb_build_object('valid', false, 'reason', 'not_found');
  end if;
  select * into b from public.bookings where id = t.booking_id;
  if not v_staff and not public.fn_lead_can_access_booking(b.id) then
    return jsonb_build_object('valid', false, 'reason', 'not_your_departure');
  end if;
  perform public._ticket_event(t.id, b.id, 'verified', null, jsonb_build_object('by', case when v_staff then 'staff' else 'trek_lead' end));
  return jsonb_build_object(
    'valid', t.status = 'issued' and b.status = 'confirmed',
    'reason', case when t.status <> 'issued' then 'ticket_' || t.status when b.status <> 'confirmed' then 'booking_' || b.status else 'ok' end,
    'ticket_ref', t.ticket_ref, 'version', t.version, 'booking_reference', b.booking_code,
    'trek_name', b.trek_name, 'departure_date', b.trek_date, 'participant_count', b.party_size,
    'lead_traveller_first_name', split_part(btrim(b.full_name), ' ', 1),
    -- Current pickup (it may have changed after the ticket was issued).
    'pickup', coalesce((select jsonb_build_object('location', pp.location_name, 'reporting_time', pp.reporting_time)
                         from public.departure_passenger_assignments a
                         join public.departure_pickup_points pp on pp.id = a.pickup_point_id
                        where a.booking_id = b.id order by a.created_at desc limit 1), t.snapshot -> 'pickup'),
    'amount_due_paise', b.outstanding_paise);
end;
$$;

-- Full staff view of one enquiry/booking history (internal notes included).
create or replace function public.admin_booking_timeline(p_enquiry_id uuid default null, p_booking_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_enq uuid := p_enquiry_id;
  v_bk uuid := p_booking_id;
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Permission denied: bookings.view is required.' using errcode = '42501';
  end if;
  if v_bk is not null then
    select source_enquiry_id into v_enq from public.bookings where id = v_bk;
  elsif v_enq is not null then
    select converted_booking_id into v_bk from public.booking_enquiries where id = v_enq;
  else
    raise exception 'Choose an enquiry or a booking.' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'enquiry_id', v_enq, 'booking_id', v_bk,
    'stage', case when v_bk is not null then public._booking_stage(v_bk) else public._enquiry_stage(v_enq) end,
    'events', coalesce((select jsonb_agg(x.item order by x.ts) from (
      select ev.created_at as ts, jsonb_build_object('at', ev.created_at, 'source', 'enquiry', 'type', ev.event_type,
               'from', ev.from_status, 'to', ev.to_status, 'visibility', ev.visibility, 'summary', ev.summary, 'note', ev.note,
               'meta', ev.meta, 'actor', (select pr.full_name from public.profiles pr where pr.id = ev.actor_id)) item
        from public.booking_enquiry_events ev where v_enq is not null and ev.enquiry_id = v_enq
      union all
      select h.created_at, jsonb_build_object('at', h.created_at, 'source', 'booking', 'type', 'status',
               'from', h.from_status, 'to', h.to_status, 'from_payment', h.from_payment_status, 'to_payment', h.to_payment_status,
               'note', h.reason, 'actor', (select pr.full_name from public.profiles pr where pr.id = h.actor_id))
        from public.booking_status_history h where v_bk is not null and h.booking_id = v_bk
      union all
      select te.created_at, jsonb_build_object('at', te.created_at, 'source', 'ticket', 'type', te.event_type, 'note', te.reason,
               'meta', te.meta, 'actor', (select pr.full_name from public.profiles pr where pr.id = te.actor_id))
        from public.booking_ticket_events te where v_bk is not null and te.booking_id = v_bk
      union all
      select pm.created_at, jsonb_build_object('at', pm.created_at, 'source', 'payment', 'type', pm.verification_status,
               'amount_paise', pm.amount_paise, 'method', pm.payment_method, 'stage', pm.payment_stage)
        from public.booking_payments pm where v_bk is not null and pm.booking_id = v_bk
    ) x), '[]'::jsonb));
end;
$$;

-- ── 10. OWNER SETTINGS ──────────────────────────────────────────────────────────
create or replace function public.admin_get_booking_process_settings()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select case when public.fn_can_view_ticketing()
              then (select to_jsonb(s) - 'updated_by' from public.booking_process_settings s where s.id = 1)
              else null end;
$$;

create or replace function public.admin_save_booking_process_settings(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_allowed text[] := array['ticket_requires', 'auto_issue_tickets', 'ticket_footer_note'];
  k text;
  s public.booking_process_settings%rowtype;
begin
  if not public.has_admin_role(array['admin']) then
    raise exception 'Only an administrator can change the booking rules.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid settings.' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p) loop
    if not (k = any(v_allowed)) then
      raise exception 'Unknown setting %.', k using errcode = '22023';
    end if;
  end loop;
  if p ? 'ticket_requires' and coalesce(p ->> 'ticket_requires', '') not in ('staff_confirmation', 'advance_payment', 'full_payment') then
    raise exception 'ticket_requires must be staff_confirmation, advance_payment or full_payment.' using errcode = '22023';
  end if;
  if p ? 'ticket_footer_note' and (coalesce(p ->> 'ticket_footer_note', '') ~ '[<>]' or char_length(coalesce(p ->> 'ticket_footer_note', '')) > 600) then
    raise exception 'The ticket note must be plain text up to 600 characters.' using errcode = '22023';
  end if;
  update public.booking_process_settings
     set ticket_requires = coalesce(p ->> 'ticket_requires', ticket_requires),
         auto_issue_tickets = coalesce((p ->> 'auto_issue_tickets')::boolean, auto_issue_tickets),
         ticket_footer_note = case when p ? 'ticket_footer_note' then nullif(btrim(p ->> 'ticket_footer_note'), '') else ticket_footer_note end,
         updated_by = auth.uid(), updated_at = now()
   where id = 1
  returning * into s;
  perform public._audit('booking.process_settings_saved', 'booking_process_settings', '1', 'success', p);
  return to_jsonb(s) - 'updated_by';
end;
$$;

-- ── 11. PRIVILEGES ──────────────────────────────────────────────────────────────
revoke all on function
  public.fn_booking_workflow_append_only(), public.fn_booking_tickets_guard(),
  public._enquiry_event(uuid, text, text, text, text, text, text, jsonb),
  public._ticket_event(uuid, uuid, text, text, jsonb),
  public._booking_stage(uuid), public._enquiry_stage(uuid), public._booking_whatsapp_number(uuid),
  public._ticket_rule_met(uuid), public._ticket_snapshot(uuid), public._ticket_qr_payload(text), public._ticket_json(uuid),
  public._issue_ticket(uuid, text, text), public._maybe_auto_ticket(uuid),
  public.fn_booking_enquiries_created(), public.fn_booking_enquiries_notify_new(), public.fn_bookings_workflow_deferred(),
  public.fn_bookings_cancel_ticket(), public.fn_booking_payments_notify(), public.fn_cancellations_notify(),
  public.fn_refunds_notify()
  from public, anon, authenticated;
grant execute on function public._booking_stage(uuid), public._enquiry_stage(uuid) to service_role;

revoke all on function public._stage_label(text) from public;
grant execute on function public._stage_label(text) to anon, authenticated, service_role;

revoke all on function
  public.booking_stage(public.bookings), public.enquiry_stage(public.booking_enquiries),
  public.customer_submit_booking_request(jsonb), public.customer_booking_overview(),
  public.customer_get_booking_timeline(uuid, uuid), public.customer_get_ticket(uuid),
  public.admin_enquiry_queue(text, integer), public.admin_assign_enquiry(uuid, uuid),
  public.admin_add_enquiry_note(uuid, text, timestamptz), public.admin_record_enquiry_contact(uuid, text, text),
  public.admin_set_enquiry_status(uuid, text, text, boolean), public.admin_confirm_booking_request(uuid, jsonb),
  public.admin_issue_ticket(uuid, text), public.admin_reissue_ticket(uuid, text), public.admin_cancel_ticket(uuid, text),
  public.admin_attach_ticket_document(uuid, uuid), public.admin_get_ticket(uuid), public.staff_verify_ticket(text),
  public.admin_booking_timeline(uuid, uuid), public.admin_get_booking_process_settings(),
  public.admin_save_booking_process_settings(jsonb)
  from public, anon;
grant execute on function
  public.booking_stage(public.bookings), public.enquiry_stage(public.booking_enquiries),
  public.customer_submit_booking_request(jsonb), public.customer_booking_overview(),
  public.customer_get_booking_timeline(uuid, uuid), public.customer_get_ticket(uuid),
  public.admin_enquiry_queue(text, integer), public.admin_assign_enquiry(uuid, uuid),
  public.admin_add_enquiry_note(uuid, text, timestamptz), public.admin_record_enquiry_contact(uuid, text, text),
  public.admin_set_enquiry_status(uuid, text, text, boolean), public.admin_confirm_booking_request(uuid, jsonb),
  public.admin_issue_ticket(uuid, text), public.admin_reissue_ticket(uuid, text), public.admin_cancel_ticket(uuid, text),
  public.admin_attach_ticket_document(uuid, uuid), public.admin_get_ticket(uuid), public.staff_verify_ticket(text),
  public.admin_booking_timeline(uuid, uuid), public.admin_get_booking_process_settings(),
  public.admin_save_booking_process_settings(jsonb)
  to authenticated, service_role;

-- ── 12. POST-CHECKS ─────────────────────────────────────────────────────────────
do $$
begin
  if (select ticket_requires from public.booking_process_settings where id = 1) <> 'staff_confirmation' then
    raise notice 'STEP70 INFO: the ticket rule is not the default (staff_confirmation); it was changed after a previous run.';
  end if;
  if exists (select 1 from information_schema.role_table_grants
              where table_schema = 'public' and grantee in ('anon', 'authenticated')
                and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
                and table_name in ('booking_process_settings', 'booking_enquiry_events', 'booking_tickets', 'booking_ticket_events')) then
    raise exception 'STEP70 POST-CHECK: a client role has write access to a step 70 table.';
  end if;
  if has_function_privilege('anon', 'public.customer_submit_booking_request(jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public._issue_ticket(uuid, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public._booking_stage(uuid)', 'execute') then
    raise exception 'STEP70 POST-CHECK: an internal or customer function is exposed to the wrong role.';
  end if;
  if (select count(*) from pg_trigger where not tgisinternal and tgname in (
        'trg_booking_enquiries_created', 'trg_booking_enquiries_zz_notify_new', 'trg_bookings_zz_workflow',
        'trg_bookings_cancel_ticket', 'trg_booking_payments_zz_notify', 'trg_cancellations_zz_notify', 'trg_refunds_zz_notify',
        'trg_booking_tickets_guard', 'trg_booking_enquiry_events_append_only', 'trg_booking_ticket_events_append_only')) <> 10 then
    raise exception 'STEP70 POST-CHECK: a step 70 trigger is missing.';
  end if;
  raise notice 'STEP70_OK';
end $$;

commit;
