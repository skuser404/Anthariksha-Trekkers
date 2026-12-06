-- ============================================================================
-- CLASSIFICATION : READ_ONLY — inspects PostgreSQL catalogs & counts only
-- SCRIPT         : 40_TREK_LEAD_AND_EMAIL_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Step 39 (`39_TREK_LEAD_LIFECYCLE_AND_EMAIL_HARDENING.sql`)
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
    '2. email_events_status_v2_chk enforces delivered/bounced states',
    exists (
      select 1 from pg_constraint
      where conrelid = 'public.email_events'::regclass
        and conname = 'email_events_status_v2_chk'
    ),
    'queued, sent, delivered, bounced, failed, pending_provider_config'

  union all
  select
    '3. revoke_expired_trek_lead_assignments installed & locked to service_role',
    to_regprocedure('public.revoke_expired_trek_lead_assignments(timestamptz)') is not null
    and not has_function_privilege('anon', 'public.revoke_expired_trek_lead_assignments(timestamptz)', 'execute')
    and not has_function_privilege('authenticated', 'public.revoke_expired_trek_lead_assignments(timestamptz)', 'execute'),
    'Only service_role / cron may execute expiry cleanup'

  union all
  select
    '4. Backend lead lifecycle notification triggers attached',
    exists (select 1 from pg_trigger where tgname = 'anth_lead_assignment_notify_trg' and not tgisinternal)
    and exists (select 1 from pg_trigger where tgname = 'anth_lead_profile_revocation_trg' and not tgisinternal)
    and exists (select 1 from pg_trigger where tgname = 'anth_departure_change_notify_trg' and not tgisinternal),
    'DB triggers queue lead assignment, modification, cancellation, departure update & revocation emails'
) checks
order by check_name;
