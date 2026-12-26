-- ============================================================================
-- 107V_SECURITY_ADVISOR_HARDENING_VERIFICATION.sql  (READ-ONLY, STAGING)
-- ============================================================================

select
  '01_mask_email_safe_search_path' as check_name,
  coalesce(array_to_string(p.proconfig, ', '), '(none)') as actual,
  (p.proconfig @> array['search_path=pg_catalog, pg_temp']) as ok
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = '_mask_email_safe'
  and pg_catalog.pg_get_function_identity_arguments(p.oid) = 'p_email text'

union all

select
  '02_high_traffic_fk_indexes' as check_name,
  (count(*)::text || ' of 7 present') as actual,
  (count(*) = 7) as ok
from pg_catalog.pg_indexes
where schemaname = 'public'
  and indexname in (
    'idx_bookings_batch_id_fk',
    'idx_bookings_coupon_id_fk',
    'idx_booking_enquiries_reviewed_by_fk',
    'idx_booking_payments_verified_by_fk',
    'idx_cert_batch_items_booking_id_fk',
    'idx_email_events_user_id_fk',
    'idx_email_campaign_recipients_booking_id_fk'
  );
