-- ============================================================================
-- 109R_PHASE2_BACKEND_SCHEMA_ROLLBACK.sql  (STAGING ONLY — NOT FOR PRODUCTION)
-- Reverts ONLY the additive objects introduced by Step 109.
-- Preserves all existing bookings, refunds, email logs, and campaigns.
--
-- WARNING (N-6 — PAIRED ROLLBACK REQUIRED):
--   DO NOT run 109R while admin-secure-ops (Dec 2026+) is deployed.
--   109R drops email_events.payment_id, group_communication_campaigns.category,
--   group_communication_campaigns.is_marketing, and removes 'processing' /
--   'delivered' / 'bounced' / 'skipped_invalid' status values used by
--   operationsOps.ts. Roll back the Edge Function FIRST, then run 109R.
-- ============================================================================

begin;

do $$
declare
  v_prod_markers int := 0;
begin
  select count(*) into v_prod_markers
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in (
      'attendance_audit',
      'attendance_logs',
      'extension_completion_logs',
      'institution_holidays',
      'rotation_extensions',
      'rotation_schedule_import_rows',
      'rotation_schedule_imports'
    );
  if v_prod_markers > 0 then
    raise exception 'ABORTED (step 109R, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_markers;
  end if;
end $$;

drop trigger if exists trg_refunds_no_overrefund on public.refunds;
drop function if exists public.fn_refunds_guard_cumulative_total();

drop index if exists public.idx_email_events_payment_id_fk;
alter table public.email_events drop column if exists payment_id;
alter table public.email_events drop constraint if exists email_events_status_check;
alter table public.email_events add constraint email_events_status_check
  check (status in ('queued', 'sent', 'pending_provider_config', 'failed', 'suppressed')) not valid;

alter table public.group_communication_campaigns
  drop column if exists category,
  drop column if exists is_marketing;

alter table public.email_campaign_recipients drop constraint if exists email_campaign_recipients_delivery_status_check;
alter table public.email_campaign_recipients add constraint email_campaign_recipients_delivery_status_check
  check (delivery_status in ('queued', 'sent', 'delivered', 'bounced', 'failed', 'pending_provider_config', 'skipped_invalid', 'unsubscribed')) not valid;
alter table public.email_campaign_recipients
  drop column if exists claimed_at,
  drop column if exists updated_at;

notify pgrst, 'reload schema';

commit;
