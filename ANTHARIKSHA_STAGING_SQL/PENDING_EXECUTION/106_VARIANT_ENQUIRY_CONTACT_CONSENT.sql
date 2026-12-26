-- =============================================================================
-- STEP 106 (RECONCILED) — Enforce Canonical Step 68 7-Arg Contact Channel RPC
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON  : Production (nyeuhreixmpajemmhhwb) — identity gate refuses it.
-- STATUS        : PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE.
-- DEPENDS ON    : Step 68 (public.communication_consent_events, _record_consent,
--                 and canonical 7-arg customer_set_enquiry_contact_channel).
--                 Does NOT create any duplicate whatsapp_consents table.
-- RECONCILES    : Removes the accidental 6-arg overload created by the earlier
--                 draft of Step 106 (which checked nonexistent whatsapp_consents
--                 and bypassed Step 68 status lock, staff notify, and WhatsApp
--                 ack queueing). Keeps Step 68's canonical 7-arg RPC intact.
-- =============================================================================

begin;

-- 0. Staging identity & Step 68 prerequisite gate (refuses Production)
do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 106, zero changes): detected % Production-only marker table(s).', v_prod_cnt;
  end if;

  if pg_catalog.to_regclass('public.booking_enquiries') is null then
    raise exception 'ABORTED (step 106, zero changes): public.booking_enquiries is missing.';
  end if;
  if pg_catalog.to_regclass('public.communication_consent_events') is null then
    raise exception 'ABORTED (step 106, zero changes): Step 68 public.communication_consent_events is missing.';
  end if;
  if pg_catalog.to_regprocedure('public.customer_set_enquiry_contact_channel(uuid,text,text,boolean,boolean,text,boolean)') is null then
    raise exception 'ABORTED (step 106, zero changes): Step 68 canonical 7-arg customer_set_enquiry_contact_channel is missing.';
  end if;
end $$;

-- 1. Drop ONLY the incompatible 6-arg overload if an earlier draft was installed
drop function if exists public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text);

-- 2. Re-affirm least-privilege execute grants & pinned search_path on canonical Step 68 7-arg RPC
alter function public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean)
  set search_path = pg_catalog, pg_temp;

revoke all on function public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean) from public, anon;
grant execute on function public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean) to authenticated;

notify pgrst, 'reload schema';

commit;
