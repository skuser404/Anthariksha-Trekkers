-- =============================================================================
-- STEP 118 — Read-Only Audit & Verification: Steps 43, 50, 76, 99, 100,
--            social_links & treks.district Compatibility Check
-- TARGET PROJECT  : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PURPOSE         : Confirm which objects from Steps 43, 50, 76, 99 & 100 already exist
--                   on Staging before running any migration (never rerun blindly).
-- PREREQUISITES   : None (uses pg_catalog / information_schema / to_regclass checks).
--                   Result sets 2 & 3 expect public.social_links and
--                   public.google_integration_configs to exist.
-- DATA MODE       : READ-ONLY (SELECT-only). Zero mutations. Zero customer PII.
-- EXPECTED OUTPUT : 3 result sets — (1) 12-row PASS/MISSING/MISSING_OR_PUBLIC table,
--                   (2) public.social_links rows (confirms LinkedIn URL/active flag),
--                   (3) public.google_integration_configs non-secret row (id = 1).
-- OWNER APPROVAL  : Safe for manual read-only execution in Staging SQL Editor.
-- EXECUTION ORDER : Order 2 of 2 initial diagnostics (run immediately after 117).
-- =============================================================================

with checks as (
  -- Step 43: Unified Catalogue & Immutable Pricing History
  select '43-01' id, 'treks.district & Step 43 columns present' item,
    case when exists (select 1 from information_schema.columns where table_schema='public' and table_name='treks' and column_name='district')
          and exists (select 1 from information_schema.columns where table_schema='public' and table_name='treks' and column_name='availability_status')
          and exists (select 1 from information_schema.columns where table_schema='public' and table_name='treks' and column_name='price_unit')
          and exists (select 1 from information_schema.columns where table_schema='public' and table_name='treks' and column_name='currency')
         then 'PASS' else 'MISSING' end status
  union all
  select '43-02', 'trek_pricing_history table + RLS enabled',
    case when to_regclass('public.trek_pricing_history') is not null
          and (select relrowsecurity from pg_class where oid = to_regclass('public.trek_pricing_history'))
         then 'PASS' else 'MISSING' end
  union all
  select '43-03', 'admin_save_trek_pricing RPC present',
    case when exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_save_trek_pricing')
         then 'PASS' else 'MISSING' end

  -- Step 50: Catalogue States, Coupons, Campaigns, Homestays, Trip Extras
  union all
  select '50-01', 'catalogue_states, seasonal_campaigns, campaign_treks, homestays, trek_add_ons present',
    case when to_regclass('public.catalogue_states') is not null
          and to_regclass('public.seasonal_campaigns') is not null
          and to_regclass('public.campaign_treks') is not null
          and to_regclass('public.homestays') is not null
          and to_regclass('public.trek_add_ons') is not null
         then 'PASS' else 'MISSING' end
  union all
  select '50-02', 'get_hidden_trek_ids() and get_live_campaigns() RPCs present',
    case when to_regprocedure('public.get_hidden_trek_ids()') is not null
          and exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='get_live_campaigns')
         then 'PASS' else 'MISSING' end
  union all
  select '50-03', 'Coupons admin RPCs present (save/set_active/delete)',
    case when to_regprocedure('public.admin_save_coupon(jsonb)') is not null
          and to_regprocedure('public.admin_set_coupon_active(uuid, boolean)') is not null
          and to_regprocedure('public.admin_delete_coupon(uuid, text)') is not null
         then 'PASS' else 'MISSING' end

  -- Step 76: Operations Reports & Audited CSV Exports
  union all
  select '76-01', 'Step 76 dependency tables present (66, 68, 72, 74)',
    case when to_regclass('public.coupon_validation_events') is not null
          and to_regclass('public.communication_messages') is not null
          and to_regclass('public.departure_incidents') is not null
          and to_regclass('public.customer_grievances') is not null
         then 'PASS' else 'MISSING' end
  union all
  select '76-02', 'admin_operations_report / admin_export_report / admin_report_catalogue / admin_dashboard_operations_summary present',
    case when to_regprocedure('public.admin_operations_report(text, date, date, integer)') is not null
          and to_regprocedure('public.admin_export_report(text, date, date)') is not null
          and to_regprocedure('public.admin_report_catalogue()') is not null
          and to_regprocedure('public.admin_dashboard_operations_summary()') is not null
         then 'PASS' else 'MISSING' end

  -- Step 99: Trek Lead Operations Suite & Private Evidence Storage
  union all
  select '99-01', 'All 9 trek_lead_* suite tables present',
    case when to_regclass('public.trek_lead_plans') is not null
          and to_regclass('public.trek_lead_plan_guides') is not null
          and to_regclass('public.trek_lead_plan_participants') is not null
          and to_regclass('public.trek_lead_plan_tokens') is not null
          and to_regclass('public.trek_lead_attendance_logs') is not null
          and to_regclass('public.trek_lead_plan_collections') is not null
          and to_regclass('public.trek_lead_completion_reports') is not null
          and to_regclass('public.trek_lead_report_versions') is not null
          and to_regclass('public.trek_lead_evidence_photos') is not null
         then 'PASS' else 'MISSING' end
  union all
  select '99-02', 'ops-evidence storage bucket exists and is PRIVATE',
    case when exists (select 1 from storage.buckets where id = 'ops-evidence' and public = false)
         then 'PASS' else 'MISSING_OR_PUBLIC' end
  union all
  select '99-03', 'Trek Lead RPCs present (access/token/attendance/report)',
    case when to_regprocedure('public.fn_can_manage_trek_operations()') is not null
          and exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='resolve_lead_plan_token')
          and exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='lead_record_plan_attendance')
          and exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_review_plan_report')
         then 'PASS' else 'MISSING' end

  -- Step 100: Google Workspace Adapter
  union all
  select '100-01', 'google_integration_configs table + RLS enabled',
    case when to_regclass('public.google_integration_configs') is not null
          and (select relrowsecurity from pg_class where oid = to_regclass('public.google_integration_configs'))
         then 'PASS' else 'MISSING' end
  union all
  select '100-02', 'admin_save_google_integration_metadata & admin_retry_failed_campaign_emails RPCs present',
    case when exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_save_google_integration_metadata')
          and exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='admin_retry_failed_campaign_emails')
         then 'PASS' else 'MISSING' end
)
select id, item, status from checks order by id;

-- Check current social_links rows (public non-PII links only; confirms LinkedIn presence)
select platform, label, url, handle, is_active, display_order
from public.social_links
order by display_order, platform;

-- Check Google Workspace non-secret status row (zero secrets stored in DB)
select id, google_workspace_domain, gmail_sender_email, drive_root_folder_id, enabled_scopes, connection_status, last_tested_at
from public.google_integration_configs
where id = 1;
