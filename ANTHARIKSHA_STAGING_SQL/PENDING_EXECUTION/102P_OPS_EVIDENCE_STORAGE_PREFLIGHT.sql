-- =============================================================================
-- STEP 102P — Read-Only Staging Preflight for `ops-evidence` Storage Hardening
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- SAFETY        : PURE READ-ONLY. Makes zero schema, policy, or data changes.
-- PURPOSE       : Inspects actual installed state BEFORE running Step 102 so
--                 the owner can confirm whether Step 102 is ABSENT,
--                 ROLLED_BACK_FAIL_CLOSED, PARTIALLY_APPLIED, or APPLIED.
-- =============================================================================

with helper_state as (
  select
    (to_regclass('public.trek_lead_plans') is not null) as has_plans,
    (to_regclass('public.trek_lead_profiles') is not null) as has_profiles,
    (to_regclass('public.trek_lead_evidence_photos') is not null) as has_photos_table,
    (to_regclass('storage.buckets') is not null) as has_storage_buckets,
    (to_regclass('storage.objects') is not null) as has_storage_objects,
    (to_regprocedure('public.fn_can_manage_trek_operations()') is not null) as has_ops_fn,
    (to_regprocedure('public.fn_lead_can_access_plan(uuid)') is not null) as has_lead_fn,
    (to_regprocedure('public.fn_ops_evidence_plan_id(text)') is not null) as has_parser_fn
),
policy_state as (
  select
    policyname,
    cmd,
    permissive,
    array_to_string(roles, ',') as roles,
    coalesce(qual, '') as using_expr,
    coalesce(with_check, '') as check_expr
  from pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
)
select
  '01_prerequisites' as section,
  'step_99_and_storage_dependencies' as item,
  case
    when has_plans and has_profiles and has_photos_table and has_storage_buckets and has_storage_objects and has_ops_fn and has_lead_fn
      then 'READY'
    else 'MISSING_PREREQUISITE'
  end as status,
  jsonb_build_object(
    'trek_lead_plans', has_plans,
    'trek_lead_profiles', has_profiles,
    'trek_lead_evidence_photos', has_photos_table,
    'storage_buckets', has_storage_buckets,
    'storage_objects', has_storage_objects,
    'fn_can_manage_trek_operations', has_ops_fn,
    'fn_lead_can_access_plan', has_lead_fn
  )::text as detail
from helper_state

union all

select
  '02_migration_state' as section,
  'step_102_installation_status' as item,
  case
    when h.has_parser_fn
      and exists (select 1 from policy_state where policyname = 'ops_evidence_auth_read' and using_expr like '%fn_ops_evidence_plan_id%')
      and exists (select 1 from policy_state where policyname = 'ops_evidence_auth_upload' and check_expr like '%fn_ops_evidence_plan_id%')
      and exists (select 1 from policy_state where policyname = 'ops_evidence_admin_update')
      and exists (select 1 from policy_state where policyname = 'ops_evidence_admin_delete')
      then 'APPLIED'
    when not h.has_parser_fn
      and exists (select 1 from policy_state where policyname = 'ops_evidence_auth_read' and using_expr like '%fn_can_manage_trek_operations%' and using_expr not like '%trek_lead_profiles%' and using_expr not like '%fn_ops_evidence_plan_id%')
      and exists (select 1 from policy_state where policyname = 'ops_evidence_admin_update')
      and exists (select 1 from policy_state where policyname = 'ops_evidence_admin_delete')
      then 'ROLLED_BACK_FAIL_CLOSED'
    when not h.has_parser_fn
      and not exists (select 1 from policy_state where policyname in ('ops_evidence_admin_update', 'ops_evidence_admin_delete'))
      then 'ABSENT'
    else 'PARTIALLY_APPLIED'
  end as status,
  jsonb_build_object(
    'has_fn_ops_evidence_plan_id', h.has_parser_fn,
    'ops_evidence_policy_count', (select count(*) from policy_state where policyname like 'ops_evidence_%')
  )::text as detail
from helper_state h

union all

select
  '03_bucket' as section,
  'ops-evidence' as item,
  case
    when b.public = false and b.file_size_limit = 5242880 then 'OK_PRIVATE_5MB'
    when b.id is null then 'MISSING'
    else 'CHECK_CONFIG'
  end as status,
  jsonb_build_object(
    'public', b.public,
    'file_size_limit', b.file_size_limit,
    'allowed_mime_types', b.allowed_mime_types
  )::text as detail
from (select 'ops-evidence'::text as target_id) t
left join storage.buckets b on b.id = t.target_id

union all

select
  '04_helper_fn' as section,
  p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as item,
  case when p.prosecdef then 'SECURITY_DEFINER' else 'SECURITY_INVOKER' end as status,
  jsonb_build_object(
    'returns', pg_get_function_result(p.oid),
    'volatility', p.provolatile,
    'config', p.proconfig,
    'anon_can_execute', has_function_privilege('anon', p.oid, 'EXECUTE'),
    'authenticated_can_execute', has_function_privilege('authenticated', p.oid, 'EXECUTE')
  )::text as detail
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'fn_can_manage_trek_operations',
    'fn_lead_can_access_plan',
    'fn_ops_evidence_plan_id'
  )

union all

select
  '05_storage_policies' as section,
  policyname || ' [' || cmd || ' / ' || permissive || ']' as item,
  case
    when (using_expr like '%ops-evidence%' or check_expr like '%ops-evidence%') then 'OPS_EVIDENCE_POLICY'
    when using_expr not like '%bucket_id%' and check_expr not like '%bucket_id%' then 'WARN_NO_BUCKET_FILTER'
    else 'OTHER_BUCKET_POLICY'
  end as status,
  jsonb_build_object('roles', roles, 'using', left(using_expr, 240), 'with_check', left(check_expr, 240))::text as detail
from policy_state

union all

select
  '06_photo_policies' as section,
  policyname || ' [' || cmd || ' / ' || permissive || ']' as item,
  'PRESENT' as status,
  jsonb_build_object('roles', array_to_string(roles, ','), 'using', left(coalesce(qual, ''), 200), 'with_check', left(coalesce(with_check, ''), 200))::text as detail
from pg_policies
where schemaname = 'public'
  and tablename = 'trek_lead_evidence_photos'

union all

select
  '07_existing_objects' as section,
  'ops-evidence_object_path_audit' as item,
  case
    when count(*) filter (where name !~* '^plans/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$') = 0
      then 'ALL_CONFORMING_OR_EMPTY'
    else 'NONCONFORMING_PATHS_FOUND'
  end as status,
  jsonb_build_object(
    'total_objects', count(*),
    'conforming_count', count(*) filter (where name ~* '^plans/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'),
    'nonconforming_count', count(*) filter (where name !~* '^plans/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$')
  )::text as detail
from storage.objects
where bucket_id = 'ops-evidence'

order by section, item;
