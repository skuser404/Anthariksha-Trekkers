-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 47_BOOKING_CONSENT_AND_REVIEW_HARDENING.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb) — a production copy needs
--                  separate owner review after staging verification (step 48),
--                  and step 48 must first be run read-only on production to
--                  confirm its booking/consent objects match the repository.
-- DEPENDS ON     : Steps 01 (consent tables), 12 (reviews), 15/17 (IAM
--                  permissions), 33 (booking/ticketing) committed. Steps 35–45
--                  are NOT required; the file was simulated on top of them.
-- REPORT         : docs/enterprise/83_RLS_AUTH_HARDENING_REPORT.md
-- FINDING IDS    : BK-xx labels below refer to the private finding register
--                  (docs/security/SECURITY_AUDIT_REPORT.md, git-excluded).
--
-- WHY: the security review of step 33 (booking, ticketing, invoicing) and the
-- 2026-12-11 backend audit found database-side defects that the web app alone
-- cannot fix. Customer-facing effects of the two most serious ones:
--   * A returning customer could not send a booking enquiry: the booking form
--     first re-records the terms/privacy acceptance, the database refused the
--     repeat (no UPDATE policy on user_legal_acceptances) and the enquiry was
--     never submitted.
--   * The booking tables were writable by customers directly (bypassing the
--     validated enquiry function), and the CMS role could read customer
--     enquiries and payment records.
--
-- WHAT THIS STEP CHANGES (no existing rows are inserted, updated or deleted):
--   1. RBAC — booking/payment PII readable only with bookings.view (the CMS
--      role's analytics.view no longer unlocks it).
--   2. Admin policies on booking_travellers / booking_documents split so
--      view-only staff cannot change or delete rows.
--   3. Least-privilege table grants on the 11 booking tables; customers change
--      enquiries only through customer_submit_booking_enquiry.
--   4. Enquiry integrity: reference returned = reference stored, recipient
--      e-mail = the signed-in account's e-mail, traveller roster capped, text
--      length limits, 10 enquiries per account per hour.
--   5. Booking integrity: one live booking per enquiry, ticket owner must match
--      the enquiry/account, overpayments tracked as credit_due_paise (NEW
--      column, default 0), financial fields change only through the payment
--      workflow, account deletion no longer blocked by the guards.
--   6. Payment integrity: one bank/UPI reference per booking, no payments on
--      cancelled bookings, cross-booking reference reuse listed for review.
--   7. Cancellation/refund integrity: one open request per booking, decisions
--      final, cumulative refunds capped at the verified amount paid.
--   8. Legacy submit_booking_with_coupon: EXECUTE removed from browser roles
--      (function kept).
--   9. Consent records are write-once, and a repeat acceptance by the same
--      customer succeeds as a no-op (fixes the blocked enquiry above for the
--      web app that is already deployed).
--  10. Reviews: the Stage 6 FOR ALL policy testimonials_admin_write is replaced
--      by an INSERT-only policy for pending, private editorial testimonials;
--      every approval, publication, trek change and deletion goes through the
--      audited moderation functions (reason + MFA).
--
-- PRE-CHECKS     : section 0 aborts with zero changes if prerequisites are
--                  missing or existing rows would violate a new constraint
--                  (it reports counts only, never customer data).
-- VERIFY         : run 48_BOOKING_CONSENT_AND_REVIEW_VERIFICATION.sql.
-- ROLLBACK       : 47R_BOOKING_CONSENT_AND_REVIEW_ROLLBACK.sql (restores the
--                  step 33 / step 05 objects; keeps the added column).
-- TESTED         : SIMULATED-DB only (PGlite, PostgreSQL 18 with Supabase stubs,
--                  chain 01–45). Not yet run on real Supabase.
-- RE-RUN         : safe; every object is created or replaced idempotently.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT (zero changes on failure) ──────────────────────────────────
do $$
declare
  v_missing text;
  v_n integer;
begin
  select string_agg(t, ', ') into v_missing
  from unnest(array['public.booking_enquiries', 'public.booking_travellers', 'public.booking_payments',
                    'public.invoices', 'public.booking_documents', 'public.cancellations', 'public.refunds',
                    'public.booking_status_history', 'public.email_events', 'public.spreadsheet_sync_jobs',
                    'public.business_invoice_settings', 'public.user_legal_acceptances', 'public.testimonials']) t
  where to_regclass(t) is null;
  if v_missing is not null then
    raise exception 'ABORTED (step 47, zero changes): missing table(s) %. Run steps 01, 12 and 33 first.', v_missing;
  end if;
  if to_regprocedure('public.fn_can_manage_ticketing()') is null
     or to_regprocedure('public.fn_generate_non_guessable_ref(text)') is null then
    raise exception 'ABORTED (step 47, zero changes): step 33 functions missing.';
  end if;
  if to_regprocedure('public.has_admin_permission(text,text)') is null then
    raise exception 'ABORTED (step 47, zero changes): run step 15 (IAM core) first.';
  end if;
  if not exists (select 1 from pg_constraint
                 where conrelid = 'public.user_legal_acceptances'::regclass
                   and conname = 'user_legal_acceptances_unique_ver') then
    raise exception 'ABORTED (step 47, zero changes): user_legal_acceptances has no (user_id, document_type, document_version) unique constraint.';
  end if;

  select count(*) into v_n from public.treks;
  if v_n < 28 then
    raise exception 'ABORTED (step 47, zero changes): expected at least 28 treks, found %.', v_n;
  end if;

  -- Existing rows that would violate the new unique indexes / limits (counts only).
  select count(*) into v_n from (
    select source_enquiry_id from public.bookings
    where source_enquiry_id is not null and status <> 'cancelled'
    group by source_enquiry_id having count(*) > 1) d;
  if v_n > 0 then
    raise exception 'ABORTED (step 47, zero changes): % enquiries are linked to more than one live booking. Resolve them in the admin screen first.', v_n;
  end if;
  select count(*) into v_n from (
    select booking_id from public.booking_payments
    where verification_status not in ('voided', 'rejected') and payment_reference is not null
    group by booking_id, lower(btrim(payment_reference)) having count(*) > 1) d;
  if v_n > 0 then
    raise exception 'ABORTED (step 47, zero changes): % bookings have the same payment reference recorded twice. Void the duplicate first.', v_n;
  end if;
  select count(*) into v_n from (
    select booking_id from public.cancellations
    where status in ('requested', 'under_review')
    group by booking_id having count(*) > 1) d;
  if v_n > 0 then
    raise exception 'ABORTED (step 47, zero changes): % bookings have more than one open cancellation request.', v_n;
  end if;
  select count(*) into v_n from public.booking_enquiries
  where not coalesce(char_length(trek_name) <= 160
    and coalesce(char_length(trek_id), 0) <= 80
    and coalesce(char_length(pickup_location), 0) <= 200
    and coalesce(char_length(accommodation_pref), 0) <= 60
    and coalesce(char_length(transport_pref), 0) <= 60
    and coalesce(char_length(emergency_contact), 0) <= 200
    and coalesce(char_length(special_requests), 0) <= 2000
    and char_length(terms_version) <= 40
    and char_length(privacy_version) <= 40
    and coalesce(char_length(admin_notes), 0) <= 4000, true);
  if v_n > 0 then
    raise exception 'ABORTED (step 47, zero changes): % enquiries exceed the new text limits.', v_n;
  end if;
  select count(*) into v_n from public.booking_travellers
  where not coalesce(coalesce(char_length(gender), 0) <= 30
    and coalesce(char_length(emergency_contact), 0) <= 200
    and coalesce(char_length(notes), 0) <= 500, true);
  if v_n > 0 then
    raise exception 'ABORTED (step 47, zero changes): % traveller rows exceed the new text limits.', v_n;
  end if;
end $$;

create temp table step47_preflight on commit drop as
select (select count(*) from public.treks)::integer as treks,
       (select count(*) from public.bookings)::integer as bookings,
       (select count(*) from public.booking_enquiries)::integer as enquiries,
       (select count(*) from public.testimonials)::integer as testimonials,
       (select count(*) from public.user_legal_acceptances)::integer as acceptances;

-- ── 1. RBAC: booking/finance PII only for bookings.view (finding BK-05) ─────
-- analytics.view is held by content_admin; it must not unlock customer PII or payments.
create or replace function public.fn_can_view_ticketing()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public.has_admin_permission('bookings', 'view');
end;
$$;

-- Pre-existing (step 05): bookings_admin_select allowed ANY admin role, including
-- content_admin, to read every booking. Step 33 adds customer e-mail, amounts and admin notes
-- to bookings, so the exposure grows (finding BK-06). Same rule as the new tables.
drop policy if exists bookings_admin_select on public.bookings;
create policy bookings_admin_select on public.bookings
  for select to authenticated using (public.fn_can_view_ticketing());

-- ── 2. Split "FOR ALL USING (view)" admin policies (finding BK-18a) ──────────
-- A FOR ALL policy with USING (view) lets view-only staff UPDATE/DELETE rows.
drop policy if exists booking_travellers_admin_all on public.booking_travellers;
drop policy if exists booking_travellers_admin_select on public.booking_travellers;
drop policy if exists booking_travellers_admin_insert on public.booking_travellers;
drop policy if exists booking_travellers_admin_update on public.booking_travellers;
drop policy if exists booking_travellers_admin_delete on public.booking_travellers;
create policy booking_travellers_admin_select on public.booking_travellers
  for select to authenticated using (public.fn_can_view_ticketing());
create policy booking_travellers_admin_insert on public.booking_travellers
  for insert to authenticated with check (public.fn_can_manage_ticketing());
create policy booking_travellers_admin_update on public.booking_travellers
  for update to authenticated using (public.fn_can_manage_ticketing()) with check (public.fn_can_manage_ticketing());
create policy booking_travellers_admin_delete on public.booking_travellers
  for delete to authenticated using (public.fn_can_manage_ticketing());

drop policy if exists booking_documents_admin_all on public.booking_documents;
drop policy if exists booking_documents_admin_select on public.booking_documents;
drop policy if exists booking_documents_admin_insert on public.booking_documents;
drop policy if exists booking_documents_admin_update on public.booking_documents;
drop policy if exists booking_documents_admin_delete on public.booking_documents;
create policy booking_documents_admin_select on public.booking_documents
  for select to authenticated using (public.fn_can_view_ticketing());
create policy booking_documents_admin_insert on public.booking_documents
  for insert to authenticated with check (public.fn_can_manage_ticketing());
create policy booking_documents_admin_update on public.booking_documents
  for update to authenticated using (public.fn_can_manage_ticketing()) with check (public.fn_can_manage_ticketing());
create policy booking_documents_admin_delete on public.booking_documents
  for delete to authenticated using (public.fn_can_manage_ticketing());

-- No client code stamps whatsapp_opened_at; the customer UPDATE policy only widens the
-- attack surface (admin_notes, consent_recorded_at, enquiry_ref were writable). Re-add it
-- later together with a column-level grant on whatsapp_opened_at only, if that feature is built.
drop policy if exists booking_enquiries_self_wa_update on public.booking_enquiries;

-- ── 3. LEAST-PRIVILEGE TABLE GRANTS (finding BK-02) ─────────────────────────
-- Step 33 grants SELECT on these tables, plus INSERT/UPDATE on booking_enquiries (finding
-- BK-38: customers could write enquiries directly, bypassing the validated RPC). Reads stay
-- granted; RLS (policies above and in step 33) decides which rows each caller sees.
grant select on table
  public.booking_enquiries, public.booking_travellers, public.booking_payments, public.invoices,
  public.booking_documents, public.cancellations, public.refunds, public.booking_status_history,
  public.email_events, public.spreadsheet_sync_jobs, public.business_invoice_settings
  to authenticated;
-- The admin ticket form records the uploaded PDF; RLS limits this to MFA ticketing managers.
grant insert on table public.booking_documents to authenticated;
-- Customers and staff change financial rows only through the SECURITY DEFINER RPCs.
revoke insert, update, delete, truncate, references, trigger on table
  public.booking_enquiries, public.booking_travellers, public.booking_payments, public.invoices,
  public.cancellations, public.refunds, public.booking_status_history, public.email_events,
  public.spreadsheet_sync_jobs, public.business_invoice_settings
  from authenticated;
revoke update, delete, truncate, references, trigger on table public.booking_documents from authenticated;
revoke all on table
  public.booking_enquiries, public.booking_travellers, public.booking_payments, public.invoices,
  public.booking_documents, public.cancellations, public.refunds, public.booking_status_history,
  public.email_events, public.spreadsheet_sync_jobs, public.business_invoice_settings
  from anon, public;

-- ── 4. ENQUIRY INTEGRITY (findings BK-03, BK-04, BK-07, BK-17, BK-38) ─
-- Free-text length limits (all columns are new in step 33).
alter table public.booking_enquiries drop constraint if exists booking_enquiries_text_limits_chk;
alter table public.booking_enquiries add constraint booking_enquiries_text_limits_chk check (
  char_length(trek_name) <= 160
  and coalesce(char_length(trek_id), 0) <= 80
  and coalesce(char_length(pickup_location), 0) <= 200
  and coalesce(char_length(accommodation_pref), 0) <= 60
  and coalesce(char_length(transport_pref), 0) <= 60
  and coalesce(char_length(emergency_contact), 0) <= 200
  and coalesce(char_length(special_requests), 0) <= 2000
  and char_length(terms_version) <= 40
  and char_length(privacy_version) <= 40
  and coalesce(char_length(admin_notes), 0) <= 4000
);
alter table public.booking_travellers drop constraint if exists booking_travellers_text_limits_chk;
alter table public.booking_travellers add constraint booking_travellers_text_limits_chk check (
  coalesce(char_length(gender), 0) <= 30
  and coalesce(char_length(emergency_contact), 0) <= 200
  and coalesce(char_length(notes), 0) <= 500
);

-- Re-created from step 33 as committed (unchanged since 2026-12-05; not redefined by steps
-- 34-46). Changes are marked "AUDIT FIX".
create or replace function public.fn_booking_enquiries_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_is_manager boolean := public.fn_can_manage_ticketing();
  v_via_rpc boolean := coalesce(current_setting('anth.via_ticketing_rpc', true), '') = '1';
  v_account_email text;
  v_recent integer;
begin
  if tg_op = 'INSERT' then
    -- AUDIT FIX BK-03: keep the reference generated (and returned to the customer) by the RPC.
    -- Step 33 replaced it for every non-manager insert, so the customer saw one reference and
    -- the database stored another.
    if coalesce(btrim(new.enquiry_ref), '') = '' or (not v_via_rpc and not v_is_manager) then
      new.enquiry_ref := public.fn_generate_non_guessable_ref('AT-ENQ');
    end if;
    if not v_via_rpc and not v_is_manager then
      new.user_id := auth.uid();
      new.status := 'new';
      new.converted_booking_id := null;
      new.reviewed_by := null;
    end if;
    if not v_is_manager then
      -- AUDIT FIX BK-04: acknowledgement e-mails (with attachment) are sent to customer_email by
      -- the Edge Function. Force it to the signed-in account's own address so the business
      -- sender cannot be used to mail arbitrary third parties.
      select lower(btrim(u.email)) into v_account_email from auth.users u where u.id = auth.uid();
      if coalesce(v_account_email, '') = '' then
        raise exception 'Your account has no e-mail address on file. Please sign in again.' using errcode = '42501';
      end if;
      new.customer_email := v_account_email;
      new.admin_notes := null;
      -- AUDIT FIX BK-17: roster limited to the declared traveller count and a sane size.
      if jsonb_typeof(new.traveller_details) is distinct from 'array'
         or jsonb_array_length(new.traveller_details) > new.traveller_count
         or pg_column_size(new.traveller_details) > 32768 then
        raise exception 'Traveller details exceed the declared number of travellers.' using errcode = '22023';
      end if;
      -- AUDIT FIX BK-17: per-account rate limit (abuse, e-mail flooding, storage growth).
      select count(*) into v_recent
      from public.booking_enquiries e
      where e.user_id = auth.uid() and e.created_at > now() - interval '1 hour';
      if v_recent >= 10 then
        raise exception 'Too many enquiries from this account in the last hour. Please try again later or contact us on WhatsApp.' using errcode = 'P0001';
      end if;
    end if;
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- AUDIT FIX BK-07 (PRIV-01/02): ON DELETE SET NULL maintenance (account erasure, staff removal).
    if (to_jsonb(new) - array['user_id', 'reviewed_by', 'updated_at'])
         = (to_jsonb(old) - array['user_id', 'reviewed_by', 'updated_at'])
       and (new.user_id is null or new.user_id is not distinct from old.user_id)
       and (new.reviewed_by is null or new.reviewed_by is not distinct from old.reviewed_by) then
      return new;
    end if;
    -- AUDIT FIX BK-38 / BK-18b: only staff (or the ticketing RPCs) change enquiries.
    if not v_via_rpc and not v_is_manager then
      raise exception 'Permission denied: enquiries can only be changed by authorised staff.' using errcode = '42501';
    end if;
    new.updated_at := now();
    return new;
  end if;
  return new;
end;
$$;

-- Server-side roster cap for rows created by any path.
create or replace function public.fn_booking_travellers_cap()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_limit integer;
  v_count integer;
begin
  if new.enquiry_id is not null then
    select traveller_count into v_limit from public.booking_enquiries where id = new.enquiry_id;
    select count(*) into v_count from public.booking_travellers where enquiry_id = new.enquiry_id;
  else
    select greatest(coalesce(party_size, 1), 1) into v_limit from public.bookings where id = new.booking_id;
    select count(*) into v_count from public.booking_travellers where booking_id = new.booking_id;
  end if;
  if v_count >= least(coalesce(v_limit, 1), 60) then
    raise exception 'Traveller roster is full for this enquiry/booking.' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_booking_travellers_cap on public.booking_travellers;
create trigger trg_booking_travellers_cap
  before insert on public.booking_travellers
  for each row execute procedure public.fn_booking_travellers_cap();

-- ── 5. BOOKING INTEGRITY (findings BK-13, BK-14, BK-16, BK-07) ───────────────
-- BK-13: one live booking per enquiry (blocks double conversion).
create unique index if not exists bookings_source_enquiry_live_uidx
  on public.bookings (source_enquiry_id)
  where source_enquiry_id is not null and status <> 'cancelled';

-- BK-14: a ticket can only be linked to the account that owns it.
create or replace function public.fn_bookings_owner_consistency()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_enq_user uuid;
  v_account_email text;
begin
  if new.user_id is null then
    return new;
  end if;
  if new.source_enquiry_id is not null then
    select e.user_id into v_enq_user from public.booking_enquiries e where e.id = new.source_enquiry_id;
    if found and v_enq_user is distinct from new.user_id then
      raise exception 'This booking must belong to the customer account that submitted the enquiry.' using errcode = '22023';
    end if;
    return new;
  end if;
  select lower(btrim(u.email)) into v_account_email from auth.users u where u.id = new.user_id;
  if v_account_email is null then
    raise exception 'The linked customer account does not exist.' using errcode = '22023';
  end if;
  if new.customer_email is not null and lower(btrim(new.customer_email)) <> v_account_email then
    raise exception 'Customer e-mail must match the linked customer account e-mail.' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_bookings_owner_consistency on public.bookings;
create trigger trg_bookings_owner_consistency
  before insert or update of user_id, customer_email, source_enquiry_id on public.bookings
  for each row execute procedure public.fn_bookings_owner_consistency();

-- BK-16: overpayments recorded with "allow adjustment" are tracked as a credit due to the
-- customer instead of disappearing behind outstanding = 0.
alter table public.bookings add column if not exists credit_due_paise integer not null default 0;
alter table public.bookings drop constraint if exists bookings_credit_due_nonneg_chk;
alter table public.bookings add constraint bookings_credit_due_nonneg_chk check (credit_due_paise >= 0);

create or replace function public.fn_bookings_credit_due()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_refunded integer := 0;
begin
  if tg_op = 'UPDATE' then
    select coalesce(sum(r.refund_amount_paise), 0)::integer into v_refunded
    from public.refunds r
    where r.booking_id = new.id and r.refund_status in ('partially_refunded', 'refunded');
  end if;
  new.credit_due_paise := greatest(0,
    coalesce(new.total_paid_paise, 0) - v_refunded
    - (coalesce(new.total_amount_paise, new.final_amount_paise, 0) + coalesce(new.tax_amount_paise, 0)));
  return new;
end;
$$;
-- Name sorts after trg_bookings_guard, so it runs on the guard's final values.
drop trigger if exists trg_bookings_zz_credit_due on public.bookings;
create trigger trg_bookings_zz_credit_due
  before insert or update on public.bookings
  for each row execute procedure public.fn_bookings_credit_due();

-- Re-created from step 33 as committed (not redefined by steps 34-46). Changes are marked
-- "AUDIT FIX" (account-deletion early return; BK-09 financial-field lock).
create or replace function public.fn_bookings_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_gross integer;
  v_fk_cols text[] := array['user_id', 'completed_by', 'created_by_admin', 'updated_by', 'updated_at', 'credit_due_paise'];
begin
  -- AUDIT FIX BK-07 (PRIV-01/02): deleting an auth user sets these references to NULL through the
  -- foreign keys. Step 33 rejected that UPDATE, so account erasure and staff removal failed.
  if tg_op = 'UPDATE'
     and (to_jsonb(new) - v_fk_cols) = (to_jsonb(old) - v_fk_cols)
     and (new.user_id is null or new.user_id is not distinct from old.user_id)
     and (new.completed_by is null or new.completed_by is not distinct from old.completed_by)
     and (new.created_by_admin is null or new.created_by_admin is not distinct from old.created_by_admin)
     and (new.updated_by is null or new.updated_by is not distinct from old.updated_by) then
    return new;
  end if;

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
    if coalesce(current_setting('anth.via_ticketing_rpc', true), '') <> '1' then
      if not public.fn_can_manage_ticketing() then
        raise exception 'Permission denied: booking updates must use authorized ticketing RPCs.' using errcode = '42501';
      end if;
      -- AUDIT FIX BK-09: staff keep the step-09 column grant (status, payment_status, ...), so
      -- an MFA booking manager could set payment_status = 'fully_paid' over REST without a
      -- payment row or audit entry. Financial fields now change only through the ledger RPCs.
      if new.payment_status is distinct from old.payment_status
         or new.total_amount_paise is distinct from old.total_amount_paise
         or new.total_paid_paise is distinct from old.total_paid_paise
         or new.tax_amount_paise is distinct from old.tax_amount_paise
         or new.tax_rate_bps is distinct from old.tax_rate_bps
         or new.final_amount_paise is distinct from old.final_amount_paise
         or new.discount_paise is distinct from old.discount_paise
         or new.booking_code is distinct from old.booking_code then
        raise exception 'Financial fields can only be changed through the payment and ticketing workflow.' using errcode = '42501';
      end if;
    end if;
  end if;

  v_gross := coalesce(new.total_amount_paise, new.final_amount_paise, 0) + coalesce(new.tax_amount_paise, 0);
  new.outstanding_paise := greatest(0, v_gross - coalesce(new.total_paid_paise, 0));
  new.updated_at := now();
  return new;
end;
$$;

-- ── 6. PAYMENT INTEGRITY (findings BK-15, BK-10) ────────────────────────────
-- BK-15: one bank/UPI reference per booking, whatever the amount.
create unique index if not exists booking_payments_booking_reference_uidx
  on public.booking_payments (booking_id, lower(btrim(payment_reference)))
  where verification_status not in ('voided', 'rejected');

-- BK-10: no payments against cancelled bookings (record a refund adjustment instead).
create or replace function public.fn_booking_payments_integrity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_status text;
begin
  select status into v_status from public.bookings where id = new.booking_id;
  if v_status = 'cancelled' then
    raise exception 'Payments cannot be recorded against a cancelled booking.' using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_booking_payments_integrity on public.booking_payments;
create trigger trg_booking_payments_integrity
  before insert on public.booking_payments
  for each row execute procedure public.fn_booking_payments_integrity();

-- BK-25 (cross-booking reuse of one reference) can be legitimate (one transfer paying for two
-- bookings), so it is surfaced for finance review instead of being blocked. RLS on the base
-- table applies because the view runs with the caller's privileges.
create or replace view public.booking_payment_reference_review
with (security_invoker = true) as
select lower(btrim(p.payment_reference)) as payment_reference_normalised,
       count(distinct p.booking_id) as booking_count,
       sum(p.amount_paise) as total_amount_paise,
       min(p.created_at) as first_seen_at,
       max(p.created_at) as last_seen_at
from public.booking_payments p
where p.verification_status not in ('voided', 'rejected')
group by lower(btrim(p.payment_reference))
having count(distinct p.booking_id) > 1;
revoke all on public.booking_payment_reference_review from anon, public;
grant select on public.booking_payment_reference_review to authenticated;

-- ── 7. CANCELLATION / REFUND INTEGRITY (findings BK-11, BK-12) ───────
-- BK-12: one open cancellation request per booking.
create unique index if not exists cancellations_one_open_per_booking_uidx
  on public.cancellations (booking_id)
  where status in ('requested', 'under_review');

-- BK-12: decided cancellations are final.
create or replace function public.fn_cancellations_state_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if old.status in ('approved', 'rejected') and new.status is distinct from old.status then
    raise exception 'This cancellation was already %; open a new request instead of changing the decision.', old.status using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_cancellations_state_guard on public.cancellations;
create trigger trg_cancellations_state_guard
  before update on public.cancellations
  for each row execute procedure public.fn_cancellations_state_guard();

-- BK-11: cumulative refunds can never exceed the verified amount paid.
create or replace function public.fn_refunds_cumulative_cap()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_paid integer;
  v_other integer;
begin
  if new.refund_status not in ('approved', 'refund_processing', 'partially_refunded', 'refunded') then
    return new;
  end if;
  select coalesce(total_paid_paise, 0) into v_paid from public.bookings where id = new.booking_id for update;
  select coalesce(sum(r.refund_amount_paise), 0)::integer into v_other
  from public.refunds r
  where r.booking_id = new.booking_id
    and r.id is distinct from new.id
    and r.refund_status in ('approved', 'refund_processing', 'partially_refunded', 'refunded');
  if v_other + new.refund_amount_paise > v_paid then
    raise exception 'Total refunds (%) would exceed the verified amount paid (%).', v_other + new.refund_amount_paise, v_paid using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_refunds_cumulative_cap on public.refunds;
create trigger trg_refunds_cumulative_cap
  before insert or update of refund_amount_paise, refund_status on public.refunds
  for each row execute procedure public.fn_refunds_cumulative_cap();

-- ── 8. LEGACY BOOKING RPC (finding BK-08 / A-13) ────────────────────────────
-- The new enquiry flow does not call submit_booking_with_coupon any more, but it is still
-- executable by anon, which bypasses the new "sign in before booking" rule (and it fails with
-- 55000 when no coupon is given). Keep the function for rollback; remove client access.
do $$
begin
  if to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)') is not null then
    revoke execute on function public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid) from anon, authenticated, public;
  end if;
end $$;

-- ── 9. CONSENT RECORDS: WRITE-ONCE, REPEAT ACCEPTANCE IS A NO-OP (finding BK-01) ──
-- The deployed web app records consent with supabase-js
--   .upsert(rows, { onConflict: 'user_id,document_type,document_version' })
-- which PostgREST sends as INSERT ... ON CONFLICT DO UPDATE. Step 01 created
-- no UPDATE policy, so for a customer who had already accepted the same
-- version (at registration or on an earlier enquiry) the statement failed with
-- 42501 and BookingModal never submitted the enquiry.
-- Fix without making consent evidence editable:
--   * an owner-only UPDATE policy lets the conflict path run for the
--     customer's own rows only (INSERT WITH CHECK already pins user_id);
--   * a BEFORE UPDATE trigger returns NULL, so the existing row is kept
--     exactly as first recorded (first acceptance time and source) and the
--     request succeeds without writing anything.
-- Deleting the auth user still removes the rows (ON DELETE CASCADE is a DELETE).
-- A legally required correction must be made by the owner in the SQL Editor
-- with this trigger temporarily disabled, and recorded in the audit log.
create or replace function public.fn_legal_acceptances_write_once()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, pg_temp
as $$
begin
  return null;
end;
$$;
revoke all on function public.fn_legal_acceptances_write_once() from public, anon, authenticated;

drop trigger if exists trg_legal_acceptances_write_once on public.user_legal_acceptances;
create trigger trg_legal_acceptances_write_once
  before update on public.user_legal_acceptances
  for each row execute procedure public.fn_legal_acceptances_write_once();

drop policy if exists legal_acceptances_self_repeat on public.user_legal_acceptances;
create policy legal_acceptances_self_repeat on public.user_legal_acceptances
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and accepted = true);

-- ── 10. REVIEWS: NO DIRECT ADMIN WRITES EXCEPT NEW PRIVATE DRAFTS (finding M-1) ──
-- Stage 6 testimonials_admin_write (FOR ALL, super_admin / content_admin) let an
-- admin approve, publish, re-assign or delete a review with a plain table write:
-- no reason, no reviews.* permission check, audit entry without a reason. The
-- admin screen uses a direct INSERT only for "Add editorial testimonial"; every
-- other change already goes through moderate_trek_review / admin_set_review_trek
-- / admin_delete_trek_review (SECURITY DEFINER, reason + MFA + permission).
drop policy if exists testimonials_admin_write on public.testimonials;
drop policy if exists testimonials_editorial_insert on public.testimonials;
create policy testimonials_editorial_insert on public.testimonials
  for insert to authenticated
  with check (
    (select public.has_admin_permission('reviews', 'moderate'))
    and coalesce(source, '') <> 'customer'
    and user_id is null
    and booking_id is null
    and moderation_status = 'pending'
    and is_published = false
    and permission_granted = false
  );

-- ── 11. POST-CONDITIONS (any failure rolls back the whole step) ─────────────
do $$
declare
  v_t text;
  v_pre record;
begin
  select * into v_pre from step47_preflight;
  if (select count(*) from public.treks) < v_pre.treks
     or (select count(*) from public.bookings) <> v_pre.bookings
     or (select count(*) from public.booking_enquiries) <> v_pre.enquiries
     or (select count(*) from public.testimonials) <> v_pre.testimonials
     or (select count(*) from public.user_legal_acceptances) <> v_pre.acceptances then
    raise exception 'step 47 post-condition: row counts changed.';
  end if;
  foreach v_t in array array['booking_enquiries','booking_travellers','booking_payments','invoices','booking_documents',
                             'cancellations','refunds','booking_status_history','email_events','spreadsheet_sync_jobs',
                             'business_invoice_settings'] loop
    if has_table_privilege('anon', 'public.' || v_t, 'SELECT') then
      raise exception 'step 47 post-condition: anon can read %', v_t;
    end if;
    if not has_table_privilege('authenticated', 'public.' || v_t, 'SELECT') then
      raise exception 'step 47 post-condition: authenticated cannot read %', v_t;
    end if;
    if v_t <> 'booking_documents' and has_table_privilege('authenticated', 'public.' || v_t, 'INSERT') then
      raise exception 'step 47 post-condition: authenticated can insert into %', v_t;
    end if;
    if has_table_privilege('authenticated', 'public.' || v_t, 'UPDATE') or has_table_privilege('authenticated', 'public.' || v_t, 'DELETE') then
      raise exception 'step 47 post-condition: authenticated can update/delete %', v_t;
    end if;
  end loop;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'booking_enquiries' and policyname = 'booking_enquiries_self_wa_update') then
    raise exception 'step 47 post-condition: customer UPDATE policy on booking_enquiries still present';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('booking_travellers', 'booking_documents') and cmd = 'ALL') then
    raise exception 'step 47 post-condition: FOR ALL admin policy still present on booking_travellers/booking_documents';
  end if;
  if position('analytics' in (select prosrc from pg_proc where oid = 'public.fn_can_view_ticketing()'::regprocedure)) > 0 then
    raise exception 'step 47 post-condition: fn_can_view_ticketing still accepts analytics.view';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.user_legal_acceptances'::regclass and tgname = 'trg_legal_acceptances_write_once' and tgenabled = 'O') then
    raise exception 'step 47 post-condition: consent write-once trigger missing or disabled';
  end if;
  if not has_table_privilege('authenticated', 'public.user_legal_acceptances', 'UPDATE') then
    raise exception 'step 47 post-condition: the deployed consent upsert needs UPDATE privilege (kept from step 09)';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'testimonials' and policyname = 'testimonials_admin_write') then
    raise exception 'step 47 post-condition: testimonials_admin_write still present';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'testimonials' and cmd in ('UPDATE', 'DELETE', 'ALL')) then
    raise exception 'step 47 post-condition: a direct UPDATE/DELETE policy on testimonials remains';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'testimonials' and policyname = 'testimonials_public_read') then
    raise exception 'step 47 post-condition: public review read policy missing';
  end if;
  raise notice 'STEP47_APPLIED (booking grants/RBAC/integrity, consent write-once, review write path; % treks, row counts unchanged).', v_pre.treks;
end $$;

commit;

-- Read-only summary (counts only).
select
  (select count(*) from public.treks) as treks,
  (select count(*) from public.bookings where credit_due_paise > 0) as bookings_with_credit_due,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'testimonials') as testimonial_policies,
  (select count(*) from pg_policies where schemaname = 'public' and tablename = 'user_legal_acceptances') as consent_policies;
