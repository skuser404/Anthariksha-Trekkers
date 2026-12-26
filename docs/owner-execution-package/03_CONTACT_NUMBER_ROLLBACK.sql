-- =============================================================================
-- 03_CONTACT_NUMBER_ROLLBACK.sql — EMERGENCY ROLLBACK ONLY (STAGING)
-- Reverts rows updated by 02_CONTACT_NUMBER_UPDATE.sql to +91 99027 04361.
-- SAFETY:
--   * Only reverts rows currently holding 9187876375 (never clobbers unrelated
--     numbers). Still verify against your SAVED 01_STAGING_PRECHECK.sql output
--     before running — rows that ALREADY held 9187876375 before step 02 (such
--     as gokarna-beachside-new-year-2027) must NOT be reverted!
--   * seasonal_campaigns and trek_departures require explicit row-ID restore
--     from your saved 01_STAGING_PRECHECK.sql snapshot (templates below).
-- =============================================================================

begin;

do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (zero changes): detected % Production marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
end $$;

update public.site_settings
set support_phone = '+91 99027 04361',
    whatsapp_phone = '+919902704361'
where id = 1
  and (
    regexp_replace(coalesce(support_phone, ''), '\D', '', 'g') like '%9187876375%'
    or regexp_replace(coalesce(whatsapp_phone, ''), '\D', '', 'g') like '%9187876375%'
  );

do $$
begin
  if to_regclass('public.homepage_settings') is not null then
    update public.homepage_settings
    set whatsapp_phone = '+919902704361'
    where id = 1
      and regexp_replace(coalesce(whatsapp_phone, ''), '\D', '', 'g') like '%9187876375%';
  end if;
end $$;

update public.social_links
set url = 'https://wa.me/919902704361',
    handle = '+91 99027 04361'
where platform = 'whatsapp'
  and (
    url like '%9187876375%'
    or regexp_replace(coalesce(handle, ''), '\D', '', 'g') like '%9187876375%'
  );

update public.social_links
set url = 'tel:+919902704361',
    handle = '+91 99027 04361'
where platform = 'phone'
  and (
    url like '%9187876375%'
    or regexp_replace(coalesce(handle, ''), '\D', '', 'g') like '%9187876375%'
  );

do $$
begin
  if to_regclass('public.business_invoice_settings') is not null then
    update public.business_invoice_settings
    set support_phone = '+91 99027 04361',
        updated_at = now()
    where id = 1
      and regexp_replace(coalesce(support_phone, ''), '\D', '', 'g') like '%9187876375%';
  end if;
end $$;

-- Explicit snapshot restore templates (uncomment ONLY for row IDs that held
-- 9902704361 in your saved 01_STAGING_PRECHECK.sql output; NEVER touch
-- gokarna-beachside-new-year-2027, which originally held 9187876375):
--
-- update public.seasonal_campaigns
-- set contact_phone = '<ORIGINAL_CONTACT_PHONE>'
-- where id in ('<CAMPAIGN_UUID_FROM_PRECHECK>')
--   and slug <> 'gokarna-beachside-new-year-2027';
--
-- update public.trek_departures
-- set emergency_contact = '<ORIGINAL_EMERGENCY_CONTACT>'
-- where id in ('<DEPARTURE_UUID_FROM_PRECHECK>');

commit;
