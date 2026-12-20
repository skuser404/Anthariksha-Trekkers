-- =============================================================================
-- STEP 71 — Verify step 70 (READ-ONLY; STAGING)
-- =============================================================================
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with tabs(t) as (values ('booking_process_settings'), ('booking_enquiry_events'), ('booking_tickets'), ('booking_ticket_events')),
checks as (
  select 'BT-01' id, 'Step 70 tables exist with RLS on' item,
    case when (select count(*) from tabs where to_regclass('public.' || t) is not null
                 and (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass)) = 4
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'BT-02', 'No client role can insert, update or delete these tables',
    case when not exists (select 1 from information_schema.role_table_grants g join tabs on tabs.t = g.table_name
                           where g.table_schema = 'public' and g.grantee in ('anon', 'authenticated')
                             and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE'))
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-03', 'Anon cannot read any step 70 table',
    case when not exists (select 1 from information_schema.role_table_grants g join tabs on tabs.t = g.table_name
                           where g.table_schema = 'public' and g.grantee = 'anon')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-04', 'Internal helpers are not callable by clients',
    case when not has_function_privilege('authenticated', 'public._issue_ticket(uuid, text, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._booking_stage(uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._ticket_snapshot(uuid)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._maybe_auto_ticket(uuid)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-05', 'Customer and staff functions need a signed-in user (not anon)',
    case when not has_function_privilege('anon', 'public.customer_submit_booking_request(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.staff_verify_ticket(text)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_confirm_booking_request(uuid, jsonb)', 'EXECUTE')
          and has_function_privilege('authenticated', 'public.customer_submit_booking_request(jsonb)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-06', 'All step 70 functions are SECURITY DEFINER with a fixed search_path (except the label helper)',
    case when not exists (
           select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public'
              and p.proname in ('customer_submit_booking_request', 'customer_booking_overview', 'customer_get_booking_timeline',
                                'customer_get_ticket', 'admin_enquiry_queue', 'admin_assign_enquiry', 'admin_add_enquiry_note',
                                'admin_record_enquiry_contact', 'admin_set_enquiry_status', 'admin_confirm_booking_request',
                                'admin_issue_ticket', 'admin_reissue_ticket', 'admin_cancel_ticket', 'admin_attach_ticket_document',
                                'admin_get_ticket', 'staff_verify_ticket', 'admin_booking_timeline', 'admin_save_booking_process_settings',
                                '_issue_ticket', '_maybe_auto_ticket', '_booking_stage', '_enquiry_stage')
              and (not p.prosecdef or not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')))
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-07', 'Workflow and notification triggers present (10)',
    case when (select count(*) from pg_trigger where not tgisinternal and tgname in (
                'trg_booking_enquiries_created', 'trg_booking_enquiries_zz_notify_new', 'trg_bookings_zz_workflow',
                'trg_bookings_cancel_ticket', 'trg_booking_payments_zz_notify', 'trg_cancellations_zz_notify', 'trg_refunds_zz_notify',
                'trg_booking_tickets_guard', 'trg_booking_enquiry_events_append_only', 'trg_booking_ticket_events_append_only')) = 10
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-08', 'Notification triggers run at commit (deferred)',
    case when (select count(*) from pg_trigger where tgname in ('trg_booking_enquiries_zz_notify_new', 'trg_bookings_zz_workflow',
                'trg_booking_payments_zz_notify', 'trg_cancellations_zz_notify', 'trg_refunds_zz_notify')
                and tgdeferrable and tginitdeferred) = 5
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-09', 'At most one current ticket per booking (unique index)',
    case when exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'booking_tickets_one_issued_uidx')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-10', 'No current ticket on a cancelled booking',
    case when not exists (select 1 from public.booking_tickets t join public.bookings b on b.id = t.booking_id
                           where t.status = 'issued' and b.status = 'cancelled')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-14', 'admin_create_ticket has the step 70 retry-check fix',
    case when (select prosrc from pg_proc where oid = to_regprocedure('public.admin_create_ticket(jsonb)')) like '%v_prior record;  -- step 70%'
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'BT-11', 'Ticket rule (owner setting) (INFO)', 'INFO',
    (select format('ticket_requires=%s auto_issue=%s tracked_from=%s', ticket_requires, auto_issue_tickets,
                   to_char(tickets_tracked_from at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI'))
       from public.booking_process_settings where id = 1)
  union all
  select 'BT-12', 'Bookings by stage (INFO)', 'INFO',
    coalesce((select string_agg(s || '=' || n, ', ' order by s)
                from (select public._booking_stage(b.id) s, count(*) n from public.bookings b group by 1) x), 'none')
  union all
  select 'BT-13', 'Open enquiries by kind (INFO)', 'INFO',
    coalesce((select string_agg(request_kind || '=' || n, ', ' order by request_kind)
                from (select request_kind, count(*) n from public.booking_enquiries where status in ('new', 'in_review', 'quoted')
                       group by 1) x), 'none')
)
select id, item, status, detail from checks order by id;
