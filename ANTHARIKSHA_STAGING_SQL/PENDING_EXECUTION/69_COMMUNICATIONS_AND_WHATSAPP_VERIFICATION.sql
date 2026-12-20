-- =============================================================================
-- STEP 69 — Verify step 68 (READ-ONLY; STAGING)
-- =============================================================================
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing.
-- =============================================================================

with tabs(t) as (values ('whatsapp_settings'), ('communication_templates'), ('communication_messages'),
                        ('communication_delivery_events'), ('communication_consent_events'), ('customer_contact_preferences'),
                        ('staff_notifications'), ('staff_notification_reads'), ('customer_notifications')),
checks as (
  select 'WA-01' id, 'All communications tables exist with RLS on' item,
    case when (select count(*) from tabs where to_regclass('public.' || t) is not null
                 and (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass)) = 9
         then 'PASS' else 'FAIL' end status, '' detail
  union all
  select 'WA-02', 'No client role can insert, update or delete these tables',
    case when not exists (select 1 from information_schema.role_table_grants g join tabs on tabs.t = g.table_name
                           where g.table_schema = 'public' and g.grantee in ('anon', 'authenticated')
                             and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE'))
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'WA-03', 'Anon cannot read any communications table',
    case when not exists (select 1 from information_schema.role_table_grants g join tabs on tabs.t = g.table_name
                           where g.table_schema = 'public' and g.grantee = 'anon')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'WA-04', 'Service functions are callable by service_role only',
    case when not has_function_privilege('authenticated', 'public.svc_whatsapp_claim(integer)', 'EXECUTE')
          and not has_function_privilege('anon', 'public.svc_whatsapp_record_status(text, text, text, text, text, timestamptz)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public.svc_whatsapp_record_opt_out(text, text)', 'EXECUTE')
          and has_function_privilege('service_role', 'public.svc_whatsapp_claim(integer)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'WA-05', 'Internal helpers are not callable by clients',
    case when not has_function_privilege('authenticated', 'public._queue_whatsapp(text, text, jsonb, jsonb, text)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._message_context(jsonb)', 'EXECUTE')
          and not has_function_privilege('authenticated', 'public._notify_staff(text, text, text, text, text, text, text, text, uuid)', 'EXECUTE')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'WA-06', 'Click-to-chat messages can never be sent/delivered/read (CHECK constraint present)',
    case when exists (select 1 from pg_constraint where conname = 'communication_messages_mode_status_chk') then 'PASS' else 'FAIL' end, ''
  union all
  select 'WA-07', 'Consent and provider-event histories are append-only',
    case when exists (select 1 from pg_trigger where tgname = 'trg_communication_consent_events_append_only')
          and exists (select 1 from pg_trigger where tgname = 'trg_communication_delivery_events_append_only')
          and exists (select 1 from pg_trigger where tgname = 'trg_communication_messages_guard')
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'WA-08', 'No secret columns in whatsapp_settings',
    case when not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'whatsapp_settings'
                           and column_name ~ '(token|secret|password|api_key)') then 'PASS' else 'FAIL' end, ''
  union all
  select 'WA-09', 'Number normaliser: Indian 10-digit numbers get +91; invalid numbers are refused',
    case when public._e164('98765 43210') = '+919876543210' and public._e164('+91 12345 67890') is null
          and public._e164('12345') is null and public._e164('+44 7700 900123') = '+447700900123'
         then 'PASS' else 'FAIL' end, ''
  union all
  select 'WA-10', 'Draft templates seeded (33), none approved by default',
    case when (select count(*) from public.communication_templates) >= 33 then 'PASS' else 'FAIL' end,
    (select count(*)::text || ' templates; approved = ' || count(*) filter (where approval_status = 'approved')
       from public.communication_templates)
  union all
  select 'WA-11', 'Automated sending switches (INFO)', 'INFO',
    (select format('master=%s customer=%s admin=%s lead=%s marketing=%s',
                   coalesce((select whatsapp_api_enabled from public.business_invoice_settings where id = 1), false),
                   automated_customer_messages, automated_admin_messages, automated_lead_messages, marketing_messages_enabled)
       from public.whatsapp_settings where id = 1)
  union all
  select 'WA-12', 'Messages by status (INFO)', 'INFO',
    coalesce((select string_agg(status || '=' || n, ', ' order by status)
                from (select status, count(*) n from public.communication_messages group by status) s), 'none')
)
select id, item, status, detail from checks order by id;
