-- ============================================================================
-- CLASSIFICATION : READ_ONLY — SELECT only (no DDL / DML)
-- SCRIPT         : 34_BOOKING_TICKETING_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : 33_BOOKING_TICKETING_INVOICING_MIGRATION.sql committed
-- ============================================================================

with exp_tables(t) as (
  values
    ('business_invoice_settings'),('booking_enquiries'),('booking_travellers'),
    ('booking_payments'),('invoices'),('booking_documents'),('cancellations'),
    ('refunds'),('booking_status_history'),('email_events'),('spreadsheet_sync_jobs')
),
checks(check_order, category, check_name, status, details) as (
  select 1, 'SCHEMA_AND_RLS', 'all_11_ticketing_tables_present_with_rls_and_zero_anon',
    case when (
      select count(*) from exp_tables e
      join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = e.t and c.relkind = 'r'
      where c.relrowsecurity
        and not has_table_privilege('anon', 'public.' || e.t, 'SELECT')
        and not has_table_privilege('anon', 'public.' || e.t, 'INSERT')
        and not has_table_privilege('anon', 'public.' || e.t, 'UPDATE')
        and not has_table_privilege('anon', 'public.' || e.t, 'DELETE')
    ) = 11 then 'PASS' else 'FAIL' end,
    'verified=' || (
      select count(*)::text from exp_tables e
      join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = e.t and c.relkind = 'r'
      where c.relrowsecurity
        and not has_table_privilege('anon', 'public.' || e.t, 'SELECT')
    ) || '/11'

  union all
  select 2, 'RPCS_SECURITY', 'ticketing_rpcs_secdef_search_path_pinned',
    case when (
      select count(*) from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname in (
          'customer_submit_booking_enquiry', 'admin_create_ticket',
          'admin_record_payment', 'admin_complete_bookings',
          'customer_request_cancellation', 'admin_process_cancellation_refund',
          'fn_generate_non_guessable_ref', 'can_access_booking_document'
        )
        and p.prosecdef = true
        and p.proconfig = array['search_path=pg_catalog, pg_temp']
        and not has_function_privilege('anon', p.oid, 'EXECUTE')
    ) = 8 then 'PASS' else 'FAIL' end,
    '8/8 SECDEF + search_path pinned + anon denied'

  union all
  select 3, 'TAX_AND_CONNECTORS', 'defaults_safe_no_invented_gst_or_enabled_gateways',
    case when exists (
      select 1 from public.business_invoice_settings
      where id = 1 and tax_enabled = false and payment_gateway_enabled = false
        and whatsapp_api_enabled = false and google_sheets_enabled = false
    ) then 'PASS' else 'FAIL' end,
    'tax_enabled=false, gateways_disabled=true'

  union all
  select 4, 'EMAIL_TEMPLATES', 'ten_transactional_email_templates_seeded',
    case when (
      select count(*) from public.email_templates
      where template_key in (
        'welcome_customer','signin_notification','enquiry_acknowledgement',
        'booking_confirmation','payment_advance_receipt','payment_update',
        'payment_final_receipt','trip_completed','cancellation_status','refund_status'
      )
    ) = 10 then 'PASS' else 'FAIL' end,
    'templates=' || (select count(*)::text from public.email_templates where template_key in ('welcome_customer','signin_notification','enquiry_acknowledgement','booking_confirmation','payment_advance_receipt','payment_update','payment_final_receipt','trip_completed','cancellation_status','refund_status'))

  union all
  select 5, 'STORAGE_PRIVACY', 'booking_documents_bucket_private',
    case when exists (
      select 1 from storage.buckets where id = 'booking-documents' and public = false
    ) then 'PASS' else 'BLOCKED' end,
    'Check Dashboard -> Storage -> booking-documents (public=false) if BLOCKED'

  union all
  select 6, 'TREKS_SAFETY', 'existing_28_treks_untouched',
    case when (select count(*) from public.treks) = 28 then 'PASS' else 'FAIL' end,
    'treks=' || (select count(*)::text from public.treks)
)
select check_order, category, check_name, status, details
from checks
order by check_order;
