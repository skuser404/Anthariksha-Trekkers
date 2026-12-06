-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 35_OPERATIONS_MANAGEMENT_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 01–34 (treks = 28, bookings, booking_payments, invoices,
--                  email_settings, email_templates, email_events, audit_log,
--                  admin_mfa_satisfied(), fn_can_view_ticketing(), fn_can_manage_ticketing())
-- PURPOSE        :
--   1. Adds Sender Identities (`email_sender_identities` + owner-only audit) without passwords.
--   2. Adds versioned template history (`email_template_versions`) & seeds all 12 pre-trek templates.
--   3. Adds departure operations tables (`trek_departures`, `departure_pickup_points`,
--      `trek_lead_profiles`, `trek_lead_assignments`, `bus_assignments`,
--      `departure_passenger_assignments`, `pickup_status_history`).
--   4. Adds Group Update campaigns (`group_communication_campaigns`, `email_campaign_recipients`).
--   5. Adds Two-Step Lead Collection & Admin Verification (`collection_reports`,
--      `collection_verifications`) integrated atomically with `admin_record_payment()`.
-- DATA SAFETY    : Zero edits or deletes against `public.treks` (28) or existing bookings.
-- ROLLBACK       : Manual rollback comments at bottom of file.
-- ============================================================================

begin;

-- ── 0. FAIL-CLOSED PREFLIGHT ─────────────────────────────────────────────────
revoke all on table
  public.email_sender_identities, public.email_template_versions, public.trek_departures,
  public.departure_pickup_points, public.trek_lead_profiles, public.bus_assignments,
  public.trek_lead_assignments, public.departure_passenger_assignments,
  public.pickup_status_history, public.group_communication_campaigns,
  public.email_campaign_recipients, public.collection_reports, public.collection_verifications
from public, anon;

grant select, insert, update on table
  public.email_sender_identities, public.email_template_versions, public.trek_departures,
  public.departure_pickup_points, public.trek_lead_profiles, public.bus_assignments,
  public.trek_lead_assignments, public.departure_passenger_assignments,
  public.pickup_status_history, public.group_communication_campaigns,
  public.email_campaign_recipients, public.collection_reports, public.collection_verifications
to authenticated;

do $$
declare
  v_missing text;
  v_treks integer;
begin
  select string_agg(req, ', ') into v_missing
  from unnest(array[
    'public.treks',
    'public.bookings',
    'public.booking_payments',
    'public.invoices',
    'public.email_settings',
    'public.email_templates',
    'public.email_events',
    'public.audit_log'
  ]) as req
  where to_regclass(req) is null;

  if v_missing is not null then
    raise exception 'STEP35_PREFLIGHT_FAILED: missing required tables: %', v_missing;
  end if;

  if to_regprocedure('public.fn_can_manage_ticketing()') is null then
    raise exception 'STEP35_PREFLIGHT_FAILED: run Step 33 migration before Step 35.';
  end if;

  select count(*) into v_treks from public.treks;
  if v_treks <> 28 then
    raise exception 'STEP35_PREFLIGHT_FAILED: expected 28 treks, found %', v_treks;
  end if;
end $$;

-- ── 1. OWNER-MANAGED SENDER IDENTITIES (ZERO PASSWORDS / TOKENS) ────────────
create table if not exists public.email_sender_identities (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null check (char_length(btrim(sender_name)) between 2 and 120),
  sender_email text not null check (sender_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and sender_email !~ '[\r\n\0]'),
  reply_to_email text check (reply_to_email is null or (reply_to_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and reply_to_email !~ '[\r\n\0]')),
  provider_type text not null default 'resend' check (provider_type in ('resend', 'google_oauth_gmail', 'amazon_ses', 'custom_smtp', 'microsoft_365')),
  verification_status text not null default 'pending_verification' check (verification_status in ('verified', 'pending_verification', 'oauth_consent_required', 'revoked')),
  is_default boolean not null default false,
  oauth_scopes text,
  oauth_consent_status text not null default 'not_connected',
  branding_json jsonb not null default '{"accentHex":"#0f4c3a","footerNote":"Anthariksha Trekkers"}'::jsonb,
  secret_ref text not null default 'ENV:SMTP_SECRET',
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sender_email, provider_type)
);

alter table public.email_sender_identities enable row level security;

drop policy if exists email_sender_identities_admin_read on public.email_sender_identities;
create policy email_sender_identities_admin_read on public.email_sender_identities
  for select to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin', 'booking_admin', 'security_admin', 'read_only_auditor']));

drop policy if exists email_sender_identities_owner_write on public.email_sender_identities;
create policy email_sender_identities_owner_write on public.email_sender_identities
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'root_infra_admin']) and public.admin_mfa_satisfied())
  with check (public.has_admin_role(array['super_admin', 'root_infra_admin']) and public.admin_mfa_satisfied());

-- ── 2. VERSIONED EMAIL TEMPLATES & ALL 12 PRE-TREK TEMPLATES ─────────────────
alter table public.email_templates
  add column if not exists template_group text not null default 'system' check (template_group in ('system', 'group_ops')),
  add column if not exists version integer not null default 1 check (version >= 1),
  add column if not exists is_locked_original boolean not null default false,
  add column if not exists sections_json jsonb not null default '[]'::jsonb;

create table if not exists public.email_template_versions (
  id uuid primary key default gen_random_uuid(),
  template_key text not null references public.email_templates(template_key) on delete cascade,
  version_no integer not null check (version_no >= 1),
  name text not null,
  subject text not null,
  body_text text not null,
  sections_json jsonb not null default '[]'::jsonb,
  change_note text,
  edited_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (template_key, version_no)
);

alter table public.email_template_versions enable row level security;

drop policy if exists email_template_versions_admin_read on public.email_template_versions;
create policy email_template_versions_admin_read on public.email_template_versions
  for select to authenticated using (public.fn_can_view_ticketing() or public.has_admin_role(array['content_admin','root_infra_admin']));

drop policy if exists email_template_versions_admin_insert on public.email_template_versions;
create policy email_template_versions_admin_insert on public.email_template_versions
  for insert to authenticated with check (public.fn_can_manage_ticketing() or public.has_admin_role(array['content_admin','root_infra_admin']));

insert into public.email_templates (template_key, name, category, subject, body_text, requires_marketing_consent, is_active, template_group, version, is_locked_original) values
  ('ops_trek_welcome_confirmation', '1. Trek Welcome & Confirmation', 'transactional', 'Welcome Aboard {{trek_name}} — {{departure_date}} | Anthariksha Trekkers', 'Namaste {{customer_name}},\n\nWelcome aboard {{trek_name}} departing {{departure_date}}!\nPickup Location: {{pickup_location}} (Reporting: {{reporting_time}})\nBus / Vehicle: {{bus_info}}\nAssigned Lead Contact: {{lead_contact}}\n\nImportant Rules:\n{{trek_rules}}', false, true, 'group_ops', 1, true),
  ('ops_pre_trek_instructions', '2. Pre-Trek Instructions', 'transactional', 'Pre-Trek Briefing & Instructions: {{trek_name}} ({{departure_date}})', 'Namaste {{customer_name}},\n\nHere is your mandatory pre-trek operational briefing for {{trek_name}} on {{departure_date}}:\n- Reporting Time: {{reporting_time}}\n- Pickup Location: {{pickup_location}}\n- Bus Info: {{bus_info}}\n- Lead Contact: {{lead_contact}}\n\nSpecial Instructions:\n{{trip_instructions}}', false, true, 'group_ops', 1, true),
  ('ops_things_to_carry', '3. Things to Carry Checklist', 'transactional', 'Packing Checklist: {{trek_name}} ({{departure_date}})', 'Namaste {{customer_name}},\n\nPlease pack strictly according to the checklist below for {{trek_name}}:\n{{things_to_carry}}\n\nCarry reusable water bottles and zero single-use plastics.', false, true, 'group_ops', 1, true),
  ('ops_dos_and_donts', '4. Do''s and Don''ts', 'transactional', 'Trail Ethics, Do''s & Don''ts: {{trek_name}}', 'Namaste {{customer_name}},\n\nPlease review our trail discipline & forest-department rules before {{departure_date}}:\n{{dos_and_donts}}', false, true, 'group_ops', 1, true),
  ('ops_pickup_point_timing', '5. Pickup Point & Timing', 'transactional', 'Your Confirmed Pickup Point & Reporting Time — {{trek_name}}', 'Namaste {{customer_name}},\n\nConfirmed boarding details for {{trek_name}} ({{departure_date}}):\n- Pickup Point: {{pickup_location}}\n- Reporting Time: {{reporting_time}}\n- Trek Lead On Duty: {{lead_contact}}\n\nPlease arrive 15 minutes early.', false, true, 'group_ops', 1, true),
  ('ops_bus_transport_info', '6. Bus & Transport Information', 'transactional', 'Bus & Transport Details for {{trek_name}} ({{departure_date}})', 'Namaste {{customer_name}},\n\nTransport allocation for your batch:\n- Assigned Bus / Vehicle: {{bus_info}}\n- Boarding Point: {{pickup_location}} at {{reporting_time}}\n- Lead Support: {{lead_contact}}', false, true, 'group_ops', 1, true),
  ('ops_whatsapp_group_invite', '7. WhatsApp Group Invitation', 'transactional', 'Join Batch Coordination Group: {{trek_name}} ({{departure_date}})', 'Namaste {{customer_name}},\n\nUse the invitation button below if you wish to join the batch WhatsApp coordination group for {{trek_name}} ({{departure_date}}). Do not share the invitation link publicly.', false, true, 'group_ops', 1, true),
  ('ops_weather_safety_update', '8. Weather & Safety Update', 'transactional', 'Weather & Trail Safety Advisory — {{trek_name}} ({{departure_date}})', 'Namaste {{customer_name}},\n\nWeather & Safety Update for {{trek_name}}:\nWeather Guidance: {{weather_guidance}}\nSafety Instructions: {{safety_instructions}}\nEmergency Support: {{emergency_contact}}', false, true, 'group_ops', 1, true),
  ('ops_last_minute_update', '9. Last-Minute Trek Update', 'transactional', 'Important Last-Minute Update: {{trek_name}} ({{departure_date}})', 'Namaste {{customer_name}},\n\nUrgent coordination update for {{trek_name}}:\n{{trip_instructions}}\n\nReporting Time: {{reporting_time}} | Pickup: {{pickup_location}}\nContact Lead: {{lead_contact}}', false, true, 'group_ops', 1, true),
  ('ops_trek_postponement', '10. Trek Postponement Notice', 'transactional', 'Schedule Update / Postponement Notice: {{trek_name}}', 'Namaste {{customer_name}},\n\nDue to safety/operational conditions, your {{trek_name}} batch ({{departure_date}}) has a schedule update:\n{{trip_instructions}}\n\nEmergency & Support Contact: {{emergency_contact}}', false, true, 'group_ops', 1, true),
  ('ops_cancellation_notice', '11. Cancellation Notice', 'transactional', 'Departure Cancellation Advisory — {{trek_name}} ({{departure_date}})', 'Namaste {{customer_name}},\n\nPlease review this important departure status update regarding {{trek_name}} ({{departure_date}}):\n{{trip_instructions}}\n\nOur coordinator will reach out regarding next options.', false, true, 'group_ops', 1, true),
  ('ops_post_trek_thank_you', '12. Thank You / Post-Trek Message', 'transactional', 'Thank You for Trekking {{trek_name}} with Anthariksha Trekkers!', 'Namaste {{customer_name}},\n\nThank you for completing {{trek_name}} ({{departure_date}}) with our team!\nYour official booking summary and receipts remain available inside My Bookings.', false, true, 'group_ops', 1, true)
on conflict (template_key) do nothing;

insert into public.email_template_versions (template_key, version_no, name, subject, body_text, change_note)
select template_key, 1, name, subject, body_text, 'Initial locked v1 seed'
from public.email_templates
where template_group = 'group_ops'
on conflict (template_key, version_no) do nothing;

-- ── 3. TREK DEPARTURES, PICKUPS, LEADS & BUSES ──────────────────────────────
create table if not exists public.trek_departures (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete restrict,
  departure_date date not null,
  return_date date,
  reporting_time text,
  whatsapp_group_link text check (whatsapp_group_link is null or whatsapp_group_link ~* '^https://(chat\.whatsapp\.com|wa\.me)/'),
  whatsapp_policy_mode text not null default 'optional' check (whatsapp_policy_mode in ('optional', 'required_for_coordination')),
  whatsapp_link_revoked_at timestamptz,
  trek_rules text,
  dos_and_donts text,
  things_to_carry text,
  weather_guidance text,
  safety_instructions text,
  emergency_contact text,
  status text not null default 'scheduled' check (status in ('scheduled', 'active', 'completed', 'postponed', 'cancelled')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trek_id, departure_date)
);

create table if not exists public.departure_pickup_points (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references public.trek_departures(id) on delete cascade,
  location_name text not null check (char_length(btrim(location_name)) between 2 and 120),
  reporting_time text not null default '05:30 AM',
  landmark text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (departure_id, location_name)
);

create table if not exists public.trek_lead_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  lead_name text not null check (char_length(btrim(lead_name)) between 2 and 120),
  lead_email text not null check (lead_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  lead_phone text,
  is_active boolean not null default true,
  access_expires_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bus_assignments (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references public.trek_departures(id) on delete cascade,
  bus_name text not null check (char_length(btrim(bus_name)) between 2 and 100),
  vehicle_reg_no text,
  bus_operator text,
  driver_contact text,
  seating_capacity integer not null check (seating_capacity between 1 and 120),
  pickup_route text,
  assigned_pickup_ids uuid[] not null default '{}',
  assigned_lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trek_lead_assignments (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references public.trek_departures(id) on delete cascade,
  lead_id uuid not null references public.trek_lead_profiles(id) on delete cascade,
  role_type text not null default 'assistant' check (role_type in ('primary', 'assistant')),
  assigned_pickup_ids uuid[] not null default '{}',
  can_modify_other_pickups boolean not null default false,
  bus_id uuid references public.bus_assignments(id) on delete set null,
  responsibility_notes text,
  is_active boolean not null default true,
  access_expires_at timestamptz,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (departure_id, lead_id)
);

create table if not exists public.departure_passenger_assignments (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references public.trek_departures(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  pickup_point_id uuid references public.departure_pickup_points(id) on delete set null,
  bus_id uuid references public.bus_assignments(id) on delete set null,
  assigned_lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  pickup_status text not null default 'pending' check (pickup_status in ('pending', 'arrived', 'completed', 'no_show', 'cancelled')),
  pickup_updated_by uuid references auth.users(id) on delete set null,
  pickup_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (departure_id, booking_id)
);

create table if not exists public.pickup_status_history (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.departure_passenger_assignments(id) on delete cascade,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  previous_status text,
  new_status text not null,
  notes text,
  changed_at timestamptz not null default now()
);

-- Bus Capacity Enforcement Trigger (never exceed seating_capacity)
create or replace function public.fn_enforce_bus_capacity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_cap integer;
  v_used integer;
  v_pax integer;
begin
  if new.bus_id is null then
    return new;
  end if;
  select seating_capacity into v_cap from public.bus_assignments where id = new.bus_id;
  if not found then
    raise exception 'Assigned bus does not exist.';
  end if;
  select coalesce(party_size, 1) into v_pax from public.bookings where id = new.booking_id;
  select coalesce(sum(b.party_size), 0) into v_used
  from public.departure_passenger_assignments dpa
  join public.bookings b on b.id = dpa.booking_id
  where dpa.bus_id = new.bus_id
    and dpa.id is distinct from new.id
    and dpa.pickup_status <> 'cancelled';

  if (v_used + coalesce(v_pax, 1)) > v_cap then
    raise exception 'Bus capacity exceeded (% + % > % seats).', v_used, coalesce(v_pax, 1), v_cap;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_bus_capacity on public.departure_passenger_assignments;
create trigger trg_enforce_bus_capacity
  before insert or update on public.departure_passenger_assignments
  for each row execute procedure public.fn_enforce_bus_capacity();

-- Least-privilege Lead helper functions (fail-closed)
create or replace function public.fn_current_lead_id()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select id
  from public.trek_lead_profiles
  where user_id = auth.uid()
    and is_active = true
    and (access_expires_at is null or access_expires_at > now())
  limit 1;
$$;

create or replace function public.fn_lead_can_access_departure(p_departure_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.trek_lead_assignments tla
    join public.trek_lead_profiles tlp on tlp.id = tla.lead_id
    where tla.departure_id = p_departure_id
      and tlp.user_id = auth.uid()
      and tlp.is_active = true
      and tla.is_active = true
      and (tlp.access_expires_at is null or tlp.access_expires_at > now())
      and (tla.access_expires_at is null or tla.access_expires_at > now())
  );
$$;

create or replace function public.fn_lead_can_access_booking(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.departure_passenger_assignments dpa
    where dpa.booking_id = p_booking_id
      and public.fn_lead_can_access_departure(dpa.departure_id)
  );
$$;

revoke all on function public.fn_current_lead_id() from public;
grant execute on function public.fn_current_lead_id() to authenticated;
revoke all on function public.fn_lead_can_access_departure(uuid) from public;
grant execute on function public.fn_lead_can_access_departure(uuid) to authenticated;
revoke all on function public.fn_lead_can_access_booking(uuid) from public;
grant execute on function public.fn_lead_can_access_booking(uuid) to authenticated;

-- RLS on Departures, Pickups, Leads, Buses & Assignments
alter table public.trek_departures enable row level security;
alter table public.departure_pickup_points enable row level security;
alter table public.trek_lead_profiles enable row level security;
alter table public.bus_assignments enable row level security;
alter table public.trek_lead_assignments enable row level security;
alter table public.departure_passenger_assignments enable row level security;
alter table public.pickup_status_history enable row level security;

drop policy if exists trek_departures_admin_all on public.trek_departures;
create policy trek_departures_admin_all on public.trek_departures
  for all to authenticated using (public.fn_can_view_ticketing()) with check (public.fn_can_manage_ticketing());
drop policy if exists trek_departures_lead_read on public.trek_departures;
create policy trek_departures_lead_read on public.trek_departures
  for select to authenticated using (public.fn_lead_can_access_departure(id));

drop policy if exists pickup_points_admin_all on public.departure_pickup_points;
create policy pickup_points_admin_all on public.departure_pickup_points
  for all to authenticated using (public.fn_can_view_ticketing()) with check (public.fn_can_manage_ticketing());
drop policy if exists pickup_points_lead_read on public.departure_pickup_points;
create policy pickup_points_lead_read on public.departure_pickup_points
  for select to authenticated using (public.fn_lead_can_access_departure(departure_id));

drop policy if exists lead_profiles_self_or_admin on public.trek_lead_profiles;
create policy lead_profiles_self_or_admin on public.trek_lead_profiles
  for select to authenticated using (user_id = (select auth.uid()) or public.fn_can_view_ticketing());
drop policy if exists lead_profiles_admin_write on public.trek_lead_profiles;
create policy lead_profiles_admin_write on public.trek_lead_profiles
  for all to authenticated using (public.fn_can_manage_ticketing()) with check (public.fn_can_manage_ticketing());

drop policy if exists bus_assignments_admin_all on public.bus_assignments;
create policy bus_assignments_admin_all on public.bus_assignments
  for all to authenticated using (public.fn_can_view_ticketing()) with check (public.fn_can_manage_ticketing());
drop policy if exists bus_assignments_lead_read on public.bus_assignments;
create policy bus_assignments_lead_read on public.bus_assignments
  for select to authenticated using (public.fn_lead_can_access_departure(departure_id));

drop policy if exists lead_assignments_admin_all on public.trek_lead_assignments;
create policy lead_assignments_admin_all on public.trek_lead_assignments
  for all to authenticated using (public.fn_can_view_ticketing()) with check (public.fn_can_manage_ticketing());
drop policy if exists lead_assignments_lead_read on public.trek_lead_assignments;
create policy lead_assignments_lead_read on public.trek_lead_assignments
  for select to authenticated using (public.fn_lead_can_access_departure(departure_id));

drop policy if exists passenger_assign_admin_all on public.departure_passenger_assignments;
create policy passenger_assign_admin_all on public.departure_passenger_assignments
  for all to authenticated using (public.fn_can_view_ticketing()) with check (public.fn_can_manage_ticketing());
drop policy if exists passenger_assign_lead_read on public.departure_passenger_assignments;
create policy passenger_assign_lead_read on public.departure_passenger_assignments
  for select to authenticated using (public.fn_lead_can_access_departure(departure_id));
drop policy if exists passenger_assign_self_read on public.departure_passenger_assignments;
create policy passenger_assign_self_read on public.departure_passenger_assignments
  for select to authenticated using (exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = (select auth.uid())));

drop policy if exists pickup_history_admin_read on public.pickup_status_history;
create policy pickup_history_admin_read on public.pickup_status_history
  for select to authenticated using (public.fn_can_view_ticketing() or public.fn_lead_can_access_booking(booking_id));

-- Extend existing bookings RLS ONLY so active assigned leads can read limited assigned rows via scoped views/queries
drop policy if exists bookings_assigned_lead_read on public.bookings;
create policy bookings_assigned_lead_read on public.bookings
  for select to authenticated using (public.fn_lead_can_access_booking(id));

-- ── 4. GROUP COMMUNICATION CAMPAIGNS & BATCH RECIPIENTS ──────────────────────
create table if not exists public.group_communication_campaigns (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid references public.trek_departures(id) on delete set null,
  trek_id text references public.treks(id) on delete set null,
  trek_name text not null,
  departure_date date not null,
  sender_identity_id uuid references public.email_sender_identities(id) on delete set null,
  template_key text references public.email_templates(template_key) on delete set null,
  template_version integer not null default 1,
  subject text not null,
  body_text text not null,
  trip_instructions text,
  whatsapp_group_link text,
  whatsapp_policy_note text default 'Optional coordination group — voluntary opt-in only. Do not share publics.',
  import_summary jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'queued', 'processing', 'completed', 'completed_with_errors', 'cancelled')),
  total_recipients integer not null default 0,
  valid_recipients integer not null default 0,
  invalid_recipients integer not null default 0,
  queued_count integer not null default 0,
  sent_count integer not null default 0,
  delivered_count integer not null default 0,
  failed_count integer not null default 0,
  pending_count integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  confirmed_by uuid references auth.users(id) on delete set null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.email_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.group_communication_campaigns(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  customer_name text not null,
  recipient_email text not null,
  recipient_masked text not null,
  traveller_count integer not null default 1,
  validation_status text not null check (validation_status in ('valid', 'invalid_email', 'missing_name', 'duplicate_email', 'trek_mismatch', 'date_mismatch', 'unmatched_booking')),
  validation_error text,
  delivery_status text not null default 'queued' check (delivery_status in ('queued', 'sent', 'delivered', 'bounced', 'failed', 'pending_provider_config', 'skipped_invalid', 'unsubscribed')),
  idempotency_key text not null unique,
  provider_message_id text,
  attempt_count integer not null default 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists email_campaign_recipients_camp_idx on public.email_campaign_recipients (campaign_id, delivery_status);

alter table public.group_communication_campaigns enable row level security;
alter table public.email_campaign_recipients enable row level security;

drop policy if exists group_campaigns_admin_all on public.group_communication_campaigns;
create policy group_campaigns_admin_all on public.group_communication_campaigns
  for all to authenticated using (public.fn_can_view_ticketing()) with check (public.fn_can_manage_ticketing());

-- Campaigns remain strictly admin-only; customer self-read is scoped via `email_campaign_recipients` only
drop policy if exists group_campaigns_customer_own_read on public.group_communication_campaigns;

drop policy if exists campaign_recipients_admin_all on public.email_campaign_recipients;
create policy campaign_recipients_admin_all on public.email_campaign_recipients
  for all to authenticated using (public.fn_can_view_ticketing()) with check (public.fn_can_manage_ticketing());
drop policy if exists campaign_recipients_customer_self on public.email_campaign_recipients;
create policy campaign_recipients_customer_self on public.email_campaign_recipients
  for select to authenticated using (
    exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = (select auth.uid()))
  );

-- ── 5. TWO-STEP COLLECTION REPORTING & ADMIN VERIFICATION ────────────────────
create table if not exists public.collection_reports (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  departure_id uuid references public.trek_departures(id) on delete set null,
  lead_id uuid not null references public.trek_lead_profiles(id) on delete restrict,
  pickup_point_id uuid references public.departure_pickup_points(id) on delete set null,
  amount_paise integer not null check (amount_paise > 0),
  collection_method text not null check (collection_method in ('cash', 'upi', 'other_authorised')),
  collected_at timestamptz not null default now(),
  upi_reference text,
  cash_receipt_ref text,
  evidence_storage_path text,
  lead_remarks text,
  verification_status text not null default 'awaiting_verification' check (
    verification_status in ('submitted', 'awaiting_verification', 'verified', 'rejected', 'correction_required')
  ),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  admin_review_notes text,
  linked_payment_id uuid references public.booking_payments(id) on delete set null,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists collection_reports_upi_dedupe_uidx
  on public.collection_reports (booking_id, lower(btrim(upi_reference)), amount_paise)
  where upi_reference is not null and verification_status <> 'rejected';

create table if not exists public.collection_verifications (
  id uuid primary key default gen_random_uuid(),
  collection_report_id uuid not null references public.collection_reports(id) on delete cascade,
  actor_id uuid not null references auth.users(id) on delete restrict,
  previous_status text,
  new_status text not null,
  notes text,
  created_at timestamptz not null default now()
);

alter table public.collection_reports enable row level security;
alter table public.collection_verifications enable row level security;

drop policy if exists collection_reports_admin_read on public.collection_reports;
create policy collection_reports_admin_read on public.collection_reports
  for select to authenticated using (public.fn_can_view_ticketing());
drop policy if exists collection_reports_lead_read on public.collection_reports;
create policy collection_reports_lead_read on public.collection_reports
  for select to authenticated using (
    lead_id = public.fn_current_lead_id()
    and (departure_id is null or public.fn_lead_can_access_departure(departure_id))
  );
drop policy if exists collection_reports_customer_self on public.collection_reports;
create policy collection_reports_customer_self on public.collection_reports
  for select to authenticated using (
    verification_status = 'verified'
    and exists (select 1 from public.bookings b where b.id = booking_id and b.user_id = (select auth.uid()))
  );

drop policy if exists collection_verifications_admin_read on public.collection_verifications;
create policy collection_verifications_admin_read on public.collection_verifications
  for select to authenticated using (public.fn_can_view_ticketing());

-- ── 6. AUTHORITATIVE SERVER-SIDE RPCs ────────────────────────────────────────
create or replace function public.lead_update_pickup_status(
  p_assignment_id uuid,
  p_new_status text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_lead_id uuid := public.fn_current_lead_id();
  v_pa record;
  v_la record;
begin
  if v_lead_id is null then
    raise exception 'Active non-expired trek lead account required.' using errcode = '42501';
  end if;
  if p_new_status not in ('pending', 'arrived', 'completed', 'no_show', 'cancelled') then
    raise exception 'Invalid pickup status.';
  end if;

  select * into v_pa from public.departure_passenger_assignments where id = p_assignment_id for update;
  if not found then
    raise exception 'Passenger assignment not found.' using errcode = 'P0002';
  end if;

  select * into v_la from public.trek_lead_assignments
  where departure_id = v_pa.departure_id and lead_id = v_lead_id and is_active = true
    and (access_expires_at is null or access_expires_at > now());
  if not found then
    raise exception 'Permission denied: not assigned to this departure.' using errcode = '42501';
  end if;

  if v_pa.pickup_point_id is not null
     and coalesce(array_length(v_la.assigned_pickup_ids, 1), 0) > 0
     and not (v_pa.pickup_point_id = any(v_la.assigned_pickup_ids))
     and not coalesce(v_la.can_modify_other_pickups, false) then
    raise exception 'Permission denied: customer belongs to another pickup point.' using errcode = '42501';
  end if;

  update public.departure_passenger_assignments
  set pickup_status = p_new_status, pickup_updated_by = v_uid, pickup_updated_at = now(), updated_at = now()
  where id = p_assignment_id;

  insert into public.pickup_status_history (assignment_id, booking_id, lead_id, actor_user_id, previous_status, new_status, notes)
  values (p_assignment_id, v_pa.booking_id, v_lead_id, v_uid, v_pa.pickup_status, p_new_status, nullif(btrim(p_notes), ''));

  return jsonb_build_object('ok', true, 'assignment_id', p_assignment_id, 'previous_status', v_pa.pickup_status, 'new_status', p_new_status);
end;
$$;

create or replace function public.lead_submit_collection_report(
  p_booking_id uuid,
  p_departure_id uuid,
  p_amount_paise integer,
  p_collection_method text,
  p_upi_reference text default null,
  p_lead_remarks text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_lead_id uuid := public.fn_current_lead_id();
  v_b record;
  v_pa record;
  v_rid uuid;
  v_cash_ref text := null;
begin
  if v_lead_id is null or not public.fn_lead_can_access_departure(p_departure_id) then
    raise exception 'Active lead assignment for this departure required.' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Collection amount must be positive.';
  end if;
  if p_collection_method not in ('cash', 'upi', 'other_authorised') then
    raise exception 'Invalid collection method.';
  end if;
  if p_collection_method = 'upi' and char_length(btrim(coalesce(p_upi_reference, ''))) < 4 then
    raise exception 'UPI transaction reference is required for UPI collection reports.';
  end if;

  if p_idempotency_key is not null then
    select id into v_rid from public.collection_reports where idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object('ok', true, 'idempotent', true, 'report_id', v_rid, 'verification_status', 'awaiting_verification');
    end if;
  end if;

  select * into v_pa from public.departure_passenger_assignments where booking_id = p_booking_id and departure_id = p_departure_id;
  if not found then
    raise exception 'Booking is not assigned to this departure.' using errcode = '42501';
  end if;

  select * into v_b from public.bookings where id = p_booking_id;
  if p_amount_paise > coalesce(v_b.outstanding_paise, 0) then
    raise exception 'Collection amount (%) exceeds booking outstanding balance (%).', p_amount_paise, coalesce(v_b.outstanding_paise, 0);
  end if;

  if p_collection_method = 'cash' then
    v_cash_ref := public.fn_generate_non_guessable_ref('AT-CASH');
  end if;

  insert into public.collection_reports (
    booking_id, departure_id, lead_id, pickup_point_id, amount_paise, collection_method,
    upi_reference, cash_receipt_ref, lead_remarks, verification_status, idempotency_key
  ) values (
    p_booking_id, p_departure_id, v_lead_id, v_pa.pickup_point_id, p_amount_paise, p_collection_method,
    nullif(btrim(p_upi_reference), ''), v_cash_ref, nullif(btrim(p_lead_remarks), ''), 'awaiting_verification', p_idempotency_key
  )
  returning id into v_rid;

  insert into public.collection_verifications (collection_report_id, actor_id, previous_status, new_status, notes)
  values (v_rid, v_uid, null, 'awaiting_verification', 'Submitted by trek lead (awaiting admin verification)');

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'lead_submit_collection_report', 'collection_reports', v_rid::text, jsonb_build_object('booking_id', p_booking_id, 'amount_paise', p_amount_paise, 'method', p_collection_method));

  -- Crucially: NEVER touches bookings.total_paid_paise or bookings.payment_status here!
  return jsonb_build_object('ok', true, 'idempotent', false, 'report_id', v_rid, 'cash_receipt_ref', v_cash_ref, 'verification_status', 'awaiting_verification');
end;
$$;

create or replace function public.admin_verify_collection_report(
  p_report_id uuid,
  p_decision text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_r record;
  v_lead_user uuid;
  v_pay_res jsonb := null;
  v_ref text;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking admin permission required.' using errcode = '42501';
  end if;
  if p_decision not in ('verified', 'rejected', 'correction_required') then
    raise exception 'Invalid verification decision.';
  end if;

  select * into v_r from public.collection_reports where id = p_report_id for update;
  if not found then
    raise exception 'Collection report not found.' using errcode = 'P0002';
  end if;
  if v_r.verification_status = 'verified' then
    return jsonb_build_object('ok', true, 'idempotent', true, 'report_id', p_report_id, 'linked_payment_id', v_r.linked_payment_id);
  end if;

  select user_id into v_lead_user from public.trek_lead_profiles where id = v_r.lead_id;
  if v_lead_user = v_uid then
    raise exception 'Security rule: trek leads cannot verify their own collection reports.' using errcode = '42501';
  end if;

  if p_decision = 'verified' then
    v_ref := coalesce(nullif(v_r.upi_reference, ''), nullif(v_r.cash_receipt_ref, ''), 'LEAD-COL-' || left(p_report_id::text, 8));
    v_pay_res := public.admin_record_payment(
      v_r.booking_id,
      v_r.amount_paise,
      v_r.collection_method,
      v_ref,
      (v_r.collected_at at time zone 'UTC')::date,
      'installment',
      coalesce(nullif(btrim(p_notes), ''), 'Verified from trek lead collection report ' || p_report_id::text),
      false,
      'collection_report:' || p_report_id::text
    );

    update public.collection_reports
    set verification_status = 'verified', reviewed_by = v_uid, reviewed_at = now(),
        admin_review_notes = nullif(btrim(p_notes), ''),
        linked_payment_id = (v_pay_res ->> 'payment_id')::uuid, updated_at = now()
    where id = p_report_id;
  else
    update public.collection_reports
    set verification_status = p_decision, reviewed_by = v_uid, reviewed_at = now(),
        admin_review_notes = nullif(btrim(p_notes), ''), updated_at = now()
    where id = p_report_id;
  end if;

  insert into public.collection_verifications (collection_report_id, actor_id, previous_status, new_status, notes)
  values (p_report_id, v_uid, v_r.verification_status, p_decision, nullif(btrim(p_notes), ''));

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'admin_verify_collection_report', 'collection_reports', p_report_id::text, jsonb_build_object('decision', p_decision, 'payment_result', v_pay_res));

  return jsonb_build_object('ok', true, 'report_id', p_report_id, 'decision', p_decision, 'payment_result', v_pay_res);
end;
$$;

revoke all on function public.lead_update_pickup_status(uuid,text,text) from public, anon;
grant execute on function public.lead_update_pickup_status(uuid,text,text) to authenticated;
revoke all on function public.lead_submit_collection_report(uuid,uuid,integer,text,text,text,text) from public, anon;
grant execute on function public.lead_submit_collection_report(uuid,uuid,integer,text,text,text,text) to authenticated;
revoke all on function public.admin_verify_collection_report(uuid,text,text) from public, anon;
grant execute on function public.admin_verify_collection_report(uuid,text,text) to authenticated;

revoke all on table
  public.email_sender_identities, public.email_template_versions, public.trek_departures,
  public.departure_pickup_points, public.trek_lead_profiles, public.bus_assignments,
  public.trek_lead_assignments, public.departure_passenger_assignments,
  public.pickup_status_history, public.group_communication_campaigns,
  public.email_campaign_recipients, public.collection_reports, public.collection_verifications
from public, anon;

grant select, insert, update on table
  public.email_sender_identities, public.email_template_versions, public.trek_departures,
  public.departure_pickup_points, public.trek_lead_profiles, public.bus_assignments,
  public.trek_lead_assignments, public.departure_passenger_assignments,
  public.pickup_status_history, public.group_communication_campaigns,
  public.email_campaign_recipients, public.collection_reports, public.collection_verifications
to authenticated;

do $$
declare
  v_treks integer;
begin
  select count(*) into v_treks from public.treks;
  if v_treks <> 28 then
    raise exception 'STEP35_ABORT: treks changed (%)', v_treks;
  end if;
  raise notice 'STEP35_OPERATIONS_MANAGEMENT_COMMITTED (28 treks preserved)';
end $$;

commit;

-- ROLLBACK (Manual):
-- drop function if exists public.admin_verify_collection_report(uuid,text,text);
-- drop function if exists public.lead_submit_collection_report(uuid,uuid,integer,text,text,text,text);
-- drop function if exists public.lead_update_pickup_status(uuid,text,text);
-- drop table if exists public.collection_verifications, public.collection_reports, public.email_campaign_recipients, public.group_communication_campaigns, public.pickup_status_history, public.departure_passenger_assignments, public.trek_lead_assignments, public.bus_assignments, public.trek_lead_profiles, public.departure_pickup_points, public.trek_departures, public.email_template_versions, public.email_sender_identities cascade;
