-- ============================================================================
-- 119V_REGIONAL_FESTIVAL_VERIFICATION.sql (STRICTLY READ-ONLY)
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- ============================================================================

select
  'table_exists' as check_name,
  exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'site_regional_festivals'
  ) as ok;

select
  'rls_enabled' as check_name,
  coalesce((
    select c.relrowsecurity from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'site_regional_festivals'
  ), false) as ok;

select
  'public_read_policy' as check_name,
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'site_regional_festivals'
      and policyname = 'site_regional_festivals_public_read'
  ) as ok;

select
  'upsert_rpc_exists' as check_name,
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'admin_upsert_site_regional_festival'
      and p.prosecdef = true
  ) as ok;

select
  'delete_rpc_exists' as check_name,
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'admin_delete_site_regional_festival'
      and p.prosecdef = true
  ) as ok;

select
  'anon_cannot_write' as check_name,
  not (
    has_table_privilege('anon', 'public.site_regional_festivals', 'INSERT')
    or has_table_privilege('anon', 'public.site_regional_festivals', 'UPDATE')
    or has_table_privilege('anon', 'public.site_regional_festivals', 'DELETE')
  ) as ok;
