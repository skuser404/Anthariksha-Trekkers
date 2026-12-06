-- ============================================================================
-- CLASSIFICATION : READ_ONLY — inspects PostgreSQL catalogs & counts only
-- SCRIPT         : 38_SEASONAL_EXPERIENCE_ENGINE_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Step 37 (`37_SEASONAL_EXPERIENCE_ENGINE_MIGRATION.sql`)
-- ============================================================================

select
  check_name,
  case when ok then 'PASS' else 'FAIL' end as status,
  details
from (
  select
    '1. 28 treks preserved' as check_name,
    (select count(*) from public.treks) >= 28 as ok,
    format('treks_count=%s', (select count(*) from public.treks)) as details

  union all
  select
    '2. site_themes seasonal experience columns present',
    (
      select count(*) = 8
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'site_themes'
        and column_name in (
          'category', 'priority', 'experience_config', 'recurrence_rule',
          'date_confirmed', 'timezone', 'last_error', 'failure_count'
        )
    ),
    'category, priority, experience_config, recurrence_rule, date_confirmed, timezone, last_error, failure_count'

  union all
  select
    '3. theme_activation_history table & RLS enabled',
    to_regclass('public.theme_activation_history') is not null
    and exists (
      select 1 from pg_class c
      where c.oid = 'public.theme_activation_history'::regclass and c.relrowsecurity = true
    ),
    'RLS + admin select policy expected'

  union all
  select
    '4. Step 37 priority / sync / archive RPCs installed',
    to_regprocedure('public.admin_schedule_site_theme_v2(text,timestamptz,timestamptz,integer,boolean,boolean)') is not null
    and to_regprocedure('public.admin_set_theme_archive_status(text,text)') is not null
    and to_regprocedure('public.get_effective_site_theme(timestamptz)') is not null
    and to_regprocedure('public.sync_scheduled_site_themes(timestamptz)') is not null,
    'priority schedule v2, archive/restore, get_effective, sync_scheduled_site_themes'

  union all
  select
    '5. sync_scheduled_site_themes restricted from anon/authenticated',
    not has_function_privilege('anon', 'public.sync_scheduled_site_themes(timestamptz)', 'execute')
    and not has_function_privilege('authenticated', 'public.sync_scheduled_site_themes(timestamptz)', 'execute'),
    'Only service_role/postgres/cron may invoke sync_scheduled_site_themes'

  union all
  select
    '6. Legacy 2-arg activate and 3-arg schedule RPC signatures preserved',
    to_regprocedure('public.admin_activate_site_theme(text,timestamptz)') is not null
    and to_regprocedure('public.admin_schedule_site_theme(text,timestamptz,timestamptz)') is not null
    and to_regprocedure('public.admin_rollback_site_theme()') is not null
    and to_regprocedure('public.admin_cancel_site_theme_schedule(text)') is not null,
    'Existing UI RPC calls remain backward-compatible'
) checks
order by check_name;

-- Inspect current effective theme state safely
select public.get_effective_site_theme(now()) as effective_theme_now;
