-- =============================================================================
-- STEP 114 — Skandagiri Coming Soon Lockdown & Review Moderation Diagnostics
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- DEPENDS ON    : Steps 45, 50, 60, 96, 98, 103, 104, 110 committed.
-- VERIFY        : 114V_SKANDAGIRI_COMING_SOON_AND_REVIEW_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/114R_SKANDAGIRI_COMING_SOON_AND_REVIEW_ROLLBACK.sql
--
-- PURPOSE:
--   1. Restores `not_public_reasons`, `trek_id`, and `trek_name` in
--      public.moderate_trek_review(uuid, text, text) (lost in Step 104) while
--      preserving all Step 98/104/110 security checks (MFA/aal2, RBAC,
--      source in ('customer', 'guest') offline-permission guard, deleted_at
--      rejection, reason <= 500, and unchanged idempotency).
--   2. Marks Skandagiri (`skandagiri` and `skandagiri-trek-bangalore` if present)
--      as `availability_status = 'coming_soon'`, `is_open = false`,
--      `bookable = false` in `public.treks` (and `public.trek_pricing` when the
--      column exists).
--   3. Adds defense-in-depth trigger `trg_block_unbookable_trek_enquiries` on
--      `public.booking_enquiries` so NO booking RPC (legacy or variant) can
--      create an enquiry for a `coming_soon`, `closed`, or non-bookable trek.
--   4. Hardens `public.svc_payment_prepare_order(uuid, uuid, text)` to reject
--      online payment initiation when the booking's trek is `coming_soon`,
--      `closed`, or non-bookable (`code = 'trek_not_bookable'`).
-- =============================================================================

begin;

-- ── 0. STAGING IDENTITY & PREREQUISITE GATE (7-marker Production abort) ──────
do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;

  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 114, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;

  if pg_catalog.to_regclass('public.testimonials') is null
     or pg_catalog.to_regclass('public.treks') is null
     or pg_catalog.to_regclass('public.bookings') is null
     or pg_catalog.to_regclass('public.booking_enquiries') is null
     or pg_catalog.to_regclass('public.payment_gateway_orders') is null
     or pg_catalog.to_regclass('public.payment_gateway_settings') is null then
    raise exception 'ABORTED (step 114, zero changes): required tables missing.';
  end if;

  if pg_catalog.to_regprocedure('public.moderate_trek_review(uuid,text,text)') is null
     or pg_catalog.to_regprocedure('public.get_public_trek_reviews(text,integer,integer)') is null
     or pg_catalog.to_regprocedure('public.svc_payment_prepare_order(uuid,uuid,text)') is null
     or pg_catalog.to_regprocedure('public.has_admin_permission(text,text)') is null
     or pg_catalog.to_regprocedure('public.admin_mfa_satisfied()') is null then
    raise exception 'ABORTED (step 114, zero changes): required review/payment/auth RPCs missing.';
  end if;
end $$;

-- ── 1. RESTORE not_public_reasons + trek_name IN moderate_trek_review ────────
create or replace function public.moderate_trek_review(p_review_id uuid, p_decision text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
  v_post record;
  v_trek_name text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_action text;
  v_unchanged boolean := false;
  v_can_publish boolean;
  v_reasons text[] := array[]::text[];
begin
  v_action := case v_decision when 'publish' then 'publish' when 'unpublish' then 'unpublish' else 'moderate' end;
  if v_uid is null or not public.has_admin_permission('reviews', v_action) then
    raise exception 'Permission denied: reviews.% is required for this decision.', v_action using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required for review moderation.' using errcode = '42501';
  end if;
  if v_decision not in (
    'approve', 'approve_with_offline_permission', 'reject', 'request_changes',
    'needs_clarification', 'archive', 'publish', 'unpublish',
    'revoke_permission', 'record_offline_permission'
  ) then
    raise exception 'Unknown moderation decision.' using errcode = '22023';
  end if;
  if v_decision in ('reject', 'request_changes', 'needs_clarification', 'revoke_permission', 'record_offline_permission', 'approve_with_offline_permission')
     and (v_reason is null or char_length(v_reason) < 5) then
    raise exception 'A reason of at least 5 characters is required for this decision.' using errcode = '22023';
  end if;
  if v_reason is not null and char_length(v_reason) > 500 then
    raise exception 'Reason must be 500 characters or fewer.' using errcode = '22023';
  end if;

  select * into v_row from public.testimonials where id = p_review_id for update;
  if not found then
    raise exception 'Review not found.' using errcode = 'P0002';
  end if;
  if v_row.moderation_status = 'deleted' or v_row.deleted_at is not null then
    raise exception 'Deleted reviews cannot be moderated or republished.' using errcode = 'P0002';
  end if;

  v_can_publish := public.has_admin_permission('reviews', 'publish');
  perform pg_catalog.set_config('anth.audit_reason', coalesce(v_reason, v_decision), true);

  if v_decision = 'approve' then
    if v_row.moderation_status = 'approved' then
      v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'approved',
          is_published = coalesce(permission_granted, false) and v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'approve_with_offline_permission' then
    if v_row.source in ('customer', 'guest') then
      raise exception 'Customer/guest reviews receive publication permission only from the reviewer.' using errcode = '22023';
    end if;
    if v_row.moderation_status = 'approved' and coalesce(v_row.permission_granted, false) then
      v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = true, permission_source = 'offline_recorded',
          moderation_status = 'approved', is_published = v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'reject' then
    if v_row.moderation_status = 'rejected' then
      v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'rejected', is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision in ('request_changes', 'needs_clarification') then
    if v_row.source not in ('customer', 'guest') then
      raise exception 'Clarification or change requests apply only to customer/guest-submitted reviews.' using errcode = '22023';
    end if;
    if v_row.moderation_status = 'needs_clarification' then
      v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'needs_clarification', is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'archive' then
    if v_row.moderation_status = 'archived' then
      v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'archived', is_published = false,
          moderation_reason = coalesce(v_reason, 'Archived by moderator'), moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'publish' then
    if v_row.moderation_status <> 'approved' or not coalesce(v_row.permission_granted, false) then
      raise exception 'Only approved reviews with publication permission can be published.' using errcode = '22023';
    end if;
    if v_row.is_published then
      v_unchanged := true;
    else
      update public.testimonials
      set is_published = true, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'unpublish' then
    if not v_row.is_published then
      v_unchanged := true;
    else
      update public.testimonials
      set is_published = false, moderation_reason = coalesce(v_reason, moderation_reason),
          moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'revoke_permission' then
    if not coalesce(v_row.permission_granted, false) then
      v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = false, is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'record_offline_permission' then
    if v_row.source in ('customer', 'guest') then
      raise exception 'Customer/guest reviews receive permission only from the reviewer.' using errcode = '22023';
    end if;
    if coalesce(v_row.permission_granted, false) then
      v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = true, permission_source = 'offline_recorded',
          is_published = (moderation_status = 'approved') and v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  end if;

  select t.id, t.trek_id, t.source, t.moderation_status, t.is_published, t.permission_granted, t.deleted_at
    into v_post
  from public.testimonials t
  where t.id = p_review_id;

  if v_post.trek_id is not null then
    select name into v_trek_name from public.treks where id = v_post.trek_id limit 1;
  end if;

  if v_post.moderation_status <> 'approved' then
    v_reasons := pg_catalog.array_append(v_reasons, 'not_approved');
  end if;
  if not coalesce(v_post.permission_granted, false) then
    if v_post.source in ('customer', 'guest') then
      v_reasons := pg_catalog.array_append(v_reasons, 'reviewer_permission_missing');
    else
      v_reasons := pg_catalog.array_append(v_reasons, 'written_permission_not_recorded');
    end if;
  end if;
  if v_post.moderation_status = 'approved'
     and coalesce(v_post.permission_granted, false)
     and not coalesce(v_post.is_published, false) then
    if not v_can_publish then
      v_reasons := pg_catalog.array_append(v_reasons, 'publish_permission_missing');
    else
      v_reasons := pg_catalog.array_append(v_reasons, 'unpublished');
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'review_id', p_review_id,
    'decision', v_decision,
    'unchanged', v_unchanged,
    'trek_id', v_post.trek_id,
    'trek_name', v_trek_name,
    'moderation_status', v_post.moderation_status,
    'is_published', coalesce(v_post.is_published, false),
    'permission_granted', coalesce(v_post.permission_granted, false),
    'is_public', (
      coalesce(v_post.is_published, false)
      and v_post.moderation_status = 'approved'
      and coalesce(v_post.permission_granted, false)
      and v_post.deleted_at is null
    ),
    'not_public_reasons', pg_catalog.to_jsonb(v_reasons)
  );
end;
$$;

revoke all on function public.moderate_trek_review(uuid, text, text) from public, anon;
grant execute on function public.moderate_trek_review(uuid, text, text) to authenticated;

-- ── 2. SKANDAGIRI: COMING SOON & NON-BOOKABLE BACKEND STATE ──────────────────
update public.treks
set availability_status = 'coming_soon',
    is_open = false,
    bookable = false
where id in ('skandagiri', 'skandagiri-trek-bangalore')
   or slug in ('skandagiri', 'skandagiri-trek-bangalore');

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'trek_pricing'
      and column_name = 'availability_status'
  ) then
    update public.trek_pricing
    set availability_status = 'coming_soon'
    where trek_id in ('skandagiri', 'skandagiri-trek-bangalore');
  end if;
end $$;

-- ── 3. DEFENSE-IN-DEPTH TRIGGER ON booking_enquiries ─────────────────────────
create or replace function public.fn_block_unbookable_trek_enquiries()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_status text;
  v_open boolean;
  v_bookable boolean;
begin
  if new.trek_id is null or btrim(new.trek_id) = '' or new.trek_id = 'custom' then
    return new;
  end if;

  -- Allow status/admin updates on already-submitted historical enquiries.
  if tg_op = 'UPDATE' and new.trek_id is not distinct from old.trek_id then
    return new;
  end if;

  select availability_status, is_open, bookable
    into v_status, v_open, v_bookable
  from public.treks
  where id = new.trek_id or slug = new.trek_id
  order by (id = new.trek_id) desc
  limit 1;

  if not found then
    return new;
  end if;

  if v_status = 'coming_soon' then
    raise exception 'This trek is marked Coming Soon; bookings and payments are currently disabled.'
      using errcode = '22023';
  end if;
  if v_status = 'closed' or v_open is false or v_bookable is false then
    raise exception 'Bookings are currently closed or unavailable for this trek.'
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.fn_block_unbookable_trek_enquiries() from public, anon, authenticated;

drop trigger if exists trg_block_unbookable_trek_enquiries on public.booking_enquiries;
create trigger trg_block_unbookable_trek_enquiries
  before insert or update of trek_id on public.booking_enquiries
  for each row execute function public.fn_block_unbookable_trek_enquiries();

-- ── 4. HARDEN svc_payment_prepare_order AGAINST COMING SOON / CLOSED TREKS ───
create or replace function public.svc_payment_prepare_order(p_user_id uuid, p_booking_id uuid, p_idempotency_key text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  s public.payment_gateway_settings%rowtype;
  v_b record;
  o public.payment_gateway_orders%rowtype;
  v_trek_status text;
  v_trek_open boolean;
  v_trek_bookable boolean;
begin
  select * into s from public.payment_gateway_settings where id;
  if not coalesce(s.online_payments_enabled, false) then
    return jsonb_build_object('ok', false, 'code', 'payments_disabled');
  end if;
  if p_user_id is null or p_booking_id is null or char_length(coalesce(p_idempotency_key, '')) not between 8 and 120 then
    raise exception 'Booking, account and request id are required.' using errcode = '22023';
  end if;

  select * into o from public.payment_gateway_orders where idempotency_key = p_idempotency_key;
  if found then
    if o.user_id is distinct from p_user_id or o.booking_id <> p_booking_id then
      raise exception 'Request id already used.' using errcode = '22023';
    end if;
    return jsonb_build_object('ok', true, 'reused', true, 'order_id', o.id, 'receipt', o.receipt, 'amount_paise', o.amount_paise,
                              'currency', o.currency, 'provider', o.provider, 'provider_order_id', o.provider_order_id, 'status', o.status);
  end if;

  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found or v_b.user_id is distinct from p_user_id then
    raise exception 'Booking not found.' using errcode = 'P0002';
  end if;
  if v_b.booking_code is null or v_b.status <> 'confirmed' then
    return jsonb_build_object('ok', false, 'code', 'not_payable', 'message', 'This booking is not ready for online payment yet.');
  end if;

  -- Block online payment initiation for Coming Soon / Closed / non-bookable treks.
  if v_b.trek_id is not null and btrim(v_b.trek_id) <> '' and v_b.trek_id <> 'custom' then
    select availability_status, is_open, bookable
      into v_trek_status, v_trek_open, v_trek_bookable
    from public.treks
    where id = v_b.trek_id;
    if found and (
      v_trek_status in ('coming_soon', 'closed')
      or v_trek_open is false
      or v_trek_bookable is false
    ) then
      return jsonb_build_object(
        'ok', false,
        'code', 'trek_not_bookable',
        'message', case
          when v_trek_status = 'coming_soon' then 'Online payments are disabled while this trek is Coming Soon.'
          else 'Online payments are currently disabled for this trek.'
        end
      );
    end if;
  end if;

  if coalesce(v_b.outstanding_paise, 0) <= 0 then
    return jsonb_build_object('ok', false, 'code', 'nothing_due');
  end if;
  if coalesce(v_b.currency, 'INR') <> 'INR' then
    return jsonb_build_object('ok', false, 'code', 'currency_not_supported');
  end if;

  select * into o from public.payment_gateway_orders
   where booking_id = p_booking_id and status in ('created', 'attempted') and expires_at > now()
     and amount_paise = v_b.outstanding_paise
   order by created_at desc limit 1;
  if found then
    return jsonb_build_object('ok', true, 'reused', true, 'order_id', o.id, 'receipt', o.receipt, 'amount_paise', o.amount_paise,
                              'currency', o.currency, 'provider', o.provider, 'provider_order_id', o.provider_order_id, 'status', o.status);
  end if;

  update public.payment_gateway_orders
     set status = 'cancelled', status_detail = 'Superseded by a new checkout for the current balance.'
   where booking_id = p_booking_id and status in ('created', 'attempted') and provider_payment_id is null;

  insert into public.payment_gateway_orders (booking_id, user_id, provider, receipt, amount_paise, currency, idempotency_key, expires_at)
  values (p_booking_id, p_user_id, s.provider, public.fn_generate_non_guessable_ref('AT-PAY'), v_b.outstanding_paise, 'INR',
          p_idempotency_key, now() + make_interval(mins => s.order_ttl_minutes))
  returning * into o;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (p_user_id, 'gateway_order_prepared', 'payment_gateway_orders', o.id::text,
          jsonb_build_object('booking_id', p_booking_id, 'amount_paise', o.amount_paise));

  return jsonb_build_object('ok', true, 'reused', false, 'order_id', o.id, 'receipt', o.receipt, 'amount_paise', o.amount_paise,
                            'currency', o.currency, 'provider', o.provider, 'provider_order_id', null, 'status', o.status);
end;
$$;

revoke all on function public.svc_payment_prepare_order(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.svc_payment_prepare_order(uuid, uuid, text) to service_role;

notify pgrst, 'reload schema';

commit;
