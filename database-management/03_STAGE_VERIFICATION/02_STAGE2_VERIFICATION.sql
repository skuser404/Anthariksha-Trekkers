-- ============================================================================
-- CLASSIFICATION : READ_ONLY — safe Stage 2 verification (zero DDL/DML)
-- SCRIPT         : 02_STAGE2_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- DEPENDS ON     : Stage 1 + Stage 2 (supabase/UPGRADE_PLATFORM.sql)
-- ============================================================================

select check_item, status, details from (
  values
    ('table:public.trip_categories',
      case when to_regclass('public.trip_categories') is not null
                and (select relrowsecurity from pg_class where oid = to_regclass('public.trip_categories')) then 'PASS' else 'FAIL' end,
      'rows=' || coalesce((select count(*)::text from public.trip_categories), 'N/A')),
    ('table:public.planning_requests',
      case when to_regclass('public.planning_requests') is not null
                and (select relrowsecurity from pg_class where oid = to_regclass('public.planning_requests'))
                and exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'planning_requests' and indexname = 'plan_status_created_idx')
           then 'PASS' else 'FAIL' end,
      'index=plan_status_created_idx'),
    ('table:public.contact_messages',
      case when to_regclass('public.contact_messages') is not null
                and (select relrowsecurity from pg_class where oid = to_regclass('public.contact_messages'))
                and exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'contact_messages' and indexname = 'contact_status_created_idx')
           then 'PASS' else 'FAIL' end,
      'index=contact_status_created_idx'),
    ('columns:public.treks.badge_and_rating',
      case when exists (select 1 from information_schema.columns where table_schema='public' and table_name='treks' and column_name='badge')
                and exists (select 1 from information_schema.columns where table_schema='public' and table_name='treks' and column_name='rating')
           then 'PASS' else 'FAIL' end,
      'Stage 2 treks card ribbon columns'),
    ('policies:Stage2_anon_insert_and_read',
      case when exists (select 1 from pg_policies where schemaname='public' and tablename='trip_categories' and policyname='cats_public_read')
                and exists (select 1 from pg_policies where schemaname='public' and tablename='planning_requests' and policyname='plan_anon_insert')
                and exists (select 1 from pg_policies where schemaname='public' and tablename='contact_messages' and policyname='contact_anon_insert')
           then 'PASS' else 'FAIL' end,
      'cats_public_read, plan_anon_insert, contact_anon_insert')
) as v(check_item, status, details)
order by status desc, check_item;
