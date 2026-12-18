-- =============================================================================
-- STEP 74R — Roll back step 74 (customer management and grievances) — STAGING ONLY
-- =============================================================================
-- Target:   STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Effect:   removes every step 74 function. Tables are dropped ONLY when empty. A table that
--           holds grievances, grievance history or support notes is KEPT (records of customer
--           complaints should not be destroyed by a code rollback); its read policies are
--           rewritten so they no longer need the step 74 helper functions.
-- Destructive: no (empty tables only).
-- Safe to re-run.
-- Notifications, WhatsApp messages and audit rows written while step 74 was live stay in
-- their step 68 / audit tables.
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('public.customer_submit_grievance(jsonb)') is null and to_regclass('public.customer_grievances') is null then
    raise exception 'STEP74R: step 74 is not installed. Nothing to roll back.';
  end if;
  -- Step 76 reports call step 74 helpers.
  if to_regprocedure('public.admin_operations_report(text, date, date, integer)') is not null then
    raise exception 'STEP74R: roll back step 76 first (76R).';
  end if;
end $$;

drop function if exists public.admin_add_customer_note(uuid, text, text, uuid);
drop function if exists public.admin_customer_360(uuid);
drop function if exists public.admin_search_customers(text, integer);
drop function if exists public.svc_scan_grievance_deadlines();
drop function if exists public.admin_scan_grievance_deadlines();
drop function if exists public._scan_grievance_deadlines();
drop function if exists public.admin_log_grievance_on_behalf(jsonb);
drop function if exists public.admin_update_grievance(uuid, jsonb);
drop function if exists public.admin_get_grievance(uuid);
drop function if exists public.admin_list_grievances(text, integer);
drop function if exists public.customer_add_grievance_message(uuid, text);
drop function if exists public.customer_get_grievance(uuid);
drop function if exists public.customer_list_grievances();
drop function if exists public.customer_submit_grievance(jsonb);
drop function if exists public._grievance_new_alerts(uuid);
drop function if exists public._grievance_whatsapp_number(uuid);
drop function if exists public._grievance_json(uuid, boolean);
drop function if exists public._grievance_event(uuid, text, text, text, text, text);

do $$
declare
  t text;
  v_n bigint;
  v_kept text[] := '{}';
begin
  foreach t in array array['customer_support_notes', 'grievance_events', 'customer_grievances'] loop
    if to_regclass('public.' || t) is null then
      continue;
    end if;
    execute format('select count(*) from public.%I', t) into v_n;
    if v_n = 0 then
      execute format('drop table public.%I', t);
    else
      v_kept := array_append(v_kept, t || '=' || v_n);
    end if;
  end loop;

  -- Kept tables: same read access, written without the step 74 helpers.
  if to_regclass('public.customer_grievances') is not null then
    drop policy if exists customer_grievances_read on public.customer_grievances;
    create policy customer_grievances_read on public.customer_grievances
      for select to authenticated using (
        user_id = (select auth.uid())
        or public.has_admin_role(array['admin', 'booking_admin', 'support_admin', 'read_only_auditor']));
  end if;
  if to_regclass('public.grievance_events') is not null then
    drop policy if exists grievance_events_read on public.grievance_events;
    create policy grievance_events_read on public.grievance_events
      for select to authenticated using (
        public.has_admin_role(array['admin', 'booking_admin', 'support_admin', 'read_only_auditor'])
        or (visibility = 'customer' and exists (select 1 from public.customer_grievances g
                                                 where g.id = grievance_events.grievance_id and g.user_id = (select auth.uid()))));
  end if;
  if to_regclass('public.customer_support_notes') is not null then
    drop policy if exists customer_support_notes_read on public.customer_support_notes;
    create policy customer_support_notes_read on public.customer_support_notes
      for select to authenticated using (
        public.fn_can_view_ticketing()
        or public.has_admin_role(array['admin', 'booking_admin', 'support_admin', 'read_only_auditor']));
  end if;

  if array_length(v_kept, 1) > 0 then
    raise notice 'STEP74R: kept tables that hold rows: %', array_to_string(v_kept, ', ');
  end if;
end $$;

drop function if exists public._can_handle_grievances();
drop function if exists public._can_view_grievances();

do $$
begin
  if to_regprocedure('public.customer_submit_grievance(jsonb)') is not null
     or to_regprocedure('public._can_view_grievances()') is not null then
    raise exception 'STEP74R POST-CHECK: step 74 functions are still present.';
  end if;
  raise notice 'STEP74R_OK';
end $$;

commit;
