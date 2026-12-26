-- =============================================================================
-- STEP 114R — Rollback for Skandagiri Lockdown & Review Diagnostics (Step 114)
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NOTE  : Drops the enquiry unbookable-trek trigger and restores Step 104
--         `moderate_trek_review` and Step 60 `svc_payment_prepare_order`.
--         Does NOT automatically re-open Skandagiri — uncomment only after
--         explicit owner approval confirming Skandagiri bookings may reopen.
-- =============================================================================

begin;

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
    raise exception 'ABORTED (step 114R, zero changes): detected % Production-only marker table(s).', v_prod_cnt;
  end if;
end $$;

drop trigger if exists trg_block_unbookable_trek_enquiries on public.booking_enquiries;
drop function if exists public.fn_block_unbookable_trek_enquiries();

create or replace function public.moderate_trek_review(p_review_id uuid, p_decision text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_row record;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_action text;
  v_unchanged boolean := false;
  v_can_publish boolean;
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
  if v_row.moderation_status = 'deleted' then
    raise exception 'Deleted reviews cannot be moderated or republished.' using errcode = 'P0002';
  end if;

  v_can_publish := public.has_admin_permission('reviews', 'publish');
  perform pg_catalog.set_config('anth.audit_reason', coalesce(v_reason, v_decision), true);

  if v_decision = 'approve' then
    if v_row.moderation_status = 'approved' then v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'approved',
          is_published = permission_granted and v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'approve_with_offline_permission' then
    if v_row.source in ('customer', 'guest') then
      raise exception 'Customer/guest reviews receive publication permission only from the reviewer.' using errcode = '22023';
    end if;
    if v_row.moderation_status = 'approved' and coalesce(v_row.permission_granted, false) then v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = true, permission_source = 'offline_recorded',
          moderation_status = 'approved', is_published = v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'reject' then
    if v_row.moderation_status = 'rejected' then v_unchanged := true;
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
    if v_row.moderation_status = 'needs_clarification' then v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'needs_clarification', is_published = false,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'archive' then
    if v_row.moderation_status = 'archived' then v_unchanged := true;
    else
      update public.testimonials
      set moderation_status = 'archived', is_published = false,
          moderation_reason = coalesce(v_reason, 'Archived by moderator'), moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'publish' then
    if v_row.moderation_status <> 'approved' or not v_row.permission_granted then
      raise exception 'Only approved reviews with publication permission can be published.' using errcode = '22023';
    end if;
    if v_row.is_published then v_unchanged := true;
    else
      update public.testimonials
      set is_published = true, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'unpublish' then
    if not v_row.is_published then v_unchanged := true;
    else
      update public.testimonials
      set is_published = false, moderation_reason = coalesce(v_reason, moderation_reason),
          moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  elsif v_decision = 'revoke_permission' then
    if not coalesce(v_row.permission_granted, false) then v_unchanged := true;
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
    if coalesce(v_row.permission_granted, false) then v_unchanged := true;
    else
      update public.testimonials
      set permission_granted = true, permission_source = 'offline_recorded',
          is_published = (moderation_status = 'approved') and v_can_publish,
          moderation_reason = v_reason, moderated_by = v_uid, moderated_at = now()
      where id = p_review_id;
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'review_id', p_review_id,
    'decision', v_decision,
    'unchanged', v_unchanged,
    'moderation_status', (select moderation_status from public.testimonials where id = p_review_id),
    'is_published', (select is_published from public.testimonials where id = p_review_id),
    'permission_granted', (select permission_granted from public.testimonials where id = p_review_id),
    'is_public', (select is_published and moderation_status = 'approved' and permission_granted from public.testimonials where id = p_review_id)
  );
end;
$$;

revoke all on function public.moderate_trek_review(uuid, text, text) from public, anon;
grant execute on function public.moderate_trek_review(uuid, text, text) to authenticated;

create or replace function public.svc_payment_prepare_order(p_user_id uuid, p_booking_id uuid, p_idempotency_key text)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  s public.payment_gateway_settings%rowtype;
  v_b record;
  o public.payment_gateway_orders%rowtype;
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
end $$;

revoke all on function public.svc_payment_prepare_order(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.svc_payment_prepare_order(uuid, uuid, text) to service_role;

-- Explicit manual step only if owner approves reopening Skandagiri:
-- update public.treks set availability_status = 'available', is_open = true, bookable = true where id = 'skandagiri';

notify pgrst, 'reload schema';

commit;
