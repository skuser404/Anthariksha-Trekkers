-- =============================================================================
-- STEP 105 — Certificate Batch Approval Lockdown, FK & Recipient Validation
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON  : Production (nyeuhreixmpajemmhhwb) — identity gate refuses it.
-- STATUS        : PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE.
-- DEPENDS ON    : Step 101 (certificate_batches & certificate_batch_items).
-- FIXES         : GAP-H04 (direct UPDATE bypass of admin_approve_certificate_batch,
--                 missing review_id FK, and missing non-blank recipient_email gate).
-- =============================================================================

begin;

-- 0. Staging identity gate (refuses Production shared database)
do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 105, zero changes): detected % Production-only marker table(s).', v_prod_cnt;
  end if;
  if pg_catalog.to_regclass('public.certificate_batches') is null
     or pg_catalog.to_regclass('public.certificate_batch_items') is null
     or pg_catalog.to_regprocedure('public.admin_approve_certificate_batch(uuid,text)') is null then
    raise exception 'ABORTED (step 105, zero changes): Step 101 must be installed first.';
  end if;
end $$;

-- 1. Lock down direct table UPDATE on approval fields — keep draft metadata editable
revoke update on table public.certificate_batches from authenticated;
grant update (notes, departure_date, source_type, updated_at) on table public.certificate_batches to authenticated;

create or replace function public.fn_certificate_batches_approval_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  if current_setting('role', true) = 'service_role' then
    return new;
  end if;
  if coalesce(current_setting('anth.cert_batch_rpc', true), '') <> '1' then
    if new.status is distinct from old.status
       or new.approved_by is distinct from old.approved_by
       or new.approved_at is distinct from old.approved_at
       or new.dispatched_at is distinct from old.dispatched_at then
      raise exception 'Certificate batch status and approval metadata can only change via audited RPC.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_certificate_batches_approval_guard on public.certificate_batches;
create trigger trg_certificate_batches_approval_guard
  before update on public.certificate_batches
  for each row execute function public.fn_certificate_batches_approval_guard();

-- 1b. Lock down certificate_batch_items (INSERT/UPDATE/DELETE) once parent batch is approved/dispatched
create or replace function public.fn_certificate_batch_items_approval_guard()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
declare
  v_parent_status text;
  v_new_parent_status text;
  v_target_batch_id uuid;
begin
  if current_setting('role', true) = 'service_role'
     or coalesce(current_setting('anth.cert_batch_rpc', true), '') = '1' then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  v_target_batch_id := case when tg_op = 'INSERT' then new.batch_id else old.batch_id end;
  select status into v_parent_status
    from public.certificate_batches
   where id = v_target_batch_id;
  if v_parent_status in ('approved', 'dispatched') then
    if tg_op in ('INSERT', 'DELETE') then
      raise exception 'Approved or dispatched certificate batches cannot add or remove participant items directly.' using errcode = '42501';
    end if;
    if new.recipient_email is distinct from old.recipient_email
       or new.approval_selected is distinct from old.approval_selected
       or new.email_status is distinct from old.email_status
       or new.participant_name is distinct from old.participant_name
       or new.certificate_ref is distinct from old.certificate_ref
       or new.eligibility_status is distinct from old.eligibility_status
       or new.batch_id is distinct from old.batch_id then
      raise exception 'Approved or dispatched certificate batch items cannot be modified directly.' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.batch_id is distinct from old.batch_id then
    select status into v_new_parent_status
      from public.certificate_batches
     where id = new.batch_id;
    if v_new_parent_status in ('approved', 'dispatched') then
      raise exception 'Participant items cannot be moved into an approved or dispatched certificate batch.' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists trg_certificate_batch_items_approval_guard on public.certificate_batch_items;
create trigger trg_certificate_batch_items_approval_guard
  before insert or update or delete on public.certificate_batch_items
  for each row execute function public.fn_certificate_batch_items_approval_guard();

-- 2. Add FK on certificate_batch_items.review_id (when public.testimonials exists and no orphans)
do $$
declare
  v_orphans bigint;
begin
  if pg_catalog.to_regclass('public.testimonials') is not null
     and not exists (
       select 1 from pg_catalog.pg_constraint
       where conrelid = 'public.certificate_batch_items'::regclass
         and conname = 'certificate_batch_items_review_id_fkey'
     ) then
    select count(*) into v_orphans
    from public.certificate_batch_items i
    left join public.testimonials t on t.id = i.review_id
    where i.review_id is not null and t.id is null;
    if v_orphans > 0 then
      raise exception 'ABORTED (step 105, zero changes): found % orphan review_id row(s) in certificate_batch_items.', v_orphans;
    end if;
    alter table public.certificate_batch_items
      add constraint certificate_batch_items_review_id_fkey
      foreign key (review_id) references public.testimonials(id) on delete set null;
  end if;
end $$;

-- 3. Harden admin_approve_certificate_batch to require valid non-blank recipient_email
create or replace function public.admin_approve_certificate_batch(p_batch_id uuid, p_notes text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_batch_status text;
  v_selected_count integer := 0;
  v_invalid_email_count integer := 0;
  v_queued_count integer := 0;
begin
  if v_uid is null or not (public.has_admin_permission('bookings', 'approve') or public.has_admin_permission('reviews', 'approve') or public.fn_can_manage_trek_operations()) then
    raise exception 'Certificate batch approval permission required.' using errcode = '42501';
  end if;
  if not public.admin_session_valid() then
    raise exception 'Valid admin MFA session required to approve certificate batches.' using errcode = '42501';
  end if;

  select status into v_batch_status
    from public.certificate_batches
   where id = p_batch_id
     for update;
  if not found then
    raise exception 'Certificate batch not found.' using errcode = 'P0002';
  end if;
  if v_batch_status = 'dispatched' then
    raise exception 'Dispatched certificate batches cannot be re-approved.' using errcode = '22023';
  end if;

  select
    count(*),
    count(*) filter (where recipient_email is null or btrim(recipient_email) = '' or btrim(recipient_email) !~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$')
    into v_selected_count, v_invalid_email_count
  from public.certificate_batch_items
  where batch_id = p_batch_id
    and approval_selected = true
    and eligibility_status <> 'ineligible';

  if v_selected_count = 0 then
    raise exception 'Cannot approve batch with zero eligible selected participants.' using errcode = '22023';
  end if;
  if v_invalid_email_count > 0 then
    raise exception 'Cannot approve batch: % selected participant(s) are missing a valid recipient email.', v_invalid_email_count using errcode = '22023';
  end if;

  perform pg_catalog.set_config('anth.cert_batch_rpc', '1', true);

  update public.certificate_batches
  set status = 'approved',
      approved_by = v_uid,
      approved_at = now(),
      notes = coalesce(nullif(btrim(p_notes), ''), notes),
      updated_at = now()
  where id = p_batch_id;

  -- Restore Step 101 queueing step so ops_send_certificate_batch_emails dispatches approved items.
  update public.certificate_batch_items
  set email_status = case
        when approval_selected = true and eligibility_status <> 'ineligible' then 'queued'
        else 'skipped'
      end,
      updated_at = now()
  where batch_id = p_batch_id
    and email_status in ('pending', 'queued', 'skipped', 'failed', 'pending_provider_config');

  select count(*)::integer into v_queued_count
    from public.certificate_batch_items
   where batch_id = p_batch_id and email_status = 'queued';

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    v_uid,
    'certificates.batch_approved',
    'certificate_batches',
    p_batch_id::text,
    pg_catalog.jsonb_build_object('selected_count', v_selected_count, 'queued_count', v_queued_count)
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'batch_id', p_batch_id,
    'status', 'approved',
    'selected_count', v_selected_count,
    'queued_count', v_queued_count
  );
end;
$$;

revoke all on function public.admin_approve_certificate_batch(uuid, text) from public, anon;
grant execute on function public.admin_approve_certificate_batch(uuid, text) to authenticated;

notify pgrst, 'reload schema';

commit;
