-- Rollback for Staging Step 100
begin;

drop function if exists public.admin_retry_failed_campaign_emails(uuid);
drop function if exists public.admin_save_google_integration_metadata(jsonb);
drop table if exists public.google_integration_configs;

commit;
