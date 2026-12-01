-- ============================================================================
-- CLASSIFICATION : READ_ONLY — safe inventory and inspection (zero DDL/DML)
-- SCRIPT         : 01_STAGING_BASELINE_READ_ONLY.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- INSTRUCTIONS   :
--   1. Open Supabase Dashboard -> Project "Anthariksha Trekkers Staging"
--      (Confirm ref = uygidabjpzbcmmgwnrku in the project URL/settings).
--   2. Open SQL Editor -> paste this ENTIRE script -> click Run.
--   3. Returns ONE complete JSONB object (`staging_baseline_report`) so
--      Supabase SQL Editor never truncates multi-query results.
--   4. Copy/paste the entire JSON output back to the architect for verification.
-- ============================================================================

select jsonb_pretty(jsonb_build_object(
  'captured_at_utc', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session_identity', jsonb_build_object(
    'database_name', current_database(),
    'session_role', current_user,
    'server_version', current_setting('server_version'),
    'server_version_num', current_setting('server_version_num')::int,
    'is_superuser', (select rolsuper from pg_roles where rolname = current_user),
    'can_set_supabase_admin', pg_has_role(current_user, 'supabase_admin', 'SET')
  ),
  'public_tables', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table_name', c.relname,
      'owner', pg_get_userbyid(c.relowner),
      'rls_enabled', c.relrowsecurity,
      'rls_forced', c.relforcerowsecurity,
      'relacl', c.relacl::text,
      'columns', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'name', col.column_name,
          'type', col.data_type,
          'nullable', col.is_nullable,
          'default', col.column_default
        ) order by col.ordinal_position), '[]'::jsonb)
        from information_schema.columns col
        where col.table_schema = 'public' and col.table_name = c.relname
      ),
      'constraints', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'name', con.conname,
          'type', con.contype,
          'def', pg_get_constraintdef(con.oid)
        ) order by con.conname), '[]'::jsonb)
        from pg_constraint con
        where con.conrelid = c.oid
      ),
      'indexes', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'name', idx.relname,
          'def', pg_get_indexdef(idx.oid)
        ) order by idx.relname), '[]'::jsonb)
        from pg_index i
        join pg_class idx on idx.oid = i.indexrelid
        where i.indrelid = c.oid
      )
    ) order by c.relname)
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  ), '[]'::jsonb),
  'public_views_and_matviews', coalesce((
    select jsonb_agg(jsonb_build_object(
      'name', c.relname, 'relkind', c.relkind, 'owner', pg_get_userbyid(c.relowner)
    ) order by c.relname)
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('v', 'm')
  ), '[]'::jsonb),
  'public_sequences', coalesce((
    select jsonb_agg(jsonb_build_object(
      'sequence_name', c.relname,
      'owner', pg_get_userbyid(c.relowner),
      'relacl', c.relacl::text,
      'anon_usage', has_sequence_privilege('anon', c.oid, 'USAGE'),
      'auth_usage', has_sequence_privilege('authenticated', c.oid, 'USAGE')
    ) order by c.relname)
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
  ), '[]'::jsonb),
  'public_functions', coalesce((
    select jsonb_agg(jsonb_build_object(
      'func_sig', format('%s.%s(%s)', n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)),
      'owner', pg_get_userbyid(p.proowner),
      'security_definer', p.prosecdef,
      'proconfig', p.proconfig,
      'proacl', p.proacl::text,
      'anon_exec', has_function_privilege('anon', p.oid, 'EXECUTE'),
      'auth_exec', has_function_privilege('authenticated', p.oid, 'EXECUTE'),
      'body_md5', md5(p.prosrc)
    ) order by p.proname, p.oid)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind in ('f', 'p')
      and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  ), '[]'::jsonb),
  'triggers', coalesce((
    select jsonb_agg(jsonb_build_object(
      'schema', n.nspname,
      'table', c.relname,
      'trigger_name', t.tgname,
      'enabled', t.tgenabled,
      'function', t.tgfoid::regprocedure::text
    ) order by n.nspname, c.relname, t.tgname)
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where not t.tgisinternal
      and (n.nspname = 'public' or (n.nspname = 'auth' and t.tgname = 'on_auth_user_created'))
  ), '[]'::jsonb),
  'rls_policies_public', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', p.tablename,
      'policy', p.policyname,
      'permissive', p.permissive,
      'roles', p.roles,
      'cmd', p.cmd,
      'qual', p.qual,
      'with_check', p.with_check
    ) order by p.tablename, p.policyname)
    from pg_policies p
    where p.schemaname = 'public'
  ), '[]'::jsonb),
  'schema_public_privileges', (
    select jsonb_build_object(
      'owner', pg_get_userbyid(n.nspowner),
      'nspacl', n.nspacl::text,
      'anon_usage', has_schema_privilege('anon', 'public', 'USAGE'),
      'anon_create', has_schema_privilege('anon', 'public', 'CREATE'),
      'auth_usage', has_schema_privilege('authenticated', 'public', 'USAGE'),
      'auth_create', has_schema_privilege('authenticated', 'public', 'CREATE')
    )
    from pg_namespace n where n.nspname = 'public'
  ),
  'table_grants_anon_auth_public', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'grantee', case when ex.grantee = 0 then 'PUBLIC' else pg_get_userbyid(ex.grantee) end,
      'grantor', pg_get_userbyid(ex.grantor),
      'privilege', ex.privilege_type
    ) order by c.relname, ex.grantee, ex.privilege_type)
    from pg_class c
    cross join lateral aclexplode(coalesce(c.relacl, '{}'::aclitem[])) ex
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and (ex.grantee = 0 or pg_get_userbyid(ex.grantee) in ('anon', 'authenticated'))
  ), '[]'::jsonb),
  'column_grants_attacl', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname, 'column', a.attname, 'attacl', a.attacl::text
    ) order by c.relname, a.attnum)
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and a.attnum > 0 and not a.attisdropped and a.attacl is not null
  ), '[]'::jsonb),
  'default_privileges', coalesce((
    select jsonb_agg(jsonb_build_object(
      'grantor', r.rolname,
      'scope', case when d.defaclnamespace = 0 then 'GLOBAL (*)' else ns.nspname end,
      'objtype', d.defaclobjtype,
      'defaclacl', d.defaclacl::text
    ) order by r.rolname, d.defaclnamespace, d.defaclobjtype)
    from pg_default_acl d
    join pg_roles r on r.oid = d.defaclrole
    left join pg_namespace ns on ns.oid = d.defaclnamespace
    where d.defaclnamespace = 0 or d.defaclnamespace = 'public'::regnamespace
  ), '[]'::jsonb),
  'storage_and_auth_summary', jsonb_build_object(
    'auth_users_count', (select count(*) from auth.users),
    'profiles_count', (select count(*) from public.profiles),
    'profiles_admin_count', (select count(*) from public.profiles where role = 'admin'),
    'treks_count', (select count(*) from public.treks),
    'storage_buckets', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'public', public, 'file_size_limit', file_size_limit, 'allowed_mime_types', allowed_mime_types) order by id)
      from storage.buckets
    ), '[]'::jsonb),
    'storage_objects_owner', (select pg_get_userbyid(relowner) from pg_class where relnamespace = 'storage'::regnamespace and relname = 'objects'),
    'storage_object_policies', coalesce((
      select jsonb_agg(jsonb_build_object('policy', policyname, 'cmd', cmd, 'roles', roles) order by policyname)
      from pg_policies where schemaname = 'storage' and tablename = 'objects'
    ), '[]'::jsonb)
  ),
  'stage_completeness_summary', (
    with expected_tables(stage, tbl) as (
      values
        ('Stage 1','profiles'),('Stage 1','treks'),('Stage 1','bookings'),('Stage 1','audit_log'),
        ('Stage 1','gallery_images'),('Stage 1','nearby_places'),('Stage 1','testimonials'),('Stage 1','homepage_settings'),
        ('Stage 1','batches'),('Stage 1','park_info'),('Stage 1','park_trails'),('Stage 1','park_wildlife'),
        ('Stage 1','announcements'),('Stage 1','social_links'),('Stage 1','terms_documents'),('Stage 1','trek_guidelines'),
        ('Stage 2','trip_categories'),('Stage 2','planning_requests'),('Stage 2','contact_messages'),
        ('Stage 3','coupons'),('Stage 3','coupon_redemptions'),
        ('Stage 4','user_legal_acceptances'),('Stage 4','user_marketing_preferences'),('Stage 4','marketing_suppression_list'),
        ('Stage 4','cookie_consent_logs'),('Stage 4','guardian_consents'),('Stage 4','privacy_requests'),('Stage 4','compliance_settings'),
        ('Stage 5','site_settings'),('Stage 5','destinations'),('Stage 5','trek_pricing'),('Stage 5','trek_images'),
        ('Stage 5','trek_itinerary_days'),('Stage 5','faqs'),('Stage 5','homepage_sections'),('Stage 5','promotional_banners'),
        ('Stage 6','admin_role_assignments'),('Stage 6','visual_pages'),('Stage 6','content_revisions'),('Stage 6','publish_requests'),
        ('Stage 6','site_themes'),('Stage 6','privileged_sessions'),('Stage 6','security_incidents'),('Stage 6','email_settings'),
        ('Stage 6','email_templates'),('Stage 6','email_delivery_logs'),('Stage 6','cloud_migration_plans'),
        ('Stage 6','backup_policies'),('Stage 6','backup_records')
    ),
    expected_funcs(stage, sig) as (
      values
        ('Stage 1','public.is_admin()'),('Stage 1','public.handle_new_user()'),
        ('Stage 3','public.fn_profiles_guard()'),('Stage 3','public.fn_bookings_guard()'),
        ('Stage 3','public.preview_booking_pricing(text,integer,text,text)'),
        ('Stage 3','public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)'),
        ('Stage 4','public.unsubscribe_marketing_email(text,text)'),('Stage 4','public.export_my_data()'),
        ('Stage 6','public.has_admin_role(text[])'),('Stage 6','public.fn_publish_requests_guard()'),
        ('Stage 6','public.fn_apply_revision_payload(text,text,jsonb)'),
        ('Stage 6','public.approve_publish_request(uuid,text,text)'),
        ('Stage 6','public.restore_content_revision(uuid)'),
        ('Stage 6','public.open_privileged_session(text)'),
        ('Stage 6','public.validate_privileged_session(uuid)'),
        ('Stage 6','public.revoke_privileged_session(uuid)'),
        ('Stage 6','public.inspect_database_readiness()')
    ),
    t_agg as (
      select et.stage, count(*) as exp_t, count(to_regclass('public.' || et.tbl)) as got_t,
        coalesce(array_agg(et.tbl order by et.tbl) filter (where to_regclass('public.' || et.tbl) is null), '{}') as missing_tables
      from expected_tables et group by et.stage
    ),
    f_agg as (
      select ef.stage, count(*) as exp_f, count(to_regprocedure(ef.sig)) as got_f,
        coalesce(array_agg(ef.sig order by ef.sig) filter (where to_regprocedure(ef.sig) is null), '{}') as missing_funcs
      from expected_funcs ef group by ef.stage
    )
    select jsonb_agg(jsonb_build_object(
      'stage', coalesce(t.stage, f.stage),
      'tables_present', coalesce(t.got_t, 0), 'tables_expected', coalesce(t.exp_t, 0), 'missing_tables', coalesce(t.missing_tables, '{}'),
      'funcs_present', coalesce(f.got_f, 0), 'funcs_expected', coalesce(f.exp_f, 0), 'missing_funcs', coalesce(f.missing_funcs, '{}'),
      'status', case when coalesce(t.got_t,0) = coalesce(t.exp_t,0) and coalesce(f.got_f,0) = coalesce(f.exp_f,0) then 'COMPLETE' else 'INCOMPLETE' end
    ) order by coalesce(t.stage, f.stage))
    from t_agg t full outer join f_agg f on f.stage = t.stage
  )
)) as staging_baseline_report;
