-- ============================================================================
-- CLASSIFICATION : READ_ONLY — deep Stage 1–3 catalog audit (zero DDL/DML)
-- SCRIPT         : 02_STAGE1_STAGE3_DEEP_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- PURPOSE        : Inspects PostgreSQL catalogs against Stage 1 (SETUP_ALL.sql),
--                  Stage 2 (UPGRADE_PLATFORM.sql), and Stage 3 migrations,
--                  verifies src/lib/pricing.js RPC parameter compatibility,
--                  verifies all 28 existing treks for Stage 5 migration safety,
--                  and detects any schema drift or missing prerequisites.
-- INSTRUCTIONS   : Paste this ENTIRE script into Staging SQL Editor -> Run.
--                  Returns ONE JSONB object (`stage1_stage3_deep_verification`).
-- ============================================================================

select jsonb_pretty(jsonb_build_object(
  'captured_at_utc', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session', jsonb_build_object(
    'database', current_database(),
    'session_role', current_user,
    'server_version', current_setting('server_version'),
    'server_version_num', current_setting('server_version_num')::int
  ),

  -- 1. ALL 21 TABLES: COLUMNS, TYPES, DEFAULTS, NULLABILITY, RLS
  'tables_columns_and_rls', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table_name', c.relname,
      'owner', pg_get_userbyid(c.relowner),
      'rls_enabled', c.relrowsecurity,
      'rls_forced', c.relforcerowsecurity,
      'column_count', (select count(*) from information_schema.columns col where col.table_schema = 'public' and col.table_name = c.relname),
      'columns', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'pos', col.ordinal_position,
          'name', col.column_name,
          'type', format_type(a.atttypid, a.atttypmod),
          'nullable', (col.is_nullable = 'YES'),
          'default', col.column_default
        ) order by col.ordinal_position), '[]'::jsonb)
        from information_schema.columns col
        join pg_attribute a on a.attrelid = c.oid and a.attname = col.column_name and a.attnum > 0 and not a.attisdropped
        where col.table_schema = 'public' and col.table_name = c.relname
      )
    ) order by c.relname)
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  ), '[]'::jsonb),

  -- 2. PRIMARY KEYS, FOREIGN KEYS, UNIQUE & CHECK CONSTRAINTS
  'constraints_all_public', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'constraint_name', con.conname,
      'type', case con.contype when 'p' then 'PRIMARY_KEY' when 'f' then 'FOREIGN_KEY' when 'u' then 'UNIQUE' when 'c' then 'CHECK' else con.contype::text end,
      'validated', con.convalidated,
      'definition', pg_get_constraintdef(con.oid, true)
    ) order by c.relname, con.contype, con.conname)
    from pg_constraint con
    join pg_class c on c.oid = con.conrelid
    where con.connamespace = 'public'::regnamespace
  ), '[]'::jsonb),

  -- 3. INDEXES ON ALL PUBLIC TABLES
  'indexes_all_public', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', t.relname,
      'index_name', i_cls.relname,
      'is_primary', ix.indisprimary,
      'is_unique', ix.indisunique,
      'is_valid', ix.indisvalid,
      'definition', pg_get_indexdef(i_cls.oid)
    ) order by t.relname, i_cls.relname)
    from pg_index ix
    join pg_class t on t.oid = ix.indrelid
    join pg_class i_cls on i_cls.oid = ix.indexrelid
    where t.relnamespace = 'public'::regnamespace and t.relkind in ('r', 'p')
  ), '[]'::jsonb),

  -- 4. EXPECTED STAGE 1-3 INDEX CHECK
  'expected_indexes_status', (
    with exp(idx_name) as (
      values
        ('batches_active_start_idx'), ('batches_trek_idx'),
        ('park_trails_active_order_idx'), ('park_trails_tags_idx'),
        ('park_wildlife_category_idx'), ('ann_active_idx'),
        ('plan_status_created_idx'), ('contact_status_created_idx'),
        ('bookings_user_id_idx'), ('bookings_booking_ref_uidx'),
        ('bookings_client_request_uidx'), ('coupon_redemptions_coupon_user_idx')
    )
    select jsonb_agg(jsonb_build_object(
      'index_name', e.idx_name,
      'status', case when idx.indexname is not null then 'PASS' else 'FAIL: MISSING' end,
      'table_name', idx.tablename
    ) order by e.idx_name)
    from exp e
    left join pg_indexes idx on idx.schemaname = 'public' and idx.indexname = e.idx_name
  ),

  -- 5. FUNCTIONS: SIGNATURES, ARGUMENTS, SECURITY DEFINER, CONFIG, ACL & MD5
  'functions_public_detail', coalesce((
    select jsonb_agg(jsonb_build_object(
      'schema', n.nspname,
      'name', p.proname,
      'identity_args', pg_get_function_identity_arguments(p.oid),
      'full_args', pg_get_function_arguments(p.oid),
      'arg_names', p.proargnames,
      'return_type', format_type(p.prorettype, null),
      'language', l.lanname,
      'volatility', case p.provolatile when 'i' then 'IMMUTABLE' when 's' then 'STABLE' when 'v' then 'VOLATILE' end,
      'security_definer', p.prosecdef,
      'proconfig', p.proconfig,
      'owner', pg_get_userbyid(p.proowner),
      'proacl', p.proacl::text,
      'public_exec_effective', (p.proacl is null or exists (select 1 from aclexplode(p.proacl) ex where ex.grantee = 0 and ex.privilege_type = 'EXECUTE')),
      'anon_exec', has_function_privilege('anon', p.oid, 'EXECUTE'),
      'auth_exec', has_function_privilege('authenticated', p.oid, 'EXECUTE'),
      'service_exec', has_function_privilege('service_role', p.oid, 'EXECUTE'),
      'body_md5', md5(p.prosrc)
    ) order by p.proname, p.oid)
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_language l on l.oid = p.prolang
    where n.nspname = 'public' and p.prokind in ('f', 'p')
      and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  ), '[]'::jsonb),

  -- 6. BOOKING RPC COMPATIBILITY WITH src/lib/pricing.js
  'booking_rpc_pricing_js_compatibility', jsonb_build_object(
    'preview_booking_pricing', (
      select jsonb_build_object(
        'exists', (p.oid is not null),
        'security_definer', p.prosecdef,
        'return_type', case when p.oid is not null then format_type(p.prorettype, null) end,
        'arg_names', p.proargnames,
        'expected_arg_names_match', (p.proargnames = array['p_trek_id', 'p_party_size', 'p_coupon_code', 'p_category']),
        'anon_exec', case when p.oid is not null then has_function_privilege('anon', p.oid, 'EXECUTE') end,
        'auth_exec', case when p.oid is not null then has_function_privilege('authenticated', p.oid, 'EXECUTE') end,
        'status', case when p.oid is not null and p.prosecdef
                            and p.proargnames = array['p_trek_id', 'p_party_size', 'p_coupon_code', 'p_category']
                            and has_function_privilege('anon', p.oid, 'EXECUTE')
                            and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                       then 'PASS' else 'FAIL' end
      )
      from (select to_regprocedure('public.preview_booking_pricing(text,integer,text,text)')::oid as oid) r
      left join pg_proc p on p.oid = r.oid
    ),
    'submit_booking_with_coupon', (
      select jsonb_build_object(
        'exists', (p.oid is not null),
        'security_definer', p.prosecdef,
        'return_type', case when p.oid is not null then format_type(p.prorettype, null) end,
        'arg_names', p.proargnames,
        'expected_arg_names_match', (p.proargnames = array['p_trek_id','p_full_name','p_phone','p_trek_date','p_party_size','p_pickup_location','p_notes','p_coupon_code','p_category','p_client_request_id']),
        'sets_via_rpc_guc', coalesce(p.prosrc ilike '%anth.via_rpc%', false),
        'anon_exec', case when p.oid is not null then has_function_privilege('anon', p.oid, 'EXECUTE') end,
        'auth_exec', case when p.oid is not null then has_function_privilege('authenticated', p.oid, 'EXECUTE') end,
        'status', case when p.oid is not null and p.prosecdef
                            and p.proargnames = array['p_trek_id','p_full_name','p_phone','p_trek_date','p_party_size','p_pickup_location','p_notes','p_coupon_code','p_category','p_client_request_id']
                            and coalesce(p.prosrc ilike '%anth.via_rpc%', false)
                            and has_function_privilege('anon', p.oid, 'EXECUTE')
                            and has_function_privilege('authenticated', p.oid, 'EXECUTE')
                       then 'PASS' else 'FAIL' end
      )
      from (select to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)')::oid as oid) r
      left join pg_proc p on p.oid = r.oid
    )
  ),

  -- 7. TRIGGERS & ENABLED STATUS
  'triggers_detail', coalesce((
    select jsonb_agg(jsonb_build_object(
      'schema', n.nspname,
      'table', c.relname,
      'trigger_name', t.tgname,
      'enabled_code', t.tgenabled,
      'enabled_status', case t.tgenabled when 'O' then 'ORIGIN_ENABLED' when 'A' then 'ALWAYS' when 'R' then 'REPLICA' when 'D' then 'DISABLED' else t.tgenabled::text end,
      'function', t.tgfoid::regprocedure::text,
      'definition', pg_get_triggerdef(t.oid)
    ) order by n.nspname, c.relname, t.tgname)
    from pg_trigger t
    join pg_class c on c.oid = t.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
    where not t.tgisinternal
      and (n.nspname = 'public' or (n.nspname = 'auth' and t.tgname = 'on_auth_user_created'))
  ), '[]'::jsonb),

  -- 8. EVERY EXISTING RLS POLICY (PUBLIC + STORAGE)
  'rls_policies_public_all', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', p.tablename,
      'policy', p.policyname,
      'permissive', p.permissive,
      'roles', p.roles,
      'cmd', p.cmd,
      'qual', p.qual,
      'with_check', p.with_check
    ) order by p.tablename, p.cmd, p.policyname)
    from pg_policies p where p.schemaname = 'public'
  ), '[]'::jsonb),
  'rls_policies_storage', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', p.tablename,
      'policy', p.policyname,
      'permissive', p.permissive,
      'roles', p.roles,
      'cmd', p.cmd,
      'qual', p.qual,
      'with_check', p.with_check
    ) order by p.tablename, p.policyname)
    from pg_policies p where p.schemaname = 'storage'
  ), '[]'::jsonb),

  -- 9. PRIVILEGES: SCHEMA, TABLE SUMMARY, COLUMN, SEQUENCE, DEFAULT ACL
  'privileges_summary', jsonb_build_object(
    'schema_public', (
      select jsonb_build_object(
        'owner', pg_get_userbyid(nspowner),
        'nspacl', nspacl::text,
        'anon_usage', has_schema_privilege('anon','public','USAGE'),
        'anon_create', has_schema_privilege('anon','public','CREATE'),
        'auth_usage', has_schema_privilege('authenticated','public','USAGE'),
        'auth_create', has_schema_privilege('authenticated','public','CREATE')
      )
      from pg_namespace where nspname = 'public'
    ),
    'tables_privilege_matrix', coalesce((
      select jsonb_agg(jsonb_build_object(
        'table', c.relname,
        'raw_relacl', c.relacl::text,
        'anon_select', has_table_privilege('anon', c.oid, 'SELECT'),
        'anon_insert', has_table_privilege('anon', c.oid, 'INSERT'),
        'anon_update', has_table_privilege('anon', c.oid, 'UPDATE'),
        'anon_delete', has_table_privilege('anon', c.oid, 'DELETE'),
        'anon_truncate', has_table_privilege('anon', c.oid, 'TRUNCATE'),
        'auth_select', has_table_privilege('authenticated', c.oid, 'SELECT'),
        'auth_insert', has_table_privilege('authenticated', c.oid, 'INSERT'),
        'auth_update', has_table_privilege('authenticated', c.oid, 'UPDATE'),
        'auth_delete', has_table_privilege('authenticated', c.oid, 'DELETE'),
        'auth_truncate', has_table_privilege('authenticated', c.oid, 'TRUNCATE'),
        'service_all', (has_table_privilege('service_role', c.oid, 'SELECT') and has_table_privilege('service_role', c.oid, 'DELETE'))
      ) order by c.relname)
      from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
    ), '[]'::jsonb),
    'column_attacl_count', (
      select count(*) from pg_attribute a join pg_class c on c.oid=a.attrelid
      where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and a.attnum>0 and not a.attisdropped and a.attacl is not null
    ),
    'column_attacl_details', coalesce((
      select jsonb_agg(jsonb_build_object(
        'table', c.relname,
        'column', a.attname,
        'attacl', a.attacl::text
      ) order by c.relname, a.attnum)
      from pg_attribute a join pg_class c on c.oid=a.attrelid
      where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and a.attnum>0 and not a.attisdropped and a.attacl is not null
    ), '[]'::jsonb),
    'sequences', coalesce((
      select jsonb_agg(jsonb_build_object(
        'sequence', c.relname,
        'owner', pg_get_userbyid(c.relowner),
        'relacl', c.relacl::text,
        'anon_usage', has_sequence_privilege('anon', c.oid, 'USAGE'),
        'anon_update', has_sequence_privilege('anon', c.oid, 'UPDATE'),
        'auth_usage', has_sequence_privilege('authenticated', c.oid, 'USAGE'),
        'auth_update', has_sequence_privilege('authenticated', c.oid, 'UPDATE')
      ) order by c.relname)
      from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'S'
    ), '[]'::jsonb),
    'default_acls', coalesce((
      select jsonb_agg(jsonb_build_object(
        'grantor', r.rolname,
        'scope', case when d.defaclnamespace=0 then 'GLOBAL (*)' else ns.nspname end,
        'objtype', d.defaclobjtype,
        'defaclacl', d.defaclacl::text
      ) order by r.rolname, d.defaclnamespace, d.defaclobjtype)
      from pg_default_acl d
      join pg_roles r on r.oid=d.defaclrole
      left join pg_namespace ns on ns.oid=d.defaclnamespace
      where d.defaclnamespace=0 or d.defaclnamespace='public'::regnamespace
    ), '[]'::jsonb)
  ),

  -- 10. STAGE 5 COMPATIBILITY FOR ALL 28 EXISTING TREK RECORDS & SEEDS
  'stage5_trek_data_compatibility_and_seeds', jsonb_build_object(
    'treks_total', (select count(*) from public.treks),
    'treks_active', (select count(*) from public.treks where is_active = true),
    'treks_open', (select count(*) from public.treks where is_open = true),
    'treks_null_or_blank_id', (select count(*) from public.treks where id is null or btrim(id) = ''),
    'treks_duplicate_ids_or_case_collisions', (
      select count(*) from (select lower(id) from public.treks group by lower(id) having count(*) > 1) dups
    ),
    'treks_non_kebab_ids', coalesce((
      select jsonb_agg(id order by id) from public.treks where id !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
    ), '[]'::jsonb),
    'treks_negative_price_or_offer', (
      select count(*) from public.treks where (price is not null and price < 0) or (offer_price is not null and offer_price < 0)
    ),
    'treks_stage5_slug_ready', (
      (select count(*) from public.treks) = 28
      and (select count(*) from public.treks where id is null or btrim(id) = '') = 0
    ),
    'trek_ids_sample_and_prices', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'price', price, 'offer_price', offer_price, 'badge', badge, 'is_active', is_active, 'is_open', is_open
      ) order by display_order, id)
      from public.treks
    ), '[]'::jsonb),
    'seed_counts', jsonb_build_object(
      'trip_categories', (select count(*) from public.trip_categories),
      'nearby_places', (select count(*) from public.nearby_places),
      'park_trails', (select count(*) from public.park_trails),
      'park_wildlife', (select count(*) from public.park_wildlife),
      'social_links', (select count(*) from public.social_links),
      'terms_documents', (select count(*) from public.terms_documents),
      'homepage_settings', (select count(*) from public.homepage_settings where id = 1),
      'park_info', (select count(*) from public.park_info where id = 1),
      'trek_guidelines', (select count(*) from public.trek_guidelines where id = 1),
      'testimonials', (select count(*) from public.testimonials),
      'bookings', (select count(*) from public.bookings),
      'profiles', (select count(*) from public.profiles),
      'coupons', (select count(*) from public.coupons)
    )
  ),

  -- 11. DRIFT & STAGE 4-6 PREREQUISITE COLLISION CHECK
  'drift_and_stage4_to_6_collision_check', jsonb_build_object(
    'unexpected_public_tables', coalesce((
      select jsonb_agg(c.relname order by c.relname)
      from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
        and c.relname <> all(array[
          'profiles','treks','bookings','audit_log','gallery_images','nearby_places',
          'testimonials','homepage_settings','batches','park_info','park_trails',
          'park_wildlife','announcements','social_links','terms_documents','trek_guidelines',
          'trip_categories','planning_requests','contact_messages','coupons','coupon_redemptions'
        ])
    ), '[]'::jsonb),
    'unexpected_non_extension_functions', coalesce((
      select jsonb_agg(p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' order by p.proname)
      from pg_proc p
      where p.pronamespace = 'public'::regnamespace and p.prokind in ('f', 'p')
        and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
        and not exists (
          select 1 from unnest(array[
            'public.is_admin()','public.handle_new_user()',
            'public.fn_profiles_guard()','public.fn_bookings_guard()',
            'public.preview_booking_pricing(text,integer,text,text)',
            'public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)'
          ]) f where to_regprocedure(f)::oid = p.oid
        )
    ), '[]'::jsonb),
    'stage5_treks_cols_already_present', coalesce((
      select jsonb_agg(column_name order by column_name)
      from information_schema.columns
      where table_schema = 'public' and table_name = 'treks'
        and column_name in ('slug','destination_id','publication_status','inclusions','exclusions')
    ), '[]'::jsonb),
    'stage5_constraints_already_present', coalesce((
      select jsonb_agg(conname order by conname)
      from pg_constraint
      where connamespace = 'public'::regnamespace
        and conname in ('treks_publication_status_chk','testimonials_moderation_status_chk')
    ), '[]'::jsonb)
  )
)) as stage1_stage3_deep_verification;
