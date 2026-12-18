-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION — modifies nothing
-- SCRIPT         : 56_P2_RESEARCH_CATALOGUE_VERIFICATION.sql
-- TARGET         : Staging (uygidabjpzbcmmgwnrku) after step 55
-- ============================================================================

with exp(t) as (
  values
    ('catalogue_regions'),('adventure_activities'),('trek_activity_links'),
    ('trek_category_links'),('accommodations'),('trek_accommodations'),
    ('trek_transport_options'),('trek_equipment_items'),('trek_permits'),
    ('catalogue_import_batches'),('catalogue_import_rows')
),
checks(check_id, description, ok, detail) as (
  select 'P2-01', 'All 11 P2 tables exist with RLS enabled',
    (select count(*) from exp e join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = e.t and c.relkind = 'r' where c.relrowsecurity) = 11,
    (select count(*)::text || '/11' from exp e join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = e.t and c.relrowsecurity)
  union all
  select 'P2-02', 'Import audit tables hidden from anon',
    not has_table_privilege('anon', 'public.catalogue_import_batches', 'SELECT')
    and not has_table_privilege('anon', 'public.catalogue_import_rows', 'SELECT')
    and not has_table_privilege('anon', 'public.catalogue_import_batches', 'INSERT'),
    'no anon SELECT/INSERT on import batches/rows'
  union all
  select 'P2-03', 'Visitors have read-only access to new P2 catalogue tables',
    not exists (select 1 from exp e where has_table_privilege('anon', 'public.' || e.t, 'INSERT')
                or has_table_privilege('anon', 'public.' || e.t, 'UPDATE')
                or has_table_privilege('anon', 'public.' || e.t, 'DELETE')),
    'anon read-only'
  union all
  select 'P2-04', 'treks extended provenance + FAQ deduplication index present',
    (select count(*) from information_schema.columns where table_schema='public' and table_name='treks'
      and column_name in ('region_id','verification_status','research_package_id','source_url','missing_fields','refund_policy')) = 6
    and exists (select 1 from pg_indexes where schemaname='public' and tablename='faqs' and indexname='faqs_unique_question_scope_uidx'),
    'treks provenance + faqs unique index'
  union all
  select 'P2-05', 'pricing separates reference_price_paise and operator_cost_paise',
    (select count(*) from information_schema.columns where table_schema='public' and table_name='trek_pricing'
      and column_name in ('reference_price_paise','operator_cost_paise','variant_code','inventory_type')) = 4,
    'trek_pricing columns present'
  union all
  select 'P2-06', 'Rollback RPC is SECURITY DEFINER + search_path pinned + hidden from anon',
    exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.admin_rollback_import_batch(uuid,text)')
              and p.prosecdef and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=pg_catalog, pg_temp%')
    and not has_function_privilege('anon', 'public.admin_rollback_import_batch(uuid,text)', 'EXECUTE'),
    'admin_rollback_import_batch hardened'
  union all
  select 'P2-07', 'Core treks preserved (>= 31 treks)',
    (select count(*) from public.treks) >= 31,
    (select count(*)::text || ' treks' from public.treks)
)
select check_id, description, case when ok then 'PASS' else 'FAIL' end as result, detail
from checks
order by check_id;
