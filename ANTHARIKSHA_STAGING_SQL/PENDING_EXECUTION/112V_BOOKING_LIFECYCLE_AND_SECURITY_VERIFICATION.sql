-- =============================================================================
-- STEP 112V — Booking Lifecycle, Late-Capture, Cancellation Idempotency,
--             SEC-O1 MFA & Single-Use Token Verification (READ-ONLY)
-- =============================================================================
-- TARGET : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

with prod_markers as (
  select count(*)::integer as cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null
),
ops_fn as (
  select p.prosecdef, p.provolatile::text as vol,
         pg_catalog.array_to_string(p.proconfig, ', ') as cfg,
         pg_catalog.pg_get_functiondef(p.oid) as src,
         pg_catalog.has_function_privilege('anon', p.oid, 'execute') as anon_exec,
         pg_catalog.has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'fn_can_manage_trek_operations'
    and pg_catalog.pg_get_function_identity_arguments(p.oid) = ''
),
pay_fn as (
  select p.prosecdef,
         pg_catalog.array_to_string(p.proconfig, ', ') as cfg,
         pg_catalog.pg_get_functiondef(p.oid) as src,
         pg_catalog.has_function_privilege('anon', p.oid, 'execute') as anon_exec,
         pg_catalog.has_function_privilege('authenticated', p.oid, 'execute') as auth_exec,
         pg_catalog.has_function_privilege('service_role', p.oid, 'execute') as svc_exec
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'svc_payment_record_event'
    and pg_catalog.pg_get_function_identity_arguments(p.oid) =
      'p_provider text, p_event_id text, p_event_type text, p_provider_order_id text, p_provider_payment_id text, p_amount_paise integer, p_currency text, p_payment_status text, p_signature_verified boolean, p_payload_sha256 text'
),
cancel_fn as (
  select p.prosecdef,
         pg_catalog.array_to_string(p.proconfig, ', ') as cfg,
         pg_catalog.pg_get_functiondef(p.oid) as src,
         pg_catalog.has_function_privilege('anon', p.oid, 'execute') as anon_exec,
         pg_catalog.has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'admin_process_cancellation_refund'
    and pg_catalog.pg_get_function_identity_arguments(p.oid) =
      'p_cancellation_id uuid, p_decision text, p_refund_status text, p_refund_amount_paise integer, p_refund_reference text, p_refund_method text, p_policy_tier_key text, p_notes text'
),
trig_info as (
  select t.tgenabled::text as enabled_flag,
         pg_catalog.pg_get_functiondef(t.tgfoid) as src,
         p.prosecdef,
         pg_catalog.array_to_string(p.proconfig, ', ') as cfg
  from pg_catalog.pg_trigger t
  join pg_catalog.pg_class c on c.oid = t.tgrelid
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  join pg_catalog.pg_proc p on p.oid = t.tgfoid
  where n.nspname = 'public' and c.relname = 'bookings'
    and t.tgname = 'trg_bookings_status_transition_guard'
    and not t.tgisinternal
),
used_col as (
  select data_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'trek_lead_plan_tokens'
    and column_name = 'used_at'
),
tok_fn as (
  select p.prosecdef, p.provolatile::text as vol,
         pg_catalog.array_to_string(p.proconfig, ', ') as cfg,
         pg_catalog.pg_get_functiondef(p.oid) as src,
         pg_catalog.has_function_privilege('anon', p.oid, 'execute') as anon_exec,
         pg_catalog.has_function_privilege('authenticated', p.oid, 'execute') as auth_exec
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'resolve_lead_plan_token'
    and pg_catalog.pg_get_function_identity_arguments(p.oid) = 'p_token text'
)
select
  '00_staging_identity'::text as check_name,
  '0 of 7 Production marker tables'::text as expected,
  format('%s of 7 present', cnt) as actual,
  (cnt = 0) as ok
from prod_markers
union all
select
  '01_fn_can_manage_trek_operations_mfa',
  'secdef=true, search_path=pg_catalog, pg_temp, anon=false, auth=true, checks admin_session_valid+admin_mfa_satisfied+aal2',
  coalesce((
    select format('secdef=%s, cfg=%s, anon=%s, auth=%s, has_session=%s, has_mfa=%s, has_aal2=%s',
      prosecdef::text, coalesce(cfg, '<null>'), anon_exec::text, auth_exec::text,
      (src like '%admin_session_valid()%')::text,
      (src like '%admin_mfa_satisfied()%')::text,
      (src like '%aal2%')::text)
    from ops_fn
  ), 'MISSING'),
  coalesce((
    select prosecdef
       and cfg = 'search_path=pg_catalog, pg_temp'
       and not anon_exec and auth_exec
       and src like '%admin_session_valid()%'
       and src like '%admin_mfa_satisfied()%'
       and src like '%aal2%'
    from ops_fn
  ), false)
union all
select
  '02_svc_payment_record_event_closed_order',
  'secdef=true, anon=false, auth=false, svc=true, guards cancelled/expired/needs_review',
  coalesce((
    select format('secdef=%s, cfg=%s, anon=%s, auth=%s, svc=%s, guards_closed=%s',
      prosecdef::text, coalesce(cfg, '<null>'), anon_exec::text, auth_exec::text, svc_exec::text,
      (src like '%cancelled%expired%needs_review%')::text)
    from pay_fn
  ), 'MISSING'),
  coalesce((
    select prosecdef
       and cfg = 'search_path=pg_catalog, pg_temp'
       and not anon_exec and not auth_exec and svc_exec
       and src like '%cancelled%expired%needs_review%'
    from pay_fn
  ), false)
union all
select
  '03_admin_process_cancellation_refund_guards',
  'secdef=true, anon=false, auth=true, finalized check + rejected payout check + booking_status_history',
  coalesce((
    select format('secdef=%s, cfg=%s, anon=%s, auth=%s, finalized=%s, rej_guard=%s, history=%s',
      prosecdef::text, coalesce(cfg, '<null>'), anon_exec::text, auth_exec::text,
      (src like '%already been finalized%')::text,
      (src like '%Rejected cancellation cannot carry%')::text,
      (src like '%booking_status_history%')::text)
    from cancel_fn
  ), 'MISSING'),
  coalesce((
    select prosecdef
       and cfg = 'search_path=pg_catalog, pg_temp'
       and not anon_exec and auth_exec
       and src like '%already been finalized%'
       and src like '%Rejected cancellation cannot carry%'
       and src like '%booking_status_history%'
    from cancel_fn
  ), false)
union all
select
  '04_bookings_status_transition_trigger',
  'enabled=O, secdef=true, search_path=pg_catalog, pg_temp, blocks cancelled/completed reversals',
  coalesce((
    select format('enabled=%s, secdef=%s, cfg=%s, cancelled_guard=%s, completed_guard=%s',
      enabled_flag, prosecdef::text, coalesce(cfg, '<null>'),
      (src like '%cannot move cancelled booking back%')::text,
      (src like '%cannot revert completed booking%')::text)
    from trig_info
  ), 'MISSING'),
  coalesce((
    select enabled_flag = 'O'
       and prosecdef
       and cfg = 'search_path=pg_catalog, pg_temp'
       and src like '%cannot move cancelled booking back%'
       and src like '%cannot revert completed booking%'
    from trig_info
  ), false)
union all
select
  '05_trek_lead_plan_tokens_used_at_col',
  'timestamp with time zone',
  coalesce((select data_type from used_col), 'MISSING'),
  exists (select 1 from used_col where data_type = 'timestamp with time zone')
union all
select
  '06_resolve_lead_plan_token_volatile_single_use',
  'vol=v, secdef=true, anon=false, auth=true, FOR UPDATE + used_at + token_already_used',
  coalesce((
    select format('vol=%s, secdef=%s, cfg=%s, anon=%s, auth=%s, has_used=%s, has_for_update=%s',
      vol, prosecdef::text, coalesce(cfg, '<null>'), anon_exec::text, auth_exec::text,
      (src like '%token_already_used%')::text,
      (lower(src) like '%for update%')::text)
    from tok_fn
  ), 'MISSING'),
  coalesce((
    select vol = 'v'
       and prosecdef
       and cfg = 'search_path=pg_catalog, pg_temp'
       and not anon_exec and auth_exec
       and src like '%token_already_used%'
       and lower(src) like '%for update%'
    from tok_fn
  ), false)
order by check_name;
