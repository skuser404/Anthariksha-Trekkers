-- ============================================================================
-- CLASSIFICATION : SECURITY_AUDIT — safe pre-remediation security & baseline audit
-- SCRIPT         : RLS_SECURITY_AUDIT.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PURPOSE        : Run AFTER Stages 1-6 are complete and BEFORE LEAST_PRIVILEGE_REMEDIATION.sql.
--                  Outputs ONE JSONB object containing pre-change baseline A-H
--                  and highlights every privilege, ACL, RLS, and default defect.
-- ============================================================================

select jsonb_pretty(jsonb_build_object(
  'captured_at_utc', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session_role', current_user,
  'server_version', current_setting('server_version'),
  'table_count_public', (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'),
  'tables_missing_rls', coalesce((select jsonb_agg(relname) from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity), '[]'::jsonb),
  'legacy_broad_policies_present', coalesce((
    select jsonb_agg(tablename || ':' || policyname order by tablename, policyname)
    from pg_policies
    where schemaname='public'
      and (policyname = 'bookings_anon_insert' or policyname like '%_admin_all' or policyname in ('homepage_admin_write','park_info_admin_write','trek_guidelines_admin_write'))
  ), '[]'::jsonb),
  'tables_with_anon_or_auth_dangerous_privs', coalesce((
    select jsonb_agg(distinct c.relname order by c.relname)
    from pg_class c cross join lateral aclexplode(coalesce(c.relacl,'{}'::aclitem[])) ex
    where c.relnamespace='public'::regnamespace and c.relkind='r'
      and (ex.grantee=0 or pg_get_userbyid(ex.grantee) in ('anon','authenticated'))
      and ex.privilege_type in ('TRUNCATE','REFERENCES','TRIGGER','MAINTAIN')
  ), '[]'::jsonb),
  'audit_log_seq_relacl', (select relacl::text from pg_class where oid = to_regclass('public.audit_log_id_seq')),
  'default_acls_global_and_public', coalesce((
    select jsonb_agg(jsonb_build_object(
      'grantor_role', r.rolname,
      'defaclnamespace', d.defaclnamespace,
      'scope', case when d.defaclnamespace=0 then 'GLOBAL' else ns.nspname end,
      'objtype', d.defaclobjtype,
      'defaclacl', d.defaclacl::text
    ) order by r.rolname, d.defaclnamespace, d.defaclobjtype)
    from pg_default_acl d
    join pg_roles r on r.oid=d.defaclrole
    left join pg_namespace ns on ns.oid=d.defaclnamespace
    where d.defaclnamespace=0 or d.defaclnamespace='public'::regnamespace
  ), '[]'::jsonb),
  'functions_snapshot', coalesce((
    select jsonb_agg(jsonb_build_object(
      'sig', p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
      'owner', pg_get_userbyid(p.proowner),
      'prosecdef', p.prosecdef,
      'proconfig', p.proconfig,
      'proacl', p.proacl::text,
      'public_exec_effective', (p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0 and ex.privilege_type='EXECUTE')),
      'anon_exec', has_function_privilege('anon', p.oid, 'EXECUTE')
    ) order by p.proname)
    from pg_proc p
    where p.pronamespace='public'::regnamespace and p.prokind in ('f','p')
      and not exists (select 1 from pg_depend d where d.classid='pg_proc'::regclass and d.objid=p.oid and d.deptype='e')
  ), '[]'::jsonb),
  'tables_and_sequences_baseline', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', c.relname, 'relkind', c.relkind, 'owner', pg_get_userbyid(c.relowner), 'relacl', c.relacl::text
    ) order by c.relkind, c.relname)
    from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','S')
  ), '[]'::jsonb)
)) as staging_security_baseline;
