-- ============================================================================
-- CLASSIFICATION : READ_ONLY — safe Stage 1 verification (zero DDL/DML)
-- SCRIPT         : 01_STAGE1_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- DEPENDS ON     : Stage 1 (supabase/SETUP_ALL.sql)
-- INSTRUCTIONS   : Run in Staging SQL Editor; paste full result back.
-- ============================================================================

with expected_tables(tbl) as (
  values
    ('profiles'),('treks'),('bookings'),('audit_log'),
    ('gallery_images'),('nearby_places'),('testimonials'),('homepage_settings'),
    ('batches'),('park_info'),('park_trails'),('park_wildlife'),
    ('announcements'),('social_links'),('terms_documents'),('trek_guidelines')
),
tbl_checks as (
  select
    'table:' || et.tbl as check_item,
    case
      when c.oid is null then 'FAIL: MISSING_TABLE'
      when c.relrowsecurity is not true then 'FAIL: RLS_DISABLED'
      when not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = et.tbl) then 'FAIL: ZERO_POLICIES'
      else 'PASS'
    end as status,
    coalesce((select count(*)::text || ' policies' from pg_policies p where p.schemaname = 'public' and p.tablename = et.tbl), '0') as details
  from expected_tables et
  left join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = et.tbl and c.relkind = 'r'
),
obj_checks as (
  values
    ('func:public.is_admin()',
      case when to_regprocedure('public.is_admin()') is not null then 'PASS' else 'FAIL: MISSING' end,
      coalesce((select array_to_string(proconfig, ', ') from pg_proc where oid = to_regprocedure('public.is_admin()')), '<NONE>')),
    ('func:public.handle_new_user()',
      case when to_regprocedure('public.handle_new_user()') is not null then 'PASS' else 'FAIL: MISSING' end,
      coalesce((select proacl::text from pg_proc where oid = to_regprocedure('public.handle_new_user()')), '<NULL>')),
    ('trigger:auth.users.on_auth_user_created',
      case when exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'auth' and c.relname = 'users' and t.tgname = 'on_auth_user_created' and not t.tgisinternal) then 'PASS' else 'FAIL: MISSING' end,
      'auth.users trigger'),
    ('sequence:public.audit_log_id_seq',
      case when to_regclass('public.audit_log_id_seq') is not null then 'PASS' else 'FAIL: MISSING' end,
      coalesce((select relacl::text from pg_class where oid = to_regclass('public.audit_log_id_seq')), '<NULL>')),
    ('seed:treks_28_and_singletons',
      case when (select count(*) from public.treks) >= 28
                and exists (select 1 from public.homepage_settings where id = 1)
                and exists (select 1 from public.park_info where id = 1)
                and exists (select 1 from public.trek_guidelines where id = 1)
                and (select count(*) from public.park_trails) >= 15
                and (select count(*) from public.park_wildlife) >= 14
           then 'PASS' else 'FAIL: INCOMPLETE_SEED' end,
      'treks=' || (select count(*)::text from public.treks) || ', trails=' || (select count(*)::text from public.park_trails)),
    ('storage:3_public_image_buckets',
      case when (select count(*) from storage.buckets where id in ('trek-images','gallery-images','hero-images')) = 3 then 'PASS' else 'FAIL: MISSING_BUCKETS' end,
      coalesce((select string_agg(id, ', ' order by id) from storage.buckets where id in ('trek-images','gallery-images','hero-images')), 'NONE'))
)
select check_item, status, details from tbl_checks
union all
select column1, column2, column3 from obj_checks
order by status desc, check_item;
