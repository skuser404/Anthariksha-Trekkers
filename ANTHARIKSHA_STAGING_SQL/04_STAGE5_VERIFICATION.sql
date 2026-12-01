-- ============================================================================
-- CLASSIFICATION : READ_ONLY — deep PostgreSQL catalog verification for Stage 5
-- SCRIPT         : 04_STAGE5_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : 03_STAGE5_CMS_MIGRATION.sql
-- INSPECTS       : All 8 new CMS tables, extensions to treks/gallery_images/
--                  testimonials, preservation of all 28 trek records + slugs,
--                  columns/types/defaults, PK/FK/unique/check constraints,
--                  indexes, RLS enabled/forced, policies, grants, realtime.
-- ============================================================================

select jsonb_pretty(jsonb_build_object(
  'verification_stage', 'STAGE_5_CMS_ARCHITECTURE',
  'captured_at_utc', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'session_role', current_user,

  'expected_tables', (
    with exp(t) as (
      values
        ('site_settings'),('destinations'),('trek_pricing'),('trek_images'),
        ('trek_itinerary_days'),('faqs'),('homepage_sections'),('promotional_banners')
    )
    select jsonb_agg(jsonb_build_object(
      'table', e.t,
      'exists', (c.oid is not null),
      'owner', case when c.oid is not null then pg_get_userbyid(c.relowner) end,
      'rls_enabled', c.relrowsecurity,
      'rls_forced', c.relforcerowsecurity,
      'column_count', (select count(*) from information_schema.columns col where col.table_schema='public' and col.table_name=e.t),
      'policy_count', (select count(*) from pg_policies pol where pol.schemaname='public' and pol.tablename=e.t),
      'in_realtime_pub', exists (select 1 from pg_publication_tables pt where pt.pubname='supabase_realtime' and pt.schemaname='public' and pt.tablename=e.t),
      'status', case when c.oid is not null and c.relrowsecurity
                      and exists (select 1 from pg_policies pol where pol.schemaname='public' and pol.tablename=e.t)
                     then 'PASS' else 'FAIL' end
    ) order by e.t)
    from exp e
    left join pg_class c on c.relnamespace='public'::regnamespace and c.relname=e.t and c.relkind='r'
  ),

  'extended_table_columns_status', (
    with req(tbl, col) as (
      values
        ('treks','slug'),('treks','destination_id'),('treks','short_description'),('treks','full_description'),
        ('treks','location'),('treks','starting_point'),('treks','ending_point'),
        ('treks','inclusions'),('treks','exclusions'),('treks','important_info'),
        ('treks','cancellation_policy'),('treks','safety_info'),('treks','featured'),
        ('treks','publication_status'),('treks','seo_title'),('treks','seo_description'),
        ('gallery_images','alt_text'),('gallery_images','is_featured'),('gallery_images','publication_status'),
        ('testimonials','avatar_url'),('testimonials','category'),('testimonials','source'),
        ('testimonials','is_verified'),('testimonials','moderation_status'),
        ('testimonials','is_featured'),('testimonials','permission_granted')
    )
    select jsonb_agg(jsonb_build_object(
      'table', r.tbl,
      'column', r.col,
      'type', case when ic.column_name is not null then format_type(a.atttypid, a.atttypmod) end,
      'default', ic.column_default,
      'status', case when ic.column_name is not null then 'PASS' else 'FAIL' end
    ) order by r.tbl, r.col)
    from req r
    left join information_schema.columns ic on ic.table_schema='public' and ic.table_name=r.tbl and ic.column_name=r.col
    left join pg_class c on c.relnamespace='public'::regnamespace and c.relname=r.tbl
    left join pg_attribute a on a.attrelid=c.oid and a.attname=r.col and a.attnum>0 and not a.attisdropped
  ),

  'treks_28_data_integrity', jsonb_build_object(
    'treks_total', (select count(*) from public.treks),
    'treks_with_slug', (select count(*) from public.treks where slug is not null and btrim(slug) <> ''),
    'treks_published_active', (select count(*) from public.treks where is_active = true and publication_status = 'published'),
    'treks_slug_duplicates', (select count(*) from (select slug from public.treks group by slug having count(*) > 1) d),
    'status', case when (select count(*) from public.treks) = 28
                    and (select count(*) from public.treks where slug is null or btrim(slug) = '') = 0
                   then 'PASS' else 'FAIL' end
  ),

  'constraints', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'name', con.conname,
      'type', case con.contype when 'p' then 'PK' when 'f' then 'FK' when 'u' then 'UNIQUE' when 'c' then 'CHECK' else con.contype::text end,
      'validated', con.convalidated,
      'definition', pg_get_constraintdef(con.oid, true)
    ) order by c.relname, con.contype, con.conname)
    from pg_constraint con join pg_class c on c.oid=con.conrelid
    where con.connamespace='public'::regnamespace
      and (c.relname in ('site_settings','destinations','trek_pricing','trek_images','trek_itinerary_days','faqs','homepage_sections','promotional_banners')
           or con.conname in ('treks_publication_status_chk','gallery_images_publication_status_chk','testimonials_moderation_status_chk'))
  ), '[]'::jsonb),

  'expected_indexes', (
    with exp(idx) as (
      values
        ('destinations_pub_order_idx'),('treks_slug_uidx'),('treks_pub_featured_idx'),
        ('trek_pricing_trek_idx'),('trek_images_trek_order_idx'),
        ('trek_itinerary_trek_idx'),('faqs_pub_cat_idx')
    )
    select jsonb_agg(jsonb_build_object(
      'index', e.idx,
      'table', i.tablename,
      'is_valid', ix.indisvalid,
      'definition', i.indexdef,
      'status', case when i.indexname is not null and ix.indisvalid then 'PASS' else 'FAIL' end
    ) order by e.idx)
    from exp e
    left join pg_indexes i on i.schemaname='public' and i.indexname=e.idx
    left join pg_class ic on ic.relnamespace='public'::regnamespace and ic.relname=e.idx
    left join pg_index ix on ix.indexrelid=ic.oid
  ),

  'rls_policies', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', tablename, 'policy', policyname, 'permissive', permissive,
      'roles', roles, 'cmd', cmd, 'qual', qual, 'with_check', with_check
    ) order by tablename, cmd, policyname)
    from pg_policies where schemaname='public'
      and tablename in ('site_settings','destinations','trek_pricing','trek_images','trek_itinerary_days','faqs','homepage_sections','promotional_banners','treks','testimonials')
  ), '[]'::jsonb),

  'table_privileges', coalesce((
    select jsonb_agg(jsonb_build_object(
      'table', c.relname,
      'raw_relacl', c.relacl::text,
      'anon_select', has_table_privilege('anon', c.oid, 'SELECT'),
      'anon_write', (has_table_privilege('anon', c.oid, 'INSERT') or has_table_privilege('anon', c.oid, 'UPDATE') or has_table_privilege('anon', c.oid, 'DELETE')),
      'auth_select', has_table_privilege('authenticated', c.oid, 'SELECT'),
      'auth_write', (has_table_privilege('authenticated', c.oid, 'INSERT') or has_table_privilege('authenticated', c.oid, 'UPDATE') or has_table_privilege('authenticated', c.oid, 'DELETE'))
    ) order by c.relname)
    from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
      and c.relname in ('site_settings','destinations','trek_pricing','trek_images','trek_itinerary_days','faqs','homepage_sections','promotional_banners')
  ), '[]'::jsonb),

  'site_settings_singleton_seed', (select count(*) from public.site_settings where id = 1),

  'overall_status', case when
    (select count(*) from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
       and c.relname in ('site_settings','destinations','trek_pricing','trek_images','trek_itinerary_days','faqs','homepage_sections','promotional_banners')
       and c.relrowsecurity) = 8
    and (select count(*) from public.treks) = 28
    and (select count(*) from public.treks where slug is null or btrim(slug) = '') = 0
    and to_regclass('public.treks_slug_uidx') is not null
    and (select count(*) from public.site_settings where id = 1) = 1
    and (select count(*) from pg_constraint where connamespace='public'::regnamespace and conname in ('treks_publication_status_chk','gallery_images_publication_status_chk','testimonials_moderation_status_chk')) = 3
  then 'PASS' else 'FAIL' end
)) as stage5_verification;
