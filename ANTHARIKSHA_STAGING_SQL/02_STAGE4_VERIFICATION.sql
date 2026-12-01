-- ============================================================================
-- CLASSIFICATION : READ_ONLY — deep PostgreSQL catalog verification for Stage 4
-- SCRIPT         : 02_STAGE4_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : 01_STAGE4_PRIVACY_CONSENT_MIGRATION.sql
-- INSPECTS       : Tables, columns, types, defaults, PK/FK/unique/check
--                  constraints, indexes, functions, search_path, grants,
--                  RLS enabled/forced status, policies (USING / WITH CHECK),
--                  schema/table/function privileges, and singleton seed.
-- ============================================================================

select jsonb_pretty(jsonb_build_object(
  'verification_stage', 'STAGE_4_PRIVACY_CONSENT',
  'captured_at_utc', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session_role', current_user,

  'expected_tables', (
    with exp(t) as (
      values
        ('user_legal_acceptances'),('user_marketing_preferences'),('marketing_suppression_list'),
        ('cookie_consent_logs'),('guardian_consents'),('privacy_requests'),('compliance_settings')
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
    left join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = e.t and c.relkind = 'r'
  ),

  'columns_types_defaults', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', col.table_name,
      'pos', col.ordinal_position,
      'column', col.column_name,
      'type', format_type(a.atttypid, a.atttypmod),
      'nullable', (col.is_nullable = 'YES'),
      'default', col.column_default
    ) order by col.table_name, col.ordinal_position)
    from information_schema.columns col
    join pg_class c on c.relnamespace='public'::regnamespace and c.relname=col.table_name
    join pg_attribute a on a.attrelid=c.oid and a.attname=col.column_name and a.attnum>0 and not a.attisdropped
    where col.table_schema='public'
      and col.table_name in (
        'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
        'cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings'
      )
  ), '[]'::jsonb),

  'constraints', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'name', con.conname,
      'type', case con.contype when 'p' then 'PK' when 'f' then 'FK' when 'u' then 'UNIQUE' when 'c' then 'CHECK' else con.contype::text end,
      'validated', con.convalidated,
      'definition', pg_get_constraintdef(con.oid, true)
    ) order by c.relname, con.contype, con.conname)
    from pg_constraint con
    join pg_class c on c.oid=con.conrelid
    where con.connamespace='public'::regnamespace
      and c.relname in (
        'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
        'cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings'
      )
  ), '[]'::jsonb),

  'indexes', (
    with exp(idx) as (
      values
        ('user_legal_acceptances_user_idx'),
        ('cookie_consent_logs_created_idx'),
        ('privacy_requests_user_idx'),
        ('privacy_requests_status_idx')
    )
    select jsonb_build_object(
      'expected_indexes', (
        select jsonb_agg(jsonb_build_object(
          'index', e.idx,
          'table', idx.tablename,
          'status', case when idx.indexname is not null then 'PASS' else 'FAIL' end
        ) order by e.idx)
        from exp e left join pg_indexes idx on idx.schemaname='public' and idx.indexname=e.idx
      ),
      'all_stage4_indexes', coalesce((
        select jsonb_agg(jsonb_build_object('table', tablename, 'index', indexname, 'indexdef', indexdef) order by tablename, indexname)
        from pg_indexes where schemaname='public' and tablename in (
          'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
          'cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings'
        )
      ), '[]'::jsonb)
    )
  ),

  'functions_security_and_grants', (
    with exp(sig, expect_anon, expect_auth) as (
      values
        ('public.unsubscribe_marketing_email(text,text)', true, true),
        ('public.export_my_data()', false, true)
    )
    select jsonb_agg(jsonb_build_object(
      'signature', e.sig,
      'exists', (p.oid is not null),
      'security_definer', p.prosecdef,
      'proconfig', p.proconfig,
      'search_path_hardened', (p.proconfig = array['search_path=pg_catalog, pg_temp']),
      'arg_names', p.proargnames,
      'proacl', p.proacl::text,
      'public_exec_effective', case when p.oid is not null then (p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0 and ex.privilege_type='EXECUTE')) end,
      'anon_exec', case when p.oid is not null then has_function_privilege('anon', p.oid, 'EXECUTE') end,
      'auth_exec', case when p.oid is not null then has_function_privilege('authenticated', p.oid, 'EXECUTE') end,
      'service_exec', case when p.oid is not null then has_function_privilege('service_role', p.oid, 'EXECUTE') end,
      'status', case when p.oid is not null and p.prosecdef
                          and p.proconfig = array['search_path=pg_catalog, pg_temp']
                          and not (p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee=0))
                          and has_function_privilege('anon', p.oid, 'EXECUTE') = e.expect_anon
                          and has_function_privilege('authenticated', p.oid, 'EXECUTE') = e.expect_auth
                     then 'PASS' else 'FAIL' end
    ) order by e.sig)
    from exp e
    left join pg_proc p on p.oid = to_regprocedure(e.sig)::oid
  ),

  'rls_policies', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', tablename,
      'policy', policyname,
      'permissive', permissive,
      'roles', roles,
      'cmd', cmd,
      'qual', qual,
      'with_check', with_check
    ) order by tablename, cmd, policyname)
    from pg_policies where schemaname='public'
      and tablename in (
        'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
        'cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings'
      )
  ), '[]'::jsonb),

  'table_privileges', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'raw_relacl', c.relacl::text,
      'anon_select', has_table_privilege('anon', c.oid, 'SELECT'),
      'anon_insert', has_table_privilege('anon', c.oid, 'INSERT'),
      'anon_update', has_table_privilege('anon', c.oid, 'UPDATE'),
      'anon_delete', has_table_privilege('anon', c.oid, 'DELETE'),
      'auth_select', has_table_privilege('authenticated', c.oid, 'SELECT'),
      'auth_insert', has_table_privilege('authenticated', c.oid, 'INSERT'),
      'auth_update', has_table_privilege('authenticated', c.oid, 'UPDATE'),
      'auth_delete', has_table_privilege('authenticated', c.oid, 'DELETE')
    ) order by c.relname)
    from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
      and c.relname in (
        'user_legal_acceptances','user_marketing_preferences','marketing_suppression_list',
        'cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings'
      )
  ), '[]'::jsonb),

  'compliance_settings_singleton_seed', (select count(*) from public.compliance_settings where id = 1),

  'overall_status', case when
    (select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
       and c.relname in ('user_legal_acceptances','user_marketing_preferences','marketing_suppression_list','cookie_consent_logs','guardian_consents','privacy_requests','compliance_settings')
       and c.relrowsecurity) = 7
    and (select count(*) from public.compliance_settings where id = 1) = 1
    and exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.unsubscribe_marketing_email(text,text)')::oid and p.prosecdef and p.proconfig = array['search_path=pg_catalog, pg_temp'])
    and exists (select 1 from pg_proc p where p.oid = to_regprocedure('public.export_my_data()')::oid and p.prosecdef and p.proconfig = array['search_path=pg_catalog, pg_temp'] and not has_function_privilege('anon', p.oid, 'EXECUTE'))
    and (select count(*) from pg_indexes where schemaname='public' and indexname in ('user_legal_acceptances_user_idx','cookie_consent_logs_created_idx','privacy_requests_user_idx','privacy_requests_status_idx')) = 4
  then 'PASS' else 'FAIL' end
)) as stage4_verification;
