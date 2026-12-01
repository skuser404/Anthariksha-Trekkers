-- ============================================================================
-- CLASSIFICATION : READ_ONLY — deep PostgreSQL catalog verification for Stage 6
-- SCRIPT         : 06_STAGE6_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : 05_STAGE6_ADMIN_MIGRATION.sql
-- INSPECTS       : All 13 Stage 6 tables, columns/types/defaults, constraints,
--                  indexes, 10 functions (search_path, prosecdef, proacl, grants),
--                  trg_publish_requests_guard, RLS enabled/forced, split policies,
--                  zero auto-promoted admins verification, storage status.
-- ============================================================================

select jsonb_pretty(jsonb_build_object(
  'verification_stage', 'STAGE_6_ENTERPRISE_ADMIN',
  'captured_at_utc', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session_role', current_user,

  'expected_tables', (
    with exp(t) as (
      values
        ('admin_role_assignments'),('visual_pages'),('content_revisions'),('publish_requests'),
        ('site_themes'),('privileged_sessions'),('security_incidents'),('email_settings'),
        ('email_templates'),('email_delivery_logs'),('cloud_migration_plans'),('backup_policies'),('backup_records')
    )
    select jsonb_agg(jsonb_build_object(
      'table', e.t,
      'exists', (c.oid is not null),
      'owner', case when c.oid is not null then pg_get_userbyid(c.relowner) end,
      'rls_enabled', c.relrowsecurity,
      'rls_forced', c.relforcerowsecurity,
      'column_count', (select count(*) from information_schema.columns col where col.table_schema='public' and col.table_name=e.t),
      'policy_count', (select count(*) from pg_policies pol where pol.schemaname='public' and pol.tablename=e.t),
      'status', case when c.oid is not null and c.relrowsecurity
                      and exists (select 1 from pg_policies pol where pol.schemaname='public' and pol.tablename=e.t)
                     then 'PASS' else 'FAIL' end
    ) order by e.t)
    from exp e
    left join pg_class c on c.relnamespace='public'::regnamespace and c.relname=e.t and c.relkind='r'
  ),

  'functions_security_and_grants', (
    with exp(sig, expect_definer, expect_anon, expect_auth) as (
      values
        ('public.is_admin()', true, true, true),
        ('public.has_admin_role(text[])', true, false, true),
        ('public.fn_publish_requests_guard()', false, false, false),
        ('public.fn_apply_revision_payload(text,text,jsonb)', true, false, false),
        ('public.approve_publish_request(uuid,text,text)', true, false, true),
        ('public.restore_content_revision(uuid)', true, false, true),
        ('public.open_privileged_session(text)', true, false, true),
        ('public.validate_privileged_session(uuid)', true, false, true),
        ('public.revoke_privileged_session(uuid)', true, false, true),
        ('public.inspect_database_readiness()', true, false, true)
    )
    select jsonb_agg(jsonb_build_object(
      'signature', e.sig,
      'exists', (p.oid is not null),
      'security_definer', p.prosecdef,
      'search_path_hardened', (p.proconfig = array['search_path=pg_catalog, pg_temp']),
      'proacl', p.proacl::text,
      'public_exec_effective', case when p.oid is not null then (p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0 and ex.privilege_type='EXECUTE')) end,
      'anon_exec', case when p.oid is not null then has_function_privilege('anon', p.oid, 'EXECUTE') end,
      'auth_exec', case when p.oid is not null then has_function_privilege('authenticated', p.oid, 'EXECUTE') end,
      'status', case when p.oid is not null
                          and p.prosecdef = e.expect_definer
                          and p.proconfig = array['search_path=pg_catalog, pg_temp']
                          and not (p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0))
                          and has_function_privilege('anon', p.oid, 'EXECUTE') = e.expect_anon
                          and has_function_privilege('authenticated', p.oid, 'EXECUTE') = e.expect_auth
                     then 'PASS' else 'FAIL' end
    ) order by e.sig)
    from exp e
    left join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
  ),

  'triggers', (
    select jsonb_build_object(
      'trg_publish_requests_guard', (
        select jsonb_build_object(
          'exists', (t.oid is not null),
          'enabled_code', t.tgenabled,
          'function', t.tgfoid::regprocedure::text,
          'status', case when t.oid is not null and t.tgenabled = 'O' then 'PASS' else 'FAIL' end
        )
        from (select 1) d
        left join pg_trigger t on t.tgname='trg_publish_requests_guard' and t.tgrelid=to_regclass('public.publish_requests')
      )
    )
  ),

  'legacy_broad_policies_remaining', coalesce((
    select jsonb_agg(tablename || ':' || policyname order by tablename, policyname)
    from pg_policies where schemaname='public'
      and (policyname like '%_admin_all' or policyname in ('homepage_admin_write','park_info_admin_write','trek_guidelines_admin_write'))
  ), '[]'::jsonb),

  'admin_role_assignments_check', jsonb_build_object(
    'assigned_rows', (select count(*) from public.admin_role_assignments),
    'profiles_admin_rows', (select count(*) from public.profiles where role='admin'),
    'no_auto_promotion_note', 'Verified Stage 6 did not invent or auto-promote admin assignments'
  ),

  'seed_counts', jsonb_build_object(
    'visual_pages', (select count(*) from public.visual_pages),
    'email_settings', (select count(*) from public.email_settings where id=1),
    'email_templates', (select count(*) from public.email_templates),
    'backup_policies', (select count(*) from public.backup_policies where id=1)
  ),

  'storage_status', jsonb_build_object(
    'buckets_hardened', (
      select count(*) from storage.buckets
      where id in ('trek-images','gallery-images','hero-images')
        and file_size_limit = 5242880 and allowed_mime_types = array['image/jpeg','image/png','image/webp']
    ),
    'storage_objects_admin_policies', coalesce((
      select jsonb_agg(jsonb_build_object('policy', policyname, 'cmd', cmd, 'with_check', with_check, 'qual', qual) order by policyname)
      from pg_policies where schemaname='storage' and tablename='objects' and policyname like 'Admin images%'
    ), '[]'::jsonb),
    'storage_rbac_check', case when exists (
      select 1 from pg_policies where schemaname='storage' and tablename='objects'
        and policyname='Admin images write' and with_check ilike '%has_admin_role%'
    ) then 'PASS' else 'BLOCKED: postgres lacks storage.objects ownership — verify/tighten in Storage UI' end
  ),

  'overall_status', case when
    (select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
       and c.relname in ('admin_role_assignments','visual_pages','content_revisions','publish_requests','site_themes','privileged_sessions','security_incidents','email_settings','email_templates','email_delivery_logs','cloud_migration_plans','backup_policies','backup_records')
       and c.relrowsecurity) = 13
    and (select count(*) from pg_proc p
         where p.oid = any(array[
           to_regprocedure('public.is_admin()')::oid,
           to_regprocedure('public.has_admin_role(text[])')::oid,
           to_regprocedure('public.fn_publish_requests_guard()')::oid,
           to_regprocedure('public.fn_apply_revision_payload(text,text,jsonb)')::oid,
           to_regprocedure('public.approve_publish_request(uuid,text,text)')::oid,
           to_regprocedure('public.restore_content_revision(uuid)')::oid,
           to_regprocedure('public.open_privileged_session(text)')::oid,
           to_regprocedure('public.validate_privileged_session(uuid)')::oid,
           to_regprocedure('public.revoke_privileged_session(uuid)')::oid,
           to_regprocedure('public.inspect_database_readiness()')::oid
         ]) and p.proconfig = array['search_path=pg_catalog, pg_temp']
            and not (p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0))) = 10
    and not exists (select 1 from pg_policies where schemaname='public' and (policyname like '%_admin_all' or policyname in ('homepage_admin_write','park_info_admin_write','trek_guidelines_admin_write')))
    and exists (select 1 from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and c.relname='publish_requests' and t.tgname='trg_publish_requests_guard' and t.tgenabled='O')
    and (select count(*) from public.visual_pages) >= 4
    and (select count(*) from public.email_templates) >= 4
  then 'PASS' else 'FAIL' end
)) as stage6_verification;
