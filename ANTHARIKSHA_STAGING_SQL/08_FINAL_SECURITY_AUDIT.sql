-- ============================================================================
-- CLASSIFICATION : SECURITY_AUDIT — comprehensive read-only security audit
-- SCRIPT         : 08_FINAL_SECURITY_AUDIT.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- PURPOSE        : Mandatory pre-remediation security baseline & audit AFTER
--                  Stages 1-6 are complete and BEFORE 09_LEAST_PRIVILEGE_REMEDIATION.sql.
--                  Save the full JSON output before applying remediation.
-- ============================================================================

select jsonb_pretty(jsonb_build_object(
  'audit_name', 'FINAL_PRE_REMEDIATION_SECURITY_AUDIT',
  'captured_at_utc', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session_role', current_user,
  'server_version', current_setting('server_version'),

  'schema_public_acl', (
    select jsonb_build_object(
      'owner', pg_get_userbyid(nspowner),
      'nspacl', nspacl::text,
      'anon_create', has_schema_privilege('anon','public','CREATE'),
      'auth_create', has_schema_privilege('authenticated','public','CREATE'),
      'anon_usage', has_schema_privilege('anon','public','USAGE'),
      'auth_usage', has_schema_privilege('authenticated','public','USAGE'),
      'public_create', exists (
        select 1 from aclexplode(nspacl) ex where nspacl is not null and ex.grantee=0 and ex.privilege_type='CREATE'
      )
    )
    from pg_namespace where nspname='public'
  ),

  'rls_overview', jsonb_build_object(
    'public_tables_total', (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'),
    'tables_missing_rls', coalesce((select jsonb_agg(relname order by relname) from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity), '[]'::jsonb),
    'tables_with_rls_forced', coalesce((select jsonb_agg(relname order by relname) from pg_class where relnamespace='public'::regnamespace and relkind='r' and relforcerowsecurity), '[]'::jsonb),
    'tables_with_zero_policies', coalesce((
      select jsonb_agg(c.relname order by c.relname)
      from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
        and not exists (select 1 from pg_policies p where p.schemaname='public' and p.tablename=c.relname)
    ), '[]'::jsonb)
  ),

  'legacy_dangerous_policies_present', coalesce((
    select jsonb_agg(tablename || ':' || policyname order by tablename, policyname)
    from pg_policies where schemaname='public'
      and (policyname='bookings_anon_insert' or policyname like '%_admin_all' or policyname in ('homepage_admin_write','park_info_admin_write','trek_guidelines_admin_write'))
  ), '[]'::jsonb),

  'tables_acl_audit', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'owner', pg_get_userbyid(c.relowner),
      'relacl', c.relacl::text,
      'public_grants', (c.relacl is not null and exists (select 1 from aclexplode(c.relacl) ex where ex.grantee=0)),
      'anon_dangerous_privs', (c.relacl is not null and exists (
        select 1 from aclexplode(c.relacl) ex
        where (ex.grantee=0 or pg_get_userbyid(ex.grantee)='anon') and ex.privilege_type in ('TRUNCATE','REFERENCES','TRIGGER','MAINTAIN','DELETE','UPDATE')
      )),
      'auth_dangerous_privs', (c.relacl is not null and exists (
        select 1 from aclexplode(c.relacl) ex
        where pg_get_userbyid(ex.grantee)='authenticated' and ex.privilege_type in ('TRUNCATE','REFERENCES','TRIGGER','MAINTAIN')
      ))
    ) order by c.relname)
    from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
  ), '[]'::jsonb),

  'column_attacl_entries', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname, 'column', a.attname, 'attacl', a.attacl::text
    ) order by c.relname, a.attnum)
    from pg_attribute a join pg_class c on c.oid=a.attrelid
    where c.relnamespace='public'::regnamespace and c.relkind='r' and a.attnum>0 and not a.attisdropped and a.attacl is not null
  ), '[]'::jsonb),

  'sequences_acl_audit', coalesce((
    select jsonb_agg(jsonb_build_object(
      'sequence', c.relname,
      'owner', pg_get_userbyid(c.relowner),
      'relacl', c.relacl::text,
      'anon_usage', has_sequence_privilege('anon', c.oid, 'USAGE'),
      'anon_update', has_sequence_privilege('anon', c.oid, 'UPDATE'),
      'auth_usage', has_sequence_privilege('authenticated', c.oid, 'USAGE'),
      'auth_select', has_sequence_privilege('authenticated', c.oid, 'SELECT'),
      'auth_update', has_sequence_privilege('authenticated', c.oid, 'UPDATE')
    ) order by c.relname)
    from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='S'
  ), '[]'::jsonb),

  'default_acls_global_and_public', coalesce((
    select jsonb_agg(jsonb_build_object(
      'grantor_role', r.rolname,
      'scope', case when d.defaclnamespace=0 then 'GLOBAL (*)' else ns.nspname end,
      'objtype', d.defaclobjtype,
      'defaclacl', d.defaclacl::text
    ) order by r.rolname, d.defaclnamespace, d.defaclobjtype)
    from pg_default_acl d
    join pg_roles r on r.oid=d.defaclrole
    left join pg_namespace ns on ns.oid=d.defaclnamespace
    where d.defaclnamespace=0 or d.defaclnamespace='public'::regnamespace
  ), '[]'::jsonb),

  'functions_security_audit', coalesce((
    select jsonb_agg(jsonb_build_object(
      'signature', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
      'owner', pg_get_userbyid(p.proowner),
      'security_definer', p.prosecdef,
      'proconfig', p.proconfig,
      'proacl', p.proacl::text,
      'public_exec_effective', (p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0 and ex.privilege_type='EXECUTE')),
      'anon_exec', has_function_privilege('anon', p.oid, 'EXECUTE'),
      'auth_exec', has_function_privilege('authenticated', p.oid, 'EXECUTE'),
      'service_exec', has_function_privilege('service_role', p.oid, 'EXECUTE')
    ) order by p.proname)
    from pg_proc p
    where p.pronamespace='public'::regnamespace and p.prokind in ('f','p')
      and not exists (select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
  ), '[]'::jsonb),

  'storage_audit', jsonb_build_object(
    'buckets', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'public', public, 'file_size_limit', file_size_limit, 'allowed_mime_types', allowed_mime_types) order by id)
      from storage.buckets where id in ('trek-images','gallery-images','hero-images')
    ), '[]'::jsonb),
    'objects_policies', coalesce((
      select jsonb_agg(jsonb_build_object('policy', policyname, 'roles', roles, 'cmd', cmd, 'qual', qual, 'with_check', with_check) order by policyname)
      from pg_policies where schemaname='storage' and tablename='objects'
    ), '[]'::jsonb)
  )
)) as final_security_audit;
