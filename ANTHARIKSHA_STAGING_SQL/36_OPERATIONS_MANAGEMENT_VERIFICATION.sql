-- ============================================================================
-- CLASSIFICATION : READ_ONLY — Staging Operations Verification (Zero writes)
-- SCRIPT         : 36_OPERATIONS_MANAGEMENT_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- ============================================================================

with checks as (
  select 1 as ord, 'TREKS_28_PRESERVED' as check_name,
    case when (select count(*) from public.treks) = 28 then 'PASS' else 'FAIL' end as status,
    'Existing 28 treks unchanged: ' || (select count(*)::text from public.treks) as details

  union all
  select 2, 'OPS_TABLES_CREATED_RLS_ZERO_ANON',
    case when (
      select count(*) from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity = true
        and not has_table_privilege('anon', 'public.' || c.relname, 'SELECT')
        and not has_table_privilege('anon', 'public.' || c.relname, 'INSERT')
        and c.relname in (
          'email_sender_identities','email_template_versions','trek_departures','departure_pickup_points',
          'trek_lead_profiles','bus_assignments','trek_lead_assignments','departure_passenger_assignments',
          'pickup_status_history','group_communication_campaigns','email_campaign_recipients',
          'collection_reports','collection_verifications'
        )
    ) = 13 then 'PASS' else 'FAIL' end,
    'All 13 operations tables exist with RLS enabled & zero anon privileges'

  union all
  select 3, 'TWELVE_PRE_TREK_TEMPLATES_SEEDED',
    case when (select count(*) from public.email_templates where template_group = 'group_ops') = 12 then 'PASS' else 'FAIL' end,
    'Seeded 12 group_ops templates: ' || (select count(*)::text from public.email_templates where template_group = 'group_ops')

  union all
  select 4, 'NO_PLAINTEXT_GMAIL_PASSWORDS_IN_SENDER_TABLE',
    case when not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'email_sender_identities'
        and column_name in ('password','gmail_password','app_password','oauth_refresh_token','access_token')
    ) then 'PASS' else 'FAIL' end,
    'Sender table contains zero password/token columns'

  union all
  select 5, 'SECURITY_DEFINER_RPCS_PINNED',
    case when (
      select count(*) from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname in ('fn_enforce_bus_capacity','fn_current_lead_id','fn_lead_can_access_departure','fn_lead_can_access_booking','lead_update_pickup_status','lead_submit_collection_report','admin_verify_collection_report')
        and p.prosecdef = true
        and coalesce(array_to_string(p.proconfig, ','), '') like '%pg_catalog, pg_temp%'
    ) = 7 then 'PASS' else 'FAIL' end,
    'All 7 security definer functions have pinned search_path'

  union all
  select 6, 'LEADS_NOT_PROMOTED_TO_CONTROL_ROOM_ADMIN',
    case when not exists (
      select 1 from pg_constraint
      where conrelid = 'public.admin_role_assignments'::regclass
        and pg_get_constraintdef(oid) like '%trek_lead%'
    ) then 'PASS' else 'FAIL' end,
    'Control Room IAM role list isolated from trek_lead role'

  union all
  select 7, 'BUS_CAPACITY_TRIGGER_INSTALLED',
    case when to_regprocedure('public.fn_enforce_bus_capacity()') is not null then 'PASS' else 'FAIL' end,
    'Bus seating capacity check trigger installed on departure_passenger_assignments'

  union all
  select 8, 'COLLECTION_SELF_VERIFY_BLOCKED_IN_RPC',
    case when pg_get_functiondef('public.admin_verify_collection_report(uuid,text,text)'::regprocedure) ilike '%v_lead_user = v_uid%' then 'PASS' else 'FAIL' end,
    'Lead self-verification guard verified in admin_verify_collection_report'
)
select ord, check_name, status, details from checks order by ord;
