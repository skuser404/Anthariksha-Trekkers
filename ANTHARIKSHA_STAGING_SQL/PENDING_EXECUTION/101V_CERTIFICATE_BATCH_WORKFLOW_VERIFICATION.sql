-- Read-only Verification for Staging Step 101
select
  exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'certificate_batches') as has_batches_table,
  exists(select 1 from information_schema.tables where table_schema = 'public' and table_name = 'certificate_batch_items') as has_items_table,
  exists(select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'admin_approve_certificate_batch') as has_approve_fn,
  (select count(*) = 3 from pg_policies where schemaname = 'public' and tablename = 'certificate_batches') as has_batches_rls_policies,
  (select count(*) = 3 from pg_policies where schemaname = 'public' and tablename = 'certificate_batch_items') as has_items_rls_policies;

select
  p.proname,
  p.prosecdef as is_security_definer,
  coalesce(array_to_string(p.proconfig, ', '), '') as config_settings
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'admin_approve_certificate_batch';
