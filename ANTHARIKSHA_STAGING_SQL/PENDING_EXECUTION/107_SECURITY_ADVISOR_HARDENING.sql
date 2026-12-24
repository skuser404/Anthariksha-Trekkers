-- ============================================================================
-- 107_SECURITY_ADVISOR_HARDENING.sql  (STAGING ONLY — NOT FOR PRODUCTION)
-- Addresses live Supabase Advisor findings on Staging (uygidabjpzbcmmgwnrku):
--   1. WARN 0011_function_search_path_mutable: public._mask_email_safe(text)
--   2. INFO 0001_unindexed_foreign_keys (high-traffic booking/comms/cert FKs)
-- Strictly idempotent and additive. Refuses Production database.
-- ============================================================================

begin;

do $$
declare
  v_prod_markers int := 0;
begin
  select count(*) into v_prod_markers
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in (
      'attendance_audit',
      'attendance_logs',
      'extension_completion_logs',
      'institution_holidays',
      'rotation_extensions',
      'rotation_schedule_import_rows',
      'rotation_schedule_imports'
    );
  if v_prod_markers > 0 then
    raise exception 'ABORTED (step 107, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_markers;
  end if;
end $$;

-- 1. Pin immutable helper search_path (preserves service_role-only EXECUTE grant)
alter function public._mask_email_safe(text)
  set search_path = pg_catalog, pg_temp;

-- 2. Add covering indexes on high-traffic foreign keys flagged by Advisor 0001
create index if not exists idx_bookings_batch_id_fk
  on public.bookings (batch_id)
  where batch_id is not null;

create index if not exists idx_bookings_coupon_id_fk
  on public.bookings (coupon_id)
  where coupon_id is not null;

create index if not exists idx_booking_enquiries_reviewed_by_fk
  on public.booking_enquiries (reviewed_by)
  where reviewed_by is not null;

create index if not exists idx_booking_payments_verified_by_fk
  on public.booking_payments (verified_by)
  where verified_by is not null;

create index if not exists idx_cert_batch_items_booking_id_fk
  on public.certificate_batch_items (booking_id)
  where booking_id is not null;

create index if not exists idx_email_events_user_id_fk
  on public.email_events (user_id)
  where user_id is not null;

create index if not exists idx_email_campaign_recipients_booking_id_fk
  on public.email_campaign_recipients (booking_id)
  where booking_id is not null;

notify pgrst, 'reload schema';

commit;
