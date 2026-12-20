-- =============================================================================
-- STEP 73 — Verify step 72 (READ-ONLY; STAGING)
-- =============================================================================
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with checks as (
  select 'OPS-01' id, 'Incidents and operations log exist with RLS on' item,
    case when to_regclass('public.departure_incidents') is not null and to_regclass('public.departure_operation_events') is not null
          and (select relrowsecurity from pg_class where oid = 'public.departure_incidents'::regclass)
          and (select relrowsecurity from pg_class where oid = 'public.departure_operation_events'::regclass)
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'OPS-02', 'No client write access to incidents or the operations log',
    case when not exists (select 1 from information_schema.role_table_grants
                           where table_schema = 'public' and grantee in ('anon', 'authenticated')
                             and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
                             and table_name in ('departure_incidents', 'departure_operation_events'))
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'OPS-03', 'Capacity guards installed (linking a booking; lowering capacity)',
    case when exists (select 1 from pg_trigger where tgname = 'trg_departure_capacity_guard')
          and exists (select 1 from pg_trigger where tgname = 'trg_trek_departures_capacity_guard')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'OPS-04', 'Pickup-change notices installed',
    case when exists (select 1 from pg_trigger where tgname = 'trg_pickup_point_changed')
          and exists (select 1 from pg_trigger where tgname = 'trg_passenger_pickup_changed')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'OPS-05', 'Operations log is append-only',
    case when exists (select 1 from pg_trigger where tgname = 'trg_departure_operation_events_append_only') then 'PASS' else 'FAIL' end, ''
  union all
  select 'OPS-06', 'Public departure list is callable by anon; staff and lead functions are not',
    case when has_function_privilege('anon', 'public.get_public_departures(text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_departure_manifest(uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.lead_departure_manifest(uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._manifest_rows(uuid, uuid[], boolean)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._report_incident(uuid, jsonb, uuid)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'OPS-07', 'No departure is over capacity',
    case when not exists (select 1 from public.trek_departures d
                           where d.capacity is not null and (public._departure_seats(d.id) ->> 'booked_seats')::integer > d.capacity)
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'OPS-08', 'No publicly listed departure is cancelled',
    case when not exists (select 1 from public.trek_departures where listed_publicly and status = 'cancelled') then 'PASS' else 'FAIL' end, ''
  union all
  select 'OPS-09', 'Departures (INFO)', 'INFO',
    (select format('total=%s with_capacity=%s listed=%s closed=%s cancelled=%s', count(*), count(*) filter (where capacity is not null),
                   count(*) filter (where listed_publicly), count(*) filter (where closed_for_booking_at is not null),
                   count(*) filter (where status = 'cancelled'))
       from public.trek_departures)
  union all
  select 'OPS-10', 'Open incidents by severity (INFO)', 'INFO',
    coalesce((select string_agg(severity || '=' || n, ', ' order by severity)
                from (select severity, count(*) n from public.departure_incidents where status in ('open', 'in_progress') group by 1) x), 'none')
)
select id, item, status, detail from checks order by id;
