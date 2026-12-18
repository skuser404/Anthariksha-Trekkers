-- =============================================================================
-- STEP 72R — Roll back step 72 (STAGING ONLY)
-- =============================================================================
-- Target:   STAGING (project uygidabjpzbcmmgwnrku).
-- Requires: step 74 rolled back first (74R).
-- Effect:   removes the step 72 functions and triggers. Data-preserving: incidents and the
--           operations log are KEPT when they hold rows; empty tables are dropped. New
--           columns on trek_departures, departure_passenger_assignments and bus_assignments
--           are dropped only if no row uses them. Departures, pickups, buses, Trek Lead
--           assignments, bookings and the step 35 functions are not touched.
-- Destructive: no (only empty objects are dropped).
-- =============================================================================

begin;

do $$
begin
  if to_regclass('public.departure_operation_events') is null then
    raise exception 'STEP72R: step 72 is not installed. Nothing to roll back.';
  end if;
  -- 74R keeps grievance tables that hold rows, so check for the step 74 functions.
  if to_regprocedure('public.customer_submit_grievance(jsonb)') is not null then
    raise exception 'STEP72R: roll back step 74 first (74R).';
  end if;
end $$;

drop trigger if exists trg_departure_capacity_guard on public.departure_passenger_assignments;
drop trigger if exists trg_passenger_pickup_changed on public.departure_passenger_assignments;
drop trigger if exists trg_trek_departures_capacity_guard on public.trek_departures;
drop trigger if exists trg_pickup_point_changed on public.departure_pickup_points;

drop function if exists public.admin_departure_communication_summary(uuid);
drop function if exists public.admin_queue_departure_announcement(uuid, text, text);
drop function if exists public.lead_report_departure_completed(uuid, text);
drop function if exists public.admin_update_transport_status(uuid, text, text);
drop function if exists public.lead_update_transport_status(uuid, text, text);
drop function if exists public.admin_update_incident(uuid, jsonb);
drop function if exists public.admin_report_incident(uuid, jsonb);
drop function if exists public.lead_report_incident(uuid, jsonb);
drop function if exists public.admin_record_attendance(uuid, integer, text);
drop function if exists public.lead_record_attendance(uuid, integer, text);
drop function if exists public.lead_departure_manifest(uuid);
drop function if exists public.admin_departure_manifest(uuid);
drop function if exists public.admin_cancel_departure(uuid, text);
drop function if exists public.admin_reschedule_departure(uuid, date, text, date);
drop function if exists public.admin_reopen_departure(uuid);
drop function if exists public.admin_close_departure(uuid, text);
drop function if exists public.admin_save_departure_settings(uuid, jsonb);
drop function if exists public.admin_departure_overview(date, date);
drop function if exists public.get_public_departures(text);
drop function if exists public.fn_passenger_pickup_changed();
drop function if exists public.fn_pickup_point_changed();
drop function if exists public.fn_trek_departures_capacity_guard();
drop function if exists public.fn_departure_capacity_guard();
drop function if exists public._set_transport_status(uuid, text, text);
drop function if exists public._report_incident(uuid, jsonb, uuid);
drop function if exists public._record_attendance(uuid, integer, text, uuid);
drop function if exists public._manifest_rows(uuid, uuid[], boolean);
drop function if exists public._passenger_logistics(uuid);
drop function if exists public._my_lead_assignment(uuid);
drop function if exists public._departure_open_for_booking(uuid);
drop function if exists public._departure_seats(uuid);
drop function if exists public._ops_event(uuid, text, text, jsonb);

do $$
declare
  v_n bigint;
  t text;
  v_kept text[] := '{}';
begin
  foreach t in array array['departure_incidents', 'departure_operation_events'] loop
    execute format('select count(*) from public.%I', t) into v_n;
    if v_n = 0 then
      execute format('drop table public.%I', t);
    else
      v_kept := array_append(v_kept, t || '=' || v_n);
    end if;
  end loop;

  if not exists (select 1 from public.trek_departures
                  where capacity is not null or booking_cutoff_at is not null or listed_publicly or closed_for_booking_at is not null
                     or closed_by is not null or close_reason is not null or rescheduled_from is not null or reschedule_reason is not null
                     or cancel_reason is not null) then
    alter table public.trek_departures
      drop column capacity, drop column booking_cutoff_at, drop column listed_publicly, drop column closed_for_booking_at,
      drop column closed_by, drop column close_reason, drop column rescheduled_from, drop column reschedule_reason,
      drop column cancel_reason;
  else
    v_kept := array_append(v_kept, 'trek_departures step 72 columns');
  end if;

  if not exists (select 1 from public.departure_passenger_assignments where present_count is not null) then
    alter table public.departure_passenger_assignments drop column present_count;
  else
    v_kept := array_append(v_kept, 'departure_passenger_assignments.present_count');
  end if;

  if not exists (select 1 from public.bus_assignments
                  where driver_name is not null or transport_status <> 'not_started' or status_updated_at is not null
                     or status_note is not null) then
    alter table public.bus_assignments
      drop column driver_name, drop column transport_status, drop column status_updated_at, drop column status_note;
  else
    v_kept := array_append(v_kept, 'bus_assignments step 72 columns');
  end if;

  if cardinality(v_kept) > 0 then
    raise notice 'STEP72R: kept (holds data): %', array_to_string(v_kept, ', ');
  end if;
end $$;

do $$ begin raise notice 'STEP72R_OK'; end $$;

commit;
