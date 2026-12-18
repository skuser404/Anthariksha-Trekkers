-- ============================================================================
-- CLASSIFICATION : ROLLBACK (BEGIN..COMMIT) — use only if step 47 must be undone
-- SCRIPT         : 47R_BOOKING_CONSENT_AND_REVIEW_ROLLBACK.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production, unless step 47 was copied there with owner approval.
-- RESTORES       : the step 33 / step 05 / step 01 objects exactly as they were
--                  before 47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql. Function
--                  bodies below are copied verbatim from
--                  33_BOOKING_TICKETING_INVOICING_MIGRATION.sql.
-- WARNING        : this brings back the defects step 47 fixed, including:
--                  returning customers unable to send an enquiry (consent
--                  upsert refused), customer write access to booking_enquiries,
--                  CMS-role read access to booking PII, direct admin writes to
--                  reviews. Prefer fixing forward.
-- KEPT           : bookings.credit_due_paise (added by step 47, default 0) is
--                  NOT dropped: dropping a column needs explicit owner
--                  authorization. It is unused once the trigger below is gone.
--                  After authorization it can be removed with:
--                    alter table public.bookings drop column credit_due_paise;
-- DATA SAFETY    : no rows are inserted, updated or deleted.
-- ============================================================================

begin;

do $$
begin
  if to_regclass('public.booking_enquiries') is null then
    raise exception 'ABORTED (47R, zero changes): step 33 objects are missing.';
  end if;
end $$;

-- ── 1. RBAC (step 33 / step 05 definitions) ─────────────────────────────────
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


drop policy if exists bookings_admin_select on public.bookings;
create policy bookings_admin_select on public.bookings
  for select to authenticated using (public.has_admin_role(null));

-- ── 2. Admin FOR ALL policies (step 33) ─────────────────────────────────────
drop policy if exists booking_travellers_admin_select on public.booking_travellers;
drop policy if exists booking_travellers_admin_insert on public.booking_travellers;
drop policy if exists booking_travellers_admin_update on public.booking_travellers;
drop policy if exists booking_travellers_admin_delete on public.booking_travellers;
drop policy if exists booking_travellers_admin_all on public.booking_travellers;
create policy booking_travellers_admin_all on public.booking_travellers
  for all to authenticated
  using (public.fn_can_view_ticketing())
  with check (public.fn_can_manage_ticketing());

drop policy if exists booking_documents_admin_select on public.booking_documents;
drop policy if exists booking_documents_admin_insert on public.booking_documents;
drop policy if exists booking_documents_admin_update on public.booking_documents;
drop policy if exists booking_documents_admin_delete on public.booking_documents;
drop policy if exists booking_documents_admin_all on public.booking_documents;
create policy booking_documents_admin_all on public.booking_documents
  for all to authenticated
  using (public.fn_can_view_ticketing())
  with check (public.fn_can_manage_ticketing());

drop policy if exists booking_enquiries_self_wa_update on public.booking_enquiries;
create policy booking_enquiries_self_wa_update on public.booking_enquiries
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ── 3. Grants (step 33) ─────────────────────────────────────────────────────
grant insert, update on table public.booking_enquiries to authenticated;
revoke insert on table public.booking_documents from authenticated;

-- ── 4. Enquiry guard and limits (step 33) ───────────────────────────────────
alter table public.booking_enquiries drop constraint if exists booking_enquiries_text_limits_chk;
alter table public.booking_travellers drop constraint if exists booking_travellers_text_limits_chk;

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


drop trigger if exists trg_booking_travellers_cap on public.booking_travellers;
drop function if exists public.fn_booking_travellers_cap();

-- ── 5. Booking integrity (step 33) ──────────────────────────────────────────
drop index if exists public.bookings_source_enquiry_live_uidx;
drop trigger if exists trg_bookings_owner_consistency on public.bookings;
drop function if exists public.fn_bookings_owner_consistency();
drop trigger if exists trg_bookings_zz_credit_due on public.bookings;
drop function if exists public.fn_bookings_credit_due();
alter table public.bookings drop constraint if exists bookings_credit_due_nonneg_chk;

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


-- ── 6. Payments (step 33) ───────────────────────────────────────────────────
drop index if exists public.booking_payments_booking_reference_uidx;
drop trigger if exists trg_booking_payments_integrity on public.booking_payments;
drop function if exists public.fn_booking_payments_integrity();
drop view if exists public.booking_payment_reference_review;

-- ── 7. Cancellations / refunds (step 33) ────────────────────────────────────
drop index if exists public.cancellations_one_open_per_booking_uidx;
drop trigger if exists trg_cancellations_state_guard on public.cancellations;
drop function if exists public.fn_cancellations_state_guard();
drop trigger if exists trg_refunds_cumulative_cap on public.refunds;
drop function if exists public.fn_refunds_cumulative_cap();

-- ── 8. Legacy RPC (step 09 grant) ───────────────────────────────────────────
do $$
begin
  if to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)') is not null then
    grant execute on function public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid) to anon, authenticated;
  end if;
end $$;

-- ── 9. Consent (step 01) ────────────────────────────────────────────────────
drop policy if exists legal_acceptances_self_repeat on public.user_legal_acceptances;
drop trigger if exists trg_legal_acceptances_write_once on public.user_legal_acceptances;
drop function if exists public.fn_legal_acceptances_write_once();

-- ── 10. Reviews (step 05) ───────────────────────────────────────────────────
drop policy if exists testimonials_editorial_insert on public.testimonials;
drop policy if exists testimonials_admin_write on public.testimonials;
create policy testimonials_admin_write on public.testimonials
  for all to authenticated
  using (public.has_admin_role(array['super_admin', 'content_admin']))
  with check (public.has_admin_role(array['super_admin', 'content_admin']));

do $$
begin
  if (select count(*) from public.treks) < 28 then
    raise exception '47R post-condition: fewer than 28 treks.';
  end if;
  if exists (select 1 from pg_trigger where tgname in ('trg_legal_acceptances_write_once', 'trg_bookings_zz_credit_due', 'trg_booking_travellers_cap')) then
    raise exception '47R post-condition: a step 47 trigger is still present.';
  end if;
  raise notice 'STEP47_ROLLED_BACK (step 33 / 05 / 01 objects restored; bookings.credit_due_paise kept).';
end $$;

commit;
