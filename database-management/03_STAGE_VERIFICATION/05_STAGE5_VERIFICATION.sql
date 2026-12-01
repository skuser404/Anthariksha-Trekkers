-- ============================================================================
-- CLASSIFICATION : READ_ONLY — safe Stage 5 verification (zero DDL/DML)
-- SCRIPT         : 05_STAGE5_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- DEPENDS ON     : 05_STAGE5_MIGRATION.sql
-- ============================================================================

with expected_tables(tbl) as (
  values
    ('site_settings'),('destinations'),('trek_pricing'),('trek_images'),
    ('trek_itinerary_days'),('faqs'),('homepage_sections'),('promotional_banners')
),
tbl_checks as (
  select
    'table:' || et.tbl as check_item,
    case
      when c.oid is null then 'FAIL: MISSING_TABLE'
      when c.relrowsecurity is not true then 'FAIL: RLS_DISABLED'
      else 'PASS'
    end as status,
    coalesce((select count(*)::text || ' policies' from pg_policies p where p.schemaname = 'public' and p.tablename = et.tbl), '0') as details
  from expected_tables et
  left join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = et.tbl and c.relkind = 'r'
),
extra_checks as (
  values
    ('seed:site_settings_singleton',
      case when exists (select 1 from public.site_settings where id = 1) then 'PASS' else 'FAIL: MISSING_SEED' end,
      'id = 1'),
    ('backfill:treks_slug_unique_no_nulls',
      case when not exists (select 1 from public.treks where slug is null)
                and exists (select 1 from pg_indexes where schemaname='public' and tablename='treks' and indexname='treks_slug_uidx')
           then 'PASS' else 'FAIL: SLUG_BACKFILL_OR_INDEX' end,
      'treks_count=' || (select count(*)::text from public.treks)),
    ('extensions:gallery_images_and_testimonials',
      case when exists (select 1 from information_schema.columns where table_schema='public' and table_name='gallery_images' and column_name='publication_status')
                and exists (select 1 from information_schema.columns where table_schema='public' and table_name='testimonials' and column_name='moderation_status')
           then 'PASS' else 'FAIL: MISSING_CMS_COLUMNS' end,
      'publication_status, moderation_status'),
    ('policies:treks_public_read_and_testimonials_public_read',
      case when (select qual ilike '%publication_status%' from pg_policies where schemaname='public' and tablename='treks' and policyname='treks_public_read')
                and (select qual ilike '%moderation_status%' from pg_policies where schemaname='public' and tablename='testimonials' and policyname='testimonials_public_read')
           then 'PASS' else 'FAIL: STALE_STAGE1_POLICY' end,
      'Stage 5 public filter active'),
    ('realtime:8_stage5_tables',
      case when (select count(*) from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename in ('site_settings','destinations','trek_pricing','trek_images','trek_itinerary_days','faqs','homepage_sections','promotional_banners')) = 8
           then 'PASS' else 'WARNING: PARTIAL_REALTIME' end,
      'supabase_realtime table count')
)
select check_item, status, details from tbl_checks
union all
select column1, column2, column3 from extra_checks
order by status desc, check_item;
