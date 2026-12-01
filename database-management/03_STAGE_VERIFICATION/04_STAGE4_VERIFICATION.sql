-- ============================================================================
-- CLASSIFICATION : READ_ONLY — safe Stage 4 verification (zero DDL/DML)
-- SCRIPT         : 04_STAGE4_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- DEPENDS ON     : 04_STAGE4_MIGRATION.sql
-- ============================================================================

with expected_tables(tbl) as (
  values
    ('user_legal_acceptances'),('user_marketing_preferences'),
    ('marketing_suppression_list'),('cookie_consent_logs'),
    ('guardian_consents'),('privacy_requests'),('compliance_settings')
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
    ('seed:compliance_settings_singleton',
      case when exists (select 1 from public.compliance_settings where id = 1) then 'PASS' else 'FAIL: MISSING_SEED' end,
      'id = 1'),
    ('rpc:public.unsubscribe_marketing_email(text,text)',
      case when to_regprocedure('public.unsubscribe_marketing_email(text,text)') is not null
                and has_function_privilege('anon', to_regprocedure('public.unsubscribe_marketing_email(text,text)'), 'EXECUTE')
                and has_function_privilege('authenticated', to_regprocedure('public.unsubscribe_marketing_email(text,text)'), 'EXECUTE')
           then 'PASS' else 'FAIL' end,
      coalesce((select proacl::text from pg_proc where oid = to_regprocedure('public.unsubscribe_marketing_email(text,text)')), '<NONE>')),
    ('rpc:public.export_my_data()',
      case when to_regprocedure('public.export_my_data()') is not null
                and has_function_privilege('authenticated', to_regprocedure('public.export_my_data()'), 'EXECUTE')
           then 'PASS' else 'FAIL' end,
      coalesce((select proacl::text from pg_proc where oid = to_regprocedure('public.export_my_data()')), '<NONE>')),
    ('indexes:Stage4_created',
      case when exists (select 1 from pg_indexes where schemaname='public' and indexname='user_legal_acceptances_user_idx')
                and exists (select 1 from pg_indexes where schemaname='public' and indexname='cookie_consent_logs_created_idx')
                and exists (select 1 from pg_indexes where schemaname='public' and indexname='privacy_requests_user_idx')
                and exists (select 1 from pg_indexes where schemaname='public' and indexname='privacy_requests_status_idx')
           then 'PASS' else 'FAIL: MISSING_INDEX' end,
      '4 Stage 4 indexes')
)
select check_item, status, details from tbl_checks
union all
select column1, column2, column3 from extra_checks
order by status desc, check_item;
