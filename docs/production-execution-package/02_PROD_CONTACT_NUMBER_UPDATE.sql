-- =============================================================================
-- 02_PROD_CONTACT_NUMBER_UPDATE.sql — NOT APPROVED (SEPARATE OWNER APPROVAL REQUIRED)
-- TARGET PROJECT : nyeuhreixmpajemmhhwb (Anthariksha Trekkers PRODUCTION ONLY)
-- PRECONDITIONS  : 1) Staging QA passed. 2) Verified backup/PITR recorded.
--                  3) 01_PROD_READ_ONLY_PRECHECK.sql output SAVED.
--                  4) Explicit written Production owner approval.
-- OFFICIAL PHONE : +91 91878 76375 | tel:+919187876375 | https://wa.me/919187876375
-- SAFETY         : Aborts if NOT Production. Only replaces outdated 9902704361 business
--                  contact values. Never touches customer phones or co-hosted app tables.
-- ROLLBACK       : 05_PROD_ROLLBACK_TEMPLATE.sql (using saved 01 output)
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
  if v_prod_cnt = 0 then
    raise exception 'ABORTED (zero changes): Production marker tables NOT found. Do not run Production script on Staging!';
  end if;
end $$;

do $$
begin
  if to_regclass('public.site_settings') is not null then
    update public.site_settings
    set support_phone = '+91 91878 76375',
        whatsapp_phone = '+919187876375'
    where id = 1
      and (
        regexp_replace(coalesce(support_phone, ''), '\D', '', 'g') like '%9902704361%'
        or regexp_replace(coalesce(whatsapp_phone, ''), '\D', '', 'g') like '%9902704361%'
      );
  end if;

  if to_regclass('public.homepage_settings') is not null then
    update public.homepage_settings
    set whatsapp_phone = '+919187876375'
    where id = 1
      and regexp_replace(coalesce(whatsapp_phone, ''), '\D', '', 'g') like '%9902704361%';
  end if;

  if to_regclass('public.social_links') is not null then
    update public.social_links
    set url = 'https://wa.me/919187876375', handle = '+91 91878 76375'
    where platform = 'whatsapp'
      and (url like '%9902704361%' or regexp_replace(coalesce(handle, ''), '\D', '', 'g') like '%9902704361%');

    update public.social_links
    set url = 'tel:+919187876375', handle = '+91 91878 76375'
    where platform = 'phone'
      and (url like '%9902704361%' or regexp_replace(coalesce(handle, ''), '\D', '', 'g') like '%9902704361%');
  end if;

  if to_regclass('public.business_invoice_settings') is not null then
    update public.business_invoice_settings
    set support_phone = '+91 91878 76375', updated_at = now()
    where id = 1
      and regexp_replace(coalesce(support_phone, ''), '\D', '', 'g') like '%9902704361%';
  end if;

  if to_regclass('public.seasonal_campaigns') is not null then
    update public.seasonal_campaigns
    set contact_phone = '9187876375'
    where regexp_replace(coalesce(contact_phone, ''), '\D', '', 'g') like '%9902704361%';
  end if;

  if to_regclass('public.trek_departures') is not null then
    update public.trek_departures
    set emergency_contact = '+91 91878 76375'
    where regexp_replace(coalesce(emergency_contact, ''), '\D', '', 'g') like '%9902704361%';
  end if;
end $$;

commit;
