-- Staging Step 101: Dedicated Certificate Batch Management, Approval Gate & Bulk Email Tracking
-- Builds additively on Step 92 (trek_certificates), Step 96 (reviews) & Step 99 (ops). Target: STAGING ONLY.

begin;

do $$
begin
  if to_regclass('public.treks') is null
     or to_regclass('public.bookings') is null
     or to_regclass('public.trek_certificates') is null
     or to_regclass('public.audit_log') is null
     or to_regprocedure('public.is_admin()') is null
     or to_regprocedure('public.admin_session_valid()') is null
     or to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regprocedure('public.fn_can_manage_trek_operations()') is null then
    raise exception 'ABORTED (step 101, zero changes): Steps 15, 35, 92 and 99 prerequisites must be installed first.';
  end if;
end $$;

create table if not exists public.certificate_batches (
  id uuid primary key default gen_random_uuid(),
  batch_code text not null unique,
  trek_id text references public.treks(id) on delete set null,
  trek_name text not null check (char_length(btrim(trek_name)) between 2 and 160),
  departure_date date,
  source_type text not null default 'combined'
    check (source_type in ('completed_bookings', 'approved_reviews', 'combined')),
  status text not null default 'draft'
    check (status in ('draft', 'ready_for_approval', 'approved', 'dispatched', 'cancelled')),
  candidate_count integer not null default 0 check (candidate_count >= 0),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  dispatched_at timestamptz,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.certificate_batch_items (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.certificate_batches(id) on delete cascade,
  certificate_id uuid references public.trek_certificates(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  review_id uuid,
  trek_id text not null,
  trek_name text not null,
  trek_date date,
  participant_key text not null,
  participant_name text not null check (char_length(btrim(participant_name)) between 2 and 120),
  recipient_email text,
  certificate_ref text,
  eligibility_status text not null default 'eligible'
    check (eligibility_status in ('eligible', 'skipped_duplicate', 'ineligible', 'name_corrected')),
  approval_selected boolean not null default true,
  email_status text not null default 'pending_approval'
    check (email_status in ('pending_approval', 'queued', 'sent', 'failed', 'pending_provider_config', 'skipped')),
  email_error text,
  sent_at timestamptz,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, trek_id, participant_key)
);

alter table public.certificate_batches enable row level security;
alter table public.certificate_batch_items enable row level security;

revoke all on table public.certificate_batches from public, anon, authenticated;
revoke all on table public.certificate_batch_items from public, anon, authenticated;
grant select, insert, update on table public.certificate_batches to authenticated;
grant select, insert, update on table public.certificate_batch_items to authenticated;

drop policy if exists cert_batches_admin_policy on public.certificate_batches;
drop policy if exists cert_batches_select_policy on public.certificate_batches;
create policy cert_batches_select_policy on public.certificate_batches
  for select to authenticated
  using (
    public.is_admin()
    or ((public.has_admin_permission('reviews', 'view') or public.has_admin_permission('bookings', 'view')) and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  );
drop policy if exists cert_batches_write_policy on public.certificate_batches;
create policy cert_batches_write_policy on public.certificate_batches
  for insert to authenticated
  with check (
    public.is_admin()
    or ((public.has_admin_permission('reviews', 'moderate') or public.has_admin_permission('bookings', 'update')) and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  );
drop policy if exists cert_batches_update_policy on public.certificate_batches;
create policy cert_batches_update_policy on public.certificate_batches
  for update to authenticated
  using (
    public.is_admin()
    or ((public.has_admin_permission('reviews', 'approve') or public.has_admin_permission('bookings', 'approve')) and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  )
  with check (
    public.is_admin()
    or ((public.has_admin_permission('reviews', 'approve') or public.has_admin_permission('bookings', 'approve')) and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  );

drop policy if exists cert_batch_items_admin_policy on public.certificate_batch_items;
drop policy if exists cert_batch_items_select_policy on public.certificate_batch_items;
create policy cert_batch_items_select_policy on public.certificate_batch_items
  for select to authenticated
  using (
    public.is_admin()
    or ((public.has_admin_permission('reviews', 'view') or public.has_admin_permission('bookings', 'view')) and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  );
drop policy if exists cert_batch_items_write_policy on public.certificate_batch_items;
create policy cert_batch_items_write_policy on public.certificate_batch_items
  for insert to authenticated
  with check (
    public.is_admin()
    or ((public.has_admin_permission('reviews', 'moderate') or public.has_admin_permission('bookings', 'update')) and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  );
drop policy if exists cert_batch_items_update_policy on public.certificate_batch_items;
create policy cert_batch_items_update_policy on public.certificate_batch_items
  for update to authenticated
  using (
    public.is_admin()
    or ((public.has_admin_permission('reviews', 'moderate') or public.has_admin_permission('reviews', 'approve') or public.has_admin_permission('bookings', 'update') or public.has_admin_permission('bookings', 'approve')) and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  )
  with check (
    public.is_admin()
    or ((public.has_admin_permission('reviews', 'moderate') or public.has_admin_permission('reviews', 'approve') or public.has_admin_permission('bookings', 'update') or public.has_admin_permission('bookings', 'approve')) and public.admin_session_valid())
    or public.fn_can_manage_trek_operations()
  );

-- Explicit server-side Admin approval gate required prior to dispatching bulk certificate emails
create or replace function public.admin_approve_certificate_batch(p_batch_id uuid, p_notes text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_selected_count integer := 0;
begin
  if v_uid is null or not (public.has_admin_permission('bookings', 'approve') or public.has_admin_permission('reviews', 'approve') or public.fn_can_manage_trek_operations()) then
    raise exception 'Certificate batch approval permission required.' using errcode = '42501';
  end if;
  if not public.admin_session_valid() then
    raise exception 'Valid admin MFA session required to approve certificate batches.' using errcode = '42501';
  end if;

  select count(*) into v_selected_count
  from public.certificate_batch_items
  where batch_id = p_batch_id
    and approval_selected = true
    and eligibility_status <> 'ineligible';

  if v_selected_count = 0 then
    raise exception 'Cannot approve batch with zero eligible selected participants.' using errcode = '22023';
  end if;

  update public.certificate_batches
  set status = 'approved',
      approved_by = v_uid,
      approved_at = now(),
      notes = coalesce(nullif(btrim(p_notes), ''), notes),
      updated_at = now()
  where id = p_batch_id;

  if not found then
    raise exception 'Certificate batch not found.' using errcode = 'P0002';
  end if;

  update public.certificate_batch_items
  set email_status = case
        when approval_selected and eligibility_status <> 'ineligible' and coalesce(recipient_email, '') <> '' then 'queued'
        else 'skipped'
      end,
      updated_at = now()
  where batch_id = p_batch_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'certificates.batch_approved', 'certificate_batches', p_batch_id::text,
          jsonb_build_object('selected_count', v_selected_count));

  return jsonb_build_object('ok', true, 'batch_id', p_batch_id, 'status', 'approved', 'queued_count', v_selected_count);
end;
$$;

revoke all on function public.admin_approve_certificate_batch(uuid, text) from public, anon;
grant execute on function public.admin_approve_certificate_batch(uuid, text) to authenticated;

commit;
