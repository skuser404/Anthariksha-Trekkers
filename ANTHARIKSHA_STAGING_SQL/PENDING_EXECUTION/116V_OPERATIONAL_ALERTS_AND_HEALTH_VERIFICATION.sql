-- =============================================================================
-- STEP 116V — Read-Only Verification for Operational Alerts & Health Snapshot
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- Strictly read-only. Never mutates schema or data.
-- =============================================================================

with checks as (
  select
    '01_dedup_key_column' as check_name,
    'staff_notifications.dedup_key exists' as expected,
    case when exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'staff_notifications' and column_name = 'dedup_key'
    ) then 'present' else 'missing' end as actual,
    exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'staff_notifications' and column_name = 'dedup_key'
    ) as ok
  union all
  select
    '02_dedup_unique_index',
    'staff_notifications_dedup_uidx exists',
    case when pg_catalog.to_regclass('public.staff_notifications_dedup_uidx') is not null then 'present' else 'missing' end,
    pg_catalog.to_regclass('public.staff_notifications_dedup_uidx') is not null
  union all
  select
    '03_helper_fn_locked',
    '_notify_staff_dedup exists, secdef=true, anon=false, auth=false',
    coalesce((
      select 'secdef=' || p.prosecdef::text ||
             ', anon=' || has_function_privilege('anon', p.oid, 'EXECUTE')::text ||
             ', auth=' || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = '_notify_staff_dedup'
    ), 'missing'),
    exists (
      select 1 from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = '_notify_staff_dedup'
        and p.prosecdef = true
        and not has_function_privilege('anon', p.oid, 'EXECUTE')
        and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
    )
  union all
  select
    '04_health_snapshot_rpc_acl',
    'admin_system_health_snapshot exists, secdef=true, anon=false, auth=true',
    coalesce((
      select 'secdef=' || p.prosecdef::text ||
             ', anon=' || has_function_privilege('anon', p.oid, 'EXECUTE')::text ||
             ', auth=' || has_function_privilege('authenticated', p.oid, 'EXECUTE')::text
      from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'admin_system_health_snapshot'
    ), 'missing'),
    exists (
      select 1 from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = 'admin_system_health_snapshot'
        and p.prosecdef = true
        and not has_function_privilege('anon', p.oid, 'EXECUTE')
        and has_function_privilege('authenticated', p.oid, 'EXECUTE')
        and exists (
          select 1 from pg_catalog.unnest(coalesce(p.proconfig, array[]::text[])) cfg
          where cfg = 'search_path=pg_catalog, pg_temp'
        )
    )
  union all
  select
    '05_triggers_installed',
    'trg_testimonials_notify_pending and trg_group_pictures_notify_new installed when tables exist',
    (
      select count(*)::text || ' trigger(s) found'
      from pg_catalog.pg_trigger t
      where not t.tgisinternal
        and t.tgname in ('trg_testimonials_notify_pending', 'trg_group_pictures_notify_new', 'trg_payment_orders_notify_failure')
    ),
    (
      (pg_catalog.to_regclass('public.testimonials') is null or exists (
        select 1 from pg_catalog.pg_trigger where not tgisinternal and tgname = 'trg_testimonials_notify_pending'
      ))
      and
      (pg_catalog.to_regclass('public.trek_group_pictures') is null or exists (
        select 1 from pg_catalog.pg_trigger where not tgisinternal and tgname = 'trg_group_pictures_notify_new'
      ))
    )
)
select check_name, expected, actual, ok from checks order by check_name;
