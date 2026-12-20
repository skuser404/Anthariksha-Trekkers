-- =============================================================================
-- STEP 92 — Trek completion certificates; batch numbers and batch galleries (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production:
--              production has not been reconciled (docs/audit/CONSOLIDATED_REMEDIATION/07).
-- Requires:    13 + 17 (group pictures), 33 (bookings, travellers, completion), 70 (tickets),
--              72 (attendance: present_count). Independent of steps 90 and 94.
-- Kind:        schema + functions. No existing row is changed.
--
-- What it adds
--   1. trek_certificates: one certificate per PARTICIPANT of a booking (lead booker or a
--      traveller on the booking roster), never one per booking. Issued only by booking
--      managers with a fresh MFA step-up, only when:
--        * the booking is marked "completed" by staff (admin_complete_bookings, step 33) —
--          payment or a ticket is NOT enough;
--        * the trek date has arrived;
--        * the participant is on the booking roster;
--        * the number of certificates does not exceed the attendance recorded for the
--          booking (step 72 present_count) or, without attendance, the party size.
--      Each certificate has an unguessable reference (AT-CERT-YYYY-XXXXXXXXXX, 50 random bits).
--      Revoking keeps the row (verification then says "revoked"); re-issuing creates a new
--      reference. Issue and revoke are audited; the reason is kept in a staff-only table.
--   2. verify_trek_certificate(ref): public check that returns the trip, date, batch and a
--      shortened name (first name + initial). No e-mail, phone or booking data.
--   3. Customers read their own certificates (row-level security); staff with ticketing
--      access read all. Nobody writes the tables directly.
--   4. batches.batch_code (for example AT-KUD-001 — the owner chooses the numbers), link to a
--      departure, and a gallery switch per batch. admin_create_trek_batch() creates one.
--   5. trek_group_pictures.is_featured (changing it needs gallery.publish, like publishing).
--   6. list_visible_group_pictures() also returns batch number, batch label and featured flag
--      and hides pictures of a batch whose gallery is switched off. The step 17 permission
--      rule (gallery.view) is kept unchanged.
--
-- Not changed: bookings, booking completion, tickets, invoices, payments, storage policies,
-- the moderation / consent / publication gates of group pictures.
--
-- Do NOT run 84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql: its certificate table is one
-- row per booking (see docs/completion/new_year_2027/01_STEP84_REVIEW.md). The preflight
-- refuses if it is installed.
--
-- Rollback: 92R. Verify: 93 (read-only).
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.trek_group_pictures') is null
     or to_regprocedure('public.list_visible_group_pictures(text, integer, integer)') is null
     or to_regprocedure('public.can_view_group_picture(text)') is null
     or to_regprocedure('public.has_admin_permission(text, text)') is null then
    raise exception 'STEP92 PREFLIGHT: steps 13 and 17 (group pictures) are not installed.';
  end if;
  if position('has_admin_permission(''gallery'', ''view'')' in
       (select prosrc from pg_proc where oid = to_regprocedure('public.list_visible_group_pictures(text, integer, integer)'))) = 0 then
    raise exception 'STEP92 PREFLIGHT: list_visible_group_pictures is not the step 17 version (another step replaced it).';
  end if;
  if to_regclass('public.batches') is null or to_regclass('public.booking_travellers') is null
     or to_regprocedure('public.admin_complete_bookings(uuid[], text)') is null then
    raise exception 'STEP92 PREFLIGHT: batches, booking_travellers or admin_complete_bookings (step 33) are missing.';
  end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public'
                  and table_name = 'departure_passenger_assignments' and column_name = 'present_count') then
    raise exception 'STEP92 PREFLIGHT: step 72 (attendance) is not installed.';
  end if;
  if to_regprocedure('public.fn_can_manage_ticketing()') is null or to_regprocedure('public.fn_can_view_ticketing()') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text, text, text, text, jsonb, uuid)') is null
     or to_regprocedure('public._can_edit_catalogue()') is null then
    raise exception 'STEP92 PREFLIGHT: admin helpers (steps 16, 33, 50) are missing.';
  end if;
  if to_regclass('public.trek_certificates') is not null
     and not exists (select 1 from information_schema.columns where table_schema = 'public'
                      and table_name = 'trek_certificates' and column_name = 'participant_key') then
    raise exception 'STEP92 PREFLIGHT: a different trek_certificates table exists (84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql). Roll it back first.';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public'
              and table_name = 'batches' and column_name = 'batch_code')
     and not exists (select 1 from pg_constraint where conname = 'batches_batch_code_chk') then
    raise exception 'STEP92 PREFLIGHT: batches.batch_code exists from another step (84_NY27). Roll it back first.';
  end if;
end $$;

-- ── 1. BATCH NUMBERS AND BATCH GALLERIES ─────────────────────────────────────
alter table public.batches
  add column if not exists batch_code text
    constraint batches_batch_code_chk check (batch_code is null or batch_code ~ '^[A-Z0-9][A-Z0-9-]{2,31}$'),
  add column if not exists departure_id uuid references public.trek_departures(id) on delete set null,
  add column if not exists gallery_published boolean not null default true;
create unique index if not exists batches_batch_code_uq on public.batches (batch_code) where batch_code is not null;

comment on column public.batches.batch_code is
  'Batch number chosen by the owner (for example AT-KUD-001). Unique. Used on group photos and certificates.';
comment on column public.batches.gallery_published is
  'false hides every picture of this batch from the public gallery (pictures keep their own publication status).';

alter table public.trek_group_pictures
  add column if not exists is_featured boolean not null default false;

-- Featuring a picture changes the public pages, so it needs gallery.publish (as publishing does).
create or replace function public.fn_tgp_feature_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_user = 'authenticated' and auth.uid() is not null
     and new.is_featured is distinct from (case when tg_op = 'UPDATE' then old.is_featured else false end)
     and not public.has_admin_permission('gallery', 'publish') then
    raise exception 'Permission denied: gallery.publish is required to feature a picture.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_tgp_feature_guard on public.trek_group_pictures;
create trigger trg_tgp_feature_guard
  before insert or update on public.trek_group_pictures
  for each row execute function public.fn_tgp_feature_guard();

-- ── 2. CERTIFICATES ─────────────────────────────────────────────────────────
create table if not exists public.trek_certificates (
  id uuid primary key default gen_random_uuid(),
  certificate_ref text not null
    constraint trek_certificates_ref_chk check (certificate_ref ~ '^AT-CERT-[0-9]{4}-[A-HJ-NP-Z2-9]{10}$'),
  booking_id uuid not null references public.bookings(id) on delete restrict,
  traveller_id uuid references public.booking_travellers(id) on delete restrict,
  -- 'lead' for the lead booker, otherwise the traveller id: one issued certificate per participant.
  participant_key text not null,
  participant_name text not null
    constraint trek_certificates_name_chk check (char_length(btrim(participant_name)) between 2 and 120 and participant_name !~ '[<>]'),
  user_id uuid references auth.users(id) on delete set null,
  trek_id text references public.treks(id) on delete restrict,
  trek_name text not null,
  trek_date date,
  batch_id uuid references public.batches(id) on delete set null,
  batch_code text,
  status text not null default 'issued'
    constraint trek_certificates_status_chk check (status in ('issued', 'revoked')),
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  reissue_of uuid references public.trek_certificates(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint trek_certificates_ref_uq unique (certificate_ref),
  constraint trek_certificates_participant_chk check (
    (participant_key = 'lead' and traveller_id is null) or participant_key = traveller_id::text),
  constraint trek_certificates_revoked_chk check ((status = 'revoked') = (revoked_at is not null))
);
create unique index if not exists trek_certificates_one_issued
  on public.trek_certificates (booking_id, participant_key) where status = 'issued';
create index if not exists trek_certificates_user_idx on public.trek_certificates (user_id);
create index if not exists trek_certificates_booking_idx on public.trek_certificates (booking_id);

comment on table public.trek_certificates is
  'Completion certificates, one per participant. Written only by admin_issue_trek_certificate / admin_revoke_trek_certificate.';

-- Staff-only history (who issued or revoked, and why). Append-only.
create table if not exists public.trek_certificate_events (
  id uuid primary key default gen_random_uuid(),
  certificate_id uuid not null references public.trek_certificates(id) on delete restrict,
  action text not null constraint trek_certificate_events_action_chk check (action in ('issued', 'revoked')),
  actor_id uuid references auth.users(id) on delete set null,
  reason text constraint trek_certificate_events_reason_chk check (reason is null or char_length(reason) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists trek_certificate_events_cert_idx on public.trek_certificate_events (certificate_id);

create or replace function public.fn_trek_certificate_events_append_only()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  raise exception 'Certificate history cannot be changed.' using errcode = '42501';
end;
$$;
drop trigger if exists trg_trek_certificate_events_append_only on public.trek_certificate_events;
create trigger trg_trek_certificate_events_append_only
  before update or delete on public.trek_certificate_events
  for each row execute function public.fn_trek_certificate_events_append_only();

-- Reference: AT-CERT-<year>-<10 characters from a 32-letter alphabet without 0/O/1/I>.
create or replace function public._certificate_ref(p_year integer)
returns text
language plpgsql
volatile
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_alpha constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_out text;
  i integer;
begin
  loop
    v_bytes := extensions.gen_random_bytes(10);
    v_out := '';
    for i in 0..9 loop
      v_out := v_out || substr(v_alpha, (get_byte(v_bytes, i) % 32) + 1, 1);
    end loop;
    v_out := format('AT-CERT-%s-%s', lpad(p_year::text, 4, '0'), v_out);
    exit when not exists (select 1 from public.trek_certificates where certificate_ref = v_out);
  end loop;
  return v_out;
end;
$$;

-- The people on a booking: the lead booker and every traveller on the roster (travellers of
-- the enquiry the booking came from count too, as in the step 70 ticket).
create or replace function public._booking_participants(p_booking_id uuid)
returns table (participant_key text, traveller_id uuid, full_name text)
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  with b as (select id, full_name, source_enquiry_id from public.bookings where id = p_booking_id),
  roster as (
    select t.id, btrim(t.full_name) full_name from public.booking_travellers t, b where t.booking_id = b.id
    union
    select t.id, btrim(t.full_name) from public.booking_travellers t, b
     where b.source_enquiry_id is not null and t.enquiry_id = b.source_enquiry_id
       and not exists (select 1 from public.booking_travellers x where x.booking_id = b.id)
  )
  select 'lead', null::uuid, btrim(b.full_name) from b
   where not exists (select 1 from roster r where lower(r.full_name) = lower(btrim(b.full_name)))
  union all
  select r.id::text, r.id, r.full_name from roster r;
$$;

create or replace function public._is_certificate_eligible_trek(p_trek_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_cat text;
begin
  if p_trek_id is null or btrim(p_trek_id) = '' or p_trek_id = 'chikmagalur-backpacking' then
    return false;
  end if;
  select t.experience_category into v_cat from public.treks t where t.id = p_trek_id;
  if not found then
    return false;
  end if;
  return lower(coalesce(v_cat, 'trekking')) not in ('state_tourism', 'homestays', 'sightseeing', 'other');
end;
$$;
revoke all on function public._is_certificate_eligible_trek(text) from public, anon, authenticated;

-- Issues one certificate. p_traveller_id picks a roster entry; otherwise p_participant_name
-- must match exactly one participant (case-insensitive); with neither, the lead booker.
-- Calling again for a participant who already has an issued certificate returns it.
create or replace function public.admin_issue_trek_certificate(
  p_booking_id uuid,
  p_batch_code text default null,
  p_participant_name text default null,
  p_traveller_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_name text := nullif(btrim(coalesce(p_participant_name, '')), '');
  v_code text := nullif(upper(btrim(coalesce(p_batch_code, ''))), '');
  v_key text;
  v_trav uuid;
  v_pname text;
  v_matches integer;
  v_existing public.trek_certificates%rowtype;
  v_prev uuid;
  v_batch public.batches%rowtype;
  v_present integer;
  v_cap integer;
  v_issued integer;
  v_id uuid;
  v_ref text;
  v_date date;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'Permission denied: booking management access is required to issue certificates.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();

  select * into b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if b.status <> 'completed' then
    raise exception 'Certificates are issued only after staff mark the trek completed for this booking (current status: %).', b.status
      using errcode = '22023';
  end if;
  if not public._is_certificate_eligible_trek(b.trek_id) then
    raise exception 'Completion certificates are issued only for completed trek departures (sightseeing and custom non-trek trips are excluded).'
      using errcode = '22023';
  end if;
  v_date := b.trek_date;
  if v_date is null or v_date > current_date then
    raise exception 'The trek date of this booking has not arrived yet.' using errcode = '22023';
  end if;

  -- Who is the participant?
  if p_traveller_id is not null then
    select p.participant_key, p.traveller_id, p.full_name into v_key, v_trav, v_pname
      from public._booking_participants(b.id) p where p.traveller_id = p_traveller_id;
    if v_key is null then
      raise exception 'That traveller is not on this booking.' using errcode = '22023';
    end if;
  elsif v_name is not null then
    select count(*)::integer into v_matches from public._booking_participants(b.id) p where lower(p.full_name) = lower(v_name);
    if v_matches = 0 then
      raise exception 'No participant named "%" is on this booking. Add the traveller to the booking first.', v_name using errcode = '22023';
    elsif v_matches > 1 then
      raise exception 'Several participants are named "%": choose the traveller.', v_name using errcode = '22023';
    end if;
    select p.participant_key, p.traveller_id, p.full_name into v_key, v_trav, v_pname
      from public._booking_participants(b.id) p where lower(p.full_name) = lower(v_name);
  else
    select p.participant_key, p.traveller_id, p.full_name into v_key, v_trav, v_pname
      from public._booking_participants(b.id) p
     where lower(p.full_name) = lower(btrim(b.full_name))
     order by (p.participant_key = 'lead') desc limit 1;
  end if;

  select * into v_existing from public.trek_certificates
   where booking_id = b.id and participant_key = v_key and status = 'issued';
  if found then
    return jsonb_build_object('ok', true, 'already_issued', true, 'id', v_existing.id, 'certificate_id', v_existing.id,
      'certificate_ref', v_existing.certificate_ref, 'participant_name', v_existing.participant_name,
      'status', v_existing.status, 'batch_code', v_existing.batch_code, 'trek_name', v_existing.trek_name,
      'trek_date', v_existing.trek_date, 'issued_at', v_existing.issued_at);
  end if;

  -- Batch: the given batch number of this trip, or the trip's batch that starts on the trek date.
  if v_code is not null then
    select * into v_batch from public.batches where batch_code = v_code;
    if not found then
      raise exception 'Batch % does not exist.', v_code using errcode = '22023';
    end if;
    if v_batch.trek_id is distinct from b.trek_id then
      raise exception 'Batch % belongs to another trip.', v_code using errcode = '22023';
    end if;
  else
    select * into v_batch from public.batches
     where trek_id = b.trek_id and start_date = v_date and batch_code is not null
     order by created_at limit 1;
  end if;

  -- Attendance: never more certificates than people recorded present (or the party size).
  select sum(a.present_count)::integer into v_present
    from public.departure_passenger_assignments a where a.booking_id = b.id and a.present_count is not null;
  v_cap := coalesce(v_present, b.party_size);
  select count(*)::integer into v_issued from public.trek_certificates where booking_id = b.id and status = 'issued';
  if v_issued + 1 > v_cap then
    raise exception 'Attendance for this booking allows % certificate(s); % already issued.', v_cap, v_issued using errcode = '22023';
  end if;

  select id into v_prev from public.trek_certificates
   where booking_id = b.id and participant_key = v_key and status = 'revoked'
   order by revoked_at desc limit 1;

  v_ref := public._certificate_ref(extract(year from v_date)::integer);
  insert into public.trek_certificates (
    certificate_ref, booking_id, traveller_id, participant_key, participant_name, user_id,
    trek_id, trek_name, trek_date, batch_id, batch_code, reissue_of)
  values (
    v_ref, b.id, v_trav, v_key, v_pname, b.user_id,
    b.trek_id, coalesce(nullif(btrim(b.trek_name), ''), (select t.name from public.treks t where t.id = b.trek_id), 'Anthariksha trek'),
    v_date, v_batch.id, v_batch.batch_code, v_prev)
  returning id into v_id;

  insert into public.trek_certificate_events (certificate_id, action, actor_id) values (v_id, 'issued', auth.uid());
  perform public._audit('certificate.issued', 'trek_certificates', v_id::text, 'success',
    jsonb_build_object('booking_id', b.id, 'participant_key', v_key, 'certificate_ref', v_ref,
                       'batch_code', v_batch.batch_code, 'reissue_of', v_prev));

  return jsonb_build_object('ok', true, 'already_issued', false, 'id', v_id, 'certificate_id', v_id,
    'certificate_ref', v_ref, 'participant_name', v_pname, 'status', 'issued', 'batch_code', v_batch.batch_code,
    'trek_name', (select trek_name from public.trek_certificates where id = v_id), 'trek_date', v_date,
    'issued_at', now(), 'reissue_of', v_prev);
end;
$$;

create or replace function public.admin_revoke_trek_certificate(p_certificate_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  c public.trek_certificates%rowtype;
begin
  if not public.fn_can_manage_ticketing() then
    raise exception 'Permission denied: booking management access is required to revoke certificates.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if v_reason is null or char_length(v_reason) not between 5 and 300 then
    raise exception 'Give the reason for revoking (5 to 300 characters).' using errcode = '22023';
  end if;
  select * into c from public.trek_certificates where id = p_certificate_id for update;
  if not found then
    raise exception 'Certificate not found.' using errcode = 'P0002';
  end if;
  if c.status <> 'issued' then
    raise exception 'This certificate is already revoked.' using errcode = '22023';
  end if;
  update public.trek_certificates set status = 'revoked', revoked_at = now() where id = c.id;
  insert into public.trek_certificate_events (certificate_id, action, actor_id, reason) values (c.id, 'revoked', auth.uid(), v_reason);
  perform public._audit('certificate.revoked', 'trek_certificates', c.id::text, 'success',
    jsonb_build_object('booking_id', c.booking_id, 'certificate_ref', c.certificate_ref, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'id', c.id, 'certificate_ref', c.certificate_ref, 'status', 'revoked');
end;
$$;

-- Staff: the participants of a booking and their certificate status (for the issue screen).
create or replace function public.admin_list_certificate_candidates(p_booking_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Permission denied: ticketing access is required.' using errcode = '42501';
  end if;
  select * into b from public.bookings where id = p_booking_id;
  if not found then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'booking_id', b.id, 'status', b.status, 'trek_date', b.trek_date, 'party_size', b.party_size,
    'present_count', (select sum(a.present_count)::integer from public.departure_passenger_assignments a
                       where a.booking_id = b.id and a.present_count is not null),
    'trek_eligible', public._is_certificate_eligible_trek(b.trek_id),
    'eligible', b.status = 'completed' and b.trek_date <= current_date and public._is_certificate_eligible_trek(b.trek_id),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
               'participant_key', p.participant_key, 'traveller_id', p.traveller_id, 'full_name', p.full_name,
               'certificate', (select jsonb_build_object('id', c.id, 'certificate_ref', c.certificate_ref, 'status', c.status,
                                                          'issued_at', c.issued_at)
                                 from public.trek_certificates c
                                where c.booking_id = b.id and c.participant_key = p.participant_key
                                order by (c.status = 'issued') desc, c.issued_at desc limit 1))
             order by (p.participant_key = 'lead') desc, p.full_name)
        from public._booking_participants(b.id) p), '[]'::jsonb));
end;
$$;

-- Public verification. Accepts the reference printed on the certificate.
create or replace function public.verify_trek_certificate(p_certificate_ref text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_ref text := upper(btrim(coalesce(p_certificate_ref, '')));
  c public.trek_certificates%rowtype;
  v_parts text[];
  v_label text;
begin
  if v_ref !~ '^AT-CERT-[0-9]{4}-[A-HJ-NP-Z2-9]{10}$' then
    return jsonb_build_object('valid', false, 'status', 'not_found');
  end if;
  select * into c from public.trek_certificates where certificate_ref = v_ref;
  if not found then
    return jsonb_build_object('valid', false, 'status', 'not_found');
  end if;
  v_parts := regexp_split_to_array(btrim(c.participant_name), '\s+');
  v_label := v_parts[1] || case when cardinality(v_parts) > 1
                                then ' ' || upper(left(v_parts[cardinality(v_parts)], 1)) || '.' else '' end;
  return jsonb_build_object(
    'valid', c.status = 'issued', 'status', c.status, 'certificate_ref', c.certificate_ref,
    'participant_label', v_label, 'trek_name', c.trek_name, 'trek_date', c.trek_date,
    'batch_code', c.batch_code, 'issued_at', c.issued_at,
    'revoked_at', case when c.status = 'revoked' then c.revoked_at end);
end;
$$;

-- ── 3. BATCHES ──────────────────────────────────────────────────────────────
-- Creates a batch record for operations, group photos and certificates. It is NOT a public
-- departure date (those are managed in Departures, step 72), so it is stored inactive and
-- the old public batch list does not show it.
create or replace function public.admin_create_trek_batch(
  p_trek_id text,
  p_batch_code text,
  p_start_date date,
  p_end_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_batch_code, '')));
  v_trek public.treks%rowtype;
  v_dep uuid;
  v_id uuid;
begin
  if not (public._can_edit_catalogue() or public.has_admin_permission('gallery', 'upload')) then
    raise exception 'Permission denied: catalogue editing or gallery upload access is required.' using errcode = '42501';
  end if;
  if v_code !~ '^[A-Z0-9][A-Z0-9-]{2,31}$' then
    raise exception 'Batch number: 3 to 32 capital letters, digits or hyphens (for example AT-KUD-001).' using errcode = '22023';
  end if;
  select * into v_trek from public.treks where id = p_trek_id;
  if not found then
    raise exception 'Trip not found.' using errcode = 'P0002';
  end if;
  if p_start_date is null or (p_end_date is not null and p_end_date < p_start_date) then
    raise exception 'Give a start date, and an end date on or after it.' using errcode = '22023';
  end if;
  if exists (select 1 from public.batches where batch_code = v_code) then
    raise exception 'Batch number % is already used.', v_code using errcode = '23505';
  end if;
  select d.id into v_dep from public.trek_departures d where d.trek_id = v_trek.id and d.departure_date = p_start_date;
  insert into public.batches (trek_id, trek_label, start_date, end_date, date_label, is_active, batch_code, departure_id)
  values (v_trek.id, v_trek.name, p_start_date, coalesce(p_end_date, p_start_date), v_code, false, v_code, v_dep)
  returning id into v_id;
  perform public._audit('batch.created', 'batches', v_id::text, 'success',
    jsonb_build_object('trek_id', v_trek.id, 'batch_code', v_code, 'start_date', p_start_date, 'departure_id', v_dep));
  return jsonb_build_object('ok', true, 'id', v_id, 'batch_id', v_id, 'trek_id', v_trek.id, 'batch_code', v_code,
    'date_label', v_code, 'start_date', p_start_date, 'end_date', coalesce(p_end_date, p_start_date), 'departure_id', v_dep);
end;
$$;

-- ── 4. PUBLIC GALLERY: step 17 text plus batch and featured fields (lines marked "step 92") ──
create or replace function public.list_visible_group_pictures(p_trek_id text default null, p_limit integer default 48, p_offset integer default 0)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(jsonb_agg(r order by r.trek_date desc nulls last, r.display_order, r.created_at desc), '[]'::jsonb)
  from (
    select g.id, g.trek_id, g.trek_date, g.storage_path, g.caption, g.description,
           g.width, g.height, g.display_order, g.created_at,
           (g.publication_status = 'published') as is_public,
           g.batch_id, bt.batch_code, coalesce(bt.batch_code, bt.date_label) as batch_label, g.is_featured  -- step 92
    from public.trek_group_pictures g
    left join public.batches bt on bt.id = g.batch_id                                                -- step 92
    where (p_trek_id is null or g.trek_id = p_trek_id)
      and public.can_view_group_picture(g.storage_path)
      and (
        g.publication_status = 'published'
        or not public.has_admin_permission('gallery', 'view') -- admins use the admin view
      )
      and (bt.id is null or bt.gallery_published)                                                    -- step 92
    order by g.trek_date desc nulls last, g.display_order, g.created_at desc
    limit least(greatest(coalesce(p_limit, 48), 1), 200)
    offset greatest(coalesce(p_offset, 0), 0)
  ) r;
$$;

-- ── 5. ROW-LEVEL SECURITY AND GRANTS ─────────────────────────────────────────
alter table public.trek_certificates enable row level security;
alter table public.trek_certificate_events enable row level security;

drop policy if exists trek_certificates_owner_read on public.trek_certificates;
create policy trek_certificates_owner_read on public.trek_certificates
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists trek_certificates_staff_read on public.trek_certificates;
create policy trek_certificates_staff_read on public.trek_certificates
  for select to authenticated using (public.fn_can_view_ticketing());
drop policy if exists trek_certificate_events_staff_read on public.trek_certificate_events;
create policy trek_certificate_events_staff_read on public.trek_certificate_events
  for select to authenticated using (public.fn_can_view_ticketing());

revoke all on table public.trek_certificates, public.trek_certificate_events from public, anon, authenticated;
grant select on table public.trek_certificates, public.trek_certificate_events to authenticated;
grant all on table public.trek_certificates, public.trek_certificate_events to service_role;

revoke all on function public._certificate_ref(integer), public._booking_participants(uuid),
  public.fn_trek_certificate_events_append_only(), public.fn_tgp_feature_guard() from public, anon, authenticated;
grant execute on function public._certificate_ref(integer), public._booking_participants(uuid) to service_role;

revoke all on function public.admin_issue_trek_certificate(uuid, text, text, uuid), public.admin_revoke_trek_certificate(uuid, text),
  public.admin_list_certificate_candidates(uuid), public.admin_create_trek_batch(text, text, date, date) from public, anon;
grant execute on function public.admin_issue_trek_certificate(uuid, text, text, uuid), public.admin_revoke_trek_certificate(uuid, text),
  public.admin_list_certificate_candidates(uuid), public.admin_create_trek_batch(text, text, date, date) to authenticated, service_role;

revoke all on function public.verify_trek_certificate(text) from public;
grant execute on function public.verify_trek_certificate(text) to anon, authenticated, service_role;

-- list_visible_group_pictures keeps its existing grants (create or replace does not change them).

-- ── 6. POST-CONDITIONS ───────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relname in ('trek_certificates', 'trek_certificate_events') and not c.relrowsecurity) then
    raise exception 'STEP92 ABORTED: row-level security is off on a certificate table.';
  end if;
  if has_table_privilege('anon', 'public.trek_certificates', 'select')
     or has_table_privilege('authenticated', 'public.trek_certificates', 'insert')
     or has_table_privilege('authenticated', 'public.trek_certificates', 'update')
     or has_table_privilege('authenticated', 'public.trek_certificates', 'delete')
     or has_table_privilege('authenticated', 'public.trek_certificate_events', 'insert') then
    raise exception 'STEP92 ABORTED: a client role can read or write certificates directly.';
  end if;
  if has_function_privilege('anon', 'public.admin_issue_trek_certificate(uuid, text, text, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public._certificate_ref(integer)', 'execute')
     or not has_function_privilege('anon', 'public.verify_trek_certificate(text)', 'execute') then
    raise exception 'STEP92 ABORTED: a function is callable by the wrong role.';
  end if;
  if position('has_admin_permission(''gallery'', ''view'')' in
       (select prosrc from pg_proc where oid = to_regprocedure('public.list_visible_group_pictures(text, integer, integer)'))) = 0 then
    raise exception 'STEP92 ABORTED: the gallery permission rule of step 17 was lost.';
  end if;
  raise notice 'STEP92_OK: certificates, batch numbers and batch galleries installed; no existing row changed.';
end $$;

commit;
