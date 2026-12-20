-- =============================================================================
-- S02 — Which of steps 90–95 are installed on STAGING (READ-ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target: STAGING (project uygidabjpzbcmmgwnrku). Changes nothing. Safe to run any time.
-- Also reports whether the conflicting 84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql
-- (do not run) was applied.
-- =============================================================================

select step, installed, detail from (
  select 1 o, '84_NY27 (DO NOT RUN; must read "no")' step,
    case when exists (select 1 from information_schema.columns where table_schema = 'public'
                       and ((table_name in ('booking_enquiries', 'bookings') and column_name in ('package_variant', 'variant_label'))
                         or (table_name = 'campaign_treks' and column_name in ('without_transport_promo_inr', 'variant_booking_open'))))
           or to_regprocedure('public.admin_issue_trek_certificate(uuid, text, text)') is not null
         then 'YES — roll it back before steps 90/92' else 'no' end installed,
    '' detail
  union all
  select 2, '90 campaign packages',
    case when to_regclass('public.campaign_trek_packages') is not null
          and to_regprocedure('public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text, text)') is not null
         then 'yes' else 'no' end,
    case when to_regclass('public.campaign_trek_packages') is not null
         then (select format('%s package(s), %s open', count(*), count(*) filter (where booking_open)) from public.campaign_trek_packages) else '' end
  union all
  select 3, '92 certificates and batch galleries',
    case when to_regprocedure('public.admin_issue_trek_certificate(uuid, text, text, uuid)') is not null then 'yes'
         when to_regclass('public.trek_certificate_events') is not null then 'rolled back (certificates kept)'
         else 'no' end,
    case when to_regclass('public.trek_certificate_events') is not null
         then (select format('%s certificate(s)', count(*)) from public.trek_certificates) else '' end
  union all
  select 4, '94 New Year 2027 campaign',
    case when exists (select 1 from public.seasonal_campaigns where slug = 'new-year-2027') then 'yes' else 'no' end,
    coalesce((select format('status %s, switched %s', status, case when is_enabled then 'on' else 'off' end)
                from public.seasonal_campaigns where slug = 'new-year-2027'), '')
  union all
  select 5, 'ATNEWYEAR2027 trips (normal pricing rule)', 'info',
    coalesce((select array_to_string(eligible_destinations, ', ') from public.coupons where code = 'ATNEWYEAR2027'), 'coupon missing')
) s order by o;
