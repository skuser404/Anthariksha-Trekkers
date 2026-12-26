-- =============================================================================
-- 02_CONTACT_NUMBER_UPDATE.sql — MODIFIES BUSINESS CONTACT DATA ONLY
-- TARGET PROJECT : uygidabjpzbcmmgwnrku (Anthariksha Trekkers STAGING ONLY)
-- OFFICIAL NUMBER: +91 91878 76375 | tel:+919187876375 | https://wa.me/919187876375
-- SAFETY         : Only replaces outdated business number (9902704361 / +91 99027 04361).
--                  NEVER modifies customer bookings, enquiries, profiles, or unrelated numbers.
-- ROLLBACK       : 03_CONTACT_NUMBER_ROLLBACK.sql
-- =============================================================================

begin;

-- 0. Production safety abort (7-marker check)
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

-- 1. public.site_settings (id = 1)
update public.site_settings
set support_phone = '+91 91878 76375',
    whatsapp_phone = '+919187876375'
where id = 1
  and (
    regexp_replace(coalesce(support_phone, ''), '\D', '', 'g') like '%9902704361%'
    or regexp_replace(coalesce(whatsapp_phone, ''), '\D', '', 'g') like '%9902704361%'
  );

-- 2. public.homepage_settings (id = 1, guarded)
do $$
begin
  if to_regclass('public.homepage_settings') is not null then
    update public.homepage_settings
    set whatsapp_phone = '+919187876375'
    where id = 1
      and regexp_replace(coalesce(whatsapp_phone, ''), '\D', '', 'g') like '%9902704361%';
  end if;
end $$;

-- 3. public.social_links (platform = 'whatsapp' & 'phone')
update public.social_links
set url = 'https://wa.me/919187876375',
    handle = '+91 91878 76375'
where platform = 'whatsapp'
  and (
    url like '%9902704361%'
    or regexp_replace(coalesce(handle, ''), '\D', '', 'g') like '%9902704361%'
  );

update public.social_links
set url = 'tel:+919187876375',
    handle = '+91 91878 76375'
where platform = 'phone'
  and (
    url like '%9902704361%'
    or regexp_replace(coalesce(handle, ''), '\D', '', 'g') like '%9902704361%'
  );

-- 4. public.business_invoice_settings (id = 1, guarded)
do $$
begin
  if to_regclass('public.business_invoice_settings') is not null then
    update public.business_invoice_settings
    set support_phone = '+91 91878 76375',
        updated_at = now()
    where id = 1
      and regexp_replace(coalesce(support_phone, ''), '\D', '', 'g') like '%9902704361%';
  end if;
end $$;

-- 5. public.seasonal_campaigns (only rows matching old 9902704361; NY27 already holds 9187876375)
do $$
begin
  if to_regclass('public.seasonal_campaigns') is not null then
    update public.seasonal_campaigns
    set contact_phone = '9187876375'
    where regexp_replace(coalesce(contact_phone, ''), '\D', '', 'g') like '%9902704361%';
  end if;
end $$;

-- 6. public.trek_departures (only rows where emergency_contact matches old business line 9902704361)
do $$
begin
  if to_regclass('public.trek_departures') is not null then
    update public.trek_departures
    set emergency_contact = '+91 91878 76375'
    where regexp_replace(coalesce(emergency_contact, ''), '\D', '', 'g') like '%9902704361%';
  end if;
end $$;

commit;
