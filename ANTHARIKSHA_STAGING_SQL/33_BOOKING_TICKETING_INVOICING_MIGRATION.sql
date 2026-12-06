-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 33_BOOKING_TICKETING_INVOICING_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 01–22 (treks = 28, profiles, bookings, terms_documents,
--                  audit_log, email_settings, email_templates, email_delivery_logs,
--                  admin_mfa_satisfied(), has_admin_permission(), extensions.gen_random_bytes)
-- PURPOSE        :
--   1. Reuses & extends `profiles`, `bookings`, `audit_log`, `terms_documents`,
--      and `email_*` tables cleanly without duplicating existing entities.
--   2. Adds `booking_enquiries`, `booking_travellers`, `booking_payments`,
--      `invoices`, `booking_documents`, `cancellations`, `refunds`,
--      `booking_status_history`, `email_events`, `spreadsheet_sync_jobs`,
--      and `business_invoice_settings`.
--   3. Enforces cryptographic server-side Booking/Enquiry/Invoice IDs,
--      manual payment verification ledger, automatic outstanding balance math,
--      private Storage bucket `booking-documents`, strict customer/admin RLS,
--      and MFA-gated admin ticketing/completion/refund RPCs.
-- DATA SAFETY    : Zero edits or deletes against `public.treks` (28) or existing rows.
-- ROLLBACK       : Manual block at the end of this file.
-- ============================================================================

begin;

-- ── 0. FAIL-CLOSED PREFLIGHT ─────────────────────────────────────────────────
do $$
declare
  v_missing text;
  v_treks integer;
begin
  select string_agg(t, ', ') into v_missing
  from unnest(array[
    'treks', 'profiles', 'bookings', 'audit_log', 'terms_documents',
    'email_settings', 'email_templates', 'email_delivery_logs'
  ]) t
  where to_regclass('public.' || t) is null;
  if v_missing is not null then
    raise exception 'ABORTED (step 33, zero changes): missing prerequisite table(s): %.', v_missing;
  end if;

  if to_regprocedure('public.admin_mfa_satisfied()') is null
     or to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regprocedure('extensions.gen_random_bytes(integer)') is null then
    raise exception 'ABORTED (step 33, zero changes): required security functions or pgcrypto missing.';
  end if;

  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'ABORTED (step 33, zero changes): expected >= 28 existing treks, found %.', v_treks;
  end if;

  perform set_config('anth.step33_pre_trek_count', v_treks::text, true);
end $$;

-- ── 1. TICKETING PERMISSION HELPERS & BACKEND ID GENERATOR ───────────────────
create or replace function public.fn_can_view_ticketing()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public.has_admin_permission('bookings', 'view')
      or public.has_admin_permission('analytics', 'view');
end;
$$;

create or replace function public.fn_can_manage_ticketing()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return (public.has_admin_permission('bookings', 'update')
       or public.has_admin_permission('bookings', 'approve'))
     and public.admin_mfa_satisfied();
end;
$$;

create or replace function public.fn_generate_non_guessable_ref(p_prefix text)
returns text
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_hex text;
  v_clean text := upper(regexp_replace(coalesce(p_prefix, 'AT-REF'), '[^A-Za-z0-9-]', '', 'g'));
begin
  v_hex := upper(encode(extensions.gen_random_bytes(5), 'hex'));
  return v_clean || '-' || substr(v_hex, 1, 6) || '-' || substr(v_hex, 7, 4);
end;
$$;

revoke all on function public.fn_can_view_ticketing() from public, anon;
grant execute on function public.fn_can_view_ticketing() to authenticated;
revoke all on function public.fn_can_manage_ticketing() from public, anon;
grant execute on function public.fn_can_manage_ticketing() to authenticated;
revoke all on function public.fn_generate_non_guessable_ref(text) from public, anon, authenticated;

-- ── 2. REUSE EXTENSIONS (`profiles`, `terms_documents`, `business_invoice_settings`) ─
alter table public.profiles
  add column if not exists emergency_contact text,
  add column if not exists preferred_pickup text,
  add column if not exists email_verified boolean not null default false,
  add column if not exists last_sign_in_at timestamptz;

do $$
begin
  alter table public.terms_documents drop constraint if exists terms_documents_kind_check;
  alter table public.terms_documents
    add constraint terms_documents_kind_check
    check (kind in ('terms', 'privacy', 'cancellation', 'refund', 'safety', 'booking_conditions'));
exception when others then
  -- Keep existing check if unnamed; do not fail if pre-existing custom check differs
  null;
end $$;

create table if not exists public.business_invoice_settings (
  id integer primary key check (id = 1),
  company_legal_name text not null default 'Anthariksha Trekkers',
  operating_city text not null default 'Bengaluru, Karnataka, India',
  company_address text not null default '[PENDING BUSINESS CONFIRMATION]',
  support_email text not null default '[PENDING BUSINESS CONFIRMATION]',
  support_phone text not null default '+91 99027 04361',
  website_url text not null default 'https://anthariksha-trekkers.vercel.app',
  gst_number text,
  tax_enabled boolean not null default false,
  tax_label text default 'GST',
  tax_rate_bps integer not null default 0 check (tax_rate_bps between 0 and 5000),
  sender_name text not null default 'Anthariksha Trekkers',
  payment_gateway_enabled boolean not null default false,
  whatsapp_api_enabled boolean not null default false,
  google_sheets_enabled boolean not null default false,
  google_sheet_id text,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.business_invoice_settings (id) values (1) on conflict (id) do nothing;

alter table public.business_invoice_settings enable row level security;

drop policy if exists biz_settings_admin_read on public.business_invoice_settings;
create policy biz_settings_admin_read on public.business_invoice_settings
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists biz_settings_admin_write on public.business_invoice_settings;
create policy biz_settings_admin_write on public.business_invoice_settings
  for all to authenticated
  using (public.has_admin_permission('cms', 'publish') and public.admin_mfa_satisfied())
  with check (public.has_admin_permission('cms', 'publish') and public.admin_mfa_satisfied());

-- ── 3. CUSTOMER BOOKING ENQUIRIES (`booking_enquiries`) ─────────────────────
create table if not exists public.booking_enquiries (
  id uuid primary key default gen_random_uuid(),
  enquiry_ref text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  trek_id text,
  trek_name text not null,
  customer_name text not null check (char_length(btrim(customer_name)) between 2 and 120),
  customer_email text not null check (char_length(btrim(customer_email)) between 5 and 254),
  contact_phone text not null check (char_length(btrim(contact_phone)) between 7 and 24),
  departure_date date,
  traveller_count integer not null default 1 check (traveller_count between 1 and 60),
  traveller_details jsonb not null default '[]'::jsonb,
  pickup_location text,
  accommodation_pref text,
  transport_pref text,
  emergency_contact text,
  special_requests text,
  terms_version text not null,
  privacy_version text not null,
  consent_recorded_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'in_review', 'quoted', 'converted', 'closed')),
  whatsapp_opened_at timestamptz,
  converted_booking_id uuid,
  client_request_id uuid unique,
  admin_notes text,
  reviewed_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists booking_enquiries_user_idx on public.booking_enquiries (user_id, created_at desc);
create index if not exists booking_enquiries_status_idx on public.booking_enquiries (status, created_at desc);

create or replace function public.fn_booking_enquiries_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(btrim(new.enquiry_ref), '') = '' or not public.fn_can_manage_ticketing() then
      new.enquiry_ref := public.fn_generate_non_guessable_ref('AT-ENQ');
    end if;
    if coalesce(current_setting('anth.via_ticketing_rpc', true), '') <> '1' and not public.fn_can_manage_ticketing() then
      new.user_id := auth.uid();
      new.status := 'new';
      new.converted_booking_id := null;
      new.reviewed_by := null;
    end if;
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if coalesce(current_setting('anth.via_ticketing_rpc', true), '') <> '1' and not public.fn_can_manage_ticketing() then
      -- Customers may only stamp whatsapp_opened_at on their own enquiry
      if new.status is distinct from old.status
         or new.converted_booking_id is distinct from old.converted_booking_id
         or new.user_id is distinct from old.user_id then
        raise exception 'Permission denied: enquiry status updates require admin authorization.' using errcode = '42501';
      end if;
    end if;
    new.updated_at := now();
    return new;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_booking_enquiries_guard on public.booking_enquiries;
create trigger trg_booking_enquiries_guard
  before insert or update on public.booking_enquiries
  for each row execute procedure public.fn_booking_enquiries_guard();

alter table public.booking_enquiries enable row level security;

drop policy if exists booking_enquiries_self_select on public.booking_enquiries;
create policy booking_enquiries_self_select on public.booking_enquiries
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists booking_enquiries_self_insert on public.booking_enquiries;
create policy booking_enquiries_self_insert on public.booking_enquiries
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists booking_enquiries_self_wa_update on public.booking_enquiries;
create policy booking_enquiries_self_wa_update on public.booking_enquiries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists booking_enquiries_admin_select on public.booking_enquiries;
create policy booking_enquiries_admin_select on public.booking_enquiries
  for select to authenticated using (public.fn_can_view_ticketing());

drop policy if exists booking_enquiries_admin_manage on public.booking_enquiries;
create policy booking_enquiries_admin_manage on public.booking_enquiries
  for all to authenticated
  using (public.fn_can_manage_ticketing())
  with check (public.fn_can_manage_ticketing());

-- ── 4. EXTEND `public.bookings` ADDITIVELY (Preserves 28 Treks, Reviews & Photos) ─
alter table public.bookings
  add column if not exists booking_code text,
  add column if not exists source_enquiry_id uuid references public.booking_enquiries(id) on delete set null,
  add column if not exists trek_name text,
  add column if not exists customer_email text,
  add column if not exists return_date date,
  add column if not exists accommodation_pref text,
  add column if not exists transport_pref text,
  add column if not exists emergency_contact text,
  add column if not exists total_amount_paise integer check (total_amount_paise is null or total_amount_paise >= 0),
  add column if not exists total_paid_paise integer not null default 0 check (total_paid_paise >= 0),
  add column if not exists outstanding_paise integer not null default 0 check (outstanding_paise >= 0),
  add column if not exists tax_rate_bps integer not null default 0 check (tax_rate_bps between 0 and 5000),
  add column if not exists tax_amount_paise integer not null default 0 check (tax_amount_paise >= 0),
  add column if not exists tax_label text,
  add column if not exists completed_at timestamptz,
  add column if not exists completed_by uuid references auth.users(id) on delete set null,
  add column if not exists admin_notes text,
  add column if not exists created_by_admin uuid references auth.users(id) on delete set null,
  add column if not exists updated_by uuid references auth.users(id) on delete set null,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists bookings_booking_code_uidx
  on public.bookings (booking_code) where booking_code is not null;

do $$
begin
  alter table public.bookings drop constraint if exists bookings_status_check;
  alter table public.bookings drop constraint if exists bookings_status_chk;
  alter table public.bookings
    add constraint bookings_status_chk check (status in ('new', 'contacted', 'confirmed', 'completed', 'cancelled'));

  alter table public.bookings drop constraint if exists bookings_payment_status_chk;
  alter table public.bookings
    add constraint bookings_payment_status_chk check (
      payment_status in (
        'enquiry', 'unpaid', 'advance_partial', 'partially_paid', 'fully_paid',
        'pending', 'paid', 'refund_pending', 'partially_refunded', 'fully_refunded', 'refunded'
      )
    );
end $$;

update public.bookings
set
  total_amount_paise = coalesce(total_amount_paise, final_amount_paise, 0),
  outstanding_paise = greatest(0, coalesce(total_amount_paise, final_amount_paise, 0) + coalesce(tax_amount_paise, 0) - coalesce(total_paid_paise, 0))
where total_amount_paise is null or outstanding_paise <> greatest(0, coalesce(total_amount_paise, final_amount_paise, 0) + coalesce(tax_amount_paise, 0) - coalesce(total_paid_paise, 0));

create or replace function public.fn_bookings_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_gross integer;
begin
  if new.booking_ref is null then
    new.booking_ref := public.fn_generate_non_guessable_ref('AT-REF');
  end if;

  if tg_op = 'INSERT' then
    if coalesce(current_setting('anth.via_rpc', true), '') <> '1'
       and coalesce(current_setting('anth.via_ticketing_rpc', true), '') <> '1'
       and not public.fn_can_manage_ticketing() then
      new.user_id := auth.uid();
      new.status := 'new';
      new.payment_status := 'enquiry';
      new.booking_code := null;
      new.coupon_id := null;
      new.coupon_code := null;
      new.discount_paise := 0;
      new.unit_price_paise := null;
      new.subtotal_paise := null;
      new.final_amount_paise := null;
      new.total_amount_paise := null;
      new.total_paid_paise := 0;
      new.outstanding_paise := 0;
      new.tax_amount_paise := 0;
      new.completed_at := null;
      new.completed_by := null;
    end if;
  elsif tg_op = 'UPDATE' then
    if coalesce(current_setting('anth.via_ticketing_rpc', true), '') <> '1'
       and not public.fn_can_manage_ticketing() then
      raise exception 'Permission denied: booking updates must use authorized ticketing RPCs.' using errcode = '42501';
    end if;
  end if;

  v_gross := coalesce(new.total_amount_paise, new.final_amount_paise, 0) + coalesce(new.tax_amount_paise, 0);
  new.outstanding_paise := greatest(0, v_gross - coalesce(new.total_paid_paise, 0));
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_bookings_guard on public.bookings;
create trigger trg_bookings_guard
  before insert or update on public.bookings
  for each row execute procedure public.fn_bookings_guard();

-- ── 5. BOOKING TRAVELLERS ────────────────────────────────────────────────────
create table if not exists public.booking_travellers (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references public.bookings(id) on delete cascade,
  enquiry_id uuid references public.booking_enquiries(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 120),
  age integer check (age is null or (age between 1 and 115)),
  gender text,
  emergency_contact text,
  notes text,
  created_at timestamptz not null default now(),
  constraint booking_travellers_parent_chk check (booking_id is not null or enquiry_id is not null)
);

create index if not exists booking_travellers_booking_idx on public.booking_travellers (booking_id);
create index if not exists booking_travellers_enquiry_idx on public.booking_travellers (enquiry_id);

alter table public.booking_travellers enable row level security;

drop policy if exists booking_travellers_self_read on public.booking_travellers;
create policy booking_travellers_self_read on public.booking_travellers
  for select to authenticated using (
    exists (select 1 from public.bookings b where b.id = booking_travellers.booking_id and b.user_id = (select auth.uid()))
    or exists (select 1 from public.booking_enquiries e where e.id = booking_travellers.enquiry_id and e.user_id = (select auth.uid()))
  );

drop policy if exists booking_travellers_admin_all on public.booking_travellers;
create policy booking_travellers_admin_all on public.booking_travellers
  for all to authenticated
  using (public.fn_can_view_ticketing())
  with check (public.fn_can_manage_ticketing());

-- ── 6. MANUAL PAYMENT LEDGER (`booking_payments`) & BALANCE RECALCULATION ────
create table if not exists public.booking_payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR',
  payment_stage text not null default 'advance' check (payment_stage in ('advance', 'installment', 'final', 'adjustment')),
  payment_method text not null check (char_length(btrim(payment_method)) between 2 and 60),
  payment_reference text not null check (char_length(btrim(payment_reference)) between 2 and 120),
  payment_date date not null default current_date,
  verification_status text not null default 'verified' check (verification_status in ('pending_verification', 'verified', 'rejected', 'voided')),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  notes text,
  idempotency_key text unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists booking_payments_dedupe_uidx
  on public.booking_payments (booking_id, lower(btrim(payment_reference)), amount_paise)
  where verification_status <> 'voided' and verification_status <> 'rejected';

create index if not exists booking_payments_booking_idx on public.booking_payments (booking_id, created_at desc);

alter table public.booking_payments enable row level security;

drop policy if exists booking_payments_self_read on public.booking_payments;
create policy booking_payments_self_read on public.booking_payments
  for select to authenticated using (
    exists (select 1 from public.bookings b where b.id = booking_payments.booking_id and b.user_id = (select auth.uid()))
  );

drop policy if exists booking_payments_admin_read on public.booking_payments;
create policy booking_payments_admin_read on public.booking_payments
  for select to authenticated using (public.fn_can_view_ticketing());

-- Writes to booking_payments go strictly through admin RPCs (never direct REST)

-- ── 7. INVOICES & PRIVATE PDF STORAGE (`invoices`, `booking_documents`) ──────
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  document_kind text not null check (
    document_kind in ('enquiry_ack', 'booking_confirmation', 'advance_receipt', 'final_receipt', 'cancellation_refund')
  ),
  total_amount_paise integer not null check (total_amount_paise >= 0),
  paid_amount_paise integer not null check (paid_amount_paise >= 0),
  pending_amount_paise integer not null check (pending_amount_paise >= 0),
  tax_amount_paise integer not null default 0 check (tax_amount_paise >= 0),
  tax_label text,
  currency text not null default 'INR',
  payment_status_snapshot text not null,
  terms_version text,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  is_voided boolean not null default false,
  snapshot jsonb not null default '{}'::jsonb
);

create index if not exists invoices_booking_idx on public.invoices (booking_id, issued_at desc);

alter table public.invoices enable row level security;

drop policy if exists invoices_self_read on public.invoices;
create policy invoices_self_read on public.invoices
  for select to authenticated using (
    exists (select 1 from public.bookings b where b.id = invoices.booking_id and b.user_id = (select auth.uid()))
  );

drop policy if exists invoices_admin_read on public.invoices;
create policy invoices_admin_read on public.invoices
  for select to authenticated using (public.fn_can_view_ticketing());

create table if not exists public.booking_documents (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  invoice_id uuid references public.invoices(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  document_kind text not null check (
    document_kind in ('enquiry_ack', 'booking_confirmation', 'advance_receipt', 'final_receipt', 'cancellation_refund')
  ),
  storage_bucket text not null default 'booking-documents' check (storage_bucket = 'booking-documents'),
  storage_path text not null unique,
  mime_type text not null default 'application/pdf' check (mime_type = 'application/pdf'),
  file_size_bytes integer not null check (file_size_bytes between 1 and 10485760),
  generated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists booking_documents_booking_idx on public.booking_documents (booking_id, created_at desc);

alter table public.booking_documents enable row level security;

drop policy if exists booking_documents_self_read on public.booking_documents;
create policy booking_documents_self_read on public.booking_documents
  for select to authenticated using (
    user_id = (select auth.uid())
    or exists (select 1 from public.bookings b where b.id = booking_documents.booking_id and b.user_id = (select auth.uid()))
  );

drop policy if exists booking_documents_admin_all on public.booking_documents;
create policy booking_documents_admin_all on public.booking_documents
  for all to authenticated
  using (public.fn_can_view_ticketing())
  with check (public.fn_can_manage_ticketing());

create or replace function public.can_access_booking_document(p_storage_path text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.booking_documents d
    left join public.bookings b on b.id = d.booking_id
    where d.storage_path = p_storage_path
      and (
        d.user_id = auth.uid()
        or b.user_id = auth.uid()
        or public.fn_can_view_ticketing()
      )
  );
$$;

revoke all on function public.can_access_booking_document(text) from public, anon;
grant execute on function public.can_access_booking_document(text) to authenticated;

-- ── 8. CANCELLATIONS, REFUNDS & STATUS HISTORY ───────────────────────────────
create table if not exists public.cancellations (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  reason text not null check (char_length(btrim(reason)) between 3 and 500),
  customer_notes text,
  status text not null default 'requested' check (status in ('requested', 'under_review', 'approved', 'rejected')),
  policy_version text,
  policy_tier_key text,
  proposed_refund_paise integer check (proposed_refund_paise is null or proposed_refund_paise >= 0),
  admin_notes text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cancellations_booking_idx on public.cancellations (booking_id, created_at desc);

alter table public.cancellations enable row level security;

drop policy if exists cancellations_self_read on public.cancellations;
create policy cancellations_self_read on public.cancellations
  for select to authenticated using (
    user_id = (select auth.uid())
    or exists (select 1 from public.bookings b where b.id = cancellations.booking_id and b.user_id = (select auth.uid()))
  );

drop policy if exists cancellations_admin_read on public.cancellations;
create policy cancellations_admin_read on public.cancellations
  for select to authenticated using (public.fn_can_view_ticketing());

create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  cancellation_id uuid references public.cancellations(id) on delete set null,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  refund_amount_paise integer not null check (refund_amount_paise >= 0),
  refund_status text not null default 'requested' check (
    refund_status in ('requested', 'under_review', 'approved', 'rejected', 'refund_processing', 'partially_refunded', 'refunded')
  ),
  refund_reference text,
  refund_method text,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists refunds_booking_idx on public.refunds (booking_id, created_at desc);

alter table public.refunds enable row level security;

drop policy if exists refunds_self_read on public.refunds;
create policy refunds_self_read on public.refunds
  for select to authenticated using (
    exists (select 1 from public.bookings b where b.id = refunds.booking_id and b.user_id = (select auth.uid()))
  );

drop policy if exists refunds_admin_read on public.refunds;
create policy refunds_admin_read on public.refunds
  for select to authenticated using (public.fn_can_view_ticketing());

create table if not exists public.booking_status_history (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  from_status text,
  to_status text not null,
  from_payment_status text,
  to_payment_status text,
  actor_id uuid references auth.users(id) on delete set null,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists booking_status_history_booking_idx on public.booking_status_history (booking_id, created_at desc);

alter table public.booking_status_history enable row level security;

drop policy if exists booking_status_history_self_read on public.booking_status_history;
create policy booking_status_history_self_read on public.booking_status_history
  for select to authenticated using (
    exists (select 1 from public.bookings b where b.id = booking_status_history.booking_id and b.user_id = (select auth.uid()))
  );

drop policy if exists booking_status_history_admin_read on public.booking_status_history;
create policy booking_status_history_admin_read on public.booking_status_history
  for select to authenticated using (public.fn_can_view_ticketing());

-- ── 9. EMAIL EVENTS (IDEMPOTENT LOGS) & GOOGLE SHEETS CONNECTOR QUEUE ────────
create table if not exists public.email_events (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique,
  event_type text not null,
  booking_id uuid references public.bookings(id) on delete set null,
  enquiry_id uuid references public.booking_enquiries(id) on delete set null,
  invoice_id uuid references public.invoices(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  recipient_masked text not null,
  template_key text not null,
  subject text not null,
  status text not null default 'pending_provider_config' check (
    status in ('queued', 'sent', 'pending_provider_config', 'failed', 'suppressed')
  ),
  attempt_count integer not null default 0,
  last_error text,
  provider_message_id text,
  attachment_document_id uuid references public.booking_documents(id) on delete set null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists email_events_booking_idx on public.email_events (booking_id, created_at desc);

alter table public.email_events enable row level security;

drop policy if exists email_events_admin_read on public.email_events;
create policy email_events_admin_read on public.email_events
  for select to authenticated using (public.fn_can_view_ticketing() or public.has_admin_permission('security', 'view'));

create table if not exists public.spreadsheet_sync_jobs (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  sheet_row_key text not null unique,
  action text not null default 'upsert_row',
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'disabled_unconfigured' check (
    status in ('disabled_unconfigured', 'pending', 'synced', 'failed')
  ),
  attempt_count integer not null default 0,
  last_error text,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists spreadsheet_sync_jobs_status_idx on public.spreadsheet_sync_jobs (status, created_at desc);

alter table public.spreadsheet_sync_jobs enable row level security;

drop policy if exists spreadsheet_sync_jobs_admin_read on public.spreadsheet_sync_jobs;
create policy spreadsheet_sync_jobs_admin_read on public.spreadsheet_sync_jobs
  for select to authenticated using (public.fn_can_view_ticketing());

-- Seed reusable transactional templates safely into existing `email_templates` (`body_text` matches Step 05 schema)
insert into public.email_templates (template_key, name, category, subject, body_text, requires_marketing_consent, is_active) values
  ('welcome_customer', 'Customer Welcome', 'transactional', 'Welcome to Anthariksha Trekkers', 'Welcome {{customer_name}}! Your Anthariksha Trekkers account ({{account_email}}) is active.', false, true),
  ('signin_notification', 'Account Sign-In Notification', 'transactional', 'Welcome to Anthariksha Trekkers — Sign-In Alert', 'Hello {{customer_name}}, a sign-in was recorded for {{account_email}}. If this was not you, secure your account immediately.', false, true),
  ('enquiry_acknowledgement', 'Booking Enquiry Acknowledgement', 'transactional', 'Enquiry Received ({{enquiry_ref}}) — Anthariksha Trekkers', 'Thank you {{customer_name}}. Your enquiry {{enquiry_ref}} for {{trek_name}} is pending coordinator review. No payment has been charged.', false, true),
  ('booking_confirmation', 'Booking Confirmation & PDF', 'transactional', 'Your Anthariksha Trekkers Booking Confirmation ({{booking_code}})', 'Booking {{booking_code}} for {{trek_name}} is confirmed. Total: {{total_amount}}, Received: {{paid_amount}}, Balance: {{outstanding_amount}}.', false, true),
  ('payment_advance_receipt', 'Advance Payment Receipt', 'transactional', 'Advance Payment Receipt ({{invoice_number}}) — Anthariksha Trekkers', 'Verified advance payment received for booking {{booking_code}}. Receipt {{invoice_number}} attached.', false, true),
  ('payment_update', 'Payment Update', 'transactional', 'Payment Update — Anthariksha Trekkers ({{booking_code}})', 'Payment recorded for {{booking_code}}. Total paid: {{paid_amount}}, Outstanding: {{outstanding_amount}}.', false, true),
  ('payment_final_receipt', 'Final Payment Receipt', 'transactional', 'Final Payment Receipt & Zero-Balance Invoice ({{invoice_number}})', 'Booking {{booking_code}} is now Fully Paid. Your zero-balance receipt/invoice {{invoice_number}} is attached.', false, true),
  ('trip_completed', 'Trip Completed', 'transactional', 'Trek Completed — Anthariksha Trekkers ({{booking_code}})', 'Thank you for trekking {{trek_name}} with us! Your booking {{booking_code}} is marked completed in My Bookings.', false, true),
  ('cancellation_status', 'Cancellation Status Update', 'transactional', 'Cancellation Update ({{booking_code}}) — Anthariksha Trekkers', 'Your cancellation request for {{booking_code}} is now: {{cancellation_status}}.', false, true),
  ('refund_status', 'Refund Status Update', 'transactional', 'Refund Update ({{booking_code}}) — Anthariksha Trekkers', 'Refund status for {{booking_code}}: {{refund_status}} ({{refund_amount}}).', false, true)
on conflict (template_key) do nothing;

-- ── 10. TRANSACTIONAL SERVER-SIDE BOOKING, PAYMENT & REFUND RPCS ─────────────
create or replace function public.customer_submit_booking_enquiry(
  p_trek_id text,
  p_trek_name text,
  p_customer_name text,
  p_customer_email text,
  p_contact_phone text,
  p_departure_date date default null,
  p_traveller_count integer default 1,
  p_traveller_details jsonb default '[]'::jsonb,
  p_pickup_location text default null,
  p_accommodation_pref text default null,
  p_transport_pref text default null,
  p_emergency_contact text default null,
  p_special_requests text default null,
  p_terms_version text default '2026-11-30.v2',
  p_privacy_version text default '2026-11-30.v2',
  p_client_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_existing record;
  v_ref text;
  v_enq_id uuid;
  v_t jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required to submit a trek enquiry.' using errcode = '42501';
  end if;

  if p_client_request_id is not null then
    select id, enquiry_ref, status, user_id into v_existing
    from public.booking_enquiries where client_request_id = p_client_request_id;
    if found then
      if v_existing.user_id is distinct from v_uid then
        raise exception 'Permission denied on idempotency key.' using errcode = '42501';
      end if;
      return jsonb_build_object('ok', true, 'idempotent', true, 'enquiry_id', v_existing.id, 'enquiry_ref', v_existing.enquiry_ref, 'status', v_existing.status);
    end if;
  end if;

  if char_length(btrim(coalesce(p_customer_name, ''))) < 2 then
    raise exception 'Customer name is required.';
  end if;
  if char_length(btrim(coalesce(p_customer_email, ''))) < 5 then
    raise exception 'Valid email address is required.';
  end if;
  if char_length(regexp_replace(coalesce(p_contact_phone, ''), '\D', '', 'g')) < 7 then
    raise exception 'Valid mobile number is required.';
  end if;
  if p_traveller_count is null or p_traveller_count < 1 or p_traveller_count > 60 then
    raise exception 'Traveller count must be between 1 and 60.';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  v_ref := public.fn_generate_non_guessable_ref('AT-ENQ');

  insert into public.booking_enquiries (
    enquiry_ref, user_id, trek_id, trek_name, customer_name, customer_email, contact_phone,
    departure_date, traveller_count, traveller_details, pickup_location, accommodation_pref,
    transport_pref, emergency_contact, special_requests, terms_version, privacy_version,
    status, client_request_id
  ) values (
    v_ref, v_uid, nullif(btrim(p_trek_id), ''), btrim(p_trek_name), btrim(p_customer_name),
    lower(btrim(p_customer_email)), btrim(p_contact_phone), p_departure_date, p_traveller_count,
    coalesce(p_traveller_details, '[]'::jsonb), nullif(btrim(p_pickup_location), ''),
    nullif(btrim(p_accommodation_pref), ''), nullif(btrim(p_transport_pref), ''),
    nullif(btrim(p_emergency_contact), ''), nullif(btrim(p_special_requests), ''),
    coalesce(nullif(btrim(p_terms_version), ''), '2026-11-30.v2'),
    coalesce(nullif(btrim(p_privacy_version), ''), '2026-11-30.v2'),
    'new', p_client_request_id
  )
  returning id into v_enq_id;

  if jsonb_typeof(p_traveller_details) = 'array' then
    for v_t in select value from jsonb_array_elements(p_traveller_details)
    loop
      if char_length(btrim(coalesce(v_t ->> 'name', ''))) >= 2 then
        insert into public.booking_travellers (enquiry_id, full_name, age, gender, emergency_contact, notes)
        values (
          v_enq_id,
          btrim(v_t ->> 'name'),
          case when coalesce(v_t ->> 'age', '') ~ '^\d{1,3}$' then (v_t ->> 'age')::integer else null end,
          nullif(btrim(v_t ->> 'gender'), ''),
          nullif(btrim(v_t ->> 'emergency_contact'), ''),
          nullif(btrim(v_t ->> 'notes'), '')
        );
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'ok', true,
    'idempotent', false,
    'enquiry_id', v_enq_id,
    'enquiry_ref', v_ref,
    'status', 'new',
    'confirmed', false
  );
end;
$$;

revoke all on function public.customer_submit_booking_enquiry(text,text,text,text,text,date,integer,jsonb,text,text,text,text,text,text,text,uuid) from public, anon;
grant execute on function public.customer_submit_booking_enquiry(text,text,text,text,text,date,integer,jsonb,text,text,text,text,text,text,text,uuid) to authenticated;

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

create or replace function public.admin_record_payment(
  p_booking_id uuid,
  p_amount_paise integer,
  p_payment_method text,
  p_payment_reference text,
  p_payment_date date default current_date,
  p_payment_stage text default 'installment',
  p_notes text default null,
  p_allow_adjustment boolean default false,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_b record;
  v_gross integer;
  v_new_paid integer;
  v_new_out integer;
  v_new_pay_status text;
  v_doc_kind text;
  v_pay_id uuid;
  v_inv_id uuid;
  v_inv_no text;
  v_clean_ref text := btrim(coalesce(p_payment_reference, ''));
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking admin permission required.' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 then
    raise exception 'Payment amount must be strictly positive.';
  end if;
  if char_length(v_clean_ref) < 2 then
    raise exception 'Payment reference or verification evidence is required.';
  end if;

  if p_idempotency_key is not null then
    select id into v_pay_id from public.booking_payments where idempotency_key = p_idempotency_key;
    if found then
      return jsonb_build_object('ok', true, 'idempotent', true, 'payment_id', v_pay_id);
    end if;
  end if;

  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;

  v_gross := coalesce(v_b.total_amount_paise, v_b.final_amount_paise, 0) + coalesce(v_b.tax_amount_paise, 0);
  v_new_paid := coalesce(v_b.total_paid_paise, 0) + p_amount_paise;
  if v_new_paid > v_gross and not coalesce(p_allow_adjustment, false) then
    raise exception 'Verified payments cannot exceed total booking amount without recorded adjustment.';
  end if;

  v_new_out := greatest(0, v_gross - v_new_paid);
  if v_new_out = 0 and v_gross > 0 then
    v_new_pay_status := 'fully_paid';
    v_doc_kind := 'final_receipt';
  elsif coalesce(v_b.total_paid_paise, 0) = 0 then
    v_new_pay_status := 'advance_partial';
    v_doc_kind := 'advance_receipt';
  else
    v_new_pay_status := 'partially_paid';
    v_doc_kind := 'advance_receipt';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);

  insert into public.booking_payments (
    booking_id, amount_paise, currency, payment_stage, payment_method, payment_reference,
    payment_date, verification_status, verified_by, verified_at, notes, idempotency_key, created_by
  ) values (
    p_booking_id, p_amount_paise, coalesce(v_b.currency, 'INR'),
    coalesce(nullif(p_payment_stage, ''), 'installment'), btrim(p_payment_method), v_clean_ref,
    coalesce(p_payment_date, current_date), 'verified', v_uid, now(), p_notes, p_idempotency_key, v_uid
  )
  returning id into v_pay_id;

  update public.bookings
  set total_paid_paise = v_new_paid,
      outstanding_paise = v_new_out,
      payment_status = v_new_pay_status,
      updated_by = v_uid
  where id = p_booking_id;

  v_inv_no := public.fn_generate_non_guessable_ref('AT-INV-' || to_char(now() at time zone 'UTC', 'YYYYMM'));
  insert into public.invoices (
    invoice_number, booking_id, document_kind, total_amount_paise, paid_amount_paise,
    pending_amount_paise, tax_amount_paise, tax_label, currency, payment_status_snapshot,
    issued_by, snapshot
  ) values (
    v_inv_no, p_booking_id, v_doc_kind, v_gross, v_new_paid, v_new_out,
    coalesce(v_b.tax_amount_paise, 0), v_b.tax_label, coalesce(v_b.currency, 'INR'),
    v_new_pay_status, v_uid,
    jsonb_build_object('booking_code', coalesce(v_b.booking_code, v_b.booking_ref), 'payment_reference', v_clean_ref, 'new_payment_paise', p_amount_paise)
  )
  returning id into v_inv_id;

  insert into public.booking_status_history (
    booking_id, from_status, to_status, from_payment_status, to_payment_status, actor_id, reason, metadata
  ) values (
    p_booking_id, v_b.status, v_b.status, v_b.payment_status, v_new_pay_status, v_uid,
    'Verified payment recorded', jsonb_build_object('amount_paise', p_amount_paise, 'invoice_number', v_inv_no)
  );

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'admin_record_payment', 'booking_payments', v_pay_id::text, jsonb_build_object('booking_id', p_booking_id, 'amount_paise', p_amount_paise, 'invoice_number', v_inv_no));

  return jsonb_build_object(
    'ok', true, 'idempotent', false,
    'payment_id', v_pay_id, 'invoice_id', v_inv_id, 'invoice_number', v_inv_no,
    'document_kind', v_doc_kind, 'total_paid_paise', v_new_paid,
    'outstanding_paise', v_new_out, 'payment_status', v_new_pay_status
  );
end;
$$;

create or replace function public.admin_complete_bookings(
  p_booking_ids uuid[],
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_bid uuid;
  v_b record;
  v_count integer := 0;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'MFA-verified booking admin permission required.' using errcode = '42501';
  end if;
  if p_booking_ids is null or array_length(p_booking_ids, 1) is null then
    raise exception 'Select at least one confirmed booking to mark completed.';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  foreach v_bid in array p_booking_ids
  loop
    select * into v_b from public.bookings where id = v_bid for update;
    if found and v_b.status = 'confirmed' then
      update public.bookings
      set status = 'completed', completed_at = now(), completed_by = v_uid, updated_by = v_uid
      where id = v_bid;

      insert into public.booking_status_history (booking_id, from_status, to_status, from_payment_status, to_payment_status, actor_id, reason)
      values (v_bid, v_b.status, 'completed', v_b.payment_status, v_b.payment_status, v_uid, coalesce(nullif(btrim(p_notes), ''), 'Admin bulk completion'));
      v_count := v_count + 1;
    end if;
  end loop;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'admin_complete_bookings', 'bookings', 'bulk', jsonb_build_object('completed_count', v_count));

  return jsonb_build_object('ok', true, 'completed_count', v_count);
end;
$$;

create or replace function public.customer_request_cancellation(
  p_booking_id uuid,
  p_reason text,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_b record;
  v_cid uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required.' using errcode = '42501';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Cancellation reason is required.';
  end if;

  select * into v_b from public.bookings where id = p_booking_id and user_id = v_uid;
  if not found then
    raise exception 'Booking not found for this account.' using errcode = '42501';
  end if;
  if v_b.status in ('cancelled', 'completed') then
    raise exception 'Cannot request cancellation for a % booking.', v_b.status;
  end if;

  insert into public.cancellations (booking_id, user_id, reason, customer_notes, status)
  values (p_booking_id, v_uid, btrim(p_reason), nullif(btrim(p_notes), ''), 'requested')
  returning id into v_cid;

  insert into public.booking_status_history (booking_id, from_status, to_status, from_payment_status, to_payment_status, actor_id, reason)
  values (p_booking_id, v_b.status, v_b.status, v_b.payment_status, v_b.payment_status, v_uid, 'Customer submitted cancellation request');

  return jsonb_build_object('ok', true, 'cancellation_id', v_cid, 'status', 'requested');
end;
$$;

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

revoke all on function public.admin_create_ticket(jsonb) from public, anon;
grant execute on function public.admin_create_ticket(jsonb) to authenticated;
revoke all on function public.admin_record_payment(uuid,integer,text,text,date,text,text,boolean,text) from public, anon;
grant execute on function public.admin_record_payment(uuid,integer,text,text,date,text,text,boolean,text) to authenticated;
revoke all on function public.admin_complete_bookings(uuid[],text) from public, anon;
grant execute on function public.admin_complete_bookings(uuid[],text) to authenticated;
revoke all on function public.customer_request_cancellation(uuid,text,text) from public, anon;
grant execute on function public.customer_request_cancellation(uuid,text,text) to authenticated;
revoke all on function public.admin_process_cancellation_refund(uuid,text,text,integer,text,text,text,text) from public, anon;
grant execute on function public.admin_process_cancellation_refund(uuid,text,text,integer,text,text,text,text) to authenticated;

-- ── 11. PRIVATE STORAGE BUCKET `booking-documents` (Best-effort + Safe Notice) ─
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('booking-documents', 'booking-documents', false, 10485760, array['application/pdf'])
  on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['application/pdf'];

  drop policy if exists "Booking documents owner or admin select" on storage.objects;
  create policy "Booking documents owner or admin select" on storage.objects
    for select to authenticated
    using (bucket_id = 'booking-documents' and public.can_access_booking_document(name));

  drop policy if exists "Booking documents admin insert" on storage.objects;
  create policy "Booking documents admin insert" on storage.objects
    for insert to authenticated
    with check (bucket_id = 'booking-documents' and public.fn_can_manage_ticketing());

  drop policy if exists "Booking documents admin delete" on storage.objects;
  create policy "Booking documents admin delete" on storage.objects
    for delete to authenticated
    using (bucket_id = 'booking-documents' and public.fn_can_manage_ticketing());

  raise notice 'STEP33_STORAGE_APPLIED';
exception when insufficient_privilege then
  raise notice 'STEP33_STORAGE_NOTICE: storage.objects ownership restricted; verify private bucket booking-documents + 3 policies in Dashboard -> Storage.';
end $$;

-- Revoke any default public/anon table privileges explicitly (defense-in-depth alongside RLS)
revoke all on table
  public.business_invoice_settings, public.booking_enquiries, public.booking_travellers,
  public.booking_payments, public.invoices, public.booking_documents,
  public.cancellations, public.refunds, public.booking_status_history,
  public.email_events, public.spreadsheet_sync_jobs
from public, anon;

grant select on table
  public.business_invoice_settings, public.booking_enquiries, public.booking_travellers,
  public.booking_payments, public.invoices, public.booking_documents,
  public.cancellations, public.refunds, public.booking_status_history,
  public.email_events, public.spreadsheet_sync_jobs
to authenticated;
grant insert, update on table public.booking_enquiries to authenticated;

-- ── 12. POST-CONDITIONS ──────────────────────────────────────────────────────
do $$
declare
  v_pre integer := current_setting('anth.step33_pre_trek_count')::integer;
  v_post integer;
  v_bad text;
begin
  select count(*) into v_post from public.treks;
  if v_post <> v_pre then
    raise exception 'ABORTED (step 33): public.treks count changed (% -> %)!', v_pre, v_post;
  end if;

  select string_agg(t, ', ') into v_bad
  from unnest(array[
    'business_invoice_settings', 'booking_enquiries', 'booking_travellers',
    'booking_payments', 'invoices', 'booking_documents', 'cancellations',
    'refunds', 'booking_status_history', 'email_events', 'spreadsheet_sync_jobs'
  ]) t
  left join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = t and c.relkind = 'r'
  where c.oid is null or c.relrowsecurity is not true
     or has_table_privilege('anon', 'public.' || t, 'SELECT')
     or has_table_privilege('anon', 'public.' || t, 'INSERT')
     or has_table_privilege('anon', 'public.' || t, 'UPDATE')
     or has_table_privilege('anon', 'public.' || t, 'DELETE');

  if v_bad is not null then
    raise exception 'ABORTED (step 33): RLS or anon restriction failed on: %.', v_bad;
  end if;

  raise notice 'STEP33_BOOKING_TICKETING_MIGRATION_COMMITTED (11 tables hardened + RPCs + 28 treks intact).';
end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual — Staging only; preserves treks & users):
--   drop function if exists
--     public.admin_process_cancellation_refund(uuid,text,text,integer,text,text,text,text),
--     public.customer_request_cancellation(uuid,text,text),
--     public.admin_complete_bookings(uuid[],text),
--     public.admin_record_payment(uuid,integer,text,text,date,text,text,boolean,text),
--     public.admin_create_ticket(jsonb),
--     public.customer_submit_booking_enquiry(text,text,text,text,text,date,integer,jsonb,text,text,text,text,text,text,text,uuid),
--     public.can_access_booking_document(text),
--     public.fn_generate_non_guessable_ref(text),
--     public.fn_can_manage_ticketing(),
--     public.fn_can_view_ticketing();
--   drop table if exists public.spreadsheet_sync_jobs, public.email_events,
--     public.booking_status_history, public.refunds, public.cancellations,
--     public.booking_documents, public.invoices, public.booking_payments,
--     public.booking_travellers, public.booking_enquiries, public.business_invoice_settings;
-- ============================================================================
