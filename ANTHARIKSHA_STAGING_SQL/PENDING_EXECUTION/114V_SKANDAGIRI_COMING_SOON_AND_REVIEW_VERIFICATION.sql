-- =============================================================================
-- STEP 114V — Read-Only Verification for Skandagiri Lockdown & Review Diagnostics
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- SAFE  : Strictly read-only SELECT checks.
-- =============================================================================

with checks as (
  select
    '01_moderate_trek_review_diagnostics' as check_name,
    'moderate_trek_review returns not_public_reasons, trek_name, is_public, and checks deleted_at' as expected,
    case when
      pg_catalog.pg_get_functiondef('public.moderate_trek_review(uuid,text,text)'::regprocedure) like '%not_public_reasons%'
      and pg_catalog.pg_get_functiondef('public.moderate_trek_review(uuid,text,text)'::regprocedure) like '%trek_name%'
      and pg_catalog.pg_get_functiondef('public.moderate_trek_review(uuid,text,text)'::regprocedure) like '%deleted_at is not null%'
      and pg_catalog.pg_get_functiondef('public.moderate_trek_review(uuid,text,text)'::regprocedure) like '%publish_permission_missing%'
    then 'present' else 'missing' end as actual,
    (
      pg_catalog.pg_get_functiondef('public.moderate_trek_review(uuid,text,text)'::regprocedure) like '%not_public_reasons%'
      and pg_catalog.pg_get_functiondef('public.moderate_trek_review(uuid,text,text)'::regprocedure) like '%trek_name%'
      and pg_catalog.pg_get_functiondef('public.moderate_trek_review(uuid,text,text)'::regprocedure) like '%deleted_at is not null%'
      and pg_catalog.pg_get_functiondef('public.moderate_trek_review(uuid,text,text)'::regprocedure) like '%publish_permission_missing%'
    ) as ok

  union all
  select
    '02_moderate_trek_review_grants',
    'anon cannot execute, authenticated can execute',
    format('anon=%s, auth=%s',
      has_function_privilege('anon', 'public.moderate_trek_review(uuid,text,text)', 'execute'),
      has_function_privilege('authenticated', 'public.moderate_trek_review(uuid,text,text)', 'execute')
    ),
    (
      not has_function_privilege('anon', 'public.moderate_trek_review(uuid,text,text)', 'execute')
      and has_function_privilege('authenticated', 'public.moderate_trek_review(uuid,text,text)', 'execute')
    )

  union all
  select
    '03_skandagiri_coming_soon_locked',
    'skandagiri (if present) has availability_status=coming_soon, is_open=false, bookable=false',
    coalesce(
      (select string_agg(format('%s:%s:open=%s:bookable=%s', id, availability_status, is_open, bookable), ', ')
       from public.treks where id in ('skandagiri', 'skandagiri-trek-bangalore')),
      'no skandagiri row present'
    ),
    not exists (
      select 1 from public.treks
      where id in ('skandagiri', 'skandagiri-trek-bangalore')
        and (availability_status is distinct from 'coming_soon' or is_open is not false or bookable is not false)
    )

  union all
  select
    '04_enquiry_unbookable_trigger_present',
    'trg_block_unbookable_trek_enquiries active on public.booking_enquiries',
    case when exists (
      select 1 from pg_catalog.pg_trigger
      where tgname = 'trg_block_unbookable_trek_enquiries'
        and tgrelid = 'public.booking_enquiries'::regclass
        and not tgisinternal
    ) then 'present' else 'missing' end,
    exists (
      select 1 from pg_catalog.pg_trigger
      where tgname = 'trg_block_unbookable_trek_enquiries'
        and tgrelid = 'public.booking_enquiries'::regclass
        and not tgisinternal
    )

  union all
  select
    '05_payment_prepare_blocks_unbookable_trek',
    'svc_payment_prepare_order checks trek_not_bookable & revoked from anon/auth',
    format('has_guard=%s, anon=%s, auth=%s',
      pg_catalog.pg_get_functiondef('public.svc_payment_prepare_order(uuid,uuid,text)'::regprocedure) like '%trek_not_bookable%',
      has_function_privilege('anon', 'public.svc_payment_prepare_order(uuid,uuid,text)', 'execute'),
      has_function_privilege('authenticated', 'public.svc_payment_prepare_order(uuid,uuid,text)', 'execute')
    ),
    (
      pg_catalog.pg_get_functiondef('public.svc_payment_prepare_order(uuid,uuid,text)'::regprocedure) like '%trek_not_bookable%'
      and not has_function_privilege('anon', 'public.svc_payment_prepare_order(uuid,uuid,text)', 'execute')
      and not has_function_privilege('authenticated', 'public.svc_payment_prepare_order(uuid,uuid,text)', 'execute')
    )
)
select check_name, expected, actual, ok
from checks
order by check_name;
