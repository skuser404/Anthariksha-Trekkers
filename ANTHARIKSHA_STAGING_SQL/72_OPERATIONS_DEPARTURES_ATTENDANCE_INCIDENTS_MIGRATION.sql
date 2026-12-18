-- =============================================================================
-- STEP 72 — Operations: departures, seats, manifests, attendance, incidents,
--           transport status and departure announcements (STAGING ONLY)
-- =============================================================================
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Requires:    35 (departures, pickups, buses, Trek Leads, passenger assignments),
--              39 (departure-change e-mail trigger), 52 (trip lifecycle), 68 (notifications,
--              WhatsApp outbox), 70 (tickets, booking stages).
-- Kind:        schema + functions. No existing row is changed. New departure columns are
--              empty (capacity is NOT invented: a departure without a capacity has no limit,
--              exactly as today) and listed_publicly defaults to false.
--
-- What this adds (built on the step 35 tables; nothing is duplicated)
--   * Departure capacity, booking cut-off, public listing, closure, rescheduling and
--     cancellation. Seats are counted from real bookings; a booking that would exceed the
--     capacity cannot be linked (applies to every path, including step 70 confirmation).
--   * get_public_departures(): open, publicly listed dates with real seat numbers only.
--   * Manifests for staff (audited) and for the assigned Trek Lead (their pickups only).
--   * Attendance = the existing pickup status, plus the number of people present.
--   * Incidents (no unnecessary health detail), transport status per bus, a departure
--     completion report, and an append-only operations log.
--   * Announcements to a departure's customers or Trek Leads through the step 68 outbox
--     (consent checked; held until the WhatsApp API is configured). E-mail group
--     campaigns (step 35) are unchanged.
--   * Rescheduling moves linked bookings to the new date, reissues their tickets and tells
--     customers and Trek Leads. Cancelling a departure does NOT cancel bookings or decide
--     refunds: staff are told which bookings need a decision under the published policy.
--
-- Rollback: 72R (data-preserving). Verify: 73 (read-only).
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.trek_departures') is null or to_regclass('public.departure_passenger_assignments') is null
     or to_regclass('public.bus_assignments') is null or to_regclass('public.trek_lead_assignments') is null
     or to_regclass('public.pickup_status_history') is null then
    raise exception 'STEP72 PREFLIGHT: step 35 (operations) is not installed.';
  end if;
  if to_regprocedure('public.trek_lifecycle(public.treks)') is null then
    raise exception 'STEP72 PREFLIGHT: step 52 (trip lifecycle) is not installed.';
  end if;
  if to_regprocedure('public._queue_whatsapp(text, text, jsonb, jsonb, text)') is null
     or to_regprocedure('public._notify_staff(text, text, text, text, text, text, text, text, uuid)') is null then
    raise exception 'STEP72 PREFLIGHT: step 68 (communications) is not installed.';
  end if;
  if to_regclass('public.booking_tickets') is null or to_regprocedure('public._issue_ticket(uuid, text, text)') is null then
    raise exception 'STEP72 PREFLIGHT: step 70 (tickets) is not installed.';
  end if;
end $$;

-- ── 1. COLUMNS ON EXISTING OPERATIONS TABLES ────────────────────────────────────
alter table public.trek_departures
  add column if not exists capacity integer
    constraint trek_departures_capacity_chk check (capacity is null or capacity between 1 and 500),
  add column if not exists booking_cutoff_at timestamptz,
  add column if not exists listed_publicly boolean not null default false,
  add column if not exists closed_for_booking_at timestamptz,
  add column if not exists closed_by uuid references auth.users(id) on delete set null,
  add column if not exists close_reason text
    constraint trek_departures_close_reason_chk check (close_reason is null or char_length(close_reason) <= 300),
  add column if not exists rescheduled_from date,
  add column if not exists reschedule_reason text
    constraint trek_departures_reschedule_reason_chk check (reschedule_reason is null or char_length(reschedule_reason) <= 300),
  add column if not exists cancel_reason text
    constraint trek_departures_cancel_reason_chk check (cancel_reason is null or char_length(cancel_reason) <= 300);

alter table public.departure_passenger_assignments
  add column if not exists present_count integer
    constraint departure_passenger_present_count_chk check (present_count is null or present_count between 0 and 60);

alter table public.bus_assignments
  add column if not exists driver_name text
    constraint bus_assignments_driver_name_chk check (driver_name is null or char_length(driver_name) <= 80),
  add column if not exists transport_status text not null default 'not_started'
    constraint bus_assignments_transport_status_chk check (transport_status in (
      'not_started', 'en_route_to_pickup', 'at_pickup', 'departed', 'arrived_base', 'returning', 'completed', 'delayed', 'breakdown')),
  add column if not exists status_updated_at timestamptz,
  add column if not exists status_note text
    constraint bus_assignments_status_note_chk check (status_note is null or char_length(status_note) <= 300);

-- ── 2. NEW TABLES ───────────────────────────────────────────────────────────────
create table if not exists public.departure_incidents (
  id uuid primary key default gen_random_uuid(),
  incident_ref text not null unique,
  departure_id uuid not null references public.trek_departures(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  category text not null check (category in ('injury', 'illness', 'weather', 'transport', 'route', 'lost_item', 'conduct', 'other')),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  summary text not null check (char_length(btrim(summary)) between 5 and 300),
  details text check (details is null or char_length(details) <= 2000),
  action_taken text check (action_taken is null or char_length(action_taken) <= 1000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved', 'closed')),
  occurred_at timestamptz not null default now(),
  reported_by uuid references auth.users(id) on delete set null,
  reported_by_lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists departure_incidents_departure_idx on public.departure_incidents (departure_id, created_at desc);

create table if not exists public.departure_operation_events (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references public.trek_departures(id) on delete cascade,
  event_type text not null check (event_type in (
    'settings_changed', 'closed', 'reopened', 'rescheduled', 'cancelled', 'attendance', 'incident_reported',
    'incident_updated', 'transport_status', 'completion_reported', 'announcement_queued', 'manifest_viewed')),
  summary text check (summary is null or char_length(summary) <= 300),
  meta jsonb not null default '{}'::jsonb,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists departure_operation_events_idx on public.departure_operation_events (departure_id, created_at);

alter table public.departure_incidents enable row level security;
alter table public.departure_operation_events enable row level security;
revoke all on table public.departure_incidents, public.departure_operation_events from public, anon, authenticated;
grant select on table public.departure_incidents, public.departure_operation_events to authenticated;
grant all on table public.departure_incidents, public.departure_operation_events to service_role;

drop policy if exists departure_incidents_read on public.departure_incidents;
create policy departure_incidents_read on public.departure_incidents
  for select to authenticated using (public.fn_can_view_ticketing() or public.fn_lead_can_access_departure(departure_id));
drop policy if exists departure_operation_events_read on public.departure_operation_events;
create policy departure_operation_events_read on public.departure_operation_events
  for select to authenticated using (public.fn_can_view_ticketing() or public.fn_lead_can_access_departure(departure_id));

-- The operations log is append-only (cascade from a deleted departure allowed).
drop trigger if exists trg_departure_operation_events_append_only on public.departure_operation_events;
create trigger trg_departure_operation_events_append_only
  before update or delete on public.departure_operation_events
  for each row execute procedure public.fn_booking_workflow_append_only();

-- ── 3. HELPERS ──────────────────────────────────────────────────────────────────
create or replace function public._ops_event(p_departure_id uuid, p_type text, p_summary text default null, p_meta jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.departure_operation_events (departure_id, event_type, summary, meta, actor_id)
  values (p_departure_id, p_type, left(p_summary, 300), coalesce(p_meta, '{}'::jsonb), auth.uid());
$$;

-- Seats from real bookings linked to the departure (cancelled bookings do not count).
-- pending_requests = open booking requests for the same trip and date (not yet bookings).
create or replace function public._departure_seats(p_departure_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  with d as (select * from public.trek_departures where id = p_departure_id),
  booked as (
    select coalesce(sum(b.party_size), 0)::integer seats, count(*)::integer bookings,
           coalesce(sum(b.party_size) filter (where b.status in ('confirmed', 'completed')), 0)::integer confirmed_seats
      from public.departure_passenger_assignments a join public.bookings b on b.id = a.booking_id
     where a.departure_id = p_departure_id and b.status in ('new', 'contacted', 'confirmed', 'completed')),
  pending as (
    select coalesce(sum(e.traveller_count), 0)::integer seats
      from public.booking_enquiries e, d
     where e.trek_id = d.trek_id and e.departure_date = d.departure_date and e.status in ('new', 'in_review', 'quoted'))
  select jsonb_build_object(
    'capacity', d.capacity, 'booked_seats', booked.seats, 'confirmed_seats', booked.confirmed_seats,
    'bookings', booked.bookings, 'pending_request_seats', pending.seats,
    'available_seats', case when d.capacity is null then null else greatest(d.capacity - booked.seats, 0) end)
  from d, booked, pending;
$$;

create or replace function public._departure_open_for_booking(p_departure_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((
    select d.status in ('scheduled', 'active') and d.closed_for_booking_at is null
       and d.departure_date >= current_date and (d.booking_cutoff_at is null or d.booking_cutoff_at > now())
      from public.trek_departures d where d.id = p_departure_id), false);
$$;

-- The current Trek Lead's active assignment on a departure (null when none).
create or replace function public._my_lead_assignment(p_departure_id uuid)
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select la.id from public.trek_lead_assignments la
   where la.departure_id = p_departure_id and la.lead_id = public.fn_current_lead_id() and la.is_active
     and (la.access_expires_at is null or la.access_expires_at > now())
   limit 1;
$$;

-- Pickup, reporting time and vehicle for one booking on a departure (from the database).
create or replace function public._passenger_logistics(p_booking_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object(
    'pickup_point', coalesce(pp.location_name, b.pickup_location, 'to be confirmed'),
    'reporting_time', coalesce(pp.reporting_time, d.reporting_time, 'to be confirmed'),
    'vehicle_name', coalesce(bus.bus_name, 'to be confirmed'))
  from public.bookings b
  left join lateral (select * from public.departure_passenger_assignments a where a.booking_id = b.id order by a.created_at desc limit 1) a on true
  left join public.trek_departures d on d.id = a.departure_id
  left join public.departure_pickup_points pp on pp.id = a.pickup_point_id
  left join public.bus_assignments bus on bus.id = a.bus_id
  where b.id = p_booking_id;
$$;

-- ── 4. GUARDS ON EXISTING TABLES (apply to every write path) ────────────────────
-- A booking cannot be linked to a cancelled/completed departure or beyond its capacity.
create or replace function public.fn_departure_capacity_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.trek_departures%rowtype;
  v_party integer;
  v_taken integer;
begin
  if tg_op = 'UPDATE' and new.departure_id is not distinct from old.departure_id then
    return new;
  end if;
  select * into d from public.trek_departures where id = new.departure_id;
  if d.status in ('cancelled', 'completed') then
    raise exception 'This departure is %; bookings cannot be added to it.', d.status using errcode = '22023';
  end if;
  if d.capacity is null then
    return new;
  end if;
  select party_size into v_party from public.bookings where id = new.booking_id and status <> 'cancelled';
  if v_party is null then
    return new;
  end if;
  select coalesce(sum(b.party_size), 0) into v_taken
    from public.departure_passenger_assignments a join public.bookings b on b.id = a.booking_id
   where a.departure_id = new.departure_id and a.booking_id <> new.booking_id
     and b.status in ('new', 'contacted', 'confirmed', 'completed');
  if v_taken + v_party > d.capacity then
    raise exception 'This departure is full: % of % seats are booked and this booking needs %. Raise the capacity first if more seats are really available.',
      v_taken, d.capacity, v_party using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_departure_capacity_guard on public.departure_passenger_assignments;
create trigger trg_departure_capacity_guard
  before insert or update of departure_id on public.departure_passenger_assignments
  for each row execute procedure public.fn_departure_capacity_guard();

-- Capacity can never be set below the seats already booked.
create or replace function public.fn_trek_departures_capacity_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_booked integer;
begin
  if new.capacity is not null and new.capacity is distinct from old.capacity then
    v_booked := (public._departure_seats(new.id) ->> 'booked_seats')::integer;
    if new.capacity < v_booked then
      raise exception 'Capacity % is below the % seats already booked on this departure.', new.capacity, v_booked using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_trek_departures_capacity_guard on public.trek_departures;
create trigger trg_trek_departures_capacity_guard
  before update of capacity on public.trek_departures
  for each row execute procedure public.fn_trek_departures_capacity_guard();

-- ── 5. PUBLIC: OPEN DEPARTURES WITH REAL SEAT NUMBERS ───────────────────────────
create or replace function public.get_public_departures(p_trek_id text)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'departure_id', d.id, 'departure_date', d.departure_date, 'return_date', d.return_date,
           'reporting_time', d.reporting_time,
           'seats_left', (public._departure_seats(d.id) ->> 'available_seats')::integer,
           'booking_cutoff_at', d.booking_cutoff_at)
         order by d.departure_date), '[]'::jsonb)
    from public.trek_departures d
    join public.treks t on t.id = d.trek_id
   where d.trek_id = p_trek_id and d.listed_publicly and public._departure_open_for_booking(d.id)
     and public.trek_lifecycle(t) = 'booking_open'
     and (d.capacity is null or (public._departure_seats(d.id) ->> 'available_seats')::integer > 0);
$$;

-- ── 6. STAFF: DEPARTURE CONTROL ─────────────────────────────────────────────────
create or replace function public.admin_departure_overview(p_from date default null, p_to date default null)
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
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'departure_id', d.id, 'trek_id', d.trek_id, 'trek_name', t.name, 'departure_date', d.departure_date,
             'return_date', d.return_date, 'status', d.status, 'listed_publicly', d.listed_publicly,
             'open_for_booking', public._departure_open_for_booking(d.id), 'closed_for_booking_at', d.closed_for_booking_at,
             'booking_cutoff_at', d.booking_cutoff_at, 'rescheduled_from', d.rescheduled_from,
             'seats', public._departure_seats(d.id),
             'leads', (select count(*) from public.trek_lead_assignments la where la.departure_id = d.id and la.is_active),
             'buses', (select count(*) from public.bus_assignments ba where ba.departure_id = d.id),
             'open_incidents', (select count(*) from public.departure_incidents i where i.departure_id = d.id and i.status in ('open', 'in_progress')))
           order by d.departure_date)
      from public.trek_departures d left join public.treks t on t.id = d.trek_id
     where d.departure_date between coalesce(p_from, current_date - 7) and coalesce(p_to, current_date + 120)), '[]'::jsonb);
end;
$$;

create or replace function public.admin_save_departure_settings(p_departure_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.trek_departures%rowtype;
  k text;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid settings.' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('capacity', 'booking_cutoff_at', 'listed_publicly') then
      raise exception 'Unknown setting %.', k using errcode = '22023';
    end if;
  end loop;
  select * into d from public.trek_departures where id = p_departure_id for update;
  if not found then
    raise exception 'Departure not found.' using errcode = 'P0002';
  end if;
  update public.trek_departures
     set capacity = case when p ? 'capacity' then nullif(p ->> 'capacity', '')::integer else capacity end,
         booking_cutoff_at = case when p ? 'booking_cutoff_at' then nullif(p ->> 'booking_cutoff_at', '')::timestamptz else booking_cutoff_at end,
         listed_publicly = coalesce((p ->> 'listed_publicly')::boolean, listed_publicly),
         updated_at = now()
   where id = d.id;
  perform public._ops_event(d.id, 'settings_changed', 'Departure settings changed', p);
  perform public._audit('departure.settings_saved', 'trek_departures', d.id::text, 'success', p);
  return jsonb_build_object('ok', true, 'departure_id', d.id, 'seats', public._departure_seats(d.id),
                            'open_for_booking', public._departure_open_for_booking(d.id));
end;
$$;

create or replace function public.admin_close_departure(p_departure_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) > 300 then
    raise exception 'Give a short reason for closing bookings (up to 300 characters).' using errcode = '22023';
  end if;
  update public.trek_departures
     set closed_for_booking_at = coalesce(closed_for_booking_at, now()), closed_by = auth.uid(), close_reason = v_reason, updated_at = now()
   where id = p_departure_id;
  if not found then
    raise exception 'Departure not found.' using errcode = 'P0002';
  end if;
  perform public._ops_event(p_departure_id, 'closed', 'Closed for new bookings', jsonb_build_object('reason', v_reason));
  perform public._audit('departure.closed', 'trek_departures', p_departure_id::text, 'success', jsonb_build_object('reason', v_reason));
  return jsonb_build_object('ok', true, 'departure_id', p_departure_id, 'open_for_booking', false);
end;
$$;

create or replace function public.admin_reopen_departure(p_departure_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.trek_departures%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  select * into d from public.trek_departures where id = p_departure_id for update;
  if not found then
    raise exception 'Departure not found.' using errcode = 'P0002';
  end if;
  if d.status in ('cancelled', 'completed') then
    raise exception 'A % departure cannot be reopened.', d.status using errcode = '22023';
  end if;
  update public.trek_departures set closed_for_booking_at = null, closed_by = null, close_reason = null, updated_at = now() where id = d.id;
  perform public._ops_event(d.id, 'reopened', 'Reopened for bookings');
  perform public._audit('departure.reopened', 'trek_departures', d.id::text, 'success', '{}'::jsonb);
  return jsonb_build_object('ok', true, 'departure_id', d.id, 'open_for_booking', public._departure_open_for_booking(d.id));
end;
$$;

-- Moves the departure and its active bookings to a new date, reissues their tickets and
-- tells customers (in-app + WhatsApp, consent checked) and the assigned Trek Leads.
create or replace function public.admin_reschedule_departure(
  p_departure_id uuid, p_new_date date, p_reason text, p_new_return_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.trek_departures%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ret date;
  v_delta integer;
  b record;
  l record;
  v_to text;
  v_moved integer := 0;
  v_reissued integer := 0;
  v_prev text;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if v_reason is null or char_length(v_reason) > 300 then
    raise exception 'Give a short reason for the new date (up to 300 characters).' using errcode = '22023';
  end if;
  select * into d from public.trek_departures where id = p_departure_id for update;
  if not found then
    raise exception 'Departure not found.' using errcode = 'P0002';
  end if;
  if d.status in ('cancelled', 'completed') then
    raise exception 'A % departure cannot be rescheduled.', d.status using errcode = '22023';
  end if;
  if p_new_date is null or p_new_date < current_date then
    raise exception 'Choose a new date from today onwards.' using errcode = '22023';
  end if;
  if p_new_date = d.departure_date then
    raise exception 'The new date is the same as the current date.' using errcode = '22023';
  end if;
  if exists (select 1 from public.trek_departures x where x.trek_id = d.trek_id and x.departure_date = p_new_date) then
    raise exception 'This trip already has a departure on %. Move the bookings to it instead.', p_new_date using errcode = '22023';
  end if;
  v_delta := p_new_date - d.departure_date;
  v_ret := coalesce(p_new_return_date, d.return_date + v_delta);
  if v_ret is not null and v_ret < p_new_date then
    raise exception 'The return date cannot be before the new departure date.' using errcode = '22023';
  end if;
  v_prev := to_char(d.departure_date, 'DD Mon YYYY');

  update public.trek_departures
     set departure_date = p_new_date, return_date = v_ret, rescheduled_from = d.departure_date,
         reschedule_reason = v_reason, status = case when status = 'postponed' then 'scheduled' else status end, updated_at = now()
   where id = d.id;

  for b in select bk.* from public.departure_passenger_assignments a join public.bookings bk on bk.id = a.booking_id
            where a.departure_id = d.id and bk.status not in ('cancelled', 'completed') loop
    perform set_config('anth.via_ticketing_rpc', '1', true);
    update public.bookings set trek_date = p_new_date, return_date = case when return_date is null then null else return_date + v_delta end,
                               updated_by = auth.uid()
     where id = b.id;
    perform set_config('anth.via_ticketing_rpc', '', true);
    insert into public.booking_status_history (booking_id, from_status, to_status, from_payment_status, to_payment_status, actor_id, reason, metadata)
    values (b.id, b.status, b.status, b.payment_status, b.payment_status, auth.uid(),
            format('Departure moved from %s to %s', v_prev, to_char(p_new_date, 'DD Mon YYYY')),
            jsonb_build_object('departure_id', d.id, 'reason', v_reason));
    v_moved := v_moved + 1;
    if exists (select 1 from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued') then
      perform public._issue_ticket(b.id, 'Departure rescheduled', 'reissued');
      v_reissued := v_reissued + 1;
    end if;
    perform public._notify_customer(b.user_id, 'trip_rescheduled', format('%s moved to %s', coalesce(b.trek_name, 'Your trip'), to_char(p_new_date, 'DD Mon YYYY')),
      format('Booking %s was planned for %s. If the new date does not suit you, contact us.', coalesce(b.booking_code, ''), v_prev),
      b.source_enquiry_id, b.id);
    begin
      v_to := public._booking_whatsapp_number(b.id);
      if v_to is not null then
        perform public._queue_whatsapp('customer_trek_rescheduled', v_to,
          jsonb_build_object('booking_id', b.id, 'user_id', b.user_id, 'departure_id', d.id),
          jsonb_build_object('previous_date', v_prev), 'resched:' || d.id::text || ':' || p_new_date::text || ':' || b.id::text);
      end if;
    exception when others then
      raise warning 'Rescheduled; WhatsApp notice for booking % not queued: %', b.booking_code, sqlerrm;
    end;
  end loop;

  for l in select lp.id, lp.lead_phone from public.trek_lead_assignments la join public.trek_lead_profiles lp on lp.id = la.lead_id
            where la.departure_id = d.id and la.is_active and lp.is_active and lp.lead_phone is not null loop
    begin
      perform public._queue_whatsapp('lead_group_status_update', l.lead_phone,
        jsonb_build_object('departure_id', d.id, 'lead_id', l.id),
        jsonb_build_object('status_message', format('Departure moved from %s. Reason: %s', v_prev, v_reason)),
        'resched:' || d.id::text || ':' || p_new_date::text || ':lead:' || l.id::text);
    exception when others then
      raise warning 'Rescheduled; Trek Lead WhatsApp notice not queued: %', sqlerrm;
    end;
  end loop;

  perform public._ops_event(d.id, 'rescheduled', format('Moved from %s to %s', v_prev, to_char(p_new_date, 'DD Mon YYYY')),
    jsonb_build_object('from', d.departure_date, 'to', p_new_date, 'reason', v_reason, 'bookings_moved', v_moved, 'tickets_reissued', v_reissued));
  perform public._audit('departure.rescheduled', 'trek_departures', d.id::text, 'success',
    jsonb_build_object('from', d.departure_date, 'to', p_new_date, 'bookings_moved', v_moved, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'departure_id', d.id, 'departure_date', p_new_date, 'return_date', v_ret,
                            'bookings_moved', v_moved, 'tickets_reissued', v_reissued);
end;
$$;

-- Cancels the departure. Bookings are NOT cancelled and no refund is decided here: staff
-- get the list of bookings that need a decision under the published policy.
create or replace function public.admin_cancel_departure(p_departure_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.trek_departures%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ids uuid[];
  b record;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if v_reason is null or char_length(v_reason) > 300 then
    raise exception 'Give a short reason for cancelling the departure (up to 300 characters).' using errcode = '22023';
  end if;
  select * into d from public.trek_departures where id = p_departure_id for update;
  if not found then
    raise exception 'Departure not found.' using errcode = 'P0002';
  end if;
  if d.status in ('cancelled', 'completed') then
    raise exception 'This departure is already %.', d.status using errcode = '22023';
  end if;
  update public.trek_departures
     set status = 'cancelled', cancel_reason = v_reason, closed_for_booking_at = coalesce(closed_for_booking_at, now()),
         closed_by = auth.uid(), listed_publicly = false, updated_at = now()
   where id = d.id;
  select coalesce(array_agg(bk.id), '{}') into v_ids
    from public.departure_passenger_assignments a join public.bookings bk on bk.id = a.booking_id
   where a.departure_id = d.id and bk.status not in ('cancelled', 'completed');
  for b in select * from public.bookings where id = any(v_ids) loop
    perform public._notify_customer(b.user_id, 'departure_cancelled',
      format('%s on %s will not run', coalesce(b.trek_name, 'Your trip'), to_char(d.departure_date, 'DD Mon YYYY')),
      'Our team will contact you about another date or a refund under the published cancellation policy.', b.source_enquiry_id, b.id);
  end loop;
  if cardinality(v_ids) > 0 then
    perform public._notify_staff('departure_cancelled_bookings', format('Departure cancelled: %s booking(s) need a decision', cardinality(v_ids)),
      format('%s on %s. Reschedule or cancel each booking under the published policy.', d.trek_id, to_char(d.departure_date, 'DD Mon YYYY')),
      'action', 'trek_departures', d.id::text);
  end if;
  perform public._ops_event(d.id, 'cancelled', 'Departure cancelled', jsonb_build_object('reason', v_reason, 'bookings_affected', cardinality(v_ids)));
  perform public._audit('departure.cancelled', 'trek_departures', d.id::text, 'success',
    jsonb_build_object('reason', v_reason, 'bookings_affected', cardinality(v_ids)));
  return jsonb_build_object('ok', true, 'departure_id', d.id, 'bookings_needing_decision', to_jsonb(v_ids));
end;
$$;

-- ── 7. MANIFESTS ────────────────────────────────────────────────────────────────
create or replace function public._manifest_rows(p_departure_id uuid, p_pickups uuid[] default null, p_staff boolean default true)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'assignment_id', a.id, 'booking_id', b.id, 'booking_reference', b.booking_code, 'booking_status', b.status,
           'lead_traveller', b.full_name, 'phone', b.phone, 'party_size', b.party_size,
           'participants', (select coalesce(jsonb_agg(t.full_name order by t.created_at), '[]'::jsonb)
                              from public.booking_travellers t where t.booking_id = b.id),
           'emergency_contact', b.emergency_contact,
           'pickup_point', pp.location_name, 'pickup_time', pp.reporting_time, 'bus', bus.bus_name,
           'pickup_status', a.pickup_status, 'present_count', a.present_count,
           'payment_status', b.payment_status, 'amount_due_paise', b.outstanding_paise,
           'ticket_ref', (select t.ticket_ref from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued'),
           'customer_email', case when p_staff then b.customer_email end,
           'notes', case when p_staff then b.notes end)
         order by pp.location_name nulls last, b.full_name), '[]'::jsonb)
    from public.departure_passenger_assignments a
    join public.bookings b on b.id = a.booking_id
    left join public.departure_pickup_points pp on pp.id = a.pickup_point_id
    left join public.bus_assignments bus on bus.id = a.bus_id
   where a.departure_id = p_departure_id and b.status <> 'cancelled'
     and (p_pickups is null or cardinality(p_pickups) = 0 or a.pickup_point_id = any(p_pickups));
$$;

create or replace function public.admin_departure_manifest(p_departure_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.trek_departures%rowtype;
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Permission denied: bookings.view is required.' using errcode = '42501';
  end if;
  select * into d from public.trek_departures where id = p_departure_id;
  if not found then
    raise exception 'Departure not found.' using errcode = 'P0002';
  end if;
  perform public._ops_event(d.id, 'manifest_viewed', 'Manifest opened by staff');
  perform public._audit('departure.manifest_viewed', 'trek_departures', d.id::text, 'success', '{}'::jsonb);
  return jsonb_build_object(
    'departure', jsonb_build_object('departure_id', d.id, 'trek_id', d.trek_id, 'trek_name', (select name from public.treks where id = d.trek_id),
                                    'departure_date', d.departure_date, 'return_date', d.return_date, 'reporting_time', d.reporting_time,
                                    'status', d.status, 'emergency_contact', d.emergency_contact),
    'seats', public._departure_seats(d.id),
    'leads', coalesce((select jsonb_agg(jsonb_build_object('lead_id', lp.id, 'name', lp.lead_name, 'phone', lp.lead_phone, 'role', la.role_type))
                         from public.trek_lead_assignments la join public.trek_lead_profiles lp on lp.id = la.lead_id
                        where la.departure_id = d.id and la.is_active), '[]'::jsonb),
    'buses', coalesce((select jsonb_agg(jsonb_build_object('bus_id', ba.id, 'bus_name', ba.bus_name, 'driver_name', ba.driver_name,
                                                           'driver_contact', ba.driver_contact, 'seats', ba.seating_capacity,
                                                           'transport_status', ba.transport_status, 'status_updated_at', ba.status_updated_at))
                         from public.bus_assignments ba where ba.departure_id = d.id), '[]'::jsonb),
    'passengers', public._manifest_rows(d.id, null, true));
end;
$$;

-- The assigned Trek Lead's manifest: only their pickup points (unless allowed all), no
-- e-mail addresses or staff notes.
create or replace function public.lead_departure_manifest(p_departure_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  la public.trek_lead_assignments%rowtype;
  d public.trek_departures%rowtype;
begin
  select * into la from public.trek_lead_assignments where id = public._my_lead_assignment(p_departure_id);
  if not found then
    raise exception 'You are not assigned to this departure.' using errcode = '42501';
  end if;
  select * into d from public.trek_departures where id = p_departure_id;
  return jsonb_build_object(
    'departure', jsonb_build_object('departure_id', d.id, 'trek_name', (select name from public.treks where id = d.trek_id),
                                    'departure_date', d.departure_date, 'reporting_time', d.reporting_time, 'status', d.status,
                                    'emergency_contact', d.emergency_contact),
    'my_role', la.role_type,
    'all_pickups', la.can_modify_other_pickups or coalesce(cardinality(la.assigned_pickup_ids), 0) = 0,
    'passengers', public._manifest_rows(d.id,
                    case when la.can_modify_other_pickups then null else la.assigned_pickup_ids end, false));
end;
$$;

-- ── 8. ATTENDANCE (on the existing pickup status) ───────────────────────────────
create or replace function public._record_attendance(p_assignment_id uuid, p_present integer, p_note text, p_lead_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  a public.departure_passenger_assignments%rowtype;
  v_party integer;
  v_status text;
begin
  select * into a from public.departure_passenger_assignments where id = p_assignment_id for update;
  select party_size into v_party from public.bookings where id = a.booking_id;
  if p_present is null or p_present < 0 or p_present > v_party then
    raise exception 'Present count must be between 0 and % for this booking.', v_party using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 300 then
    raise exception 'The note is limited to 300 characters.' using errcode = '22023';
  end if;
  v_status := case when p_present = 0 then 'no_show' else 'arrived' end;
  update public.departure_passenger_assignments
     set present_count = p_present, pickup_status = v_status, pickup_updated_by = auth.uid(), pickup_updated_at = now(), updated_at = now()
   where id = a.id;
  insert into public.pickup_status_history (assignment_id, booking_id, lead_id, actor_user_id, previous_status, new_status, notes)
  values (a.id, a.booking_id, p_lead_id, auth.uid(), a.pickup_status, v_status,
          nullif(btrim(concat_ws(' | ', format('present %s of %s', p_present, v_party), nullif(btrim(coalesce(p_note, '')), ''))), ''));
  perform public._ops_event(a.departure_id, 'attendance', format('%s of %s present', p_present, v_party),
    jsonb_build_object('booking_id', a.booking_id, 'present', p_present));
  return jsonb_build_object('ok', true, 'assignment_id', a.id, 'pickup_status', v_status, 'present_count', p_present, 'party_size', v_party);
end;
$$;

create or replace function public.lead_record_attendance(p_assignment_id uuid, p_present_count integer, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  a public.departure_passenger_assignments%rowtype;
  la public.trek_lead_assignments%rowtype;
begin
  select * into a from public.departure_passenger_assignments where id = p_assignment_id;
  if not found then
    raise exception 'Passenger assignment not found.' using errcode = 'P0002';
  end if;
  select * into la from public.trek_lead_assignments where id = public._my_lead_assignment(a.departure_id);
  if not found then
    raise exception 'You are not assigned to this departure.' using errcode = '42501';
  end if;
  -- Same pickup-point rule as lead_update_pickup_status (step 35).
  if a.pickup_point_id is not null and coalesce(cardinality(la.assigned_pickup_ids), 0) > 0
     and not (a.pickup_point_id = any(la.assigned_pickup_ids)) and not coalesce(la.can_modify_other_pickups, false) then
    raise exception 'This customer belongs to another pickup point.' using errcode = '42501';
  end if;
  return public._record_attendance(a.id, p_present_count, p_note, la.lead_id);
end;
$$;

create or replace function public.admin_record_attendance(p_assignment_id uuid, p_present_count integer, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.departure_passenger_assignments where id = p_assignment_id) then
    raise exception 'Passenger assignment not found.' using errcode = 'P0002';
  end if;
  return public._record_attendance(p_assignment_id, p_present_count, p_note, null);
end;
$$;

-- ── 9. INCIDENTS ────────────────────────────────────────────────────────────────
-- Record what is needed to act. Do not record diagnoses or medical history; write
-- "participant unwell, taken to clinic", not health details.
create or replace function public._report_incident(p_departure_id uuid, p jsonb, p_lead_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_ref text := public.fn_generate_non_guessable_ref('AT-INC');
  v_cat text := lower(btrim(coalesce(p ->> 'category', '')));
  v_sev text := lower(btrim(coalesce(p ->> 'severity', '')));
  v_summary text := btrim(coalesce(p ->> 'summary', ''));
  v_booking uuid := nullif(p ->> 'booking_id', '')::uuid;
  d public.trek_departures%rowtype;
  l record;
begin
  if v_cat not in ('injury', 'illness', 'weather', 'transport', 'route', 'lost_item', 'conduct', 'other') then
    raise exception 'Choose a category: injury, illness, weather, transport, route, lost_item, conduct or other.' using errcode = '22023';
  end if;
  if v_sev not in ('low', 'medium', 'high', 'critical') then
    raise exception 'Choose a severity: low, medium, high or critical.' using errcode = '22023';
  end if;
  if char_length(v_summary) < 5 or char_length(v_summary) > 300 then
    raise exception 'Give a short summary (5 to 300 characters).' using errcode = '22023';
  end if;
  select * into d from public.trek_departures where id = p_departure_id;
  if not found then
    raise exception 'Departure not found.' using errcode = 'P0002';
  end if;
  if v_booking is not null and not exists (select 1 from public.departure_passenger_assignments a
                                            where a.departure_id = p_departure_id and a.booking_id = v_booking) then
    raise exception 'That booking is not on this departure.' using errcode = '22023';
  end if;
  insert into public.departure_incidents (incident_ref, departure_id, booking_id, category, severity, summary, details, action_taken,
                                          occurred_at, reported_by, reported_by_lead_id)
  values (v_ref, p_departure_id, v_booking, v_cat, v_sev, v_summary, nullif(btrim(coalesce(p ->> 'details', '')), ''),
          nullif(btrim(coalesce(p ->> 'action_taken', '')), ''), coalesce(nullif(p ->> 'occurred_at', '')::timestamptz, now()),
          auth.uid(), p_lead_id)
  returning id into v_id;
  perform public._ops_event(p_departure_id, 'incident_reported', format('%s (%s): %s', v_ref, v_sev, left(v_summary, 200)),
    jsonb_build_object('incident_id', v_id, 'category', v_cat, 'severity', v_sev));
  perform public._notify_staff('departure_incident', format('Incident %s (%s) on %s', v_ref, v_sev, to_char(d.departure_date, 'DD Mon')),
    left(v_summary, 600), case when v_sev in ('high', 'critical') then 'critical' else 'warning' end, 'departure_incidents', v_id::text);
  if v_sev in ('high', 'critical') then
    for l in select lp.id, lp.lead_phone from public.trek_lead_assignments la join public.trek_lead_profiles lp on lp.id = la.lead_id
              where la.departure_id = p_departure_id and la.is_active and lp.is_active and lp.lead_phone is not null
                and lp.id is distinct from p_lead_id loop
      begin
        perform public._queue_whatsapp('lead_operational_issue', l.lead_phone, jsonb_build_object('departure_id', p_departure_id, 'lead_id', l.id),
          jsonb_build_object('issue_summary', left(v_summary, 150), 'severity', v_sev), 'incident:' || v_id::text || ':' || l.id::text);
      exception when others then
        raise warning 'Incident saved; Trek Lead WhatsApp notice not queued: %', sqlerrm;
      end;
    end loop;
  end if;
  return jsonb_build_object('ok', true, 'incident_id', v_id, 'incident_ref', v_ref);
end;
$$;

create or replace function public.lead_report_incident(p_departure_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_la uuid := public._my_lead_assignment(p_departure_id);
begin
  if v_la is null then
    raise exception 'You are not assigned to this departure.' using errcode = '42501';
  end if;
  return public._report_incident(p_departure_id, p, public.fn_current_lead_id());
end;
$$;

create or replace function public.admin_report_incident(p_departure_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  return public._report_incident(p_departure_id, p, null);
end;
$$;

create or replace function public.admin_update_incident(p_incident_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  i public.departure_incidents%rowtype;
  v_status text := nullif(lower(btrim(coalesce(p ->> 'status', ''))), '');
  k text;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('status', 'action_taken', 'severity') then
      raise exception 'Unknown field %.', k using errcode = '22023';
    end if;
  end loop;
  select * into i from public.departure_incidents where id = p_incident_id for update;
  if not found then
    raise exception 'Incident not found.' using errcode = 'P0002';
  end if;
  if i.status = 'closed' then
    raise exception 'This incident is closed.' using errcode = '22023';
  end if;
  if v_status is not null and v_status not in ('open', 'in_progress', 'resolved', 'closed') then
    raise exception 'Status must be open, in_progress, resolved or closed.' using errcode = '22023';
  end if;
  update public.departure_incidents
     set status = coalesce(v_status, status),
         action_taken = case when p ? 'action_taken' then nullif(btrim(p ->> 'action_taken'), '') else action_taken end,
         severity = coalesce(nullif(lower(btrim(coalesce(p ->> 'severity', ''))), ''), severity),
         resolved_at = case when coalesce(v_status, status) in ('resolved', 'closed') then coalesce(resolved_at, now()) else null end,
         resolved_by = case when coalesce(v_status, status) in ('resolved', 'closed') then coalesce(resolved_by, auth.uid()) else null end,
         updated_at = now()
   where id = i.id;
  perform public._ops_event(i.departure_id, 'incident_updated', format('%s: %s', i.incident_ref, coalesce(v_status, i.status)),
    jsonb_build_object('incident_id', i.id) || p);
  perform public._audit('departure.incident_updated', 'departure_incidents', i.id::text, 'success', p);
  return jsonb_build_object('ok', true, 'incident_id', i.id, 'status', coalesce(v_status, i.status));
end;
$$;

-- ── 10. TRANSPORT STATUS AND COMPLETION ─────────────────────────────────────────
create or replace function public._set_transport_status(p_bus_id uuid, p_status text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_status text := lower(btrim(coalesce(p_status, '')));
  bus public.bus_assignments%rowtype;
begin
  select * into bus from public.bus_assignments where id = p_bus_id for update;
  if v_status not in ('not_started', 'en_route_to_pickup', 'at_pickup', 'departed', 'arrived_base', 'returning', 'completed', 'delayed', 'breakdown') then
    raise exception 'Unknown transport status %.', v_status using errcode = '22023';
  end if;
  if p_note is not null and char_length(p_note) > 300 then
    raise exception 'The note is limited to 300 characters.' using errcode = '22023';
  end if;
  update public.bus_assignments set transport_status = v_status, status_updated_at = now(),
         status_note = nullif(btrim(coalesce(p_note, '')), ''), updated_at = now()
   where id = bus.id;
  perform public._ops_event(bus.departure_id, 'transport_status', format('%s: %s', bus.bus_name, replace(v_status, '_', ' ')),
    jsonb_build_object('bus_id', bus.id, 'status', v_status, 'note', p_note));
  if v_status in ('delayed', 'breakdown') then
    perform public._notify_staff('transport_' || v_status, format('%s: %s', bus.bus_name, replace(v_status, '_', ' ')),
      coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'No details given.'), 'warning', 'bus_assignments', bus.id::text);
  end if;
  return jsonb_build_object('ok', true, 'bus_id', bus.id, 'transport_status', v_status);
end;
$$;

create or replace function public.lead_update_transport_status(p_bus_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_dep uuid;
begin
  select departure_id into v_dep from public.bus_assignments where id = p_bus_id;
  if v_dep is null then
    raise exception 'Vehicle not found.' using errcode = 'P0002';
  end if;
  if public._my_lead_assignment(v_dep) is null then
    raise exception 'You are not assigned to this departure.' using errcode = '42501';
  end if;
  return public._set_transport_status(p_bus_id, p_status, p_note);
end;
$$;

create or replace function public.admin_update_transport_status(p_bus_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.bus_assignments where id = p_bus_id) then
    raise exception 'Vehicle not found.' using errcode = 'P0002';
  end if;
  return public._set_transport_status(p_bus_id, p_status, p_note);
end;
$$;

-- The Trek Lead reports the trip finished. Staff then complete the bookings with the
-- existing admin_complete_bookings().
create or replace function public.lead_report_departure_completed(p_departure_id uuid, p_summary text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_summary text := nullif(btrim(coalesce(p_summary, '')), '');
  d public.trek_departures%rowtype;
begin
  if public._my_lead_assignment(p_departure_id) is null then
    raise exception 'You are not assigned to this departure.' using errcode = '42501';
  end if;
  if v_summary is null or char_length(v_summary) > 300 then
    raise exception 'Give a short summary (up to 300 characters).' using errcode = '22023';
  end if;
  select * into d from public.trek_departures where id = p_departure_id;
  perform public._ops_event(d.id, 'completion_reported', v_summary, jsonb_build_object('lead_id', public.fn_current_lead_id()));
  perform public._notify_staff('departure_completion_reported', format('Trek Lead reports %s (%s) completed', d.trek_id, to_char(d.departure_date, 'DD Mon')),
    v_summary, 'action', 'trek_departures', d.id::text);
  return jsonb_build_object('ok', true, 'departure_id', d.id);
end;
$$;

-- ── 11. DEPARTURE ANNOUNCEMENTS (WhatsApp outbox, step 68) ──────────────────────
-- Customers: confirmed bookings on the departure; pickup, time and vehicle come from the
-- database. Trek Leads: active leads with a phone. Free text only where the template has a
-- message field. Consent is checked per customer; nothing is sent until the API is ready.
create or replace function public.admin_queue_departure_announcement(
  p_departure_id uuid, p_template_key text, p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  d public.trek_departures%rowtype;
  v_tpl text := btrim(coalesce(p_template_key, ''));
  v_msg text := nullif(btrim(coalesce(p_message, '')), '');
  v_batch uuid := gen_random_uuid();
  v_extra jsonb;
  v_id uuid;
  v_to text;
  b record;
  l record;
  v_count jsonb;
  v_ids uuid[] := '{}';
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking manager permission required.' using errcode = '42501';
  end if;
  if v_tpl not in ('customer_departure_reminder', 'customer_pickup_instructions', 'lead_departure_reminder', 'lead_group_status_update') then
    raise exception 'Choose a departure reminder, pickup instructions or a Trek Lead update.' using errcode = '22023';
  end if;
  if v_tpl = 'lead_group_status_update' and (v_msg is null or char_length(v_msg) > 200) then
    raise exception 'Write the update (up to 200 characters).' using errcode = '22023';
  end if;
  select * into d from public.trek_departures where id = p_departure_id;
  if not found then
    raise exception 'Departure not found.' using errcode = 'P0002';
  end if;
  if d.status = 'cancelled' then
    raise exception 'This departure is cancelled.' using errcode = '22023';
  end if;
  if v_tpl like 'customer_%' then
    for b in select bk.* from public.departure_passenger_assignments a join public.bookings bk on bk.id = a.booking_id
              where a.departure_id = d.id and bk.status = 'confirmed' loop
      v_to := public._booking_whatsapp_number(b.id);
      v_extra := public._passenger_logistics(b.id);
      v_id := public._queue_whatsapp(v_tpl, coalesce(v_to, ''), jsonb_build_object('booking_id', b.id, 'user_id', b.user_id, 'departure_id', d.id),
                                     v_extra, 'announce:' || v_batch::text || ':' || b.id::text);
      v_ids := v_ids || v_id;
      perform public._notify_customer(b.user_id, 'departure_update',
        case when v_tpl = 'customer_departure_reminder' then format('Reminder: %s on %s', coalesce(b.trek_name, 'your trip'), to_char(d.departure_date, 'DD Mon YYYY'))
             else format('Pickup details for %s', coalesce(b.trek_name, 'your trip')) end,
        format('Pickup %s at %s. Vehicle: %s.', v_extra ->> 'pickup_point', v_extra ->> 'reporting_time', v_extra ->> 'vehicle_name'),
        b.source_enquiry_id, b.id);
    end loop;
  else
    for l in select lp.id, lp.lead_phone from public.trek_lead_assignments la join public.trek_lead_profiles lp on lp.id = la.lead_id
              where la.departure_id = d.id and la.is_active and lp.is_active loop
      v_id := public._queue_whatsapp(v_tpl, coalesce(l.lead_phone, ''), jsonb_build_object('departure_id', d.id, 'lead_id', l.id),
                                     jsonb_build_object('status_message', coalesce(v_msg, 'see the Trek Lead portal'), 'reporting_time', coalesce(d.reporting_time, 'to be confirmed')),
                                     'announce:' || v_batch::text || ':lead:' || l.id::text);
      v_ids := v_ids || v_id;
    end loop;
  end if;
  select coalesce(jsonb_object_agg(status, n), '{}'::jsonb) into v_count
    from (select m.status, count(*) n from public.communication_messages m where m.id = any(v_ids) group by m.status) s;
  perform public._ops_event(d.id, 'announcement_queued', format('%s queued', v_tpl), jsonb_build_object('batch', v_batch, 'by_status', v_count));
  perform public._audit('departure.announcement_queued', 'trek_departures', d.id::text, 'success',
    jsonb_build_object('template', v_tpl, 'batch', v_batch, 'by_status', v_count));
  return jsonb_build_object('ok', true, 'batch_id', v_batch, 'template_key', v_tpl, 'by_status', v_count,
    'note', 'held_disabled = stored, not sent (WhatsApp API not configured); suppressed = no WhatsApp consent; cancelled = no valid number.');
end;
$$;

create or replace function public.admin_departure_communication_summary(p_departure_id uuid)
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
  return coalesce((select jsonb_agg(jsonb_build_object('template_key', template_key, 'delivery_mode', delivery_mode, 'status', status, 'count', n)
                                    order by template_key, status)
                     from (select template_key, delivery_mode, status, count(*) n from public.communication_messages
                            where departure_id = p_departure_id group by 1, 2, 3) s), '[]'::jsonb);
end;
$$;

-- ── 12. PICKUP CHANGES TELL CUSTOMERS AND TREK LEADS ────────────────────────────
create or replace function public.fn_pickup_point_changed()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b record;
  l record;
  v_to text;
  v_key text := 'pickupchg:' || new.id::text || ':' || md5(coalesce(new.location_name, '') || '|' || coalesce(new.reporting_time, ''));
begin
  if new.location_name is not distinct from old.location_name and new.reporting_time is not distinct from old.reporting_time then
    return null;
  end if;
  for b in select bk.* from public.departure_passenger_assignments a join public.bookings bk on bk.id = a.booking_id
            where a.pickup_point_id = new.id and bk.status in ('new', 'contacted', 'confirmed') loop
    perform public._notify_customer(b.user_id, 'pickup_changed', format('Pickup change for %s', coalesce(b.trek_name, 'your trip')),
      format('New pickup: %s at %s.', new.location_name, new.reporting_time), b.source_enquiry_id, b.id);
    begin
      v_to := public._booking_whatsapp_number(b.id);
      if v_to is not null then
        perform public._queue_whatsapp('customer_pickup_instructions', v_to,
          jsonb_build_object('booking_id', b.id, 'user_id', b.user_id, 'departure_id', new.departure_id),
          public._passenger_logistics(b.id), v_key || ':' || b.id::text);
      end if;
    exception when others then
      raise warning 'Pickup changed; WhatsApp notice not queued: %', sqlerrm;
    end;
  end loop;
  for l in select lp.id, lp.lead_phone from public.trek_lead_assignments la join public.trek_lead_profiles lp on lp.id = la.lead_id
            where la.departure_id = new.departure_id and la.is_active and lp.is_active and lp.lead_phone is not null loop
    begin
      perform public._queue_whatsapp('lead_pickup_changed', l.lead_phone, jsonb_build_object('departure_id', new.departure_id, 'lead_id', l.id),
        jsonb_build_object('pickup_point', new.location_name, 'reporting_time', new.reporting_time), v_key || ':lead:' || l.id::text);
    exception when others then
      raise warning 'Pickup changed; Trek Lead WhatsApp notice not queued: %', sqlerrm;
    end;
  end loop;
  return null;
end;
$$;
drop trigger if exists trg_pickup_point_changed on public.departure_pickup_points;
create trigger trg_pickup_point_changed
  after update of location_name, reporting_time on public.departure_pickup_points
  for each row execute procedure public.fn_pickup_point_changed();

create or replace function public.fn_passenger_pickup_changed()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_to text;
  v_log jsonb;
begin
  if new.pickup_point_id is not distinct from old.pickup_point_id or new.pickup_point_id is null then
    return null;
  end if;
  select * into b from public.bookings where id = new.booking_id and status in ('new', 'contacted', 'confirmed');
  if not found then
    return null;
  end if;
  v_log := public._passenger_logistics(b.id);
  perform public._notify_customer(b.user_id, 'pickup_changed', format('Pickup change for %s', coalesce(b.trek_name, 'your trip')),
    format('Your pickup is now %s at %s.', v_log ->> 'pickup_point', v_log ->> 'reporting_time'), b.source_enquiry_id, b.id);
  begin
    v_to := public._booking_whatsapp_number(b.id);
    if v_to is not null then
      perform public._queue_whatsapp('customer_pickup_instructions', v_to,
        jsonb_build_object('booking_id', b.id, 'user_id', b.user_id, 'departure_id', new.departure_id), v_log,
        'pickupmove:' || new.id::text || ':' || new.pickup_point_id::text);
    end if;
  exception when others then
    raise warning 'Pickup changed; WhatsApp notice not queued: %', sqlerrm;
  end;
  return null;
end;
$$;
drop trigger if exists trg_passenger_pickup_changed on public.departure_passenger_assignments;
create trigger trg_passenger_pickup_changed
  after update of pickup_point_id on public.departure_passenger_assignments
  for each row execute procedure public.fn_passenger_pickup_changed();

-- ── 13. PRIVILEGES ──────────────────────────────────────────────────────────────
revoke all on function
  public._ops_event(uuid, text, text, jsonb), public._departure_seats(uuid), public._departure_open_for_booking(uuid),
  public._my_lead_assignment(uuid), public._passenger_logistics(uuid), public._manifest_rows(uuid, uuid[], boolean),
  public._record_attendance(uuid, integer, text, uuid), public._report_incident(uuid, jsonb, uuid),
  public._set_transport_status(uuid, text, text),
  public.fn_departure_capacity_guard(), public.fn_trek_departures_capacity_guard(),
  public.fn_pickup_point_changed(), public.fn_passenger_pickup_changed()
  from public, anon, authenticated;
grant execute on function public._departure_seats(uuid) to service_role;

revoke all on function public.get_public_departures(text) from public;
grant execute on function public.get_public_departures(text) to anon, authenticated, service_role;

revoke all on function
  public.admin_departure_overview(date, date), public.admin_save_departure_settings(uuid, jsonb),
  public.admin_close_departure(uuid, text), public.admin_reopen_departure(uuid),
  public.admin_reschedule_departure(uuid, date, text, date), public.admin_cancel_departure(uuid, text),
  public.admin_departure_manifest(uuid), public.lead_departure_manifest(uuid),
  public.lead_record_attendance(uuid, integer, text), public.admin_record_attendance(uuid, integer, text),
  public.lead_report_incident(uuid, jsonb), public.admin_report_incident(uuid, jsonb), public.admin_update_incident(uuid, jsonb),
  public.lead_update_transport_status(uuid, text, text), public.admin_update_transport_status(uuid, text, text),
  public.lead_report_departure_completed(uuid, text),
  public.admin_queue_departure_announcement(uuid, text, text), public.admin_departure_communication_summary(uuid)
  from public, anon;
grant execute on function
  public.admin_departure_overview(date, date), public.admin_save_departure_settings(uuid, jsonb),
  public.admin_close_departure(uuid, text), public.admin_reopen_departure(uuid),
  public.admin_reschedule_departure(uuid, date, text, date), public.admin_cancel_departure(uuid, text),
  public.admin_departure_manifest(uuid), public.lead_departure_manifest(uuid),
  public.lead_record_attendance(uuid, integer, text), public.admin_record_attendance(uuid, integer, text),
  public.lead_report_incident(uuid, jsonb), public.admin_report_incident(uuid, jsonb), public.admin_update_incident(uuid, jsonb),
  public.lead_update_transport_status(uuid, text, text), public.admin_update_transport_status(uuid, text, text),
  public.lead_report_departure_completed(uuid, text),
  public.admin_queue_departure_announcement(uuid, text, text), public.admin_departure_communication_summary(uuid)
  to authenticated, service_role;

-- ── 14. POST-CHECKS ─────────────────────────────────────────────────────────────
do $$
declare
  v_n integer;
begin
  select count(*) into v_n from public.trek_departures where listed_publicly;
  if v_n > 0 then
    raise notice 'STEP72 INFO: % departure(s) are listed publicly (expected 0 on a first run).', v_n;
  end if;
  if exists (select 1 from information_schema.role_table_grants
              where table_schema = 'public' and grantee in ('anon', 'authenticated')
                and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
                and table_name in ('departure_incidents', 'departure_operation_events')) then
    raise exception 'STEP72 POST-CHECK: a client role has write access to a step 72 table.';
  end if;
  if has_function_privilege('authenticated', 'public._report_incident(uuid, jsonb, uuid)', 'execute')
     or has_function_privilege('anon', 'public.admin_departure_manifest(uuid)', 'execute') then
    raise exception 'STEP72 POST-CHECK: an internal or staff function is exposed to the wrong role.';
  end if;
  raise notice 'STEP72_OK';
end $$;

commit;
