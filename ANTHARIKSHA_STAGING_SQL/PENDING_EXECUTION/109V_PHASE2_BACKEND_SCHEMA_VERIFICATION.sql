-- ============================================================================
-- 109V_PHASE2_BACKEND_SCHEMA_VERIFICATION.sql  (READ-ONLY — STAGING ONLY)
-- Verifies Step 109 schema fixes and cumulative refund trigger.
-- ============================================================================

with checks as (
  select
    '01_recipient_processing_status_chk' as check_name,
    'delivery_status check allows processing' as expected,
    case when exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = 'public.email_campaign_recipients'::regclass
        and conname = 'email_campaign_recipients_delivery_status_check'
        and pg_get_constraintdef(oid) like '%processing%'
    ) then 'present' else 'missing' end as actual,
    exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = 'public.email_campaign_recipients'::regclass
        and conname = 'email_campaign_recipients_delivery_status_check'
        and pg_get_constraintdef(oid) like '%processing%'
    ) as ok

  union all

  select
    '02_recipient_claim_columns',
    'claimed_at and updated_at exist on email_campaign_recipients',
    case when (
      select count(*)::int from information_schema.columns
      where table_schema = 'public' and table_name = 'email_campaign_recipients'
        and column_name in ('claimed_at', 'updated_at')
    ) = 2 then '2 of 2 present' else 'incomplete' end,
    (
      select count(*)::int from information_schema.columns
      where table_schema = 'public' and table_name = 'email_campaign_recipients'
        and column_name in ('claimed_at', 'updated_at')
    ) = 2

  union all

  select
    '03_campaign_marketing_columns',
    'is_marketing and category exist on group_communication_campaigns',
    case when (
      select count(*)::int from information_schema.columns
      where table_schema = 'public' and table_name = 'group_communication_campaigns'
        and column_name in ('is_marketing', 'category')
    ) = 2 then '2 of 2 present' else 'incomplete' end,
    (
      select count(*)::int from information_schema.columns
      where table_schema = 'public' and table_name = 'group_communication_campaigns'
        and column_name in ('is_marketing', 'category')
    ) = 2

  union all

  select
    '04_email_events_payment_id_fk',
    'payment_id column and partial index exist on email_events',
    case when exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'email_events' and column_name = 'payment_id'
    ) and exists (
      select 1 from pg_catalog.pg_indexes
      where schemaname = 'public' and tablename = 'email_events' and indexname = 'idx_email_events_payment_id_fk'
    ) then 'present' else 'missing' end,
    exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'email_events' and column_name = 'payment_id'
    ) and exists (
      select 1 from pg_catalog.pg_indexes
      where schemaname = 'public' and tablename = 'email_events' and indexname = 'idx_email_events_payment_id_fk'
    )

  union all

  select
    '05_email_events_status_delivered_bounced',
    'email_events_status_check allows delivered and bounced',
    case when exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = 'public.email_events'::regclass
        and conname = 'email_events_status_check'
        and pg_get_constraintdef(oid) like '%delivered%'
        and pg_get_constraintdef(oid) like '%bounced%'
    ) then 'present' else 'missing' end,
    exists (
      select 1 from pg_catalog.pg_constraint
      where conrelid = 'public.email_events'::regclass
        and conname = 'email_events_status_check'
        and pg_get_constraintdef(oid) like '%delivered%'
        and pg_get_constraintdef(oid) like '%bounced%'
    )

  union all

  select
    '06_refunds_cumulative_guard_trigger',
    'trg_refunds_no_overrefund trigger and non-public fn exist',
    case when exists (
      select 1 from pg_catalog.pg_trigger t
      where t.tgrelid = 'public.refunds'::regclass
        and t.tgname = 'trg_refunds_no_overrefund'
        and not t.tgisinternal
    ) and exists (
      select 1 from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname = 'fn_refunds_guard_cumulative_total'
        and p.prosecdef = true
        and 'search_path=pg_catalog, pg_temp' = any(coalesce(p.proconfig, array[]::text[]))
        and not has_function_privilege('anon', p.oid, 'execute')
        and not has_function_privilege('authenticated', p.oid, 'execute')
    ) then 'present and locked' else 'missing or misconfigured' end,
    exists (
      select 1 from pg_catalog.pg_trigger t
      where t.tgrelid = 'public.refunds'::regclass
        and t.tgname = 'trg_refunds_no_overrefund'
        and not t.tgisinternal
    ) and exists (
      select 1 from pg_catalog.pg_proc p
      join pg_catalog.pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
        and p.proname = 'fn_refunds_guard_cumulative_total'
        and p.prosecdef = true
        and 'search_path=pg_catalog, pg_temp' = any(coalesce(p.proconfig, array[]::text[]))
        and not has_function_privilege('anon', p.oid, 'execute')
        and not has_function_privilege('authenticated', p.oid, 'execute')
    )
)
select check_name, expected, actual, ok
from checks
order by check_name;
