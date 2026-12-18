-- =============================================================================
-- STEP 68R — Roll back step 68 (STAGING ONLY)
-- =============================================================================
-- Target:  STAGING (project uygidabjpzbcmmgwnrku).
-- Requires: steps 70, 72 and 74 rolled back first (they call these functions).
-- Effect:  removes the step 68 functions. Data-preserving: each table that holds rows
--          (message history, consent history, notifications, preferences) is KEPT, with
--          a notice; empty tables are dropped. Consent history is never deleted by this file.
--          The enquiry channel columns are dropped only if no enquiry uses them.
--          business_invoice_settings.whatsapp_api_enabled (existing) is not touched.
-- =============================================================================

begin;

do $$
begin
  if to_regclass('public.communication_messages') is null then
    raise exception 'STEP68R: step 68 is not installed. Nothing to roll back.';
  end if;
  -- Steps 70, 72 and 74 call step 68 functions. Their rollbacks keep tables that hold rows, so
  -- check for their functions, not their tables.
  if to_regprocedure('public.customer_submit_booking_request(jsonb)') is not null
     or to_regprocedure('public.admin_departure_overview(date, date)') is not null
     or to_regprocedure('public.customer_submit_grievance(jsonb)') is not null then
    raise exception 'STEP68R: roll back steps 74, 72 and 70 first (74R, 72R, 70R).';
  end if;
end $$;

drop trigger if exists trg_booking_enquiries_channel_guard on public.booking_enquiries;
drop function if exists public.fn_booking_enquiries_channel_guard();
drop function if exists public.get_public_contact_config();
drop function if exists public.customer_get_contact_preferences();
drop function if exists public.customer_set_contact_preferences(text, text, boolean, boolean, text);
drop function if exists public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean);
drop function if exists public.customer_record_whatsapp_handoff(uuid);
drop function if exists public.customer_list_notifications(integer);
drop function if exists public.customer_mark_notifications_read(uuid[]);
drop function if exists public.admin_list_staff_notifications(boolean, integer);
drop function if exists public.admin_mark_staff_notifications_read(uuid[]);
drop function if exists public.admin_get_whatsapp_settings();
drop function if exists public.admin_save_whatsapp_settings(jsonb);
drop function if exists public.admin_list_communication_templates(text);
drop function if exists public.admin_save_communication_template(jsonb);
drop function if exists public.admin_prepare_whatsapp_message(text, jsonb, jsonb, text);
drop function if exists public.admin_record_whatsapp_handoff(uuid);
drop function if exists public.admin_communication_history(uuid, uuid, uuid, integer);
drop function if exists public.svc_whatsapp_claim(integer);
drop function if exists public.svc_whatsapp_mark_sent(uuid, text);
drop function if exists public.svc_whatsapp_mark_failed(uuid, text, text, boolean);
drop function if exists public.svc_whatsapp_record_status(text, text, text, text, text, timestamptz);
drop function if exists public.svc_whatsapp_record_opt_out(text, text);
drop function if exists public.svc_purge_communication_content(integer);
drop function if exists public._queue_whatsapp_admins(text, jsonb, text, jsonb);
drop function if exists public._queue_whatsapp(text, text, jsonb, jsonb, text);
drop function if exists public._message_context(jsonb);
drop function if exists public._render_message(text, jsonb);
drop function if exists public._whatsapp_api_ready(text, text);
drop function if exists public._record_consent(uuid, uuid, text, text, text, text, text, text, text);
drop function if exists public._whatsapp_consent(text, text);
drop function if exists public._notify_customer(uuid, text, text, text, uuid, uuid);
drop function if exists public._notify_staff(text, text, text, text, text, text, text, text, uuid);
drop function if exists public._click_to_chat(text, text);

do $$
declare
  v_n bigint;
  t text;
  v_kept text[] := '{}';
begin
  -- Dependent order: reads → notifications; delivery events → messages.
  foreach t in array array['staff_notification_reads', 'staff_notifications', 'customer_notifications',
                           'communication_delivery_events', 'communication_messages', 'communication_consent_events',
                           'customer_contact_preferences'] loop
    execute format('select count(*) from public.%I', t) into v_n;
    if v_n = 0 then
      execute format('drop table public.%I', t);
    else
      v_kept := array_append(v_kept, t || '=' || v_n);
    end if;
  end loop;
  -- Templates and settings are configuration: dropped only if unchanged from the seed.
  if not exists (select 1 from public.communication_templates where approval_status <> 'draft' or version > 1 or updated_by is not null)
     and to_regclass('public.communication_messages') is null then
    drop table public.communication_templates;
  else
    v_kept := array_append(v_kept, 'communication_templates');
  end if;
  if not exists (select 1 from public.whatsapp_settings where updated_by is not null) then
    drop table public.whatsapp_settings;
  else
    v_kept := array_append(v_kept, 'whatsapp_settings');
  end if;

  if not exists (select 1 from public.booking_enquiries
                  where preferred_contact_channel is not null or whatsapp_e164 is not null
                     or whatsapp_service_consent or whatsapp_marketing_consent or channel_selected_at is not null) then
    alter table public.booking_enquiries
      drop column preferred_contact_channel, drop column whatsapp_e164, drop column whatsapp_service_consent,
      drop column whatsapp_marketing_consent, drop column channel_selected_at;
  else
    v_kept := array_append(v_kept, 'booking_enquiries channel columns');
  end if;

  if to_regclass('public.communication_consent_events') is null and to_regclass('public.communication_delivery_events') is null then
    drop function if exists public.fn_communication_append_only();
  end if;
  if to_regclass('public.communication_messages') is null then
    drop function if exists public.fn_communication_messages_guard();
  end if;
  if cardinality(v_kept) > 0 then
    raise notice 'STEP68R: kept (holds data): %', array_to_string(v_kept, ', ');
  end if;
end $$;

-- Pure helpers last (kept tables' CHECK constraints do not use them).
drop function if exists public._can_manage_communications();
drop function if exists public._clean_message_value(text);
drop function if exists public._fmt_inr(bigint);
drop function if exists public._url_encode(text);
drop function if exists public._recipient_hash(text);
drop function if exists public._mask_phone(text);
drop function if exists public._e164(text);

do $$ begin raise notice 'STEP68R_OK'; end $$;

commit;
