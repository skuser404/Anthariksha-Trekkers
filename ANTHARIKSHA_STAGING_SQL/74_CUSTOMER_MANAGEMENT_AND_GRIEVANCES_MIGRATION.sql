-- =============================================================================
-- STEP 74 — Customer management, support notes and grievance redressal (STAGING ONLY)
-- =============================================================================
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Requires:    33/47 (bookings, enquiries), 68 (notifications, WhatsApp outbox),
--              70 (booking stages). The public contact form table contact_messages
--              (stage 2) is reused as a source, not changed.
-- Kind:        schema + functions. No existing row is changed.
--
-- What this adds
--   * Grievances with a tracking reference (AT-GRV-...), an acknowledgement due date
--     (48 hours) and a resolution due date (one month): the timelines in the Consumer
--     Protection (E-Commerce) Rules, 2020. The grievance officer's name and contact are
--     OWNER INPUTS shown by the website; nothing here invents them. Legal review is still
--     needed (DPDP requests have their own rules).
--   * Customer functions to raise a grievance, follow it and reply; staff functions to
--     acknowledge, assign, reply, resolve and close, with a full history (append-only)
--     and deadline alerts. Staff can log a grievance received by phone, e-mail, WhatsApp
--     or the contact form.
--   * Customer search (masked) and a 360 view (audited), plus append-only support notes.
--
-- Rollback: 74R (data-preserving). Verify: 75 (read-only).
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.bookings') is null or to_regclass('public.booking_enquiries') is null
     or to_regclass('public.contact_messages') is null or to_regclass('public.profiles') is null then
    raise exception 'STEP74 PREFLIGHT: bookings, enquiries, profiles or contact_messages are missing.';
  end if;
  if to_regprocedure('public._notify_staff(text, text, text, text, text, text, text, text, uuid)') is null
     or to_regprocedure('public._queue_whatsapp(text, text, jsonb, jsonb, text)') is null then
    raise exception 'STEP74 PREFLIGHT: step 68 (communications) is not installed.';
  end if;
  if to_regprocedure('public._booking_stage(uuid)') is null then
    raise exception 'STEP74 PREFLIGHT: step 70 (booking stages) is not installed.';
  end if;
end $$;

-- ── 1. PERMISSION HELPERS ───────────────────────────────────────────────────────
-- Handle grievances: super admin, admin, booking admin, support admin (MFA session).
create or replace function public._can_handle_grievances()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select public.has_admin_role(array['admin', 'booking_admin', 'support_admin']) and public.admin_mfa_satisfied();
$$;

-- Read grievances: the handlers above plus the read-only auditor.
create or replace function public._can_view_grievances()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select public.has_admin_role(array['admin', 'booking_admin', 'support_admin', 'read_only_auditor']);
$$;

-- ── 2. TABLES ───────────────────────────────────────────────────────────────────
create table if not exists public.customer_grievances (
  id uuid primary key default gen_random_uuid(),
  grievance_ref text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  enquiry_id uuid references public.booking_enquiries(id) on delete set null,
  category text not null check (category in ('booking', 'payment', 'refund', 'cancellation', 'trip_experience', 'safety',
                                             'privacy_data', 'communication', 'website', 'other')),
  subject text not null check (char_length(btrim(subject)) between 5 and 150),
  description text not null check (char_length(btrim(description)) between 10 and 4000),
  preferred_channel text not null default 'email' check (preferred_channel in ('email', 'whatsapp', 'phone')),
  contact_name text check (contact_name is null or char_length(contact_name) <= 120),
  contact_email text check (contact_email is null or contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone text check (contact_phone is null or contact_phone ~ '^\+[1-9][0-9]{7,14}$'),
  status text not null default 'submitted' check (status in ('submitted', 'acknowledged', 'in_progress', 'awaiting_customer',
                                                             'resolved', 'closed')),
  priority text not null default 'normal' check (priority in ('normal', 'high', 'urgent')),
  source text not null default 'customer_portal' check (source in ('customer_portal', 'staff_phone', 'staff_email', 'staff_whatsapp',
                                                                   'contact_form', 'in_person')),
  source_contact_message_id uuid references public.contact_messages(id) on delete set null,
  ack_due_at timestamptz not null,
  resolution_due_at timestamptz not null,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  closed_at timestamptz,
  resolution_summary text check (resolution_summary is null or char_length(resolution_summary) <= 2000),
  assigned_to uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_grievances_contact_chk check (user_id is not null or contact_email is not null or contact_phone is not null)
);
create index if not exists customer_grievances_user_idx on public.customer_grievances (user_id, created_at desc);
create index if not exists customer_grievances_open_idx on public.customer_grievances (status, resolution_due_at)
  where status not in ('resolved', 'closed');

create table if not exists public.grievance_events (
  id uuid primary key default gen_random_uuid(),
  grievance_id uuid not null references public.customer_grievances(id) on delete cascade,
  event_type text not null check (event_type in ('submitted', 'acknowledged', 'status_changed', 'customer_message', 'staff_reply',
                                                  'internal_note', 'assigned', 'resolved', 'closed', 'reopened', 'deadline_alert')),
  visibility text not null default 'internal' check (visibility in ('internal', 'customer')),
  from_status text,
  to_status text,
  body text check (body is null or char_length(body) <= 4000),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists grievance_events_idx on public.grievance_events (grievance_id, created_at);

create table if not exists public.customer_support_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  category text not null default 'general' check (category in ('general', 'preference', 'accessibility', 'payment', 'safety', 'follow_up')),
  note text not null check (char_length(btrim(note)) between 2 and 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists customer_support_notes_user_idx on public.customer_support_notes (user_id, created_at desc);

alter table public.customer_grievances enable row level security;
alter table public.grievance_events enable row level security;
alter table public.customer_support_notes enable row level security;
revoke all on table public.customer_grievances, public.grievance_events, public.customer_support_notes from public, anon, authenticated;
grant select on table public.customer_grievances, public.grievance_events, public.customer_support_notes to authenticated;
grant all on table public.customer_grievances, public.grievance_events, public.customer_support_notes to service_role;

drop policy if exists customer_grievances_read on public.customer_grievances;
create policy customer_grievances_read on public.customer_grievances
  for select to authenticated using (user_id = (select auth.uid()) or public._can_view_grievances());
drop policy if exists grievance_events_read on public.grievance_events;
create policy grievance_events_read on public.grievance_events
  for select to authenticated using (
    public._can_view_grievances()
    or (visibility = 'customer' and exists (select 1 from public.customer_grievances g
                                             where g.id = grievance_events.grievance_id and g.user_id = (select auth.uid()))));
drop policy if exists customer_support_notes_read on public.customer_support_notes;
create policy customer_support_notes_read on public.customer_support_notes
  for select to authenticated using (public.fn_can_view_ticketing() or public._can_view_grievances());

drop trigger if exists trg_grievance_events_append_only on public.grievance_events;
create trigger trg_grievance_events_append_only
  before update or delete on public.grievance_events
  for each row execute procedure public.fn_booking_workflow_append_only();
drop trigger if exists trg_customer_support_notes_append_only on public.customer_support_notes;
create trigger trg_customer_support_notes_append_only
  before update or delete on public.customer_support_notes
  for each row execute procedure public.fn_booking_workflow_append_only();

-- ── 3. HELPERS ──────────────────────────────────────────────────────────────────
create or replace function public._grievance_event(p_id uuid, p_type text, p_visibility text, p_body text default null,
                                                   p_from text default null, p_to text default null)
returns void
language sql
security definer
set search_path = pg_catalog, pg_temp
as $$
  insert into public.grievance_events (grievance_id, event_type, visibility, body, from_status, to_status, actor_id)
  values (p_id, p_type, p_visibility, left(p_body, 4000), p_from, p_to, auth.uid());
$$;

create or replace function public._grievance_json(p_id uuid, p_staff boolean)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select jsonb_build_object(
    'grievance_id', g.id, 'grievance_ref', g.grievance_ref, 'category', g.category, 'subject', g.subject,
    'description', g.description, 'status', g.status, 'priority', g.priority, 'preferred_channel', g.preferred_channel,
    'booking_id', g.booking_id, 'booking_reference', (select b.booking_code from public.bookings b where b.id = g.booking_id),
    'created_at', g.created_at, 'ack_due_at', g.ack_due_at, 'resolution_due_at', g.resolution_due_at,
    'acknowledged_at', g.acknowledged_at, 'resolved_at', g.resolved_at, 'closed_at', g.closed_at,
    'resolution_summary', g.resolution_summary,
    'ack_overdue', g.acknowledged_at is null and g.status not in ('resolved', 'closed') and now() > g.ack_due_at,
    'resolution_overdue', g.resolved_at is null and g.status not in ('resolved', 'closed') and now() > g.resolution_due_at,
    'source', case when p_staff then g.source end,
    'contact', case when p_staff then jsonb_build_object('name', g.contact_name, 'email', g.contact_email, 'phone', g.contact_phone,
                                                         'user_id', g.user_id) end,
    'assigned_to', case when p_staff then g.assigned_to end,
    'assigned_name', case when p_staff then (select p.full_name from public.profiles p where p.id = g.assigned_to) end,
    'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'type', e.event_type, 'visibility', e.visibility,
                                         'body', e.body, 'from', e.from_status, 'to', e.to_status,
                                         'by', case when p_staff then (select p.full_name from public.profiles p where p.id = e.actor_id)
                                                    when e.actor_id = g.user_id then 'You' else 'Anthariksha Trekkers' end)
                                         order by e.created_at)
                          from public.grievance_events e
                         where e.grievance_id = g.id and (p_staff or e.visibility = 'customer')), '[]'::jsonb))
  from public.customer_grievances g where g.id = p_id;
$$;

-- The customer's WhatsApp number for a grievance reply (consent re-checked by _queue_whatsapp).
create or replace function public._grievance_whatsapp_number(p_id uuid)
returns text
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(
    (select case when g.booking_id is not null then public._booking_whatsapp_number(g.booking_id) end
       from public.customer_grievances g where g.id = p_id),
    (select p.whatsapp_e164 from public.customer_grievances g join public.customer_contact_preferences p on p.user_id = g.user_id
      where g.id = p_id and p.whatsapp_service_opt_in),
    (select g.contact_phone from public.customer_grievances g where g.id = p_id and g.preferred_channel = 'whatsapp'));
$$;

create or replace function public._grievance_new_alerts(p_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  g public.customer_grievances%rowtype;
begin
  select * into g from public.customer_grievances where id = p_id;
  perform public._notify_staff('new_grievance', format('Grievance %s: %s', g.grievance_ref, left(g.subject, 100)),
    format('Category %s. Acknowledge by %s; resolve by %s.', replace(g.category, '_', ' '),
           to_char(g.ack_due_at at time zone 'Asia/Kolkata', 'DD Mon HH24:MI'), to_char(g.resolution_due_at at time zone 'Asia/Kolkata', 'DD Mon YYYY')),
    case when g.priority = 'urgent' or g.category = 'safety' then 'critical' else 'action' end, 'customer_grievances', g.id::text);
  begin
    perform public._queue_whatsapp_admins('admin_new_support_request', '{}'::jsonb, 'grievance:' || g.id::text,
      jsonb_build_object('support_reference', g.grievance_ref, 'support_category', replace(g.category, '_', ' ')));
  exception when others then
    raise warning 'Grievance saved; admin WhatsApp alert not queued: %', sqlerrm;
  end;
end;
$$;

-- ── 4. CUSTOMER FUNCTIONS ───────────────────────────────────────────────────────
create or replace function public.customer_submit_grievance(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cat text := lower(btrim(coalesce(p ->> 'category', '')));
  v_subject text := btrim(coalesce(p ->> 'subject', ''));
  v_desc text := btrim(coalesce(p ->> 'description', ''));
  v_channel text := lower(coalesce(nullif(btrim(p ->> 'preferred_channel'), ''), 'email'));
  v_booking uuid := nullif(p ->> 'booking_id', '')::uuid;
  v_id uuid;
  v_ref text := public.fn_generate_non_guessable_ref('AT-GRV');
  v_recent integer;
  v_phone text;
begin
  if v_uid is null then
    raise exception 'Sign in to raise a grievance, or contact us by phone or e-mail.' using errcode = '42501';
  end if;
  if v_cat not in ('booking', 'payment', 'refund', 'cancellation', 'trip_experience', 'safety', 'privacy_data', 'communication', 'website', 'other') then
    raise exception 'Choose a category.' using errcode = '22023';
  end if;
  if char_length(v_subject) < 5 or char_length(v_subject) > 150 or v_subject ~ '[<>]' then
    raise exception 'Give a short subject (5 to 150 plain characters).' using errcode = '22023';
  end if;
  if char_length(v_desc) < 10 or char_length(v_desc) > 4000 then
    raise exception 'Describe the issue (10 to 4000 characters).' using errcode = '22023';
  end if;
  if v_channel not in ('email', 'whatsapp', 'phone') then
    raise exception 'Choose e-mail, WhatsApp or phone for our reply.' using errcode = '22023';
  end if;
  if v_booking is not null and not exists (select 1 from public.bookings where id = v_booking and user_id = v_uid) then
    raise exception 'That booking is not on your account.' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p ->> 'contact_phone', '')), '') is not null then
    v_phone := public._e164(p ->> 'contact_phone');
    if v_phone is null then
      raise exception 'Enter the phone number with country code, for example +91 followed by 10 digits.' using errcode = '22023';
    end if;
  end if;
  v_phone := coalesce(v_phone, (select whatsapp_e164 from public.customer_contact_preferences where user_id = v_uid),
                      public._e164((select phone from public.profiles where id = v_uid)));
  if v_channel in ('whatsapp', 'phone') and v_phone is null then
    raise exception 'Give a phone number so we can reply by %.', v_channel using errcode = '22023';
  end if;
  select count(*) into v_recent from public.customer_grievances where user_id = v_uid and created_at > now() - interval '1 day';
  if v_recent >= 5 then
    raise exception 'You have raised several grievances today. We will respond to each; please add details to an open one.' using errcode = 'P0001';
  end if;
  insert into public.customer_grievances (grievance_ref, user_id, booking_id, category, subject, description, preferred_channel,
                                          contact_name, contact_email, contact_phone, source, ack_due_at, resolution_due_at,
                                          created_by, priority)
  values (v_ref, v_uid, v_booking, v_cat, v_subject, v_desc, v_channel,
          (select full_name from public.profiles where id = v_uid), (select lower(email) from auth.users where id = v_uid),
          v_phone, 'customer_portal', now() + interval '48 hours', now() + interval '1 month', v_uid,
          case when v_cat = 'safety' then 'high' else 'normal' end)
  returning id into v_id;
  perform public._grievance_event(v_id, 'submitted', 'customer', 'Grievance received');
  perform public._notify_customer(v_uid, 'grievance_received', format('Grievance %s received', v_ref),
    'We will acknowledge it within 48 hours and aim to resolve it within one month.', null, v_booking);
  perform public._grievance_new_alerts(v_id);
  return jsonb_build_object('ok', true, 'grievance_id', v_id, 'grievance_ref', v_ref,
    'ack_due_at', now() + interval '48 hours', 'resolution_due_at', now() + interval '1 month');
end;
$$;

create or replace function public.customer_list_grievances()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object('grievance_id', g.id, 'grievance_ref', g.grievance_ref, 'subject', g.subject,
                                               'category', g.category, 'status', g.status, 'created_at', g.created_at,
                                               'ack_due_at', g.ack_due_at, 'resolution_due_at', g.resolution_due_at,
                                               'resolved_at', g.resolved_at) order by g.created_at desc), '[]'::jsonb)
    from public.customer_grievances g where g.user_id = auth.uid() and auth.uid() is not null;
$$;

create or replace function public.customer_get_grievance(p_grievance_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if auth.uid() is null or not exists (select 1 from public.customer_grievances where id = p_grievance_id and user_id = auth.uid()) then
    raise exception 'Grievance not found.' using errcode = 'P0002';
  end if;
  return public._grievance_json(p_grievance_id, false);
end;
$$;

create or replace function public.customer_add_grievance_message(p_grievance_id uuid, p_message text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  g public.customer_grievances%rowtype;
  v_msg text := btrim(coalesce(p_message, ''));
begin
  select * into g from public.customer_grievances where id = p_grievance_id and user_id = auth.uid() and auth.uid() is not null for update;
  if not found then
    raise exception 'Grievance not found.' using errcode = 'P0002';
  end if;
  if g.status = 'closed' then
    raise exception 'This grievance is closed. Raise a new one if the issue continues.' using errcode = '22023';
  end if;
  if char_length(v_msg) < 2 or char_length(v_msg) > 4000 then
    raise exception 'Write a message (up to 4000 characters).' using errcode = '22023';
  end if;
  perform public._grievance_event(g.id, 'customer_message', 'customer', v_msg);
  if g.status in ('awaiting_customer', 'resolved') then
    update public.customer_grievances set status = 'in_progress', resolved_at = null, updated_at = now() where id = g.id;
    perform public._grievance_event(g.id, case when g.status = 'resolved' then 'reopened' else 'status_changed' end, 'customer',
      null, g.status, 'in_progress');
  end if;
  perform public._notify_staff('grievance_customer_message', format('Customer replied on %s', g.grievance_ref), left(v_msg, 300),
    'action', 'customer_grievances', g.id::text, 'bookings', 'view', g.assigned_to);
  return jsonb_build_object('ok', true, 'grievance_id', g.id,
                            'status', case when g.status in ('awaiting_customer', 'resolved') then 'in_progress' else g.status end);
end;
$$;

-- ── 5. STAFF FUNCTIONS ──────────────────────────────────────────────────────────
create or replace function public.admin_list_grievances(p_filter text default 'open', p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_f text := lower(coalesce(p_filter, 'open'));
begin
  if not public._can_view_grievances() then
    raise exception 'Permission denied: grievance access is required.' using errcode = '42501';
  end if;
  if v_f not in ('open', 'ack_overdue', 'resolution_overdue', 'mine', 'unassigned', 'closed', 'all') then
    raise exception 'Unknown filter %.', v_f using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(x.j order by x.due) from (
      select g.resolution_due_at due, jsonb_build_object(
               'grievance_id', g.id, 'grievance_ref', g.grievance_ref, 'subject', g.subject, 'category', g.category,
               'status', g.status, 'priority', g.priority, 'source', g.source, 'created_at', g.created_at,
               'ack_due_at', g.ack_due_at, 'resolution_due_at', g.resolution_due_at, 'acknowledged_at', g.acknowledged_at,
               'ack_overdue', g.acknowledged_at is null and g.status not in ('resolved', 'closed') and now() > g.ack_due_at,
               'resolution_overdue', g.resolved_at is null and g.status not in ('resolved', 'closed') and now() > g.resolution_due_at,
               'assigned_to', g.assigned_to, 'customer', coalesce(g.contact_name, 'Customer'),
               'contact_masked', coalesce(public._mask_email_safe(g.contact_email), public._mask_phone(g.contact_phone))) j
        from public.customer_grievances g
       where case v_f
               when 'open' then g.status not in ('resolved', 'closed')
               when 'ack_overdue' then g.acknowledged_at is null and g.status not in ('resolved', 'closed') and now() > g.ack_due_at
               when 'resolution_overdue' then g.resolved_at is null and g.status not in ('resolved', 'closed') and now() > g.resolution_due_at
               when 'mine' then g.assigned_to = auth.uid() and g.status not in ('resolved', 'closed')
               when 'unassigned' then g.assigned_to is null and g.status not in ('resolved', 'closed')
               when 'closed' then g.status in ('resolved', 'closed')
               else true end
       order by g.resolution_due_at
       limit greatest(1, least(coalesce(p_limit, 100), 500))) x), '[]'::jsonb);
end;
$$;

create or replace function public.admin_get_grievance(p_grievance_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public._can_view_grievances() then
    raise exception 'Permission denied: grievance access is required.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.customer_grievances where id = p_grievance_id) then
    raise exception 'Grievance not found.' using errcode = 'P0002';
  end if;
  return public._grievance_json(p_grievance_id, true);
end;
$$;

-- One function for every staff action on a grievance:
--   {"action": "acknowledge" | "assign" | "reply" | "note" | "status" | "resolve" | "close" | "reopen",
--    "message": "...", "assigned_to": "<uuid>", "status": "...", "resolution_summary": "...", "priority": "..."}
-- "reply" and the resolution summary are visible to the customer; "note" is internal.
create or replace function public.admin_update_grievance(p_grievance_id uuid, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  g public.customer_grievances%rowtype;
  v_action text := lower(btrim(coalesce(p ->> 'action', '')));
  v_msg text := nullif(btrim(coalesce(p ->> 'message', '')), '');
  v_to text;
  v_status text;
  v_staff uuid;
  v_wa text;
begin
  if not public._can_handle_grievances() then
    raise exception 'Permission denied: only support, booking or admin staff (with MFA) can handle grievances.' using errcode = '42501';
  end if;
  select * into g from public.customer_grievances where id = p_grievance_id for update;
  if not found then
    raise exception 'Grievance not found.' using errcode = 'P0002';
  end if;
  if v_msg is not null and char_length(v_msg) > 4000 then
    raise exception 'Messages are limited to 4000 characters.' using errcode = '22023';
  end if;
  if g.status = 'closed' and v_action not in ('note', 'reopen') then
    raise exception 'This grievance is closed. Reopen it first.' using errcode = '22023';
  end if;
  if nullif(p ->> 'priority', '') is not null and p ->> 'priority' not in ('normal', 'high', 'urgent') then
    raise exception 'Priority must be normal, high or urgent.' using errcode = '22023';
  end if;
  v_status := g.status;

  if v_action = 'acknowledge' then
    if g.acknowledged_at is not null then
      raise exception 'Already acknowledged.' using errcode = '22023';
    end if;
    v_status := case when g.status = 'submitted' then 'acknowledged' else g.status end;
    update public.customer_grievances set acknowledged_at = now(), status = v_status, updated_at = now() where id = g.id;
    perform public._grievance_event(g.id, 'acknowledged', 'customer',
      coalesce(v_msg, 'We have received your grievance and are looking into it.'), g.status, v_status);
    v_wa := coalesce(v_msg, 'We have received your grievance and are looking into it.');
  elsif v_action = 'assign' then
    v_staff := nullif(p ->> 'assigned_to', '')::uuid;
    if v_staff is not null and not exists (select 1 from public.admin_role_assignments a where a.user_id = v_staff and a.is_active
                                              and a.onboarding_status = 'active' and a.role_key in ('super_admin', 'admin', 'booking_admin', 'support_admin')) then
      raise exception 'That person cannot handle grievances.' using errcode = '22023';
    end if;
    update public.customer_grievances set assigned_to = v_staff, updated_at = now() where id = g.id;
    perform public._grievance_event(g.id, 'assigned', 'internal', case when v_staff is null then 'Unassigned' else 'Assigned' end);
    if v_staff is not null and v_staff <> auth.uid() then
      perform public._notify_staff('grievance_assigned', format('Grievance %s assigned to you', g.grievance_ref), left(g.subject, 300),
        'action', 'customer_grievances', g.id::text, 'bookings', 'view', v_staff);
    end if;
  elsif v_action = 'reply' then
    if v_msg is null then
      raise exception 'Write the reply.' using errcode = '22023';
    end if;
    v_status := case when coalesce(nullif(p ->> 'status', ''), '') = 'awaiting_customer' then 'awaiting_customer'
                     when g.status in ('submitted', 'acknowledged') then 'in_progress' else g.status end;
    update public.customer_grievances set status = v_status, acknowledged_at = coalesce(acknowledged_at, now()), updated_at = now()
     where id = g.id;
    perform public._grievance_event(g.id, 'staff_reply', 'customer', v_msg, g.status, v_status);
    v_wa := v_msg;
  elsif v_action = 'note' then
    if v_msg is null then
      raise exception 'Write the note.' using errcode = '22023';
    end if;
    perform public._grievance_event(g.id, 'internal_note', 'internal', v_msg);
  elsif v_action = 'status' then
    v_to := lower(btrim(coalesce(p ->> 'status', '')));
    if v_to not in ('in_progress', 'awaiting_customer') then
      raise exception 'Use acknowledge, resolve or close for those changes; status can be in_progress or awaiting_customer.' using errcode = '22023';
    end if;
    update public.customer_grievances set status = v_to, priority = coalesce(nullif(p ->> 'priority', ''), priority), updated_at = now() where id = g.id;
    perform public._grievance_event(g.id, 'status_changed', 'customer', null, g.status, v_to);
    v_status := v_to;
  elsif v_action = 'resolve' then
    if nullif(btrim(coalesce(p ->> 'resolution_summary', '')), '') is null or char_length(p ->> 'resolution_summary') > 2000 then
      raise exception 'Write the resolution the customer will see (up to 2000 characters).' using errcode = '22023';
    end if;
    v_status := 'resolved';
    update public.customer_grievances
       set status = 'resolved', resolved_at = now(), acknowledged_at = coalesce(acknowledged_at, now()),
           resolution_summary = btrim(p ->> 'resolution_summary'), updated_at = now()
     where id = g.id;
    perform public._grievance_event(g.id, 'resolved', 'customer', btrim(p ->> 'resolution_summary'), g.status, 'resolved');
    v_wa := left(btrim(p ->> 'resolution_summary'), 200);
  elsif v_action = 'close' then
    if g.status <> 'resolved' and v_msg is null then
      raise exception 'Give a reason to close a grievance that is not resolved.' using errcode = '22023';
    end if;
    v_status := 'closed';
    update public.customer_grievances set status = 'closed', closed_at = now(), updated_at = now() where id = g.id;
    perform public._grievance_event(g.id, 'closed', 'customer', v_msg, g.status, 'closed');
  elsif v_action = 'reopen' then
    if g.status not in ('resolved', 'closed') then
      raise exception 'Only a resolved or closed grievance can be reopened.' using errcode = '22023';
    end if;
    v_status := 'in_progress';
    update public.customer_grievances set status = 'in_progress', resolved_at = null, closed_at = null, updated_at = now() where id = g.id;
    perform public._grievance_event(g.id, 'reopened', 'customer', v_msg, g.status, 'in_progress');
  else
    raise exception 'Unknown action %.', v_action using errcode = '22023';
  end if;

  if v_action in ('acknowledge', 'reply', 'resolve', 'close', 'reopen') then
    perform public._notify_customer(g.user_id, 'grievance_update', format('Update on grievance %s', g.grievance_ref),
      coalesce(left(v_wa, 300), format('Status: %s.', replace(v_status, '_', ' '))), null, g.booking_id);
  end if;
  if v_wa is not null then
    begin
      perform public._queue_whatsapp('customer_support_response', coalesce(public._grievance_whatsapp_number(g.id), ''),
        jsonb_strip_nulls(jsonb_build_object('user_id', g.user_id, 'booking_id', g.booking_id)),
        jsonb_build_object('customer_name', coalesce(nullif(split_part(btrim(coalesce(g.contact_name, '')), ' ', 1), ''), 'there'),
                           'support_reference', g.grievance_ref, 'support_message', left(v_wa, 200)),
        -- one message per grievance event: the event count only grows
        'grievance:' || g.id::text || ':' || v_action || ':'
          || (select count(*) from public.grievance_events e where e.grievance_id = g.id)::text);
    exception when others then
      raise warning 'Grievance updated; WhatsApp reply not queued: %', sqlerrm;
    end;
  end if;
  perform public._audit('grievance.' || v_action, 'customer_grievances', g.id::text, 'success',
    jsonb_build_object('grievance_ref', g.grievance_ref, 'from', g.status, 'to', v_status));
  return jsonb_build_object('ok', true, 'grievance_id', g.id, 'status', v_status);
end;
$$;

-- A grievance received by phone, e-mail, WhatsApp, in person or through the contact form.
create or replace function public.admin_log_grievance_on_behalf(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_user uuid := nullif(p ->> 'user_id', '')::uuid;
  v_source text := lower(btrim(coalesce(p ->> 'source', '')));
  v_contact uuid := nullif(p ->> 'source_contact_message_id', '')::uuid;
  v_cat text := lower(btrim(coalesce(p ->> 'category', '')));
  v_phone text := public._e164(p ->> 'contact_phone');
  v_email text := nullif(lower(btrim(coalesce(p ->> 'contact_email', ''))), '');
  v_booking uuid := nullif(p ->> 'booking_id', '')::uuid;
  v_ref text := public.fn_generate_non_guessable_ref('AT-GRV');
  v_id uuid;
  v_subject text;
  v_desc text;
  v_channel text;
  v_priority text;
  v_received timestamptz;
  cm public.contact_messages%rowtype;
begin
  if not public._can_handle_grievances() then
    raise exception 'Permission denied: only support, booking or admin staff (with MFA) can log grievances.' using errcode = '42501';
  end if;
  -- When the complaint reached us (phone call, e-mail, WhatsApp, in person). The 48-hour and
  -- one-month dates run from this time, not from when it was typed in.
  begin
    v_received := nullif(btrim(coalesce(p ->> 'received_at', '')), '')::timestamptz;
  exception when others then
    raise exception 'The received time is not valid.' using errcode = '22023';
  end;
  if v_received is not null and v_received > now() + interval '5 minutes' then
    raise exception 'The received time cannot be in the future.' using errcode = '22023';
  end if;
  if v_received is not null and v_received < now() - interval '31 days' then
    raise exception 'The received time is more than 31 days ago. Check the date.' using errcode = '22023';
  end if;
  if v_source not in ('staff_phone', 'staff_email', 'staff_whatsapp', 'contact_form', 'in_person') then
    raise exception 'Source must be staff_phone, staff_email, staff_whatsapp, contact_form or in_person.' using errcode = '22023';
  end if;
  if v_cat not in ('booking', 'payment', 'refund', 'cancellation', 'trip_experience', 'safety', 'privacy_data', 'communication', 'website', 'other') then
    raise exception 'Choose a category.' using errcode = '22023';
  end if;
  if v_contact is not null then
    select * into cm from public.contact_messages where id = v_contact;
    if not found then
      raise exception 'Contact message not found.' using errcode = 'P0002';
    end if;
    if exists (select 1 from public.customer_grievances where source_contact_message_id = v_contact) then
      raise exception 'A grievance already exists for this contact message.' using errcode = '23505';
    end if;
    v_email := coalesce(v_email, nullif(lower(btrim(coalesce(cm.email, ''))), ''));
    v_phone := coalesce(v_phone, public._e164(cm.phone));
    v_received := cm.created_at;  -- the contact form's own time is authoritative
  end if;
  v_received := least(coalesce(v_received, now()), now());
  if v_user is not null and not exists (select 1 from auth.users where id = v_user) then
    raise exception 'Customer account not found.' using errcode = 'P0002';
  end if;
  if v_booking is not null and not exists (select 1 from public.bookings where id = v_booking and (v_user is null or user_id = v_user)) then
    raise exception 'That booking does not belong to this customer.' using errcode = '22023';
  end if;
  if v_user is null and v_email is null and v_phone is null then
    raise exception 'Give the customer account, an e-mail or a phone number so we can reply.' using errcode = '22023';
  end if;
  if v_email is not null and v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'That e-mail address is not valid.' using errcode = '22023';
  end if;
  v_subject := coalesce(nullif(btrim(coalesce(p ->> 'subject', '')), ''), nullif(btrim(coalesce(cm.subject, '')), ''),
                        'Grievance received by ' || replace(v_source, '_', ' '));
  v_desc := coalesce(nullif(btrim(coalesce(p ->> 'description', '')), ''), btrim(coalesce(cm.message, '')));
  v_email := coalesce(v_email, (select lower(email) from auth.users where id = v_user));
  v_channel := lower(coalesce(nullif(btrim(coalesce(p ->> 'preferred_channel', '')), ''),
                              case when v_email is not null then 'email' else 'phone' end));
  v_priority := coalesce(nullif(p ->> 'priority', ''), case when v_cat = 'safety' then 'high' else 'normal' end);
  if char_length(v_subject) < 5 or char_length(v_subject) > 150 then
    raise exception 'Give a short subject (5 to 150 characters).' using errcode = '22023';
  end if;
  if char_length(v_desc) < 10 or char_length(v_desc) > 4000 then
    raise exception 'Describe the grievance (10 to 4000 characters).' using errcode = '22023';
  end if;
  if v_channel not in ('email', 'whatsapp', 'phone') then
    raise exception 'Reply channel must be email, whatsapp or phone.' using errcode = '22023';
  end if;
  if v_channel in ('whatsapp', 'phone') and v_phone is null then
    raise exception 'Give a phone number with country code to reply by %.', v_channel using errcode = '22023';
  end if;
  if v_channel = 'email' and v_email is null then
    raise exception 'Give an e-mail address to reply by e-mail.' using errcode = '22023';
  end if;
  if v_priority not in ('normal', 'high', 'urgent') then
    raise exception 'Priority must be normal, high or urgent.' using errcode = '22023';
  end if;
  insert into public.customer_grievances (grievance_ref, user_id, booking_id, category, subject, description, preferred_channel,
                                          contact_name, contact_email, contact_phone, source, source_contact_message_id,
                                          ack_due_at, resolution_due_at, created_by, priority)
  values (v_ref, v_user, v_booking, v_cat, v_subject, v_desc, v_channel,
          left(coalesce(nullif(btrim(coalesce(p ->> 'contact_name', '')), ''), cm.full_name,
                        (select full_name from public.profiles where id = v_user)), 120),
          v_email, v_phone, v_source, v_contact,
          -- the clock starts when the complaint reached us, not when it was typed in
          v_received + interval '48 hours', v_received + interval '1 month', auth.uid(),
          v_priority)
  returning id into v_id;
  perform public._grievance_event(v_id, 'submitted', 'customer', format('Grievance recorded by our team (%s)', replace(v_source, '_', ' ')));
  perform public._grievance_new_alerts(v_id);
  perform public._audit('grievance.logged_on_behalf', 'customer_grievances', v_id::text, 'success',
    jsonb_build_object('grievance_ref', v_ref, 'source', v_source, 'contact_message_id', v_contact, 'received_at', v_received));
  return jsonb_build_object('ok', true, 'grievance_id', v_id, 'grievance_ref', v_ref, 'received_at', v_received);
end;
$$;

-- Deadline alerts. One alert per grievance per deadline, so running it again is harmless.
-- Staff run admin_scan_grievance_deadlines from the dashboard; a scheduled job (service role)
-- can call svc_scan_grievance_deadlines. Neither is scheduled by this migration.
create or replace function public._scan_grievance_deadlines()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  g record;
  v_ack integer := 0;
  v_res integer := 0;
begin
  for g in select * from public.customer_grievances
            where status not in ('resolved', 'closed') and acknowledged_at is null and now() > ack_due_at
              and not exists (select 1 from public.grievance_events e where e.grievance_id = customer_grievances.id
                                and e.event_type = 'deadline_alert' and e.body = 'acknowledgement overdue') loop
    perform public._notify_staff('grievance_ack_overdue', format('Acknowledgement overdue: %s', g.grievance_ref), left(g.subject, 300),
      'critical', 'customer_grievances', g.id::text);
    perform public._grievance_event(g.id, 'deadline_alert', 'internal', 'acknowledgement overdue');
    v_ack := v_ack + 1;
  end loop;
  for g in select * from public.customer_grievances
            where status not in ('resolved', 'closed') and now() > resolution_due_at
              and not exists (select 1 from public.grievance_events e where e.grievance_id = customer_grievances.id
                                and e.event_type = 'deadline_alert' and e.body = 'resolution overdue') loop
    perform public._notify_staff('grievance_resolution_overdue', format('Resolution overdue: %s', g.grievance_ref), left(g.subject, 300),
      'critical', 'customer_grievances', g.id::text);
    perform public._grievance_event(g.id, 'deadline_alert', 'internal', 'resolution overdue');
    v_res := v_res + 1;
  end loop;
  return jsonb_build_object('ok', true, 'ack_overdue_alerts', v_ack, 'resolution_overdue_alerts', v_res);
end;
$$;

create or replace function public.admin_scan_grievance_deadlines()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public._can_handle_grievances() then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  return public._scan_grievance_deadlines();
end;
$$;

create or replace function public.svc_scan_grievance_deadlines()
returns jsonb
language sql
security definer
set search_path = pg_catalog, pg_temp
as $$
  select public._scan_grievance_deadlines();
$$;

-- ── 6. CUSTOMER MANAGEMENT ──────────────────────────────────────────────────────
-- Search customers (masked results). At least 3 characters.
create or replace function public.admin_search_customers(p_query text, p_limit integer default 25)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_q text := lower(btrim(coalesce(p_query, '')));
  v_digits text := regexp_replace(coalesce(p_query, ''), '[^0-9]', '', 'g');
begin
  if not (public.fn_can_view_ticketing() or public._can_view_grievances()) then
    raise exception 'Permission denied: bookings.view is required.' using errcode = '42501';
  end if;
  if char_length(v_q) < 3 then
    raise exception 'Type at least 3 characters.' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(x.j) from (
      select jsonb_build_object(
               'user_id', p.id, 'name', p.full_name, 'email_masked', public._mask_email_safe(coalesce(u.email, p.email)),
               'phone_masked', public._mask_phone(public._e164(p.phone)), 'account_status', p.account_status, 'joined', p.created_at,
               'bookings', (select count(*) from public.bookings b where b.user_id = p.id),
               'open_enquiries', (select count(*) from public.booking_enquiries e where e.user_id = p.id and e.status in ('new', 'in_review', 'quoted')),
               'open_grievances', (select count(*) from public.customer_grievances g where g.user_id = p.id and g.status not in ('resolved', 'closed'))) j
        from public.profiles p left join auth.users u on u.id = p.id
       where coalesce(p.role, 'user') = 'user'
         and (lower(coalesce(p.full_name, '')) like '%' || v_q || '%'
              or lower(coalesce(u.email, p.email, '')) like '%' || v_q || '%'
              or (char_length(v_digits) >= 4 and regexp_replace(coalesce(p.phone, ''), '[^0-9]', '', 'g') like '%' || v_digits || '%'))
       order by p.created_at desc
       limit greatest(1, least(coalesce(p_limit, 25), 100))) x), '[]'::jsonb);
end;
$$;

-- Everything about one customer in one place. Audited (personal data).
create or replace function public.admin_customer_360(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  p public.profiles%rowtype;
  v_email text;
  v_wa text;
begin
  if not (public.fn_can_view_ticketing() or public._can_view_grievances()) then
    raise exception 'Permission denied: bookings.view is required.' using errcode = '42501';
  end if;
  select * into p from public.profiles where id = p_user_id;
  if not found then
    raise exception 'Customer not found.' using errcode = 'P0002';
  end if;
  select email into v_email from auth.users where id = p_user_id;
  -- The number to check consent for: saved preference, else the latest enquiry's WhatsApp
  -- number, else the profile phone.
  v_wa := coalesce(
    (select c.whatsapp_e164 from public.customer_contact_preferences c where c.user_id = p_user_id),
    (select e.whatsapp_e164 from public.booking_enquiries e where e.user_id = p_user_id and e.whatsapp_e164 is not null
      order by e.created_at desc limit 1),
    public._e164(p.phone));
  perform public._audit('customer.profile_viewed', 'profiles', p_user_id::text, 'success', '{}'::jsonb);
  return jsonb_build_object(
    'profile', jsonb_build_object('user_id', p.id, 'name', p.full_name, 'email', coalesce(v_email, p.email), 'phone', p.phone,
                                  'account_status', p.account_status, 'joined', p.created_at, 'emergency_contact', p.emergency_contact,
                                  'preferred_pickup', p.preferred_pickup),
    'contact_preferences', (select to_jsonb(c) - 'user_id' from public.customer_contact_preferences c where c.user_id = p_user_id),
    'whatsapp_consent', case when v_wa is null then null else jsonb_build_object(
                          'number_masked', public._mask_phone(v_wa),
                          'service', public._whatsapp_consent(v_wa, 'service'), 'marketing', public._whatsapp_consent(v_wa, 'marketing')) end,
    'enquiries', coalesce((select jsonb_agg(jsonb_build_object('enquiry_id', e.id, 'ref', e.enquiry_ref, 'trek_name', e.trek_name,
                             'departure_date', e.departure_date, 'stage', public._enquiry_stage(e.id), 'created_at', e.created_at)
                             order by e.created_at desc) from public.booking_enquiries e where e.user_id = p_user_id), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('booking_id', b.id, 'booking_reference', b.booking_code,
                            'trek_name', b.trek_name, 'departure_date', b.trek_date, 'party_size', b.party_size,
                            'stage', public._booking_stage(b.id), 'payment_status', b.payment_status,
                            'total_paise', coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0),
                            'paid_paise', b.total_paid_paise, 'due_paise', b.outstanding_paise, 'credit_due_paise', b.credit_due_paise,
                            'ticket_ref', (select t.ticket_ref from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued'))
                            order by b.created_at desc) from public.bookings b where b.user_id = p_user_id), '[]'::jsonb),
    'grievances', coalesce((select jsonb_agg(jsonb_build_object('grievance_id', g.id, 'ref', g.grievance_ref, 'subject', g.subject,
                              'status', g.status, 'resolution_due_at', g.resolution_due_at) order by g.created_at desc)
                              from public.customer_grievances g where g.user_id = p_user_id), '[]'::jsonb),
    'notes', coalesce((select jsonb_agg(jsonb_build_object('at', n.created_at, 'category', n.category, 'note', n.note,
                         'by', (select pr.full_name from public.profiles pr where pr.id = n.created_by)) order by n.created_at desc)
                         from public.customer_support_notes n where n.user_id = p_user_id), '[]'::jsonb),
    'messages', coalesce((select jsonb_object_agg(s.status, s.n) from (
                            select m.status, count(*) n from public.communication_messages m where m.user_id = p_user_id group by m.status) s), '{}'::jsonb));
end;
$$;

create or replace function public.admin_add_customer_note(p_user_id uuid, p_note text, p_category text default 'general', p_booking_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_note text := btrim(coalesce(p_note, ''));
begin
  if not (public.fn_can_manage_ticketing() or public._can_handle_grievances()) then
    raise exception 'Permission denied.' using errcode = '42501';
  end if;
  if char_length(v_note) < 2 or char_length(v_note) > 2000 then
    raise exception 'Write the note (up to 2000 characters).' using errcode = '22023';
  end if;
  if coalesce(p_category, 'general') not in ('general', 'preference', 'accessibility', 'payment', 'safety', 'follow_up') then
    raise exception 'Unknown note category.' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users where id = p_user_id) then
    raise exception 'Customer not found.' using errcode = 'P0002';
  end if;
  if p_booking_id is not null and not exists (select 1 from public.bookings where id = p_booking_id and user_id = p_user_id) then
    raise exception 'That booking does not belong to this customer.' using errcode = '22023';
  end if;
  insert into public.customer_support_notes (user_id, booking_id, category, note, created_by)
  values (p_user_id, p_booking_id, coalesce(p_category, 'general'), v_note, auth.uid())
  returning id into v_id;
  return jsonb_build_object('ok', true, 'note_id', v_id);
end;
$$;

-- ── 7. PRIVILEGES ───────────────────────────────────────────────────────────────
revoke all on function
  public._grievance_event(uuid, text, text, text, text, text), public._grievance_json(uuid, boolean),
  public._grievance_whatsapp_number(uuid), public._grievance_new_alerts(uuid), public._scan_grievance_deadlines(),
  public.svc_scan_grievance_deadlines()
  from public, anon, authenticated;
grant execute on function public.svc_scan_grievance_deadlines() to service_role;
revoke all on function public._can_handle_grievances(), public._can_view_grievances() from public, anon;
grant execute on function public._can_handle_grievances(), public._can_view_grievances() to authenticated, service_role;

revoke all on function
  public.customer_submit_grievance(jsonb), public.customer_list_grievances(), public.customer_get_grievance(uuid),
  public.customer_add_grievance_message(uuid, text),
  public.admin_list_grievances(text, integer), public.admin_get_grievance(uuid), public.admin_update_grievance(uuid, jsonb),
  public.admin_log_grievance_on_behalf(jsonb), public.admin_scan_grievance_deadlines(),
  public.admin_search_customers(text, integer), public.admin_customer_360(uuid),
  public.admin_add_customer_note(uuid, text, text, uuid)
  from public, anon;
grant execute on function
  public.customer_submit_grievance(jsonb), public.customer_list_grievances(), public.customer_get_grievance(uuid),
  public.customer_add_grievance_message(uuid, text),
  public.admin_list_grievances(text, integer), public.admin_get_grievance(uuid), public.admin_update_grievance(uuid, jsonb),
  public.admin_log_grievance_on_behalf(jsonb), public.admin_scan_grievance_deadlines(),
  public.admin_search_customers(text, integer), public.admin_customer_360(uuid),
  public.admin_add_customer_note(uuid, text, text, uuid)
  to authenticated, service_role;

-- ── 8. POST-CHECKS ──────────────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from information_schema.role_table_grants
              where table_schema = 'public' and grantee in ('anon', 'authenticated')
                and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
                and table_name in ('customer_grievances', 'grievance_events', 'customer_support_notes')) then
    raise exception 'STEP74 POST-CHECK: a client role has write access to a step 74 table.';
  end if;
  if has_function_privilege('anon', 'public.customer_submit_grievance(jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public._grievance_json(uuid, boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.svc_scan_grievance_deadlines()', 'execute') then
    raise exception 'STEP74 POST-CHECK: a function is exposed to the wrong role.';
  end if;
  raise notice 'STEP74_OK';
end $$;

commit;
