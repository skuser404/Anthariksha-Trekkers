-- =============================================================================
-- STEP 102V — Read-Only Verification: `ops-evidence` Storage Hardening
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- RUN ORDER     : Run AFTER Step 102 (and 102A chr(0) runtime patch on Staging).
-- SAFETY        : PURE READ-ONLY. Every check always emits a row with:
--                   check_name | expected | actual | ok
--                 All catalog diagnostics use pg_catalog.format() with explicit
--                 ::text casts to avoid ambiguous operator errors (42725/42883).
--                 Static policy checks + real parser test vectors only; live
--                 multi-account access isolation must be verified separately.
-- =============================================================================

with fn_meta as (
  select
    p.oid,
    pg_catalog.pg_get_function_identity_arguments(p.oid)::text as args,
    pg_catalog.pg_get_function_result(p.oid)::text as ret_type,
    p.provolatile::text as provolatile_text,
    p.prosecdef as prosecdef_bool,
    p.prosecdef::text as prosecdef_text,
    coalesce(pg_catalog.array_to_string(p.proconfig, ', '), '') as config_str,
    pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
    pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_exec
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'fn_ops_evidence_plan_id'
    and pg_catalog.pg_get_function_identity_arguments(p.oid) = 'p_name text'
),
bucket_meta as (
  select
    id::text as id,
    public as is_public,
    file_size_limit,
    allowed_mime_types
  from storage.buckets
  where id = 'ops-evidence'
),
obj_policies as (
  select
    policyname::text as policyname,
    cmd::text as cmd,
    permissive::text as permissive,
    roles as roles_arr,
    coalesce(pg_catalog.array_to_string(roles, ','), '') as roles,
    coalesce(qual, '') as using_expr,
    coalesce(with_check, '') as check_expr
  from pg_catalog.pg_policies
  where schemaname = 'storage'
    and tablename = 'objects'
),
photo_policies as (
  select
    policyname::text as policyname,
    cmd::text as cmd,
    coalesce(qual, '') as using_expr,
    coalesce(with_check, '') as check_expr
  from pg_catalog.pg_policies
  where schemaname = 'public'
    and tablename = 'trek_lead_evidence_photos'
),
path_vectors as (
  select
    label,
    public.fn_ops_evidence_plan_id(input_path) as got_uuid,
    expected_uuid
  from (
    values
      ('valid_standard',      'plans/11111111-1111-4111-8111-111111111111/1700000000000-summit.jpg',  '11111111-1111-4111-8111-111111111111'::uuid),
      ('valid_double_dot',    'plans/11111111-1111-4111-8111-111111111111/photo..v2.png',             '11111111-1111-4111-8111-111111111111'::uuid),
      ('valid_uppercase',     'plans/AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE/1700000000000-file.webp',   'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'::uuid),
      ('reject_null',         null::text,                                                              null::uuid),
      ('reject_empty',        '',                                                                      null::uuid),
      ('reject_lead_slash',   '/plans/11111111-1111-4111-8111-111111111111/photo.jpg',                null::uuid),
      ('reject_backslash',    'plans/11111111-1111-4111-8111-111111111111' || pg_catalog.chr(92) || 'photo.jpg', null::uuid),
      ('reject_double_slash', 'plans/11111111-1111-4111-8111-111111111111//photo.jpg',                null::uuid),
      ('reject_newline_lf',   'plans/11111111-1111-4111-8111-111111111111/evil' || pg_catalog.chr(10) || '.jpg', null::uuid),
      ('reject_cr',           'plans/11111111-1111-4111-8111-111111111111/evil' || pg_catalog.chr(13) || '.jpg', null::uuid),
      ('reject_nested_dir',   'plans/11111111-1111-4111-8111-111111111111/sub/photo.jpg',             null::uuid),
      ('reject_dotdot_file',  'plans/11111111-1111-4111-8111-111111111111/..',                        null::uuid),
      ('reject_empty_file',   'plans/11111111-1111-4111-8111-111111111111/',                          null::uuid),
      ('reject_padded_file',  'plans/11111111-1111-4111-8111-111111111111/ padded.jpg',               null::uuid),
      ('reject_bad_uuid',     'plans/not-a-uuid/photo.jpg',                                           null::uuid),
      ('reject_wrong_prefix', 'other/11111111-1111-4111-8111-111111111111/photo.jpg',                 null::uuid),
      ('reject_traversal',    'plans/11111111-1111-4111-8111-111111111111/../22222222-2222-4222-8222-222222222222/a.jpg', null::uuid)
  ) as v(label, input_path, expected_uuid)
)
select
  '01_fn_exists_signature'::text as check_name,
  'fn_ops_evidence_plan_id(p_name text) returns uuid'::text as expected,
  coalesce((
    select pg_catalog.format('args=%s, returns=%s', coalesce(args, 'null'), coalesce(ret_type, 'null'))
    from fn_meta
    limit 1
  ), 'MISSING') as actual,
  exists (select 1 from fn_meta where ret_type = 'uuid') as ok

union all

select
  '02_fn_security_attributes'::text as check_name,
  'immutable, invoker, search_path=pg_catalog, pg_temp, anon=false, auth=true'::text as expected,
  coalesce((
    select pg_catalog.format(
      'vol=%s, secdef=%s, cfg=%s, anon=%s, auth=%s',
      coalesce(provolatile_text, 'null'),
      coalesce(prosecdef_text, 'null'),
      config_str,
      coalesce(anon_exec::text, 'null'),
      coalesce(auth_exec::text, 'null')
    )
    from fn_meta
    limit 1
  ), 'MISSING') as actual,
  exists (
    select 1 from fn_meta
    where provolatile_text = 'i'
      and prosecdef_bool = false
      and config_str like '%search_path=pg_catalog, pg_temp%'
      and anon_exec = false
      and auth_exec = true
  ) as ok

union all

select
  '03_bucket_private_5mb'::text as check_name,
  'exists, public=false, file_size_limit=5242880'::text as expected,
  coalesce((
    select pg_catalog.format(
      'public=%s, limit=%s, mimes=%s',
      coalesce(is_public::text, 'null'),
      coalesce(file_size_limit::text, 'null'),
      coalesce(pg_catalog.array_to_string(allowed_mime_types, ','), '')
    )
    from bucket_meta
    limit 1
  ), 'MISSING') as actual,
  exists (
    select 1 from bucket_meta
    where is_public = false
      and file_size_limit = 5242880
      and allowed_mime_types @> array['image/jpeg', 'image/png', 'image/webp']::text[]
  ) as ok

union all

select
  '04_storage_policies_present'::text as check_name,
  '4 policies: upload(INSERT), read(SELECT), admin_update(UPDATE), admin_delete(DELETE) on authenticated'::text as expected,
  coalesce((
    select pg_catalog.string_agg(
      pg_catalog.format('%s:%s:%s', policyname, cmd, roles),
      ', ' order by policyname
    )
    from obj_policies
    where policyname in (
      'ops_evidence_auth_upload',
      'ops_evidence_auth_read',
      'ops_evidence_admin_update',
      'ops_evidence_admin_delete'
    )
  ), 'NONE') as actual,
  (
    select count(*) = 4
    from obj_policies
    where roles_arr = array['authenticated']::name[]
      and (
        (policyname = 'ops_evidence_auth_upload' and cmd = 'INSERT')
        or (policyname = 'ops_evidence_auth_read' and cmd = 'SELECT')
        or (policyname = 'ops_evidence_admin_update' and cmd = 'UPDATE')
        or (policyname = 'ops_evidence_admin_delete' and cmd = 'DELETE')
      )
  ) as ok

union all

select
  '05_select_insert_plan_scoped'::text as check_name,
  'both SELECT and INSERT scope ops-evidence via fn_can_manage_trek_operations or fn_ops_evidence_plan_id + fn_lead_can_access_plan'::text as expected,
  (
    select pg_catalog.format('%s of 2 compliant', count(*))
    from obj_policies
    where (policyname = 'ops_evidence_auth_read' and cmd = 'SELECT'
           and using_expr like '%ops-evidence%'
           and using_expr like '%fn_ops_evidence_plan_id%'
           and using_expr like '%fn_lead_can_access_plan%'
           and using_expr like '%fn_can_manage_trek_operations%')
       or (policyname = 'ops_evidence_auth_upload' and cmd = 'INSERT'
           and check_expr like '%ops-evidence%'
           and check_expr like '%fn_ops_evidence_plan_id%'
           and check_expr like '%fn_lead_can_access_plan%'
           and check_expr like '%fn_can_manage_trek_operations%')
  ) as actual,
  (
    select count(*) = 2
    from obj_policies
    where (policyname = 'ops_evidence_auth_read' and cmd = 'SELECT'
           and using_expr like '%ops-evidence%'
           and using_expr like '%fn_ops_evidence_plan_id%'
           and using_expr like '%fn_lead_can_access_plan%'
           and using_expr like '%fn_can_manage_trek_operations%')
       or (policyname = 'ops_evidence_auth_upload' and cmd = 'INSERT'
           and check_expr like '%ops-evidence%'
           and check_expr like '%fn_ops_evidence_plan_id%'
           and check_expr like '%fn_lead_can_access_plan%'
           and check_expr like '%fn_can_manage_trek_operations%')
  ) as ok

union all

select
  '06_update_delete_ops_manager_only'::text as check_name,
  'UPDATE and DELETE scope ops-evidence to fn_can_manage_trek_operations() only (no fn_lead_can_access_plan)'::text as expected,
  (
    select pg_catalog.format('%s of 2 compliant', count(*))
    from obj_policies
    where (policyname = 'ops_evidence_admin_update' and cmd = 'UPDATE'
           and using_expr like '%ops-evidence%'
           and check_expr like '%ops-evidence%'
           and using_expr like '%fn_can_manage_trek_operations%'
           and check_expr like '%fn_can_manage_trek_operations%'
           and using_expr not like '%fn_lead_can_access_plan%'
           and check_expr not like '%fn_lead_can_access_plan%')
       or (policyname = 'ops_evidence_admin_delete' and cmd = 'DELETE'
           and using_expr like '%ops-evidence%'
           and using_expr like '%fn_can_manage_trek_operations%'
           and using_expr not like '%fn_lead_can_access_plan%')
  ) as actual,
  (
    select count(*) = 2
    from obj_policies
    where (policyname = 'ops_evidence_admin_update' and cmd = 'UPDATE'
           and using_expr like '%ops-evidence%'
           and check_expr like '%ops-evidence%'
           and using_expr like '%fn_can_manage_trek_operations%'
           and check_expr like '%fn_can_manage_trek_operations%'
           and using_expr not like '%fn_lead_can_access_plan%'
           and check_expr not like '%fn_lead_can_access_plan%')
       or (policyname = 'ops_evidence_admin_delete' and cmd = 'DELETE'
           and using_expr like '%ops-evidence%'
           and using_expr like '%fn_can_manage_trek_operations%'
           and using_expr not like '%fn_lead_can_access_plan%')
  ) as ok

union all

select
  '07_no_conflicting_permissive_policies'::text as check_name,
  '0 extra permissive storage.objects policies touching ops-evidence or missing bucket_id filter'::text as expected,
  coalesce((
    select pg_catalog.string_agg(policyname, ', ' order by policyname)
    from obj_policies
    where permissive = 'PERMISSIVE'
      and policyname not in (
        'ops_evidence_auth_upload',
        'ops_evidence_auth_read',
        'ops_evidence_admin_update',
        'ops_evidence_admin_delete'
      )
      and (
        using_expr like '%ops-evidence%'
        or check_expr like '%ops-evidence%'
        or (using_expr not like '%bucket_id%' and check_expr not like '%bucket_id%')
      )
  ), 'NONE') as actual,
  not exists (
    select 1
    from obj_policies
    where permissive = 'PERMISSIVE'
      and policyname not in (
        'ops_evidence_auth_upload',
        'ops_evidence_auth_read',
        'ops_evidence_admin_update',
        'ops_evidence_admin_delete'
      )
      and (
        using_expr like '%ops-evidence%'
        or check_expr like '%ops-evidence%'
        or (using_expr not like '%bucket_id%' and check_expr not like '%bucket_id%')
      )
  ) as ok

union all

select
  '08_no_anon_or_public_ops_evidence_policy'::text as check_name,
  '0 ops_evidence_* policies granted to anon or public'::text as expected,
  (
    select count(*)::text
    from obj_policies
    where policyname like 'ops_evidence_%'
      and roles_arr && array['anon', 'public']::name[]
  ) as actual,
  not exists (
    select 1
    from obj_policies
    where policyname like 'ops_evidence_%'
      and roles_arr && array['anon', 'public']::name[]
  ) as ok

union all

select
  '09_photos_insert_path_bound'::text as check_name,
  'trek_lead_photos_insert binds storage_path plan UUID to plan_id and bucket=ops-evidence'::text as expected,
  coalesce((
    select case
      when check_expr like '%fn_ops_evidence_plan_id%' and check_expr like '%ops-evidence%' then 'COMPLIANT'
      else 'NONCOMPLIANT'
    end
    from photo_policies
    where policyname = 'trek_lead_photos_insert' and cmd = 'INSERT'
    limit 1
  ), 'MISSING') as actual,
  exists (
    select 1 from photo_policies
    where policyname = 'trek_lead_photos_insert'
      and cmd = 'INSERT'
      and check_expr like '%fn_ops_evidence_plan_id%'
      and check_expr like '%ops-evidence%'
  ) as ok

union all

select
  '10_path_parser_test_vectors'::text as check_name,
  '17/17 test vectors match expected UUID or NULL'::text as expected,
  (
    select pg_catalog.format(
      '%s/%s%s',
      count(*) filter (where got_uuid is not distinct from expected_uuid),
      count(*),
      coalesce(
        ' (failed: ' || pg_catalog.string_agg(label, ', ' order by label) filter (where got_uuid is distinct from expected_uuid) || ')',
        ''
      )
    )
    from path_vectors
  ) as actual,
  coalesce((select bool_and(got_uuid is not distinct from expected_uuid) from path_vectors), false) as ok

union all

select
  '11_legacy_nonconforming_objects'::text as check_name,
  '0 existing ops-evidence objects fail fn_ops_evidence_plan_id'::text as expected,
  (
    select pg_catalog.format('nonconforming_count=%s', count(*))
    from storage.objects
    where bucket_id = 'ops-evidence'
      and public.fn_ops_evidence_plan_id(name) is null
  ) as actual,
  (
    select count(*) = 0
    from storage.objects
    where bucket_id = 'ops-evidence'
      and public.fn_ops_evidence_plan_id(name) is null
  ) as ok;
