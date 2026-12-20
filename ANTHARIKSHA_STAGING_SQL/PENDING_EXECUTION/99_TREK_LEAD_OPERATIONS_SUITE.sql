-- =============================================================================
-- STEP 99 — Enterprise Trek Lead Operations Suite, Participant Sheets,
--           Attendance Calculator, Separate Collection Ledger,
--           Versioned Trek Reports & Private Evidence Storage
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR MANUAL OWNER REVIEW & EXECUTION — DO NOT AUTO-RUN.
-- DEPENDS ON    : Steps 15, 35, 72 committed.
-- VERIFY        : 99V_TREK_LEAD_OPERATIONS_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/99R_TREK_LEAD_OPERATIONS_ROLLBACK.sql
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.trek_lead_profiles') is null
     or to_regclass('public.trek_departures') is null
     or to_regclass('public.collection_reports') is null
     or to_regclass('public.audit_log') is null
     or to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regprocedure('public.has_admin_role(text[])') is null
     or to_regprocedure('public.admin_session_valid()') is null then
    raise exception 'ABORTED (step 99, zero changes): Step 15, Step 35 and Step 72 prerequisites must be installed first.';
  end if;
end $$;

-- ── 1. ROLE TIER & LOCATION SCOPE ON TREK LEAD PROFILES ──────────────────────
alter table public.trek_lead_profiles
  add column if not exists role_tier text not null default 'trek_lead'
    constraint trek_lead_profiles_role_tier_chk check (role_tier in ('operations_manager', 'trek_lead')),
  add column if not exists assigned_locations text[] not null default '{}';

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

-- ── 2. TREK LEAD PLANS, GUIDES, PARTICIPANT SHEETS & ASSIGNMENT TOKENS ───────
create table if not exists public.trek_lead_plans (
  id uuid primary key default gen_random_uuid(),
  plan_code text not null unique,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  trek_id text references public.treks(id) on delete set null,
  trek_name text not null check (char_length(btrim(trek_name)) between 2 and 160),
  location text not null default 'Kudremukh',
  departure_date date not null,
  return_date date,
  reporting_time text,
  status text not null default 'upcoming'
    check (status in ('upcoming', 'active', 'completed', 'cancelled', 'archived')),
  assigned_lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  departure_id uuid references public.trek_departures(id) on delete set null,
  notes text,
  sheet_filename text,
  participant_count integer not null default 0 check (participant_count >= 0),
  assignment_sent_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_trek_lead_plans_lead_date on public.trek_lead_plans (assigned_lead_id, departure_date desc);

create table if not exists public.trek_lead_plan_guides (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.trek_lead_plans(id) on delete cascade,
  guide_name text not null check (char_length(btrim(guide_name)) between 2 and 120),
  role_label text not null default 'Local Trail Guide',
  phone text,
  emergency_notes text,
  display_order integer not null default 10,
  created_at timestamptz not null default now()
);

create table if not exists public.trek_lead_plan_participants (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.trek_lead_plans(id) on delete cascade,
  booking_id uuid references public.bookings(id) on delete set null,
  booking_ref text,
  participant_name text not null check (char_length(btrim(participant_name)) between 2 and 120),
  email text not null,
  phone text,
  pickup_location text,
  emergency_contact text,
  expected_amount_paise integer not null default 0 check (expected_amount_paise >= 0),
  paid_before_trek_paise integer not null default 0 check (paid_before_trek_paise >= 0),
  pending_amount_paise integer not null default 0 check (pending_amount_paise >= 0),
  attendance_status text not null default 'pending'
    check (attendance_status in ('pending', 'present', 'absent', 'late', 'no_show')),
  attendance_location text,
  attendance_marked_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plan_id, email)
);

create table if not exists public.trek_lead_plan_tokens (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.trek_lead_plans(id) on delete cascade,
  lead_id uuid not null references public.trek_lead_profiles(id) on delete cascade,
  token_hash text not null unique,
  token_prefix text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create or replace function public.fn_lead_can_access_plan(p_plan_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1
    from public.trek_lead_plans p
    join public.trek_lead_profiles lp on lp.id = p.assigned_lead_id
    where p.id = p_plan_id
      and lp.user_id = auth.uid()
      and lp.is_active = true
      and (lp.access_expires_at is null or lp.access_expires_at > now())
  ) or public.fn_can_manage_trek_operations();
$$;

revoke all on function public.fn_lead_can_access_plan(uuid) from public;
grant execute on function public.fn_lead_can_access_plan(uuid) to authenticated;

-- ── 3. ATTENDANCE LOGS, SEPARATE COLLECTION LEDGER, VERSIONED REPORTS & PHOTOS ──
create table if not exists public.trek_lead_attendance_logs (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.trek_lead_plans(id) on delete cascade,
  lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  location text not null,
  total_count integer not null check (total_count >= 1),
  present_count integer not null check (present_count >= 0),
  absent_count integer not null check (absent_count >= 0),
  unmarked_count integer not null default 0 check (unmarked_count >= 0),
  attendance_percentage numeric(5,2) not null check (attendance_percentage >= 0 and attendance_percentage <= 100),
  absent_names jsonb not null default '[]'::jsonb,
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  constraint trek_lead_attendance_sum_chk check (present_count + absent_count <= total_count)
);

-- Separate immutable collection ledger for Plan participants (never alters gateway bookings)
create table if not exists public.trek_lead_plan_collections (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.trek_lead_plans(id) on delete cascade,
  participant_id uuid references public.trek_lead_plan_participants(id) on delete set null,
  lead_id uuid not null references public.trek_lead_profiles(id) on delete restrict,
  participant_name text not null,
  location text not null,
  amount_paise integer not null check (amount_paise > 0),
  collection_method text not null check (collection_method in ('cash', 'upi', 'card', 'other_authorised')),
  payment_reference text,
  remarks text,
  verification_status text not null default 'awaiting_verification'
    check (verification_status in ('awaiting_verification', 'verified', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  admin_notes text,
  idempotency_key text unique,
  collected_at timestamptz not null default now()
);

create table if not exists public.trek_lead_completion_reports (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null unique references public.trek_lead_plans(id) on delete cascade,
  lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  current_version integer not null default 1 check (current_version >= 1),
  review_status text not null default 'submitted'
    check (review_status in ('draft', 'submitted', 'needs_corrections', 'approved', 'rejected')),
  summary text not null,
  weather_trail_notes text,
  transport_punctuality text,
  safety_incidents_notes text,
  absentee_followup_notes text,
  recommendations text,
  attendance_percentage numeric(5,2),
  total_collected_paise integer not null default 0,
  admin_feedback text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  submitted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trek_lead_report_versions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.trek_lead_completion_reports(id) on delete cascade,
  version_no integer not null check (version_no >= 1),
  snapshot jsonb not null,
  submitted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (report_id, version_no)
);

create table if not exists public.trek_lead_evidence_photos (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid references public.trek_lead_plans(id) on delete cascade,
  departure_id uuid references public.trek_departures(id) on delete cascade,
  lead_id uuid references public.trek_lead_profiles(id) on delete set null,
  storage_bucket text not null default 'ops-evidence',
  storage_path text not null,
  category text not null default 'group_photo'
    check (category in ('group_photo', 'payment_proof', 'receipt', 'trail_condition', 'attendance_sheet', 'safety_incident')),
  location text,
  caption text,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ── 4. STRICT RLS POLICIES (DENY-BY-DEFAULT) ──────────────────────────────────
alter table public.trek_lead_plans enable row level security;
alter table public.trek_lead_plan_guides enable row level security;
alter table public.trek_lead_plan_participants enable row level security;
alter table public.trek_lead_plan_tokens enable row level security;
alter table public.trek_lead_attendance_logs enable row level security;
alter table public.trek_lead_plan_collections enable row level security;
alter table public.trek_lead_completion_reports enable row level security;
alter table public.trek_lead_report_versions enable row level security;
alter table public.trek_lead_evidence_photos enable row level security;

revoke all on table public.trek_lead_plan_tokens from public, anon, authenticated;

drop policy if exists trek_lead_plans_access on public.trek_lead_plans;
create policy trek_lead_plans_access on public.trek_lead_plans
  for select to authenticated using (public.fn_lead_can_access_plan(id));
drop policy if exists trek_lead_plans_admin_write on public.trek_lead_plans;
create policy trek_lead_plans_admin_write on public.trek_lead_plans
  for all to authenticated
  using (public.fn_can_manage_trek_operations())
  with check (public.fn_can_manage_trek_operations());

drop policy if exists trek_lead_guides_access on public.trek_lead_plan_guides;
create policy trek_lead_guides_access on public.trek_lead_plan_guides
  for select to authenticated using (public.fn_lead_can_access_plan(plan_id));
drop policy if exists trek_lead_guides_admin_write on public.trek_lead_plan_guides;
create policy trek_lead_guides_admin_write on public.trek_lead_plan_guides
  for all to authenticated
  using (public.fn_can_manage_trek_operations())
  with check (public.fn_can_manage_trek_operations());

drop policy if exists trek_lead_participants_access on public.trek_lead_plan_participants;
create policy trek_lead_participants_access on public.trek_lead_plan_participants
  for select to authenticated using (public.fn_lead_can_access_plan(plan_id));
drop policy if exists trek_lead_participants_admin_write on public.trek_lead_plan_participants;
create policy trek_lead_participants_admin_write on public.trek_lead_plan_participants
  for all to authenticated
  using (public.fn_can_manage_trek_operations())
  with check (public.fn_can_manage_trek_operations());

drop policy if exists trek_lead_attendance_access on public.trek_lead_attendance_logs;
create policy trek_lead_attendance_access on public.trek_lead_attendance_logs
  for select to authenticated using (public.fn_lead_can_access_plan(plan_id));

drop policy if exists trek_lead_collections_access on public.trek_lead_plan_collections;
create policy trek_lead_collections_access on public.trek_lead_plan_collections
  for select to authenticated using (public.fn_lead_can_access_plan(plan_id));

drop policy if exists trek_lead_reports_access on public.trek_lead_completion_reports;
create policy trek_lead_reports_access on public.trek_lead_completion_reports
  for select to authenticated using (public.fn_lead_can_access_plan(plan_id));

drop policy if exists trek_lead_report_versions_access on public.trek_lead_report_versions;
create policy trek_lead_report_versions_access on public.trek_lead_report_versions
  for select to authenticated using (
    exists (
      select 1 from public.trek_lead_completion_reports r
      where r.id = report_id and public.fn_lead_can_access_plan(r.plan_id)
    )
  );

create or replace function public.fn_ops_evidence_plan_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v_parts text[];
begin
  if p_name is null or pg_catalog.btrim(p_name) = '' then
    return null;
  end if;
  -- PostgreSQL TEXT natively forbids NUL bytes; do not call pg_catalog.chr(0).
  if pg_catalog.left(p_name, 1) = '/'
     or pg_catalog.strpos(p_name, pg_catalog.chr(92)) > 0
     or pg_catalog.strpos(p_name, '//') > 0
     or pg_catalog.strpos(p_name, pg_catalog.chr(10)) > 0
     or pg_catalog.strpos(p_name, pg_catalog.chr(13)) > 0 then
    return null;
  end if;
  v_parts := pg_catalog.string_to_array(p_name, '/');
  if coalesce(pg_catalog.array_length(v_parts, 1), 0) <> 3 then
    return null;
  end if;
  if v_parts[1] <> 'plans' then
    return null;
  end if;
  if v_parts[3] is null
     or pg_catalog.btrim(v_parts[3]) = ''
     or pg_catalog.btrim(v_parts[3]) <> v_parts[3]
     or v_parts[3] in ('.', '..') then
    return null;
  end if;
  if v_parts[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return v_parts[2]::uuid;
  end if;
  return null;
end;
$$;

revoke all on function public.fn_ops_evidence_plan_id(text) from public, anon;
grant execute on function public.fn_ops_evidence_plan_id(text) to authenticated;

drop policy if exists trek_lead_photos_access on public.trek_lead_evidence_photos;
create policy trek_lead_photos_access on public.trek_lead_evidence_photos
  for select to authenticated using (
    (plan_id is not null and public.fn_lead_can_access_plan(plan_id))
    or public.fn_can_manage_trek_operations()
  );
drop policy if exists trek_lead_photos_insert on public.trek_lead_evidence_photos;
create policy trek_lead_photos_insert on public.trek_lead_evidence_photos
  for insert to authenticated with check (
    public.fn_can_manage_trek_operations()
    or (
      plan_id is not null
      and public.fn_lead_can_access_plan(plan_id)
      and storage_bucket = 'ops-evidence'
      and public.fn_ops_evidence_plan_id(storage_path) = plan_id
    )
  );
drop policy if exists trek_lead_photos_admin_delete on public.trek_lead_evidence_photos;
create policy trek_lead_photos_admin_delete on public.trek_lead_evidence_photos
  for delete to authenticated using (public.fn_can_manage_trek_operations());

-- Private storage bucket hardening (ops-evidence)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ops-evidence',
  'ops-evidence',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

drop policy if exists ops_evidence_auth_upload on storage.objects;
create policy ops_evidence_auth_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'ops-evidence'
    and (
      public.fn_can_manage_trek_operations()
      or case
        when public.fn_ops_evidence_plan_id(name) is not null
          then public.fn_lead_can_access_plan(public.fn_ops_evidence_plan_id(name))
        else false
      end
    )
  );

drop policy if exists ops_evidence_auth_read on storage.objects;
create policy ops_evidence_auth_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'ops-evidence'
    and (
      public.fn_can_manage_trek_operations()
      or case
        when public.fn_ops_evidence_plan_id(name) is not null
          then public.fn_lead_can_access_plan(public.fn_ops_evidence_plan_id(name))
        else false
      end
    )
  );

drop policy if exists ops_evidence_admin_update on storage.objects;
create policy ops_evidence_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations())
  with check (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations());

drop policy if exists ops_evidence_admin_delete on storage.objects;
create policy ops_evidence_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'ops-evidence' and public.fn_can_manage_trek_operations());

-- ── 5. SERVER-SIDE OPERATIONS RPCs ───────────────────────────────────────────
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

create or replace function public.lead_record_plan_attendance(
  p_plan_id uuid,
  p_location text,
  p_total integer,
  p_present integer,
  p_absent integer,
  p_absent_names jsonb default '[]'::jsonb,
  p_participant_updates jsonb default '[]'::jsonb,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_lead_id uuid;
  v_pct numeric(5,2);
  v_log_id uuid;
  v_item jsonb;
begin
  if v_uid is null or not public.fn_lead_can_access_plan(p_plan_id) then
    raise exception 'Access denied to this Trek Plan.' using errcode = '42501';
  end if;
  if p_total is null or p_total < 1 or p_present < 0 or p_absent < 0 or (p_present + p_absent > p_total) then
    raise exception 'Invalid attendance counts: present + absent cannot exceed total assigned participants.' using errcode = '22023';
  end if;

  select id into v_lead_id from public.trek_lead_profiles where user_id = v_uid limit 1;
  v_pct := round((p_present::numeric / p_total::numeric) * 100.0, 2);

  insert into public.trek_lead_attendance_logs (
    plan_id, lead_id, location, total_count, present_count, absent_count,
    unmarked_count, attendance_percentage, absent_names, notes, recorded_by
  ) values (
    p_plan_id, v_lead_id, coalesce(nullif(btrim(p_location), ''), 'Trek Location'),
    p_total, p_present, p_absent, (p_total - p_present - p_absent), v_pct,
    coalesce(p_absent_names, '[]'::jsonb), left(coalesce(p_notes, ''), 1000), v_uid
  ) returning id into v_log_id;

  if jsonb_typeof(p_participant_updates) = 'array' then
    for v_item in select * from jsonb_array_elements(p_participant_updates) loop
      update public.trek_lead_plan_participants
      set attendance_status = coalesce(nullif(v_item->>'status', ''), attendance_status),
          attendance_location = coalesce(nullif(btrim(p_location), ''), attendance_location),
          attendance_marked_at = now(),
          updated_at = now()
      where id = (v_item->>'id')::uuid and plan_id = p_plan_id;
    end loop;
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'ops.attendance_recorded', 'trek_lead_attendance_logs', v_log_id::text,
          jsonb_build_object('plan_id', p_plan_id, 'present', p_present, 'absent', p_absent, 'total', p_total, 'pct', v_pct));

  return jsonb_build_object('ok', true, 'log_id', v_log_id, 'attendance_percentage', v_pct);
end;
$$;

revoke all on function public.lead_record_plan_attendance(uuid, text, integer, integer, integer, jsonb, jsonb, text) from public, anon;
grant execute on function public.lead_record_plan_attendance(uuid, text, integer, integer, integer, jsonb, jsonb, text) to authenticated;

create or replace function public.lead_submit_plan_collection(
  p_plan_id uuid,
  p_participant_id uuid,
  p_amount_paise integer,
  p_method text,
  p_location text,
  p_reference text default null,
  p_remarks text default null,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_lead_id uuid;
  v_pax record;
  v_existing record;
  v_id uuid;
begin
  if v_uid is null or not public.fn_lead_can_access_plan(p_plan_id) then
    raise exception 'Access denied to this Trek Plan.' using errcode = '42501';
  end if;

  select id into v_lead_id from public.trek_lead_profiles where user_id = v_uid limit 1;
  if v_lead_id is null then
    raise exception 'Trek Lead profile is required to record collections.' using errcode = '42501';
  end if;
  if p_amount_paise is null or p_amount_paise <= 0 or p_amount_paise > 25000000 then
    raise exception 'Collection amount must be between 1 paise and 2,50,000 INR.' using errcode = '22023';
  end if;
  if p_method not in ('cash', 'upi', 'card', 'other_authorised') then
    raise exception 'Invalid collection method.' using errcode = '22023';
  end if;

  if nullif(btrim(coalesce(p_idempotency_key, '')), '') is not null then
    select id, verification_status into v_existing from public.trek_lead_plan_collections where idempotency_key = p_idempotency_key limit 1;
    if found then
      return jsonb_build_object('ok', true, 'collection_id', v_existing.id, 'verification_status', v_existing.verification_status, 'idempotent_replay', true);
    end if;
  end if;

  select id, participant_name into v_pax from public.trek_lead_plan_participants where id = p_participant_id and plan_id = p_plan_id limit 1;
  if not found then
    raise exception 'Selected participant does not belong to this assigned Trek Plan.' using errcode = 'P0002';
  end if;

  insert into public.trek_lead_plan_collections (
    plan_id, participant_id, lead_id, participant_name, location,
    amount_paise, collection_method, payment_reference, remarks,
    verification_status, idempotency_key
  ) values (
    p_plan_id, p_participant_id, v_lead_id, v_pax.participant_name,
    coalesce(nullif(btrim(p_location), ''), 'Trek Location'),
    p_amount_paise, p_method, nullif(btrim(coalesce(p_reference, '')), ''),
    nullif(left(btrim(coalesce(p_remarks, '')), 500), ''),
    'awaiting_verification', nullif(btrim(coalesce(p_idempotency_key, '')), '')
  ) returning id into v_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'ops.collection_reported', 'trek_lead_plan_collections', v_id::text,
          jsonb_build_object('plan_id', p_plan_id, 'amount_paise', p_amount_paise, 'method', p_method, 'status', 'awaiting_verification'));

  return jsonb_build_object('ok', true, 'collection_id', v_id, 'verification_status', 'awaiting_verification');
end;
$$;

revoke all on function public.lead_submit_plan_collection(uuid, uuid, integer, text, text, text, text, text) from public, anon;
grant execute on function public.lead_submit_plan_collection(uuid, uuid, integer, text, text, text, text, text) to authenticated;

create or replace function public.lead_submit_plan_report(p_plan_id uuid, p_form jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_lead_id uuid;
  v_summary text := btrim(coalesce(p_form->>'summary', ''));
  v_existing record;
  v_rep_id uuid;
  v_next_ver integer;
begin
  if v_uid is null or not public.fn_lead_can_access_plan(p_plan_id) then
    raise exception 'Access denied to this Trek Plan.' using errcode = '42501';
  end if;
  if char_length(v_summary) < 15 then
    raise exception 'Trek completion summary must be at least 15 characters.' using errcode = '22023';
  end if;

  select id into v_lead_id from public.trek_lead_profiles where user_id = v_uid limit 1;
  select * into v_existing from public.trek_lead_completion_reports where plan_id = p_plan_id for update;

  if not found then
    v_next_ver := 1;
    insert into public.trek_lead_completion_reports (
      plan_id, lead_id, current_version, review_status, summary,
      weather_trail_notes, transport_punctuality, safety_incidents_notes,
      absentee_followup_notes, recommendations, attendance_percentage,
      total_collected_paise, submitted_by
    ) values (
      p_plan_id, v_lead_id, 1, 'submitted', left(v_summary, 3000),
      left(coalesce(p_form->>'weather_trail_notes', ''), 1500),
      left(coalesce(p_form->>'transport_punctuality', ''), 1500),
      left(coalesce(p_form->>'safety_incidents_notes', ''), 1500),
      left(coalesce(p_form->>'absentee_followup_notes', ''), 1500),
      left(coalesce(p_form->>'recommendations', ''), 1500),
      nullif(p_form->>'attendance_percentage', '')::numeric,
      coalesce(nullif(p_form->>'total_collected_paise', '')::integer, 0),
      v_uid
    ) returning id into v_rep_id;
  else
    v_rep_id := v_existing.id;
    v_next_ver := v_existing.current_version + 1;
    update public.trek_lead_completion_reports
    set current_version = v_next_ver,
        review_status = 'submitted',
        summary = left(v_summary, 3000),
        weather_trail_notes = left(coalesce(p_form->>'weather_trail_notes', ''), 1500),
        transport_punctuality = left(coalesce(p_form->>'transport_punctuality', ''), 1500),
        safety_incidents_notes = left(coalesce(p_form->>'safety_incidents_notes', ''), 1500),
        absentee_followup_notes = left(coalesce(p_form->>'absentee_followup_notes', ''), 1500),
        recommendations = left(coalesce(p_form->>'recommendations', ''), 1500),
        attendance_percentage = nullif(p_form->>'attendance_percentage', '')::numeric,
        total_collected_paise = coalesce(nullif(p_form->>'total_collected_paise', '')::integer, total_collected_paise),
        submitted_by = v_uid,
        updated_at = now()
    where id = v_rep_id;
  end if;

  insert into public.trek_lead_report_versions (report_id, version_no, snapshot, submitted_by)
  values (v_rep_id, v_next_ver, p_form || jsonb_build_object('version_no', v_next_ver, 'submitted_at', now()), v_uid);

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'ops.report_submitted', 'trek_lead_completion_reports', v_rep_id::text,
          jsonb_build_object('plan_id', p_plan_id, 'version_no', v_next_ver));

  return jsonb_build_object('ok', true, 'report_id', v_rep_id, 'version_no', v_next_ver, 'review_status', 'submitted');
end;
$$;

revoke all on function public.lead_submit_plan_report(uuid, jsonb) from public, anon;
grant execute on function public.lead_submit_plan_report(uuid, jsonb) to authenticated;

create or replace function public.admin_review_plan_report(p_report_id uuid, p_status text, p_feedback text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_feedback text := nullif(btrim(coalesce(p_feedback, '')), '');
begin
  if v_uid is null or not public.fn_can_manage_trek_operations() then
    raise exception 'Operations manager or admin permission required.' using errcode = '42501';
  end if;
  if v_status not in ('approved', 'needs_corrections', 'rejected') then
    raise exception 'Invalid report review status.' using errcode = '22023';
  end if;
  if v_status in ('needs_corrections', 'rejected') and (v_feedback is null or char_length(v_feedback) < 5) then
    raise exception 'Provide feedback (at least 5 characters) when requesting corrections or rejecting.' using errcode = '22023';
  end if;

  update public.trek_lead_completion_reports
  set review_status = v_status,
      admin_feedback = v_feedback,
      reviewed_by = v_uid,
      reviewed_at = now(),
      updated_at = now()
  where id = p_report_id;

  if not found then
    raise exception 'Trek report not found.' using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'ops.report_reviewed', 'trek_lead_completion_reports', p_report_id::text,
          jsonb_build_object('review_status', v_status, 'feedback', v_feedback));

  return jsonb_build_object('ok', true, 'report_id', p_report_id, 'review_status', v_status);
end;
$$;

revoke all on function public.admin_review_plan_report(uuid, text, text) from public, anon;
grant execute on function public.admin_review_plan_report(uuid, text, text) to authenticated;

commit;
