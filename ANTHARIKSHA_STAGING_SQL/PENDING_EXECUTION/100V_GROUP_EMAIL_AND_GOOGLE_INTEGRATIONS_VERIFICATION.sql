-- Read-only Verification for Staging Step 100
select
  exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'google_integration_configs') as has_google_config_table,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'admin_save_google_integration_metadata') as has_save_fn,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'admin_retry_failed_campaign_emails') as has_retry_fn,
  exists(select 1 from pg_policies where schemaname = 'public' and tablename = 'google_integration_configs' and policyname = 'google_integration_admin_read') as has_rls_policy;

select
  p.proname,
  p.prosecdef as is_security_definer,
  coalesce(array_to_string(p.proconfig, ', '), '') as config_settings
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('admin_save_google_integration_metadata', 'admin_retry_failed_campaign_emails');
