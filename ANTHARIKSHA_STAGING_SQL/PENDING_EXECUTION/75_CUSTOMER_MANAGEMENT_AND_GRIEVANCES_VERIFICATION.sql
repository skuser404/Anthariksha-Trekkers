-- =============================================================================
-- STEP 75 — Verify step 74 (READ-ONLY; STAGING)
-- =============================================================================
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- Every row should read PASS or INFO. Stop and report any FAIL.
-- =============================================================================

with checks as (
  select 'GRV-01' id, 'Grievance, grievance history and support-note tables exist with RLS on' item,
    case when to_regclass('public.customer_grievances') is not null and to_regclass('public.grievance_events') is not null
          and to_regclass('public.customer_support_notes') is not null
          and (select relrowsecurity from pg_class where oid = 'public.customer_grievances'::regclass)
          and (select relrowsecurity from pg_class where oid = 'public.grievance_events'::regclass)
          and (select relrowsecurity from pg_class where oid = 'public.customer_support_notes'::regclass)
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'GRV-02', 'No client write access to step 74 tables',
    case when not exists (select 1 from information_schema.role_table_grants
                           where table_schema = 'public' and grantee in ('anon', 'authenticated')
                             and privilege_type in ('INSERT', 'UPDATE', 'DELETE')
                             and table_name in ('customer_grievances', 'grievance_events', 'customer_support_notes'))
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'GRV-03', 'Grievance history and support notes are append-only',
    case when exists (select 1 from pg_trigger where tgname = 'trg_grievance_events_append_only')
          and exists (select 1 from pg_trigger where tgname = 'trg_customer_support_notes_append_only')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'GRV-04', 'Customer and staff functions are not callable by anon; internal ones not by authenticated',
    case when not has_function_privilege('anon', 'public.customer_submit_grievance(jsonb)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_customer_360(uuid)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.admin_search_customers(text, integer)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._grievance_json(uuid, boolean)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._scan_grievance_deadlines()', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public.svc_scan_grievance_deadlines()', 'EXECUTE')
          and has_function_privilege('service_role', 'public.svc_scan_grievance_deadlines()', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'GRV-05', 'Every grievance has due dates: acknowledgement within 48 hours, resolution within one month',
    case when not exists (select 1 from public.customer_grievances
                           where ack_due_at > created_at + interval '48 hours' + interval '1 minute'
                              or resolution_due_at > created_at + interval '1 month' + interval '1 minute')
         then 'PASS' else 'FAIL' end, 'checked against created_at; grievances logged from the contact form start earlier'
  union all
  select 'GRV-06', 'Every resolved grievance has a resolution summary',
    case when not exists (select 1 from public.customer_grievances where status = 'resolved' and coalesce(btrim(resolution_summary), '') = '')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'GRV-07', 'Contact form table not altered by step 74 (linked from grievances only)',
    case when not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'contact_messages'
                            and column_name like '%grievance%')
          and exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'customer_grievances'
                        and column_name = 'source_contact_message_id')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'GRV-08', 'Open grievances (INFO)', 'INFO',
    (select format('open=%s ack_overdue=%s resolution_overdue=%s unassigned=%s',
                   count(*) filter (where status not in ('resolved', 'closed')),
                   count(*) filter (where status not in ('resolved', 'closed') and acknowledged_at is null and now() > ack_due_at),
                   count(*) filter (where status not in ('resolved', 'closed') and now() > resolution_due_at),
                   count(*) filter (where status not in ('resolved', 'closed') and assigned_to is null))
       from public.customer_grievances)
  union all
  select 'GRV-09', 'Grievances by category (INFO)', 'INFO',
    coalesce((select string_agg(category || '=' || n, ', ' order by category)
                from (select category, count(*) n from public.customer_grievances group by 1) x), 'none')
)
select id, item, status, detail from checks order by id;
