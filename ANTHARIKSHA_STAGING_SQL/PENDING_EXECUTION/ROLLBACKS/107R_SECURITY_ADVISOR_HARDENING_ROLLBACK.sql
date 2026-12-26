-- ============================================================================
-- 107R_SECURITY_ADVISOR_HARDENING_ROLLBACK.sql  (STAGING ONLY)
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
    raise exception 'ABORTED (step 107R): detected Production marker table(s).';
  end if;
end $$;

alter function public._mask_email_safe(text) reset search_path;

drop index if exists public.idx_bookings_batch_id_fk;
drop index if exists public.idx_bookings_coupon_id_fk;
drop index if exists public.idx_booking_enquiries_reviewed_by_fk;
drop index if exists public.idx_booking_payments_verified_by_fk;
drop index if exists public.idx_cert_batch_items_booking_id_fk;
drop index if exists public.idx_email_events_user_id_fk;
drop index if exists public.idx_email_campaign_recipients_booking_id_fk;

notify pgrst, 'reload schema';

commit;
