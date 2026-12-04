-- ============================================================================
-- CLASSIFICATION : READ_ONLY — SELECT only (no DDL / DML)
-- SCRIPT         : 24_TAMIL_NADU_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : 23_TAMIL_NADU_TOURISM_MIGRATION.sql committed
-- ============================================================================

with exp_tables(t) as (
  values
    ('destinations'),('destination_images'),('destination_sources'),
    ('itineraries'),('itinerary_days'),('itinerary_stops'),
    ('route_segments'),('itinerary_sources')
),
checks(check_order, category, check_name, status, details) as (
  select 1, 'SCHEMA_AND_RLS', 'tourism_tables_present_rls_and_policies',
    case when (
      select count(*) from exp_tables e
      join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = e.t and c.relkind = 'r'
      where c.relrowsecurity
        and exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = e.t)
    ) = 8 then 'PASS' else 'FAIL' end,
    'verified=' || (
      select count(*)::text from exp_tables e
      join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = e.t and c.relkind = 'r'
      where c.relrowsecurity and exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = e.t)
    ) || '/8'

  union all
  select 2, 'PRIVILEGES', 'anon_cannot_write_tourism_tables_or_planning_status',
    case when not exists (
      select 1 from exp_tables e
      where has_table_privilege('anon', 'public.' || e.t, 'INSERT')
         or has_table_privilege('anon', 'public.' || e.t, 'UPDATE')
         or has_table_privilege('anon', 'public.' || e.t, 'DELETE')
    ) and not has_column_privilege('anon', 'public.planning_requests', 'status', 'INSERT')
      and has_column_privilege('anon', 'public.planning_requests', 'itinerary_slug', 'INSERT')
    then 'PASS' else 'FAIL' end,
    'anon SELECT-only on tourism tables + safe column INSERT on planning_requests'

  union all
  select 3, 'FUNCTIONS_AND_TRIGGERS', 'approval_rpc_and_audit_triggers_hardened',
    case when exists (
      select 1 from pg_proc p
      where p.oid = to_regprocedure('public.approve_tourism_content(text,text,text,text)')::oid
        and p.prosecdef = true
        and p.proconfig = array['search_path=pg_catalog, pg_temp']
        and not has_function_privilege('anon', p.oid, 'EXECUTE')
        and has_function_privilege('authenticated', p.oid, 'EXECUTE')
    ) and exists (
      select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
      where c.relname = 'destinations' and t.tgname = 'trg_destinations_audit' and t.tgenabled = 'O'
    ) and exists (
      select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
      where c.relname = 'itineraries' and t.tgname = 'trg_itineraries_audit' and t.tgenabled = 'O'
    )
    then 'PASS' else 'FAIL' end,
    'approve_tourism_content SECDEF + search_path + audit triggers active'

  union all
  select 4, 'DATA', 'treks_28_preserved_and_tn_anchor_present',
    case when (select count(*) from public.treks) = 28
          and exists (select 1 from public.destinations where id = 'in-tn')
    then 'PASS' else 'FAIL' end,
    'treks=' || (select count(*)::text from public.treks)
    || ', tn_destinations=' || (select count(*)::text from public.destinations where state_code = 'TN')
    || ', tn_itineraries=' || (select count(*)::text from public.itineraries where state_code = 'TN')

  union all
  select 5, 'COMPLIANCE', 'images_have_attribution_and_no_unapproved_booking',
    case when not exists (
      select 1 from public.destination_images
      where char_length(btrim(licence_name)) < 2 or char_length(btrim(attribution_text)) < 4
    ) and not exists (
      select 1 from public.itineraries
      where booking_enabled = true and pricing_status <> 'booking_open'
    ) then 'PASS' else 'FAIL' end,
    'verified_images=' || (select count(*)::text from public.destination_images where is_verified_copyright_safe = true)
    || ', open_booking_itineraries=' || (select count(*)::text from public.itineraries where booking_enabled = true)
)
select check_order, category, check_name, status, details
from checks
order by check_order;
