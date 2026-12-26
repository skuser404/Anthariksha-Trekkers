-- =============================================================================
-- STEP 106V (RECONCILED) — Read-Only Verification of Canonical Step 68 RPC
-- =============================================================================
-- TARGET: Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- =============================================================================

with checks as (
  select
    '01_staging_identity'::text as check_name,
    '0 of 7 Production marker tables'::text as expected,
    pg_catalog.format('%s of 7 present', count(*) filter (where pg_catalog.to_regclass('public.' || t) is not null)::text) as actual,
    count(*) filter (where pg_catalog.to_regclass('public.' || t) is not null) = 0 as ok
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t

  union all

  select
    '02_canonical_7arg_rpc_scoped',
    '7-arg Step 68 RPC: secdef=true, pinned search_path, anon=false, auth=true',
    coalesce((
      select pg_catalog.format(
        'secdef=%s, anon=%s, auth=%s, cfg=%s',
        p.prosecdef::text,
        pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')::text,
        pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')::text,
        coalesce(pg_catalog.array_to_string(p.proconfig, ', '), 'none')
      )
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.customer_set_enquiry_contact_channel(uuid,text,text,boolean,boolean,text,boolean)')
    ), 'missing'),
    coalesce((
      select p.prosecdef = true
        and not pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        and pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
        and coalesce(pg_catalog.array_to_string(p.proconfig, ','), '') like '%search_path=pg_catalog, pg_temp%'
      from pg_catalog.pg_proc p
      where p.oid = pg_catalog.to_regprocedure('public.customer_set_enquiry_contact_channel(uuid,text,text,boolean,boolean,text,boolean)')
    ), false)

  union all

  select
    '03_no_6arg_overload',
    'incompatible 6-arg overload must NOT exist',
    case when pg_catalog.to_regprocedure('public.customer_set_enquiry_contact_channel(uuid,text,text,boolean,boolean,text)') is null
      then 'absent (clean)' else 'STILL PRESENT' end,
    pg_catalog.to_regprocedure('public.customer_set_enquiry_contact_channel(uuid,text,text,boolean,boolean,text)') is null

  union all

  select
    '04_communication_consent_events_append_only',
    'Step 68 communication_consent_events table + append-only trigger exist',
    case when pg_catalog.to_regclass('public.communication_consent_events') is not null
      and exists (
        select 1 from pg_catalog.pg_trigger t
        where t.tgrelid = 'public.communication_consent_events'::regclass
          and t.tgname = 'trg_communication_consent_events_append_only'
          and not t.tgisinternal
      ) then 'present' else 'missing' end,
    pg_catalog.to_regclass('public.communication_consent_events') is not null
      and exists (
        select 1 from pg_catalog.pg_trigger t
        where t.tgrelid = 'public.communication_consent_events'::regclass
          and t.tgname = 'trg_communication_consent_events_append_only'
          and not t.tgisinternal
      )
)
select check_name, expected, actual, ok from checks order by check_name;
