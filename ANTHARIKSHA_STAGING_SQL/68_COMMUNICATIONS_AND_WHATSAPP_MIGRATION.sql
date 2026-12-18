-- =============================================================================
-- STEP 68 — Communications, WhatsApp, consent records and notifications (STAGING ONLY)
-- =============================================================================
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Requires:    steps 16 (_audit), 33 and 47 (bookings, enquiries, ticketing permissions),
--              35 (Trek Leads, departures).
-- Kind:        schema + functions + seed rows in NEW tables only (one settings row and the
--              draft message templates). No existing row is changed.
--
-- Safety
--   * Automated WhatsApp sending stays OFF. It needs ALL of: the existing master switch
--     business_invoice_settings.whatsapp_api_enabled, the audience switch in
--     whatsapp_settings, a provider phone-number id, a template approved by the provider, and
--     the Edge Function secrets. Until then a message is stored as "held_disabled" and never sent.
--   * Without the API, the only WhatsApp path is a click-to-chat link that a person opens
--     themselves. It is recorded as "handoff_prepared" / "handoff_opened" and can NEVER be
--     marked sent, delivered or read.
--   * Marketing messages need a separate, explicit marketing consent; a STOP reply withdraws it.
--   * Access tokens and app secrets live only in Edge Function secrets, never in the database.
--   * Clients have no write privileges on these tables; every write goes through the
--     functions below, which check the caller.
--
-- Rollback: 68R (data-preserving: tables that hold rows are kept).
-- Verify:   69 (read-only).
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.booking_enquiries') is null or to_regclass('public.bookings') is null
     or to_regclass('public.business_invoice_settings') is null or to_regclass('public.email_events') is null then
    raise exception 'STEP68 PREFLIGHT: step 33 (booking and ticketing) is not installed.';
  end if;
  if to_regclass('public.trek_departures') is null or to_regclass('public.trek_lead_profiles') is null then
    raise exception 'STEP68 PREFLIGHT: step 35 (operations) is not installed.';
  end if;
  if to_regclass('public.site_settings') is null then
    raise exception 'STEP68 PREFLIGHT: site_settings (step 03) is missing.';
  end if;
  if to_regprocedure('public.fn_can_view_ticketing()') is null or to_regprocedure('public.fn_can_manage_ticketing()') is null
     or to_regprocedure('public.has_admin_permission(text, text)') is null or to_regprocedure('public.has_admin_role(text[])') is null
     or to_regprocedure('public.admin_mfa_satisfied()') is null or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text, text, text, text, jsonb, uuid)') is null then
    raise exception 'STEP68 PREFLIGHT: helper functions from steps 11, 15, 16, 33 or 47 are missing.';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public'
                  and table_name = 'business_invoice_settings' and column_name = 'whatsapp_api_enabled') then
    raise exception 'STEP68 PREFLIGHT: business_invoice_settings.whatsapp_api_enabled (step 33) is missing.';
  end if;
end $$;

-- ── 1. SMALL PURE HELPERS ──────────────────────────────────────────────────────
-- Normalises a phone number to E.164. Indian numbers must be +91 followed by 10 digits
-- starting 6–9. Returns null when the number is not valid.
create or replace function public._e164(p text)
returns text
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v text := regexp_replace(coalesce(p, ''), '[[:space:]().-]', '', 'g');
begin
  if v ~ '^00[1-9][0-9]{7,14}$' then v := '+' || substr(v, 3);
  elsif v ~ '^[6-9][0-9]{9}$' then v := '+91' || v;
  elsif v ~ '^0[6-9][0-9]{9}$' then v := '+91' || substr(v, 2);
  elsif v ~ '^91[6-9][0-9]{9}$' then v := '+' || v;
  end if;
  if v !~ '^\+[1-9][0-9]{7,14}$' then
    return null;
  end if;
  if left(v, 3) = '+91' and v !~ '^\+91[6-9][0-9]{9}$' then
    return null;
  end if;
  return v;
end;
$$;

create or replace function public._mask_phone(p_e164 text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case when p_e164 is null or char_length(p_e164) < 8 then null
              else left(p_e164, 3) || repeat('*', char_length(p_e164) - 7) || right(p_e164, 4) end;
$$;

create or replace function public._recipient_hash(p_value text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case when p_value is null then null else encode(sha256(convert_to(lower(btrim(p_value)), 'UTF8')), 'hex') end;
$$;

-- Percent-encodes text for a URL query value (UTF-8; unreserved characters kept).
create or replace function public._url_encode(p text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(string_agg(
           case when b between 48 and 57 or b between 65 and 90 or b between 97 and 122 or b in (45, 46, 95, 126)
                then chr(b) else '%' || upper(lpad(to_hex(b), 2, '0')) end, '' order by i), '')
    from (select get_byte(convert_to(coalesce(p, ''), 'UTF8'), i) b, i
            from generate_series(0, octet_length(convert_to(coalesce(p, ''), 'UTF8')) - 1) i) s;
$$;

create or replace function public._fmt_inr(p_paise bigint)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case when p_paise is null then null
              when p_paise % 100 = 0 then '₹' || to_char(p_paise / 100, 'FM99,99,99,99,990')
              else '₹' || to_char(p_paise / 100.0, 'FM99,99,99,99,990.00') end;
$$;

-- One template value: no control characters or line breaks, no template braces, at most
-- 200 characters (provider limits for template parameters).
create or replace function public._clean_message_value(p text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select nullif(left(btrim(regexp_replace(replace(replace(regexp_replace(coalesce(p, ''), '[[:cntrl:]]+', ' ', 'g'),
                                                          '{', ''), '}', ''), '[[:space:]]{2,}', ' ', 'g')), 200), '');
$$;

create or replace function public._can_manage_communications()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null and public.has_admin_role(array['super_admin', 'admin']) and public.admin_mfa_satisfied();
$$;

-- ── 2. WHATSAPP SETTINGS (central; no secrets) ───────────────────────────────────
-- The public click-to-chat number shown on the website stays in Website CMS → Site settings
-- (site_settings.whatsapp_phone), the existing single source. The master on/off switch for
-- the WhatsApp API stays business_invoice_settings.whatsapp_api_enabled (existing).
create table if not exists public.whatsapp_settings (
  id smallint primary key default 1 check (id = 1),
  provider text not null default 'meta_cloud_api' check (provider in ('meta_cloud_api')),
  business_display_name text
    check (business_display_name is null or (char_length(btrim(business_display_name)) between 2 and 80 and business_display_name !~ '[<>]')),
  business_number_e164 text check (business_number_e164 is null or business_number_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  support_hours text check (support_hours is null or (char_length(support_hours) <= 120 and support_hours !~ '[<>]')),
  default_customer_message text
    check (default_customer_message is null or (char_length(default_customer_message) <= 500 and default_customer_message !~ '[<>]')),
  admin_notification_numbers text[] not null default '{}'
    check (cardinality(admin_notification_numbers) <= 5
           and (cardinality(admin_notification_numbers) = 0
                or array_to_string(admin_notification_numbers, ',') ~ '^(\+[1-9][0-9]{7,14})(,\+[1-9][0-9]{7,14})*$')),
  phone_number_id text check (phone_number_id is null or phone_number_id ~ '^[0-9]{5,32}$'),
  business_account_id text check (business_account_id is null or business_account_id ~ '^[0-9]{5,32}$'),
  graph_api_version text check (graph_api_version is null or graph_api_version ~ '^v[0-9]{1,3}\.[0-9]{1,2}$'),
  default_language text not null default 'en' check (default_language ~ '^[a-z]{2}(_[A-Z]{2})?$'),
  public_site_url text not null default 'https://antharikshatrekkers.com'
    check (public_site_url ~ '^https://[a-z0-9.-]+[a-z]$'),
  automated_customer_messages boolean not null default false,
  automated_admin_messages boolean not null default false,
  automated_lead_messages boolean not null default false,
  marketing_messages_enabled boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.whatsapp_settings (id) values (1) on conflict (id) do nothing;
alter table public.whatsapp_settings enable row level security;
revoke all on table public.whatsapp_settings from public, anon, authenticated;
grant all on table public.whatsapp_settings to service_role;

-- ── 3. MESSAGE TEMPLATES ───────────────────────────────────────────────────────
create table if not exists public.communication_templates (
  id uuid primary key default gen_random_uuid(),
  template_key text not null check (template_key ~ '^[a-z][a-z0-9_]{2,60}$'),
  channel text not null default 'whatsapp' check (channel in ('whatsapp')),
  language text not null default 'en' check (language ~ '^[a-z]{2}(_[A-Z]{2})?$'),
  audience text not null check (audience in ('customer', 'admin', 'trek_lead', 'business')),
  category text not null check (category in ('utility', 'marketing', 'authentication', 'service')),
  title text not null check (char_length(btrim(title)) between 3 and 120 and title !~ '[<>]'),
  body_text text not null check (char_length(body_text) between 10 and 1024 and body_text !~ '[<>]'),
  variables text[] not null default '{}'
    check (cardinality(variables) <= 15
           and (cardinality(variables) = 0 or array_to_string(variables, ',') ~ '^([a-z][a-z0-9_]{1,40})(,[a-z][a-z0-9_]{1,40})*$')),
  provider_template_name text check (provider_template_name is null
    or (char_length(provider_template_name) between 1 and 512 and provider_template_name ~ '^[a-z0-9_]+$')),
  approval_status text not null default 'draft'
    check (approval_status in ('draft', 'submitted', 'approved', 'rejected', 'paused', 'disabled')),
  is_active boolean not null default true,
  version integer not null default 1 check (version >= 1),
  notes text check (notes is null or char_length(notes) <= 500),
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (template_key, channel, language)
);
alter table public.communication_templates enable row level security;
revoke all on table public.communication_templates from public, anon, authenticated;
grant select on table public.communication_templates to authenticated;
grant all on table public.communication_templates to service_role;
drop policy if exists communication_templates_staff_read on public.communication_templates;
create policy communication_templates_staff_read on public.communication_templates
  for select to authenticated using (public.fn_can_view_ticketing());

-- Draft templates. Original wording. Not submitted to or approved by any provider:
-- approval_status 'draft' means the API will not send them. Staff can use them today as
-- click-to-chat text (sent by a person from the business WhatsApp app).
insert into public.communication_templates (template_key, audience, category, title, body_text, variables) values
  ('customer_enquiry_ack', 'customer', 'utility', 'New booking enquiry acknowledgement',
   'Hello {{customer_name}}, thank you for your enquiry {{booking_reference}} for {{trek_name}} on {{departure_date}} for {{participant_count}} participant(s). This is not a booking confirmation yet; our team will contact you shortly. Support: {{support_number}}',
   array['customer_name', 'booking_reference', 'trek_name', 'departure_date', 'participant_count', 'support_number']),
  ('customer_booking_details_received', 'customer', 'utility', 'Booking details received',
   'Hello {{customer_name}}, we have received the participant details for {{booking_reference}} ({{trek_name}}, {{departure_date}}, {{participant_count}} participant(s)). Our team will review them and get back to you.',
   array['customer_name', 'booking_reference', 'trek_name', 'departure_date', 'participant_count']),
  ('customer_coupon_validated', 'customer', 'utility', 'Coupon validated',
   'Hello {{customer_name}}, coupon {{coupon_code}} was checked for {{booking_reference}}: discount {{discount_amount}}, quoted amount {{final_amount}}. The amount is final only when our team confirms your booking.',
   array['customer_name', 'coupon_code', 'booking_reference', 'discount_amount', 'final_amount']),
  ('customer_booking_awaiting_confirmation', 'customer', 'utility', 'Booking awaiting confirmation',
   'Hello {{customer_name}}, your booking request {{booking_reference}} for {{trek_name}} on {{departure_date}} is awaiting confirmation from our team. Current status: {{booking_status}}.',
   array['customer_name', 'booking_reference', 'trek_name', 'departure_date', 'booking_status']),
  ('customer_booking_confirmed', 'customer', 'utility', 'Booking confirmed',
   'Hello {{customer_name}}, your booking {{booking_reference}} for {{trek_name}} on {{departure_date}} is confirmed for {{participant_count}} participant(s). Current status: {{booking_status}}.',
   array['customer_name', 'booking_reference', 'trek_name', 'departure_date', 'participant_count', 'booking_status']),
  ('customer_payment_instructions', 'customer', 'utility', 'Payment instructions',
   'Hello {{customer_name}}, the amount due for {{booking_reference}} is {{amount_due}}. Our team shares payment details only from our official number {{support_number}}. Please keep your payment reference.',
   array['customer_name', 'booking_reference', 'amount_due', 'support_number']),
  ('customer_manual_payment_received', 'customer', 'utility', 'Manual payment received',
   'Hello {{customer_name}}, we have recorded your payment for {{booking_reference}}. Total paid so far: {{amount_paid}}. Balance due: {{amount_due}}.',
   array['customer_name', 'booking_reference', 'amount_paid', 'amount_due']),
  ('customer_ticket_issued', 'customer', 'utility', 'Ticket issued',
   'Hello {{customer_name}}, your ticket for {{trek_name}} on {{departure_date}} (booking {{booking_reference}}) is ready. Sign in to view it in My bookings: {{ticket_link}}',
   array['customer_name', 'trek_name', 'departure_date', 'booking_reference', 'ticket_link']),
  ('customer_departure_reminder', 'customer', 'utility', 'Departure reminder',
   'Hello {{customer_name}}, a reminder that {{trek_name}} departs on {{departure_date}}. Reporting time {{reporting_time}} at {{pickup_point}}. Booking {{booking_reference}}.',
   array['customer_name', 'trek_name', 'departure_date', 'reporting_time', 'pickup_point', 'booking_reference']),
  ('customer_pickup_instructions', 'customer', 'utility', 'Pickup and transport instructions',
   'Hello {{customer_name}}, pickup for {{trek_name}} on {{departure_date}}: {{pickup_point}} at {{reporting_time}}. Vehicle: {{vehicle_name}}. Booking {{booking_reference}}.',
   array['customer_name', 'trek_name', 'departure_date', 'pickup_point', 'reporting_time', 'vehicle_name', 'booking_reference']),
  ('customer_cancellation_ack', 'customer', 'utility', 'Cancellation request received',
   'Hello {{customer_name}}, we have received your cancellation request for {{booking_reference}}. Our team will review it under the published cancellation policy and update you.',
   array['customer_name', 'booking_reference']),
  ('customer_refund_status', 'customer', 'utility', 'Refund status update',
   'Hello {{customer_name}}, refund update for {{booking_reference}}: {{refund_status}}. Amount: {{refund_amount}}.',
   array['customer_name', 'booking_reference', 'refund_status', 'refund_amount']),
  ('customer_trek_rescheduled', 'customer', 'utility', 'Trek rescheduled',
   'Hello {{customer_name}}, {{trek_name}} planned for {{previous_date}} has moved to {{departure_date}}. Booking {{booking_reference}}. If the new date does not suit you, contact us at {{support_number}}.',
   array['customer_name', 'trek_name', 'previous_date', 'departure_date', 'booking_reference', 'support_number']),
  ('customer_support_response', 'customer', 'utility', 'Customer support response',
   'Hello {{customer_name}}, an update on your request {{support_reference}}: {{support_message}}',
   array['customer_name', 'support_reference', 'support_message']),
  ('customer_feedback_request', 'customer', 'marketing', 'Post-trek feedback request',
   'Hello {{customer_name}}, thank you for trekking {{trek_name}} with us. We would value your feedback on the trip. Reply STOP to stop these messages.',
   array['customer_name', 'trek_name']),
  ('customer_campaign_offer', 'customer', 'marketing', 'Campaign offer',
   'Hello {{customer_name}}, {{campaign_title}}: use code {{coupon_code}} on eligible trips until {{offer_end_date}}. Terms apply. Reply STOP to stop these messages.',
   array['customer_name', 'campaign_title', 'coupon_code', 'offer_end_date']),
  ('admin_new_enquiry', 'admin', 'utility', 'New booking enquiry',
   'New enquiry {{booking_reference}}: {{trek_name}}, {{departure_date}}, {{participant_count}} participant(s). Preferred contact: {{contact_channel}}.',
   array['booking_reference', 'trek_name', 'departure_date', 'participant_count', 'contact_channel']),
  ('admin_new_enquiry_with_coupon', 'admin', 'utility', 'New booking with coupon',
   'New enquiry {{booking_reference}} with coupon {{coupon_code}} (discount {{discount_amount}}, quoted {{final_amount}}): {{trek_name}}, {{departure_date}}.',
   array['booking_reference', 'coupon_code', 'discount_amount', 'final_amount', 'trek_name', 'departure_date']),
  ('admin_customer_selected_whatsapp', 'admin', 'utility', 'Customer selected WhatsApp',
   'Enquiry {{booking_reference}} ({{trek_name}}): the customer chose WhatsApp. Please reply from the business number.',
   array['booking_reference', 'trek_name']),
  ('admin_customer_selected_email', 'admin', 'utility', 'Customer selected email',
   'Enquiry {{booking_reference}} ({{trek_name}}): the customer chose email.',
   array['booking_reference', 'trek_name']),
  ('admin_booking_awaiting_confirmation', 'admin', 'utility', 'Booking awaiting admin confirmation',
   'Booking request {{booking_reference}} for {{trek_name}} on {{departure_date}} is waiting for confirmation.',
   array['booking_reference', 'trek_name', 'departure_date']),
  ('admin_follow_up_required', 'admin', 'utility', 'Customer follow-up required',
   'Follow-up due for {{booking_reference}} ({{trek_name}}). Assigned to {{staff_name}}.',
   array['booking_reference', 'trek_name', 'staff_name']),
  ('admin_payment_record_updated', 'admin', 'utility', 'Payment record updated',
   'Payment recorded for {{booking_reference}}. Total paid so far {{amount_paid}}; balance due {{amount_due}}.',
   array['booking_reference', 'amount_paid', 'amount_due']),
  ('admin_cancellation_requested', 'admin', 'utility', 'Cancellation requested',
   'Cancellation requested for {{booking_reference}} ({{trek_name}}, {{departure_date}}).',
   array['booking_reference', 'trek_name', 'departure_date']),
  ('admin_refund_request', 'admin', 'utility', 'Refund request',
   'Refund decision needed for {{booking_reference}}: {{refund_status}}.',
   array['booking_reference', 'refund_status']),
  ('admin_upcoming_departure_alert', 'admin', 'utility', 'Upcoming departure alert',
   '{{trek_name}} departs {{departure_date}} with {{participant_count}} participant(s). Trek Lead: {{lead_name}}.',
   array['trek_name', 'departure_date', 'participant_count', 'lead_name']),
  ('admin_new_support_request', 'admin', 'utility', 'New support request',
   'New support request {{support_reference}}: {{support_category}}.',
   array['support_reference', 'support_category']),
  ('lead_new_assignment', 'trek_lead', 'utility', 'New departure assignment',
   'Hello {{lead_name}}, you are assigned to {{trek_name}} on {{departure_date}}. Open the Trek Lead portal for the details.',
   array['lead_name', 'trek_name', 'departure_date']),
  ('lead_manifest_updated', 'trek_lead', 'utility', 'Participant manifest updated',
   'Hello {{lead_name}}, the participant list for {{trek_name}} on {{departure_date}} has changed ({{participant_count}} participant(s)). Please check the portal.',
   array['lead_name', 'trek_name', 'departure_date', 'participant_count']),
  ('lead_pickup_changed', 'trek_lead', 'utility', 'Pickup changes',
   'Hello {{lead_name}}, pickup change for {{trek_name}} on {{departure_date}}: {{pickup_point}} at {{reporting_time}}.',
   array['lead_name', 'trek_name', 'departure_date', 'pickup_point', 'reporting_time']),
  ('lead_departure_reminder', 'trek_lead', 'utility', 'Departure reminder (Trek Lead)',
   'Hello {{lead_name}}, a reminder that {{trek_name}} departs on {{departure_date}}. Reporting time {{reporting_time}}.',
   array['lead_name', 'trek_name', 'departure_date', 'reporting_time']),
  ('lead_group_status_update', 'trek_lead', 'utility', 'Group status update',
   'Update for {{trek_name}} on {{departure_date}}: {{status_message}}',
   array['trek_name', 'departure_date', 'status_message']),
  ('lead_operational_issue', 'trek_lead', 'utility', 'Operational issue notification',
   'Operational issue on {{trek_name}} ({{departure_date}}): {{issue_summary}}. Severity: {{severity}}.',
   array['trek_name', 'departure_date', 'issue_summary', 'severity']),
  ('customer_enquiry_whatsapp_handoff', 'business', 'service', 'Customer to business: enquiry follow-up (click-to-chat)',
   'Hello {{business_name}}, I have submitted enquiry {{booking_reference}} for {{trek_name}} on {{departure_date}} for {{participant_count}} participant(s). Please contact me here on WhatsApp.',
   array['business_name', 'booking_reference', 'trek_name', 'departure_date', 'participant_count'])
on conflict (template_key, channel, language) do nothing;

-- ── 4. MESSAGES (outbox + history) AND PROVIDER EVENTS ──────────────────────────
create table if not exists public.communication_messages (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'whatsapp' check (channel in ('whatsapp')),
  audience text not null check (audience in ('customer', 'admin', 'trek_lead', 'business')),
  purpose text not null check (purpose in ('transactional', 'marketing', 'service')),
  delivery_mode text not null check (delivery_mode in ('api', 'click_to_chat')),
  template_key text not null,
  template_version integer not null default 1,
  language text not null default 'en',
  user_id uuid references auth.users(id) on delete set null,
  enquiry_id uuid references public.booking_enquiries(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  departure_id uuid references public.trek_departures(id) on delete set null,
  lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  recipient_e164 text check (recipient_e164 is null or recipient_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  recipient_masked text,
  recipient_hash text,
  parameters jsonb not null default '[]'::jsonb check (jsonb_typeof(parameters) = 'array'),
  rendered_text text check (rendered_text is null or char_length(rendered_text) <= 4096),
  status text not null check (status in (
    'held_disabled', 'queued', 'sending', 'sent', 'delivered', 'read', 'failed', 'cancelled', 'suppressed',
    'handoff_prepared', 'handoff_opened')),
  status_reason text check (status_reason is null or char_length(status_reason) <= 300),
  provider text,
  provider_message_id text unique,
  attempts integer not null default 0 check (attempts between 0 and 20),
  last_error_code text check (last_error_code is null or char_length(last_error_code) <= 40),
  last_error_message text check (last_error_message is null or char_length(last_error_message) <= 300),
  scheduled_at timestamptz,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz,
  handoff_opened_at timestamptz,
  idempotency_key text unique check (idempotency_key is null or char_length(idempotency_key) <= 200),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint communication_messages_mode_status_chk check (
    (delivery_mode = 'click_to_chat' and status in ('handoff_prepared', 'handoff_opened', 'cancelled'))
    or (delivery_mode = 'api' and status not in ('handoff_prepared', 'handoff_opened')))
);
create index if not exists communication_messages_queue_idx on public.communication_messages (status, scheduled_at, created_at)
  where status = 'queued';
create index if not exists communication_messages_enquiry_idx on public.communication_messages (enquiry_id, created_at desc);
create index if not exists communication_messages_booking_idx on public.communication_messages (booking_id, created_at desc);
create index if not exists communication_messages_user_idx on public.communication_messages (user_id, created_at desc);
alter table public.communication_messages enable row level security;
revoke all on table public.communication_messages from public, anon, authenticated;
grant select on table public.communication_messages to authenticated;
grant all on table public.communication_messages to service_role;
drop policy if exists communication_messages_staff_read on public.communication_messages;
create policy communication_messages_staff_read on public.communication_messages
  for select to authenticated using (public.fn_can_view_ticketing());

create table if not exists public.communication_delivery_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null check (char_length(provider_event_id) between 1 and 200),
  message_id uuid references public.communication_messages(id) on delete set null,
  provider_message_id text,
  status text not null check (status in ('sent', 'delivered', 'read', 'failed', 'unknown')),
  error_code text check (error_code is null or char_length(error_code) <= 40),
  outcome text not null check (outcome in ('applied', 'ignored_older', 'unknown_message')),
  payload_sha256 text check (payload_sha256 is null or payload_sha256 ~ '^[0-9a-f]{64}$'),
  occurred_at timestamptz,
  received_at timestamptz not null default now(),
  unique (provider, provider_event_id)
);
alter table public.communication_delivery_events enable row level security;
revoke all on table public.communication_delivery_events from public, anon, authenticated;
grant select on table public.communication_delivery_events to authenticated;
grant all on table public.communication_delivery_events to service_role;
drop policy if exists communication_delivery_events_staff_read on public.communication_delivery_events;
create policy communication_delivery_events_staff_read on public.communication_delivery_events
  for select to authenticated using (public.fn_can_view_ticketing());

-- ── 5. CONSENT RECORDS AND CONTACT PREFERENCES ───────────────────────────────────
-- Append-only history. 'service' = messages about the customer's own enquiry or booking;
-- 'marketing' = offers. They are separate; marketing is never required for a booking.
create table if not exists public.communication_consent_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  enquiry_id uuid references public.booking_enquiries(id) on delete set null,
  channel text not null check (channel in ('whatsapp', 'email', 'sms', 'phone')),
  purpose text not null check (purpose in ('service', 'marketing')),
  action text not null check (action in ('granted', 'withdrawn')),
  recipient_hash text not null check (recipient_hash ~ '^[0-9a-f]{64}$'),
  recipient_masked text,
  policy_version text check (policy_version is null or policy_version ~ '^[A-Za-z0-9._-]{1,40}$'),
  source text not null check (source in ('booking_form', 'account_settings', 'whatsapp_stop_keyword',
                                         'staff_on_customer_request', 'unsubscribe_link')),
  provider_event_id text unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists communication_consent_events_lookup_idx
  on public.communication_consent_events (recipient_hash, channel, purpose, created_at desc);
alter table public.communication_consent_events enable row level security;
revoke all on table public.communication_consent_events from public, anon, authenticated;
grant select on table public.communication_consent_events to authenticated;
grant all on table public.communication_consent_events to service_role;
drop policy if exists communication_consent_events_read on public.communication_consent_events;
create policy communication_consent_events_read on public.communication_consent_events
  for select to authenticated using (user_id = auth.uid() or public.fn_can_view_ticketing());

create table if not exists public.customer_contact_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferred_channel text check (preferred_channel is null or preferred_channel in ('email', 'whatsapp')),
  whatsapp_e164 text check (whatsapp_e164 is null or whatsapp_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp_service_opt_in boolean not null default false,
  whatsapp_marketing_opt_in boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.customer_contact_preferences enable row level security;
revoke all on table public.customer_contact_preferences from public, anon, authenticated;
grant select on table public.customer_contact_preferences to authenticated;
grant all on table public.customer_contact_preferences to service_role;
drop policy if exists customer_contact_preferences_read on public.customer_contact_preferences;
create policy customer_contact_preferences_read on public.customer_contact_preferences
  for select to authenticated using (user_id = auth.uid() or public.fn_can_view_ticketing());

-- Channel chosen for an enquiry (after "Book Now"). All optional; existing rows stay null.
alter table public.booking_enquiries
  add column if not exists preferred_contact_channel text
    constraint booking_enquiries_contact_channel_chk check (preferred_contact_channel is null or preferred_contact_channel in ('email', 'whatsapp')),
  add column if not exists whatsapp_e164 text
    constraint booking_enquiries_whatsapp_e164_chk check (whatsapp_e164 is null or whatsapp_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  add column if not exists whatsapp_service_consent boolean not null default false,
  add column if not exists whatsapp_marketing_consent boolean not null default false,
  add column if not exists channel_selected_at timestamptz;

-- Only the channel function (or staff) sets these columns. A direct insert by a customer
-- through the step 33 table grant starts with no channel and no consent flags.
create or replace function public.fn_booking_enquiries_channel_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if coalesce(current_setting('anth.via_ticketing_rpc', true), '') <> '1' and not public.fn_can_manage_ticketing() then
    new.preferred_contact_channel := null;
    new.whatsapp_e164 := null;
    new.whatsapp_service_consent := false;
    new.whatsapp_marketing_consent := false;
    new.channel_selected_at := null;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_booking_enquiries_channel_guard on public.booking_enquiries;
create trigger trg_booking_enquiries_channel_guard
  before insert on public.booking_enquiries
  for each row execute procedure public.fn_booking_enquiries_channel_guard();

-- Append-only guards (consent history, provider events).
create or replace function public.fn_communication_append_only()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare
  v_fk text[] := array['user_id', 'enquiry_id', 'message_id', 'created_by'];
begin
  if tg_op = 'UPDATE' and (to_jsonb(new) - v_fk) = (to_jsonb(old) - v_fk) then
    return new;  -- ON DELETE SET NULL maintenance only
  end if;
  raise exception '% is append-only.', tg_table_name using errcode = '42501';
end;
$$;
drop trigger if exists trg_communication_consent_events_append_only on public.communication_consent_events;
create trigger trg_communication_consent_events_append_only
  before update or delete on public.communication_consent_events
  for each row execute procedure public.fn_communication_append_only();
drop trigger if exists trg_communication_delivery_events_append_only on public.communication_delivery_events;
create trigger trg_communication_delivery_events_append_only
  before update or delete on public.communication_delivery_events
  for each row execute procedure public.fn_communication_append_only();

-- Messages: never deleted; a click-to-chat hand-off can never become sent/delivered/read
-- (also a CHECK); provider-confirmed statuses move forward only.
create or replace function public.fn_communication_messages_guard()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
declare
  rank_old integer;
  rank_new integer;
begin
  if tg_op = 'DELETE' then
    raise exception 'Communication history cannot be deleted.' using errcode = '42501';
  end if;
  if new.delivery_mode is distinct from old.delivery_mode or new.template_key is distinct from old.template_key
     or new.audience is distinct from old.audience or new.purpose is distinct from old.purpose
     or new.created_at is distinct from old.created_at then
    raise exception 'A message''s mode, template, audience and purpose cannot change.' using errcode = '42501';
  end if;
  rank_old := case old.status when 'sent' then 2 when 'delivered' then 3 when 'read' then 4 else 0 end;
  rank_new := case new.status when 'sent' then 2 when 'delivered' then 3 when 'read' then 4 else 0 end;
  if rank_old > 0 and rank_new < rank_old and new.status <> 'failed' then
    raise exception 'A provider-confirmed status cannot move backwards (% to %).', old.status, new.status using errcode = '22023';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists trg_communication_messages_guard on public.communication_messages;
create trigger trg_communication_messages_guard
  before update or delete on public.communication_messages
  for each row execute procedure public.fn_communication_messages_guard();

-- ── 6. NOTIFICATIONS (staff and customer, in-app) ─────────────────────────────────
create table if not exists public.staff_notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{2,60}$'),
  severity text not null default 'info' check (severity in ('info', 'action', 'warning', 'critical')),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  body text check (body is null or char_length(body) <= 600),
  permission_module text not null default 'bookings',
  permission_action text not null default 'view',
  target_user_id uuid references auth.users(id) on delete cascade,
  entity_type text check (entity_type is null or entity_type ~ '^[a-z_]{3,40}$'),
  entity_id text check (entity_id is null or char_length(entity_id) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists staff_notifications_created_idx on public.staff_notifications (created_at desc);
create table if not exists public.staff_notification_reads (
  notification_id uuid not null references public.staff_notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (notification_id, user_id)
);
alter table public.staff_notifications enable row level security;
alter table public.staff_notification_reads enable row level security;
revoke all on table public.staff_notifications, public.staff_notification_reads from public, anon, authenticated;
grant select on table public.staff_notifications, public.staff_notification_reads to authenticated;
grant all on table public.staff_notifications, public.staff_notification_reads to service_role;
drop policy if exists staff_notifications_read on public.staff_notifications;
create policy staff_notifications_read on public.staff_notifications
  for select to authenticated using (
    (target_user_id is null and public.has_admin_permission(permission_module, permission_action))
    or (target_user_id = auth.uid() and public.has_admin_role(null)));
drop policy if exists staff_notification_reads_own on public.staff_notification_reads;
create policy staff_notification_reads_own on public.staff_notification_reads
  for select to authenticated using (user_id = auth.uid());

create table if not exists public.customer_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{2,60}$'),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  body text check (body is null or char_length(body) <= 600),
  enquiry_id uuid references public.booking_enquiries(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists customer_notifications_user_idx on public.customer_notifications (user_id, created_at desc);
alter table public.customer_notifications enable row level security;
revoke all on table public.customer_notifications from public, anon, authenticated;
grant select on table public.customer_notifications to authenticated;
grant all on table public.customer_notifications to service_role;
drop policy if exists customer_notifications_own on public.customer_notifications;
create policy customer_notifications_own on public.customer_notifications
  for select to authenticated using (user_id = auth.uid());

-- ── 7. INTERNAL BUILDING BLOCKS (not callable by clients) ───────────────────────
create or replace function public._notify_staff(
  p_kind text, p_title text, p_body text default null, p_severity text default 'info',
  p_entity_type text default null, p_entity_id text default null,
  p_module text default 'bookings', p_action text default 'view', p_target_user uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
begin
  insert into public.staff_notifications (kind, severity, title, body, permission_module, permission_action,
                                          target_user_id, entity_type, entity_id)
  values (p_kind, coalesce(p_severity, 'info'), left(p_title, 160), left(p_body, 600), p_module, p_action,
          p_target_user, p_entity_type, left(p_entity_id, 80))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public._notify_customer(
  p_user uuid, p_kind text, p_title text, p_body text default null,
  p_enquiry_id uuid default null, p_booking_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
begin
  if p_user is null then
    return null;
  end if;
  insert into public.customer_notifications (user_id, kind, title, body, enquiry_id, booking_id)
  values (p_user, p_kind, left(p_title, 160), left(p_body, 600), p_enquiry_id, p_booking_id)
  returning id into v_id;
  return v_id;
end;
$$;

-- Latest consent for a number and purpose.
create or replace function public._whatsapp_consent(p_e164 text, p_purpose text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((
    select e.action = 'granted'
      from public.communication_consent_events e
     where e.recipient_hash = public._recipient_hash(p_e164) and e.channel = 'whatsapp' and e.purpose = p_purpose
     order by e.created_at desc, e.id desc
     limit 1), false);
$$;

create or replace function public._record_consent(
  p_user uuid, p_enquiry uuid, p_channel text, p_purpose text, p_action text, p_recipient text,
  p_policy_version text, p_source text, p_provider_event_id text default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  insert into public.communication_consent_events (user_id, enquiry_id, channel, purpose, action, recipient_hash,
                                                   recipient_masked, policy_version, source, provider_event_id, created_by)
  values (p_user, p_enquiry, p_channel, p_purpose, p_action, public._recipient_hash(p_recipient),
          case when p_channel = 'whatsapp' then public._mask_phone(p_recipient) else null end,
          p_policy_version, p_source, p_provider_event_id, auth.uid())
  on conflict (provider_event_id) do nothing;
end;
$$;

-- Is automated sending possible for this audience right now? (Edge Function secrets are
-- checked by the Edge Function itself.)
create or replace function public._whatsapp_api_ready(p_audience text, p_purpose text default 'transactional')
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce((select b.whatsapp_api_enabled from public.business_invoice_settings b where b.id = 1), false)
     and exists (
       select 1 from public.whatsapp_settings w
        where w.id = 1 and w.phone_number_id is not null and w.graph_api_version is not null
          and case p_audience when 'customer' then w.automated_customer_messages
                              when 'admin' then w.automated_admin_messages
                              when 'trek_lead' then w.automated_lead_messages
                              else false end
          and (p_purpose <> 'marketing' or w.marketing_messages_enabled));
$$;

-- Renders a template with validated values. Returns {text, parameters}.
create or replace function public._render_message(p_template_key text, p_values jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  t public.communication_templates%rowtype;
  v_text text;
  v_var text;
  v_val text;
  v_params jsonb := '[]'::jsonb;
begin
  select * into t from public.communication_templates
   where template_key = p_template_key and channel = 'whatsapp' and is_active
   order by (language = 'en') desc limit 1;
  if not found then
    raise exception 'Message template % is not available.', p_template_key using errcode = 'P0002';
  end if;
  v_text := t.body_text;
  foreach v_var in array t.variables loop
    v_val := public._clean_message_value(p_values ->> v_var);
    if v_val is null then
      raise exception 'Message template % needs a value for %.', p_template_key, v_var using errcode = '22023';
    end if;
    v_text := replace(v_text, '{{' || v_var || '}}', v_val);
    v_params := v_params || to_jsonb(v_val);
  end loop;
  if v_text ~ '\{\{[a-z0-9_]+\}\}' then
    raise exception 'Message template % has a placeholder without a value.', p_template_key using errcode = '22023';
  end if;
  return jsonb_build_object('text', v_text, 'parameters', v_params, 'template_version', t.version,
                            'language', t.language, 'category', t.category, 'audience', t.audience,
                            'approval_status', t.approval_status, 'provider_template_name', t.provider_template_name);
end;
$$;

-- Standard values for a message, read from the database (never from the browser), so
-- amounts, statuses and references cannot be spoofed.
create or replace function public._message_context(p_refs jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v jsonb := '{}'::jsonb;
  e public.booking_enquiries%rowtype;
  b public.bookings%rowtype;
  d public.trek_departures%rowtype;
  l public.trek_lead_profiles%rowtype;
  s record;
  w public.whatsapp_settings%rowtype;
  v_enq uuid := nullif(p_refs ->> 'enquiry_id', '')::uuid;
  v_bk uuid := nullif(p_refs ->> 'booking_id', '')::uuid;
  v_dep uuid := nullif(p_refs ->> 'departure_id', '')::uuid;
  v_lead uuid := nullif(p_refs ->> 'lead_id', '')::uuid;
begin
  select brand_name, support_phone into s from public.site_settings where id = 1;
  select * into w from public.whatsapp_settings where id = 1;
  v := jsonb_build_object('business_name', coalesce(w.business_display_name, s.brand_name, 'Anthariksha Trekkers'),
                          'support_number', s.support_phone,
                          'ticket_link', coalesce(w.public_site_url, 'https://antharikshatrekkers.com') || '/my-bookings');
  if v_enq is not null then
    select * into e from public.booking_enquiries where id = v_enq;
    if found then
      v := v || jsonb_strip_nulls(jsonb_build_object(
        'customer_name', split_part(btrim(e.customer_name), ' ', 1),
        'booking_reference', e.enquiry_ref, 'trek_name', e.trek_name,
        'departure_date', to_char(e.departure_date, 'DD Mon YYYY'),
        'participant_count', e.traveller_count::text, 'coupon_code', e.coupon_code,
        'discount_amount', public._fmt_inr(e.quote_discount_paise), 'final_amount', public._fmt_inr(e.quote_final_paise),
        'contact_channel', coalesce(e.preferred_contact_channel, 'not selected'),
        'booking_status', case e.status when 'new' then 'Received' when 'in_review' then 'Under review'
                                         when 'quoted' then 'Quote shared' when 'converted' then 'Booking created'
                                         when 'closed' then 'Closed' else initcap(e.status) end));
      if v_bk is null and e.converted_booking_id is not null then
        v_bk := e.converted_booking_id;
      end if;
    end if;
  end if;
  if v_bk is not null then
    select * into b from public.bookings where id = v_bk;
    if found then
      v := v || jsonb_strip_nulls(jsonb_build_object(
        'customer_name', split_part(btrim(b.full_name), ' ', 1),
        'booking_reference', coalesce(b.booking_code, b.booking_ref), 'trek_name', coalesce(b.trek_name, v ->> 'trek_name'),
        'departure_date', to_char(b.trek_date, 'DD Mon YYYY'), 'participant_count', b.party_size::text,
        'coupon_code', b.coupon_code, 'final_amount', public._fmt_inr(coalesce(b.total_amount_paise, b.final_amount_paise)),
        'amount_paid', public._fmt_inr(b.total_paid_paise), 'amount_due', public._fmt_inr(b.outstanding_paise),
        'booking_status', initcap(replace(b.status, '_', ' '))));
    end if;
  end if;
  if v_dep is not null then
    select * into d from public.trek_departures where id = v_dep;
    if found then
      v := v || jsonb_strip_nulls(jsonb_build_object(
        'departure_date', to_char(d.departure_date, 'DD Mon YYYY'), 'reporting_time', d.reporting_time,
        'trek_name', coalesce(v ->> 'trek_name', (select t.name from public.treks t where t.id = d.trek_id))));
    end if;
  end if;
  if v_lead is not null then
    select * into l from public.trek_lead_profiles where id = v_lead;
    if found then
      v := v || jsonb_build_object('lead_name', split_part(btrim(l.lead_name), ' ', 1));
    end if;
  end if;
  return v;
end;
$$;

-- Records one WhatsApp message. API mode only when everything is configured and the
-- template is provider-approved; otherwise 'held_disabled' (stored, never sent).
-- Consent: customer messages need service consent (marketing: marketing consent) for the
-- recipient number. Returns the message id (or the existing id for a repeated key).
create or replace function public._queue_whatsapp(
  p_template_key text, p_recipient text, p_refs jsonb default '{}'::jsonb,
  p_extra_values jsonb default '{}'::jsonb, p_idempotency_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_to text := public._e164(p_recipient);
  v_ctx jsonb;
  v_r jsonb;
  v_audience text;
  v_purpose text;
  v_status text;
  v_reason text := null;
  v_id uuid;
begin
  if p_idempotency_key is not null then
    select id into v_id from public.communication_messages where idempotency_key = p_idempotency_key;
    if found then
      return v_id;
    end if;
  end if;
  v_ctx := (coalesce(p_extra_values, '{}'::jsonb) - array['booking_reference', 'final_amount', 'amount_paid', 'amount_due',
                                                            'discount_amount', 'booking_status', 'ticket_link', 'support_number'])
           || (public._message_context(p_refs)
               -- A pickup-specific reporting time from the caller beats the departure's general time.
               - case when coalesce(p_extra_values, '{}'::jsonb) ? 'reporting_time' then 'reporting_time' else '' end);
  v_r := public._render_message(p_template_key, v_ctx);
  v_audience := v_r ->> 'audience';
  v_purpose := case when v_r ->> 'category' = 'marketing' then 'marketing' else 'transactional' end;
  if v_to is null then
    v_status := 'cancelled'; v_reason := 'No valid WhatsApp number';
  elsif v_audience = 'customer' and not public._whatsapp_consent(v_to, case when v_purpose = 'marketing' then 'marketing' else 'service' end) then
    v_status := 'suppressed'; v_reason := 'No WhatsApp consent for this purpose';
  elsif v_r ->> 'approval_status' = 'approved' and v_r ->> 'provider_template_name' is not null
        and public._whatsapp_api_ready(v_audience, v_purpose) then
    v_status := 'queued';
  else
    v_status := 'held_disabled'; v_reason := 'Automated WhatsApp sending is not configured';
  end if;
  insert into public.communication_messages (
    audience, purpose, delivery_mode, template_key, template_version, language, user_id, enquiry_id, booking_id,
    departure_id, lead_id, recipient_e164, recipient_masked, recipient_hash, parameters, rendered_text, status,
    status_reason, provider, idempotency_key, created_by)
  values (
    v_audience, v_purpose, 'api', p_template_key, (v_r ->> 'template_version')::integer, v_r ->> 'language',
    nullif(p_refs ->> 'user_id', '')::uuid, nullif(p_refs ->> 'enquiry_id', '')::uuid, nullif(p_refs ->> 'booking_id', '')::uuid,
    nullif(p_refs ->> 'departure_id', '')::uuid, nullif(p_refs ->> 'lead_id', '')::uuid,
    v_to, public._mask_phone(v_to), public._recipient_hash(v_to), v_r -> 'parameters', v_r ->> 'text', v_status,
    v_reason, 'meta_cloud_api', p_idempotency_key, auth.uid())
  on conflict (idempotency_key) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.communication_messages where idempotency_key = p_idempotency_key;
  end if;
  return v_id;
end;
$$;

-- Queues the same admin alert to every configured admin number.
create or replace function public._queue_whatsapp_admins(p_template_key text, p_refs jsonb, p_key_prefix text,
                                                         p_fallback_values jsonb default '{}'::jsonb)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_num text;
  v_n integer := 0;
begin
  for v_num in select unnest(admin_notification_numbers) from public.whatsapp_settings where id = 1 loop
    perform public._queue_whatsapp(p_template_key, v_num, p_refs, coalesce(p_fallback_values, '{}'::jsonb), p_key_prefix || ':' || v_num);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;

-- Click-to-chat link (a person opens WhatsApp and presses send themselves).
create or replace function public._click_to_chat(p_e164 text, p_text text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select case when public._e164(p_e164) is null then null
              else 'https://wa.me/' || substr(public._e164(p_e164), 2) || '?text=' || public._url_encode(p_text) end;
$$;

-- ── 8. PUBLIC CONTACT CONFIGURATION ───────────────────────────────────────────────
-- What the website needs to show contact options, from one place (no hardcoded numbers).
create or replace function public.get_public_contact_config()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  s record;
  w public.whatsapp_settings%rowtype;
  v_wa text;
begin
  select brand_name, support_phone, whatsapp_phone, contact_email into s from public.site_settings where id = 1;
  select * into w from public.whatsapp_settings where id = 1;
  v_wa := public._e164(s.whatsapp_phone);
  return jsonb_build_object(
    'brand_name', s.brand_name,
    'support_phone', s.support_phone,
    'contact_email', s.contact_email,
    'whatsapp_number', v_wa,
    'whatsapp_click_to_chat_url', case when v_wa is null then null else 'https://wa.me/' || substr(v_wa, 2) end,
    'whatsapp_display_name', coalesce(w.business_display_name, s.brand_name),
    'support_hours', w.support_hours,
    'default_customer_message', w.default_customer_message,
    'whatsapp_api_active', public._whatsapp_api_ready('customer'));
end;
$$;

-- ── 9. CUSTOMER FUNCTIONS ──────────────────────────────────────────────────────────
create or replace function public.customer_get_contact_preferences()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  p public.customer_contact_preferences%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to view your contact preferences.' using errcode = '42501';
  end if;
  select * into p from public.customer_contact_preferences where user_id = auth.uid();
  return jsonb_build_object('preferred_channel', p.preferred_channel, 'whatsapp_number', p.whatsapp_e164,
                            'whatsapp_service_opt_in', coalesce(p.whatsapp_service_opt_in, false),
                            'whatsapp_marketing_opt_in', coalesce(p.whatsapp_marketing_opt_in, false),
                            'updated_at', p.updated_at);
end;
$$;

-- Saves preferences and records each consent change (grant or withdrawal) in the history.
create or replace function public.customer_set_contact_preferences(
  p_preferred_channel text, p_whatsapp_number text, p_service_opt_in boolean, p_marketing_opt_in boolean,
  p_policy_version text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_old public.customer_contact_preferences%rowtype;
  v_to text := public._e164(p_whatsapp_number);
  v_channel text := nullif(btrim(coalesce(p_preferred_channel, '')), '');
  v_service boolean := coalesce(p_service_opt_in, false);
  v_marketing boolean := coalesce(p_marketing_opt_in, false);
  v_version text := nullif(btrim(coalesce(p_policy_version, '')), '');
begin
  if v_uid is null then
    raise exception 'Sign in to change your contact preferences.' using errcode = '42501';
  end if;
  if v_channel is not null and v_channel not in ('email', 'whatsapp') then
    raise exception 'Preferred channel must be email or whatsapp.' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(p_whatsapp_number, '')), '') is not null and v_to is null then
    raise exception 'Enter a valid WhatsApp number with country code (Indian numbers: +91 and 10 digits).' using errcode = '22023';
  end if;
  if (v_channel = 'whatsapp' or v_service or v_marketing) and v_to is null then
    raise exception 'A WhatsApp number is needed for WhatsApp messages.' using errcode = '22023';
  end if;
  if (v_service or v_marketing) and (v_version is null or v_version !~ '^[A-Za-z0-9._-]{1,40}$') then
    raise exception 'The consent notice version is missing.' using errcode = '22023';
  end if;
  select * into v_old from public.customer_contact_preferences where user_id = v_uid;

  -- A changed number: the old number's consents are withdrawn.
  if v_old.whatsapp_e164 is not null and v_old.whatsapp_e164 is distinct from v_to then
    if v_old.whatsapp_service_opt_in then
      perform public._record_consent(v_uid, null, 'whatsapp', 'service', 'withdrawn', v_old.whatsapp_e164, v_version, 'account_settings');
    end if;
    if v_old.whatsapp_marketing_opt_in then
      perform public._record_consent(v_uid, null, 'whatsapp', 'marketing', 'withdrawn', v_old.whatsapp_e164, v_version, 'account_settings');
    end if;
    v_old.whatsapp_service_opt_in := false;
    v_old.whatsapp_marketing_opt_in := false;
  end if;
  if v_to is not null and v_service is distinct from coalesce(v_old.whatsapp_service_opt_in, false) then
    perform public._record_consent(v_uid, null, 'whatsapp', 'service', case when v_service then 'granted' else 'withdrawn' end,
                                   v_to, v_version, 'account_settings');
  end if;
  if v_to is not null and v_marketing is distinct from coalesce(v_old.whatsapp_marketing_opt_in, false) then
    perform public._record_consent(v_uid, null, 'whatsapp', 'marketing', case when v_marketing then 'granted' else 'withdrawn' end,
                                   v_to, v_version, 'account_settings');
  end if;

  insert into public.customer_contact_preferences (user_id, preferred_channel, whatsapp_e164, whatsapp_service_opt_in,
                                                   whatsapp_marketing_opt_in, updated_at)
  values (v_uid, v_channel, v_to, v_service and v_to is not null, v_marketing and v_to is not null, now())
  on conflict (user_id) do update
    set preferred_channel = excluded.preferred_channel, whatsapp_e164 = excluded.whatsapp_e164,
        whatsapp_service_opt_in = excluded.whatsapp_service_opt_in,
        whatsapp_marketing_opt_in = excluded.whatsapp_marketing_opt_in, updated_at = now();
  return public.customer_get_contact_preferences();
end;
$$;

-- Records the channel the customer chose after "Book Now", for an enquiry already saved.
-- WhatsApp: number + service consent are required; marketing consent is optional and
-- defaults to no. Returns, for WhatsApp, a click-to-chat link to the business number with an
-- approved prefilled text. Opening it is a hand-off, not a delivered message.
create or replace function public.customer_set_enquiry_contact_channel(
  p_enquiry_id uuid, p_channel text, p_whatsapp_number text default null,
  p_service_consent boolean default false, p_marketing_consent boolean default false,
  p_consent_version text default null,
  p_notify_staff boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  e public.booking_enquiries%rowtype;
  v_channel text := lower(btrim(coalesce(p_channel, '')));
  v_to text := public._e164(p_whatsapp_number);
  v_version text := nullif(btrim(coalesce(p_consent_version, '')), '');
  v_business text;
  v_render jsonb;
  v_msg uuid := null;
  v_url text := null;
  v_refs jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in to continue with your enquiry.' using errcode = '42501';
  end if;
  select * into e from public.booking_enquiries where id = p_enquiry_id for update;
  if not found or e.user_id is distinct from v_uid then
    raise exception 'Enquiry not found.' using errcode = 'P0002';
  end if;
  if e.status not in ('new', 'in_review', 'quoted') then
    raise exception 'This enquiry is already %; contact us to change how we reach you.', e.status using errcode = '22023';
  end if;
  if v_channel not in ('email', 'whatsapp') then
    raise exception 'Choose WhatsApp or email.' using errcode = '22023';
  end if;
  if v_channel = 'whatsapp' then
    if v_to is null then
      raise exception 'Enter a valid WhatsApp number with country code (Indian numbers: +91 and 10 digits).' using errcode = '22023';
    end if;
    if not coalesce(p_service_consent, false) then
      raise exception 'Please agree to receive messages about this enquiry on WhatsApp, or choose email.' using errcode = '22023';
    end if;
    if v_version is null or v_version !~ '^[A-Za-z0-9._-]{1,40}$' then
      raise exception 'The consent notice version is missing.' using errcode = '22023';
    end if;
  end if;
  if coalesce(p_marketing_consent, false) and (v_to is null or v_version is null) then
    raise exception 'Marketing messages on WhatsApp need a WhatsApp number and the consent notice version.' using errcode = '22023';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  update public.booking_enquiries
     set preferred_contact_channel = v_channel,
         whatsapp_e164 = case when v_channel = 'whatsapp' or coalesce(p_marketing_consent, false) then v_to else whatsapp_e164 end,
         whatsapp_service_consent = (v_channel = 'whatsapp'),
         whatsapp_marketing_consent = coalesce(p_marketing_consent, false) and v_to is not null,
         channel_selected_at = now()
   where id = e.id;
  perform set_config('anth.via_ticketing_rpc', '', true);

  if v_channel = 'whatsapp' and not public._whatsapp_consent(v_to, 'service') then
    perform public._record_consent(v_uid, e.id, 'whatsapp', 'service', 'granted', v_to, v_version, 'booking_form');
  end if;
  if coalesce(p_marketing_consent, false) and v_to is not null and not public._whatsapp_consent(v_to, 'marketing') then
    perform public._record_consent(v_uid, e.id, 'whatsapp', 'marketing', 'granted', v_to, v_version, 'booking_form');
  end if;

  v_refs := jsonb_build_object('enquiry_id', e.id, 'user_id', v_uid);
  if coalesce(p_notify_staff, true) then
  perform public._notify_staff(
    case when v_channel = 'whatsapp' then 'customer_selected_whatsapp' else 'customer_selected_email' end,
    format('Enquiry %s: customer chose %s', e.enquiry_ref, v_channel),
    format('%s, %s participant(s).', e.trek_name, e.traveller_count), 'action', 'booking_enquiries', e.id::text);
  perform public._queue_whatsapp_admins(
    case when v_channel = 'whatsapp' then 'admin_customer_selected_whatsapp' else 'admin_customer_selected_email' end,
    v_refs, 'channel:' || e.id::text);
  end if;

  if v_channel = 'whatsapp' then
    perform public._queue_whatsapp('customer_enquiry_ack', v_to, v_refs, '{}'::jsonb, 'ack:' || e.id::text);
    select whatsapp_phone into v_business from public.site_settings where id = 1;
    v_render := public._render_message('customer_enquiry_whatsapp_handoff', public._message_context(v_refs));
    v_url := public._click_to_chat(v_business, v_render ->> 'text');
    if v_url is not null then
      insert into public.communication_messages (audience, purpose, delivery_mode, template_key, template_version, language,
        user_id, enquiry_id, recipient_e164, recipient_masked, recipient_hash, parameters, rendered_text, status, created_by)
      values ('business', 'service', 'click_to_chat', 'customer_enquiry_whatsapp_handoff', (v_render ->> 'template_version')::integer,
        v_render ->> 'language', v_uid, e.id, public._e164(v_business), public._mask_phone(public._e164(v_business)),
        public._recipient_hash(public._e164(v_business)), v_render -> 'parameters', v_render ->> 'text', 'handoff_prepared', v_uid)
      returning id into v_msg;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'channel', v_channel,
    'whatsapp', case when v_channel = 'whatsapp' then jsonb_build_object(
      'click_to_chat_url', v_url, 'prefilled_text', v_render ->> 'text', 'handoff_message_id', v_msg,
      'note', 'Opening WhatsApp hands the conversation to you; it is not a delivered message.') else null end,
    'email', case when v_channel = 'email' then jsonb_build_object(
      'send_acknowledgement_via', 'admin-secure-ops action customer_enquiry_notify') else null end);
end;
$$;

-- The customer opened the click-to-chat link. Recorded as a hand-off only.
create or replace function public.customer_record_whatsapp_handoff(p_message_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  m public.communication_messages%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  select * into m from public.communication_messages where id = p_message_id for update;
  if not found or m.user_id is distinct from auth.uid() or m.delivery_mode <> 'click_to_chat' then
    raise exception 'Hand-off not found.' using errcode = 'P0002';
  end if;
  if m.status = 'handoff_prepared' then
    update public.communication_messages set status = 'handoff_opened', handoff_opened_at = now() where id = m.id;
    if m.enquiry_id is not null then
      perform set_config('anth.via_ticketing_rpc', '1', true);
      update public.booking_enquiries set whatsapp_opened_at = coalesce(whatsapp_opened_at, now()) where id = m.enquiry_id;
      perform set_config('anth.via_ticketing_rpc', '', true);
    end if;
  end if;
  return jsonb_build_object('ok', true, 'status', 'handoff_opened', 'delivered', false);
end;
$$;

create or replace function public.customer_list_notifications(p_limit integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body,
                                               'booking_id', n.booking_id, 'enquiry_id', n.enquiry_id,
                                               'read', n.read_at is not null, 'created_at', n.created_at)
                            order by n.created_at desc), '[]'::jsonb)
    from (select * from public.customer_notifications
           where user_id = auth.uid() order by created_at desc
           limit least(greatest(coalesce(p_limit, 30), 1), 100)) n;
$$;

create or replace function public.customer_mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_n integer;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  update public.customer_notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any(p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ── 10. STAFF FUNCTIONS ────────────────────────────────────────────────────────────
create or replace function public.admin_list_staff_notifications(p_unread_only boolean default false, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.has_admin_role(null) then
    raise exception 'Staff access required.' using errcode = '42501';
  end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'severity', n.severity, 'title', n.title,
             'body', n.body, 'entity_type', n.entity_type, 'entity_id', n.entity_id, 'created_at', n.created_at,
             'read', r.read_at is not null) order by n.created_at desc), '[]'::jsonb)
      from (select * from public.staff_notifications sn
             where ((sn.target_user_id is null and public.has_admin_permission(sn.permission_module, sn.permission_action))
                    or sn.target_user_id = auth.uid())
               and (not coalesce(p_unread_only, false) or not exists (
                     select 1 from public.staff_notification_reads x where x.notification_id = sn.id and x.user_id = auth.uid()))
             order by sn.created_at desc
             limit least(greatest(coalesce(p_limit, 50), 1), 200)) n
      left join public.staff_notification_reads r on r.notification_id = n.id and r.user_id = auth.uid());
end;
$$;

create or replace function public.admin_mark_staff_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_n integer;
begin
  if not public.has_admin_role(null) then
    raise exception 'Staff access required.' using errcode = '42501';
  end if;
  insert into public.staff_notification_reads (notification_id, user_id)
  select sn.id, auth.uid() from public.staff_notifications sn
   where (p_ids is null or sn.id = any(p_ids))
     and ((sn.target_user_id is null and public.has_admin_permission(sn.permission_module, sn.permission_action))
          or sn.target_user_id = auth.uid())
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

create or replace function public.admin_get_whatsapp_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  w public.whatsapp_settings%rowtype;
begin
  if not public._can_manage_communications() then
    raise exception 'Only an administrator with MFA can view WhatsApp settings.' using errcode = '42501';
  end if;
  select * into w from public.whatsapp_settings where id = 1;
  return to_jsonb(w) || jsonb_build_object(
    'master_switch_whatsapp_api_enabled', coalesce((select whatsapp_api_enabled from public.business_invoice_settings where id = 1), false),
    'public_click_to_chat_number', (select public._e164(whatsapp_phone) from public.site_settings where id = 1),
    'templates_by_status', (select coalesce(jsonb_object_agg(approval_status, n), '{}'::jsonb)
                              from (select approval_status, count(*) n from public.communication_templates group by approval_status) s),
    'secrets_note', 'The access token, app secret and webhook verify token are Edge Function secrets and are never stored here.');
end;
$$;

-- Saves provider configuration (no secrets). Turning on automated sending is audited and
-- needs a super admin with step-up.
create or replace function public.admin_save_whatsapp_settings(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  w public.whatsapp_settings%rowtype;
  v_nums text[];
  v_num text;
  v_enable_any boolean;
  v_master boolean;
begin
  if not public._can_manage_communications() then
    raise exception 'Only an administrator with MFA can change WhatsApp settings.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'Settings are missing.' using errcode = '22023';
  end if;
  if p ? 'access_token' or p ? 'app_secret' or p ? 'verify_token' then
    raise exception 'Secrets must be set as Edge Function secrets, never saved in the database.' using errcode = '22023';
  end if;
  select * into w from public.whatsapp_settings where id = 1 for update;
  if jsonb_typeof(p -> 'admin_notification_numbers') = 'array' then
    v_nums := '{}';
    for v_num in select jsonb_array_elements_text(p -> 'admin_notification_numbers') loop
      if public._e164(v_num) is null then
        raise exception 'Admin notification number % is not a valid WhatsApp number.', public._mask_phone(v_num) using errcode = '22023';
      end if;
      v_nums := array_append(v_nums, public._e164(v_num));
    end loop;
  end if;
  v_master := coalesce((p ->> 'whatsapp_api_enabled')::boolean,
                       (select whatsapp_api_enabled from public.business_invoice_settings where id = 1));
  -- Switching anything ON needs a super admin; switching off or editing text does not.
  v_enable_any := coalesce((p ->> 'automated_customer_messages')::boolean, false)
               or coalesce((p ->> 'automated_admin_messages')::boolean, false)
               or coalesce((p ->> 'automated_lead_messages')::boolean, false)
               or coalesce((p ->> 'marketing_messages_enabled')::boolean, false)
               or coalesce((p ->> 'whatsapp_api_enabled')::boolean, false);
  if v_enable_any and not public.has_admin_role(array['super_admin']) then
    raise exception 'Only a super admin can switch on automated WhatsApp messages.' using errcode = '42501';
  end if;
  if (p ? 'business_number_e164') and nullif(p ->> 'business_number_e164', '') is not null and public._e164(p ->> 'business_number_e164') is null then
    raise exception 'The business WhatsApp number is not valid.' using errcode = '22023';
  end if;

  update public.whatsapp_settings set
    business_display_name = case when p ? 'business_display_name' then nullif(btrim(p ->> 'business_display_name'), '') else business_display_name end,
    business_number_e164 = case when p ? 'business_number_e164' then public._e164(p ->> 'business_number_e164') else business_number_e164 end,
    support_hours = case when p ? 'support_hours' then nullif(btrim(p ->> 'support_hours'), '') else support_hours end,
    default_customer_message = case when p ? 'default_customer_message' then nullif(btrim(p ->> 'default_customer_message'), '') else default_customer_message end,
    admin_notification_numbers = coalesce(v_nums, admin_notification_numbers),
    phone_number_id = case when p ? 'phone_number_id' then nullif(btrim(p ->> 'phone_number_id'), '') else phone_number_id end,
    business_account_id = case when p ? 'business_account_id' then nullif(btrim(p ->> 'business_account_id'), '') else business_account_id end,
    graph_api_version = case when p ? 'graph_api_version' then nullif(btrim(p ->> 'graph_api_version'), '') else graph_api_version end,
    default_language = coalesce(nullif(btrim(p ->> 'default_language'), ''), default_language),
    public_site_url = coalesce(nullif(btrim(p ->> 'public_site_url'), ''), public_site_url),
    automated_customer_messages = coalesce((p ->> 'automated_customer_messages')::boolean, automated_customer_messages),
    automated_admin_messages = coalesce((p ->> 'automated_admin_messages')::boolean, automated_admin_messages),
    automated_lead_messages = coalesce((p ->> 'automated_lead_messages')::boolean, automated_lead_messages),
    marketing_messages_enabled = coalesce((p ->> 'marketing_messages_enabled')::boolean, marketing_messages_enabled),
    updated_by = auth.uid(), updated_at = now()
  where id = 1;
  if p ? 'whatsapp_api_enabled' then
    update public.business_invoice_settings set whatsapp_api_enabled = v_master, updated_at = now() where id = 1;
  end if;
  perform public._audit('whatsapp.settings_saved', 'whatsapp_settings', '1', 'success',
    jsonb_build_object('fields', (select jsonb_agg(k) from jsonb_object_keys(p) k),
                       'master_switch', v_master, 'admin_numbers', coalesce(cardinality(v_nums), cardinality(w.admin_notification_numbers))));
  return public.admin_get_whatsapp_settings();
end;
$$;

create or replace function public.admin_list_communication_templates(p_audience text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Booking view permission required.' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(to_jsonb(t) - 'updated_by' order by t.audience, t.template_key), '[]'::jsonb)
            from public.communication_templates t where p_audience is null or t.audience = p_audience);
end;
$$;

-- Creates or updates a template. Changing the text or variables resets provider approval
-- to 'draft' (an approval belongs to the exact submitted text).
create or replace function public.admin_save_communication_template(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_key text := nullif(btrim(coalesce(p ->> 'template_key', '')), '');
  v_lang text := coalesce(nullif(btrim(p ->> 'language'), ''), 'en');
  t public.communication_templates%rowtype;
  v_body text;
  v_vars text[];
  v_found text[];
  v_status text;
  v_changed boolean;
begin
  if not public._can_manage_communications() then
    raise exception 'Only an administrator with MFA can change message templates.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if v_key is null then
    raise exception 'template_key is required.' using errcode = '22023';
  end if;
  select * into t from public.communication_templates where template_key = v_key and channel = 'whatsapp' and language = v_lang for update;
  v_body := coalesce(p ->> 'body_text', t.body_text);
  if jsonb_typeof(p -> 'variables') = 'array' then
    select coalesce(array_agg(x), '{}') into v_vars from jsonb_array_elements_text(p -> 'variables') x;
  else
    v_vars := coalesce(t.variables, '{}');
  end if;
  select coalesce(array_agg(distinct m[1]), '{}') into v_found from regexp_matches(coalesce(v_body, ''), '\{\{([a-z0-9_]+)\}\}', 'g') m;
  if (select coalesce(array_agg(x order by x), '{}') from unnest(v_found) x)
     is distinct from (select coalesce(array_agg(distinct x order by x), '{}') from unnest(v_vars) x) then
    raise exception 'The placeholders in the text must match the variables list exactly.' using errcode = '22023';
  end if;
  v_status := coalesce(nullif(btrim(p ->> 'approval_status'), ''), t.approval_status, 'draft');
  v_changed := t.id is not null and (v_body is distinct from t.body_text or v_vars is distinct from t.variables);
  if v_changed then
    v_status := 'draft';
  end if;
  if v_status = 'approved' and coalesce(nullif(btrim(p ->> 'provider_template_name'), ''), t.provider_template_name) is null then
    raise exception 'An approved template needs the provider template name.' using errcode = '22023';
  end if;
  if t.id is null then
    insert into public.communication_templates (template_key, language, audience, category, title, body_text, variables,
                                                provider_template_name, approval_status, is_active, notes, updated_by)
    values (v_key, v_lang, p ->> 'audience', p ->> 'category', coalesce(p ->> 'title', v_key), v_body, v_vars,
            nullif(btrim(p ->> 'provider_template_name'), ''), v_status, coalesce((p ->> 'is_active')::boolean, true),
            nullif(btrim(p ->> 'notes'), ''), auth.uid())
    returning * into t;
  else
    update public.communication_templates set
      category = coalesce(nullif(btrim(p ->> 'category'), ''), category),
      title = coalesce(nullif(btrim(p ->> 'title'), ''), title),
      body_text = v_body, variables = v_vars,
      provider_template_name = case when p ? 'provider_template_name' then nullif(btrim(p ->> 'provider_template_name'), '') else provider_template_name end,
      approval_status = v_status,
      is_active = coalesce((p ->> 'is_active')::boolean, is_active),
      notes = case when p ? 'notes' then nullif(btrim(p ->> 'notes'), '') else notes end,
      version = version + case when v_changed then 1 else 0 end,
      updated_by = auth.uid(), updated_at = now()
    where id = t.id
    returning * into t;
  end if;
  perform public._audit('whatsapp.template_saved', 'communication_templates', t.id::text, 'success',
    jsonb_build_object('template_key', t.template_key, 'approval_status', t.approval_status, 'version', t.version,
                       'text_changed', v_changed));
  return to_jsonb(t) - 'updated_by';
end;
$$;

-- Staff prepare a WhatsApp message to a customer or Trek Lead. Values come from the database;
-- staff may only add free-text values (for example support_message). API mode when it is
-- ready; otherwise a click-to-chat link for the staff member to send from the business app.
create or replace function public.admin_prepare_whatsapp_message(
  p_template_key text, p_refs jsonb, p_extra_values jsonb default '{}'::jsonb, p_consent_override_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_refs jsonb := coalesce(p_refs, '{}'::jsonb);
  v_audience text;
  v_category text;
  v_to text;
  v_ctx jsonb;
  v_r jsonb;
  v_api_id uuid;
  v_status text;
  v_id uuid;
  v_reason text := nullif(btrim(coalesce(p_consent_override_reason, '')), '');
  e public.booking_enquiries%rowtype;
  b public.bookings%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking permission required.' using errcode = '42501';
  end if;
  select audience, category into v_audience, v_category from public.communication_templates
   where template_key = p_template_key and channel = 'whatsapp' and is_active order by (language = 'en') desc limit 1;
  if v_audience is null then
    raise exception 'Message template % is not available.', p_template_key using errcode = 'P0002';
  end if;
  if v_audience not in ('customer', 'trek_lead') then
    raise exception 'Staff messages go to customers or Trek Leads.' using errcode = '22023';
  end if;

  if v_audience = 'customer' then
    if v_refs ? 'enquiry_id' then
      select * into e from public.booking_enquiries where id = (v_refs ->> 'enquiry_id')::uuid;
      v_to := coalesce(e.whatsapp_e164, public._e164(e.contact_phone));
      v_refs := v_refs || jsonb_build_object('user_id', e.user_id);
    end if;
    if v_refs ? 'booking_id' then
      select * into b from public.bookings where id = (v_refs ->> 'booking_id')::uuid;
      v_to := coalesce(v_to, (select p.whatsapp_e164 from public.customer_contact_preferences p where p.user_id = b.user_id),
                       public._e164(b.phone));
      v_refs := v_refs || jsonb_build_object('user_id', b.user_id);
    end if;
  else
    select public._e164(l.lead_phone) into v_to from public.trek_lead_profiles l where l.id = nullif(v_refs ->> 'lead_id', '')::uuid;
  end if;
  if v_to is null then
    raise exception 'No valid WhatsApp number is on record for this recipient.' using errcode = '22023';
  end if;
  if v_audience = 'customer' then
    if v_category = 'marketing' and not public._whatsapp_consent(v_to, 'marketing') then
      raise exception 'This customer has not agreed to marketing messages on WhatsApp.' using errcode = '42501';
    end if;
    if v_category <> 'marketing' and not public._whatsapp_consent(v_to, 'service') and v_reason is null then
      raise exception 'This customer has not chosen WhatsApp. Give a reason (for example "customer asked by phone") to message them anyway.'
        using errcode = '22023';
    end if;
  end if;

  v_ctx := (coalesce(p_extra_values, '{}'::jsonb) - array['booking_reference', 'final_amount', 'amount_paid', 'amount_due',
                                                            'discount_amount', 'booking_status', 'ticket_link', 'support_number'])
           || (public._message_context(v_refs)
               - case when coalesce(p_extra_values, '{}'::jsonb) ? 'reporting_time' then 'reporting_time' else '' end);
  v_r := public._render_message(p_template_key, v_ctx);

  if v_r ->> 'approval_status' = 'approved' and v_r ->> 'provider_template_name' is not null
     and public._whatsapp_api_ready(v_audience, case when v_category = 'marketing' then 'marketing' else 'transactional' end)
     and (v_audience <> 'customer' or public._whatsapp_consent(v_to, case when v_category = 'marketing' then 'marketing' else 'service' end)) then
    v_api_id := public._queue_whatsapp(p_template_key, v_to, v_refs, p_extra_values, null);
    select status into v_status from public.communication_messages where id = v_api_id;
    perform public._audit('whatsapp.message_queued', 'communication_messages', v_api_id::text, 'success',
      jsonb_build_object('template_key', p_template_key, 'recipient', public._mask_phone(v_to)));
    return jsonb_build_object('ok', true, 'mode', 'api', 'message_id', v_api_id, 'status', v_status);
  end if;

  insert into public.communication_messages (audience, purpose, delivery_mode, template_key, template_version, language,
    user_id, enquiry_id, booking_id, departure_id, lead_id, recipient_e164, recipient_masked, recipient_hash,
    parameters, rendered_text, status, status_reason, created_by)
  values (v_audience, case when v_category = 'marketing' then 'marketing' else 'transactional' end, 'click_to_chat',
    p_template_key, (v_r ->> 'template_version')::integer, v_r ->> 'language',
    nullif(v_refs ->> 'user_id', '')::uuid, nullif(v_refs ->> 'enquiry_id', '')::uuid, nullif(v_refs ->> 'booking_id', '')::uuid,
    nullif(v_refs ->> 'departure_id', '')::uuid, nullif(v_refs ->> 'lead_id', '')::uuid,
    v_to, public._mask_phone(v_to), public._recipient_hash(v_to), v_r -> 'parameters', v_r ->> 'text', 'handoff_prepared',
    case when v_reason is not null then 'Sent without recorded WhatsApp consent: ' || left(v_reason, 200) else null end, auth.uid())
  returning id into v_id;
  perform public._audit('whatsapp.handoff_prepared', 'communication_messages', v_id::text, 'success',
    jsonb_build_object('template_key', p_template_key, 'recipient', public._mask_phone(v_to), 'consent_override', v_reason is not null));
  return jsonb_build_object('ok', true, 'mode', 'click_to_chat', 'message_id', v_id,
    'click_to_chat_url', public._click_to_chat(v_to, v_r ->> 'text'), 'text', v_r ->> 'text',
    'note', 'Opening WhatsApp is recorded as a hand-off, not as a delivered message.');
end;
$$;

create or replace function public.admin_record_whatsapp_handoff(p_message_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking permission required.' using errcode = '42501';
  end if;
  update public.communication_messages set status = 'handoff_opened', handoff_opened_at = now()
   where id = p_message_id and delivery_mode = 'click_to_chat' and status = 'handoff_prepared' and created_by = auth.uid();
  if not found then
    raise exception 'Hand-off not found (only the staff member who prepared it can mark it opened).' using errcode = 'P0002';
  end if;
  return jsonb_build_object('ok', true, 'status', 'handoff_opened', 'delivered', false);
end;
$$;

-- One timeline per customer, enquiry or booking: WhatsApp messages and booking emails.
create or replace function public.admin_communication_history(
  p_user_id uuid default null, p_enquiry_id uuid default null, p_booking_id uuid default null, p_limit integer default 100
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Booking view permission required.' using errcode = '42501';
  end if;
  if p_user_id is null and p_enquiry_id is null and p_booking_id is null then
    raise exception 'Give a customer, enquiry or booking.' using errcode = '22023';
  end if;
  return (
    select coalesce(jsonb_agg(x order by (x ->> 'at') desc), '[]'::jsonb) from (
     select x from (
      select jsonb_build_object('channel', 'whatsapp', 'id', m.id, 'at', m.created_at, 'audience', m.audience,
               'template_key', m.template_key, 'mode', m.delivery_mode, 'status', m.status, 'reason', m.status_reason,
               'recipient', m.recipient_masked, 'text', m.rendered_text, 'sent_at', m.sent_at,
               'delivered_at', m.delivered_at, 'read_at', m.read_at, 'handoff_opened_at', m.handoff_opened_at) x
        from public.communication_messages m
       where (p_user_id is not null and m.user_id = p_user_id)
          or (p_enquiry_id is not null and m.enquiry_id = p_enquiry_id)
          or (p_booking_id is not null and m.booking_id = p_booking_id)
      union all
      select jsonb_build_object('channel', 'email', 'id', ev.id, 'at', ev.created_at, 'audience', 'customer',
               'template_key', ev.template_key, 'mode', 'smtp', 'status', ev.status, 'recipient', ev.recipient_masked,
               'subject', ev.subject, 'sent_at', ev.sent_at, 'attempts', ev.attempt_count)
        from public.email_events ev
       where (p_user_id is not null and ev.user_id = p_user_id)
          or (p_enquiry_id is not null and ev.enquiry_id = p_enquiry_id)
          or (p_booking_id is not null and ev.booking_id = p_booking_id)
     ) u
     order by (x ->> 'at') desc
     limit least(greatest(coalesce(p_limit, 100), 1), 500)) s);
end;
$$;

-- ── 11. SERVICE FUNCTIONS (Edge Function only: service_role) ─────────────────────
create or replace function public.svc_whatsapp_claim(p_limit integer default 20)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  w public.whatsapp_settings%rowtype;
  v_out jsonb := '[]'::jsonb;
  m record;
begin
  if not coalesce((select whatsapp_api_enabled from public.business_invoice_settings where id = 1), false) then
    return jsonb_build_object('enabled', false, 'messages', '[]'::jsonb);
  end if;
  select * into w from public.whatsapp_settings where id = 1;
  for m in
    select cm.id from public.communication_messages cm
     where cm.status = 'queued' and cm.delivery_mode = 'api' and (cm.scheduled_at is null or cm.scheduled_at <= now())
     order by cm.created_at
     limit least(greatest(coalesce(p_limit, 20), 1), 100)
     for update skip locked
  loop
    update public.communication_messages cm set status = 'sending', attempts = attempts + 1
     where cm.id = m.id;
    v_out := v_out || (select jsonb_build_object('id', cm.id, 'to', cm.recipient_e164, 'language', cm.language,
                                 'template_name', t.provider_template_name, 'parameters', cm.parameters, 'audience', cm.audience,
                                 'purpose', cm.purpose)
                         from public.communication_messages cm
                         join public.communication_templates t on t.template_key = cm.template_key and t.channel = 'whatsapp'
                                                               and t.language = cm.language
                        where cm.id = m.id);
  end loop;
  return jsonb_build_object('enabled', true, 'phone_number_id', w.phone_number_id, 'graph_api_version', w.graph_api_version,
                            'messages', v_out);
end;
$$;

create or replace function public.svc_whatsapp_mark_sent(p_message_id uuid, p_provider_message_id text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if p_provider_message_id is null or char_length(p_provider_message_id) not between 4 and 200 then
    raise exception 'Invalid provider message id.' using errcode = '22023';
  end if;
  update public.communication_messages
     set status = 'sent', provider_message_id = p_provider_message_id, sent_at = coalesce(sent_at, now()),
         last_error_code = null, last_error_message = null
   where id = p_message_id and status = 'sending';
  return jsonb_build_object('ok', found);
end;
$$;

create or replace function public.svc_whatsapp_mark_failed(p_message_id uuid, p_error_code text, p_error_message text, p_retryable boolean)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_attempts integer;
begin
  select attempts into v_attempts from public.communication_messages where id = p_message_id and status = 'sending' for update;
  if not found then
    return jsonb_build_object('ok', false);
  end if;
  if coalesce(p_retryable, false) and v_attempts < 5 then
    update public.communication_messages
       set status = 'queued', scheduled_at = now() + make_interval(mins => v_attempts * v_attempts),
           last_error_code = left(p_error_code, 40), last_error_message = left(p_error_message, 300)
     where id = p_message_id;
    return jsonb_build_object('ok', true, 'status', 'queued', 'retry_in_minutes', v_attempts * v_attempts);
  end if;
  update public.communication_messages
     set status = 'failed', failed_at = now(), last_error_code = left(p_error_code, 40), last_error_message = left(p_error_message, 300)
   where id = p_message_id;
  return jsonb_build_object('ok', true, 'status', 'failed');
end;
$$;

-- Status callbacks from the provider (only after the Edge Function verified the signature).
-- Idempotent per provider event id; statuses only move forward.
create or replace function public.svc_whatsapp_record_status(
  p_provider_event_id text, p_provider_message_id text, p_status text, p_error_code text default null,
  p_payload_sha256 text default null, p_occurred_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  m public.communication_messages%rowtype;
  v_status text := case when p_status in ('sent', 'delivered', 'read', 'failed') then p_status else 'unknown' end;
  v_rank_old integer;
  v_rank_new integer;
  v_outcome text;
  v_ins uuid;
begin
  select * into m from public.communication_messages where provider_message_id = p_provider_message_id for update;
  if not found then
    v_outcome := 'unknown_message';
  else
    v_rank_old := case m.status when 'sent' then 2 when 'delivered' then 3 when 'read' then 4 when 'failed' then 5 else 1 end;
    v_rank_new := case v_status when 'sent' then 2 when 'delivered' then 3 when 'read' then 4 when 'failed' then 5 else 0 end;
    v_outcome := case when v_rank_new > v_rank_old then 'applied' else 'ignored_older' end;
  end if;
  insert into public.communication_delivery_events (provider, provider_event_id, message_id, provider_message_id, status,
                                                    error_code, outcome, payload_sha256, occurred_at)
  values ('meta_cloud_api', p_provider_event_id, m.id, p_provider_message_id, v_status, left(p_error_code, 40), v_outcome,
          p_payload_sha256, p_occurred_at)
  on conflict (provider, provider_event_id) do nothing
  returning id into v_ins;
  if v_ins is null then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;
  if v_outcome = 'applied' then
    update public.communication_messages set
      status = v_status,
      sent_at = case when v_status in ('sent', 'delivered', 'read') then coalesce(sent_at, p_occurred_at, now()) else sent_at end,
      delivered_at = case when v_status in ('delivered', 'read') then coalesce(delivered_at, p_occurred_at, now()) else delivered_at end,
      read_at = case when v_status = 'read' then coalesce(p_occurred_at, now()) else read_at end,
      failed_at = case when v_status = 'failed' then coalesce(p_occurred_at, now()) else failed_at end,
      last_error_code = case when v_status = 'failed' then left(p_error_code, 40) else last_error_code end
    where id = m.id;
  end if;
  return jsonb_build_object('ok', true, 'outcome', v_outcome);
end;
$$;

-- A customer replied STOP (or similar): marketing consent is withdrawn for that number.
-- Message content is not stored.
create or replace function public.svc_whatsapp_record_opt_out(p_from text, p_provider_event_id text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_from text := public._e164(p_from);
begin
  if v_from is null or p_provider_event_id is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  perform public._record_consent(null, null, 'whatsapp', 'marketing', 'withdrawn', v_from, null,
                                 'whatsapp_stop_keyword', 'optout:' || left(p_provider_event_id, 180));
  update public.customer_contact_preferences set whatsapp_marketing_opt_in = false, updated_at = now()
   where whatsapp_e164 = v_from and whatsapp_marketing_opt_in;
  update public.communication_messages set status = 'suppressed', status_reason = 'Recipient opted out of marketing'
   where recipient_hash = public._recipient_hash(v_from) and purpose = 'marketing' and status in ('queued', 'held_disabled');
  return jsonb_build_object('ok', true);
end;
$$;

-- Retention: removes message text and full numbers after the retention period, keeping the
-- masked number, hash, template and statuses as the record. Run by a scheduled job.
create or replace function public.svc_purge_communication_content(p_older_than_days integer default 365)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_n integer;
begin
  if p_older_than_days is null or p_older_than_days < 30 then
    raise exception 'Retention must be at least 30 days.' using errcode = '22023';
  end if;
  update public.communication_messages set rendered_text = null, recipient_e164 = null, parameters = '[]'::jsonb
   where created_at < now() - make_interval(days => p_older_than_days)
     and (rendered_text is not null or recipient_e164 is not null)
     and status not in ('queued', 'sending');
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ── 12. GRANTS ──────────────────────────────────────────────────────────────────────
revoke all on function
  public._e164(text), public._mask_phone(text), public._recipient_hash(text), public._url_encode(text),
  public._fmt_inr(bigint), public._clean_message_value(text), public._click_to_chat(text, text)
  from public, anon, authenticated;
grant execute on function
  public._e164(text), public._mask_phone(text), public._recipient_hash(text), public._url_encode(text),
  public._fmt_inr(bigint), public._clean_message_value(text), public._click_to_chat(text, text)
  to service_role;
revoke all on function
  public._notify_staff(text, text, text, text, text, text, text, text, uuid),
  public._notify_customer(uuid, text, text, text, uuid, uuid),
  public._whatsapp_consent(text, text),
  public._record_consent(uuid, uuid, text, text, text, text, text, text, text),
  public._whatsapp_api_ready(text, text),
  public._render_message(text, jsonb), public._message_context(jsonb),
  public._queue_whatsapp(text, text, jsonb, jsonb, text), public._queue_whatsapp_admins(text, jsonb, text, jsonb),
  public.fn_communication_append_only(), public.fn_communication_messages_guard(),
  public.fn_booking_enquiries_channel_guard()
  from public, anon, authenticated;
revoke all on function public._can_manage_communications() from public, anon;
grant execute on function public._can_manage_communications() to authenticated, service_role;

revoke all on function public.get_public_contact_config() from public;
grant execute on function public.get_public_contact_config() to anon, authenticated, service_role;

revoke all on function
  public.customer_get_contact_preferences(), public.customer_set_contact_preferences(text, text, boolean, boolean, text),
  public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean),
  public.customer_record_whatsapp_handoff(uuid), public.customer_list_notifications(integer),
  public.customer_mark_notifications_read(uuid[]),
  public.admin_list_staff_notifications(boolean, integer), public.admin_mark_staff_notifications_read(uuid[]),
  public.admin_get_whatsapp_settings(), public.admin_save_whatsapp_settings(jsonb),
  public.admin_list_communication_templates(text), public.admin_save_communication_template(jsonb),
  public.admin_prepare_whatsapp_message(text, jsonb, jsonb, text), public.admin_record_whatsapp_handoff(uuid),
  public.admin_communication_history(uuid, uuid, uuid, integer)
  from public, anon;
grant execute on function
  public.customer_get_contact_preferences(), public.customer_set_contact_preferences(text, text, boolean, boolean, text),
  public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean),
  public.customer_record_whatsapp_handoff(uuid), public.customer_list_notifications(integer),
  public.customer_mark_notifications_read(uuid[]),
  public.admin_list_staff_notifications(boolean, integer), public.admin_mark_staff_notifications_read(uuid[]),
  public.admin_get_whatsapp_settings(), public.admin_save_whatsapp_settings(jsonb),
  public.admin_list_communication_templates(text), public.admin_save_communication_template(jsonb),
  public.admin_prepare_whatsapp_message(text, jsonb, jsonb, text), public.admin_record_whatsapp_handoff(uuid),
  public.admin_communication_history(uuid, uuid, uuid, integer)
  to authenticated, service_role;

revoke all on function
  public.svc_whatsapp_claim(integer), public.svc_whatsapp_mark_sent(uuid, text),
  public.svc_whatsapp_mark_failed(uuid, text, text, boolean),
  public.svc_whatsapp_record_status(text, text, text, text, text, timestamptz),
  public.svc_whatsapp_record_opt_out(text, text), public.svc_purge_communication_content(integer)
  from public, anon, authenticated;
grant execute on function
  public.svc_whatsapp_claim(integer), public.svc_whatsapp_mark_sent(uuid, text),
  public.svc_whatsapp_mark_failed(uuid, text, text, boolean),
  public.svc_whatsapp_record_status(text, text, text, text, text, timestamptz),
  public.svc_whatsapp_record_opt_out(text, text), public.svc_purge_communication_content(integer)
  to service_role;

-- ── 13. POST-CHECKS ────────────────────────────────────────────────────────────────
do $$
declare
  v_bad integer;
begin
  if (select whatsapp_api_enabled from public.business_invoice_settings where id = 1) then
    raise notice 'STEP68 INFO: the existing master switch whatsapp_api_enabled is ON; automated sending still needs the audience switches, provider ids, approved templates and secrets.';
  end if;
  select count(*) into v_bad from public.whatsapp_settings
   where automated_customer_messages or automated_admin_messages or automated_lead_messages or marketing_messages_enabled;
  if v_bad > 0 then
    raise notice 'STEP68 INFO: an automated WhatsApp switch is on (expected off on a first run).';
  end if;
  select count(*) into v_bad from public.communication_templates where approval_status = 'approved';
  if v_bad > 0 then
    raise notice 'STEP68 INFO: % template(s) are marked approved.', v_bad;
  end if;
  if exists (select 1 from information_schema.role_table_grants
              where table_schema = 'public' and grantee in ('anon', 'authenticated')
                and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
                and table_name in ('whatsapp_settings', 'communication_templates', 'communication_messages',
                                   'communication_delivery_events', 'communication_consent_events',
                                   'customer_contact_preferences', 'staff_notifications', 'staff_notification_reads',
                                   'customer_notifications')) then
    raise exception 'STEP68 POST-CHECK: a client role has write access to a communications table.';
  end if;
  if has_function_privilege('authenticated', 'public.svc_whatsapp_claim(integer)', 'EXECUTE')
     or has_function_privilege('anon', 'public.svc_whatsapp_record_status(text, text, text, text, text, timestamptz)', 'EXECUTE') then
    raise exception 'STEP68 POST-CHECK: service functions must be callable by service_role only.';
  end if;
  raise notice 'STEP68_OK templates=%', (select count(*) from public.communication_templates);
end $$;

commit;
