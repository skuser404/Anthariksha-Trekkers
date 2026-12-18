-- ============================================================================
-- CLASSIFICATION : READ_ONLY STATUS CHECK (one SELECT statement; changes nothing)
-- SCRIPT         : S00_STAGING_STEP_STATUS_READ_ONLY.sql
-- TARGET         : Anthariksha Trekkers STAGING (project uygidabjpzbcmmgwnrku).
-- PURPOSE        : Before running steps 66 → 77, show which earlier steps staging already has,
--                  which of 66 → 76 are installed, and which step comes next. Run it again after
--                  each step: the "next" row moves on.
-- HOW TO RUN     : Supabase Dashboard → staging project (the URL must contain
--                  uygidabjpzbcmmgwnrku) → SQL Editor → New query → paste this file → Run.
-- SAFE OUTPUT    : Names, yes/no flags and row COUNTS only. No e-mails, names, phone numbers,
--                  user ids, secrets or function bodies.
-- STOP           : if row "01 identity / other-application tables" does not read STAGING,
--                  you are in the wrong project. Close the tab and do not run any step.
-- ============================================================================
with
other_app(name) as (select unnest(array['attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
                                        'rotation_extensions', 'rotation_schedule_imports', 'rotation_schedule_import_rows']::text[])),
-- 'T' = table, 'F' = function name (any arguments). Steps 66 → 76 are detected by functions, because
-- their rollbacks keep tables that hold rows: after a rollback the step reads NOT_INSTALLED.
marker(step, title, kind, name) as (values
  ('33', 'Booking, ticketing and invoicing ledger', 'T', 'booking_enquiries'), ('33', 'Booking, ticketing and invoicing ledger', 'T', 'booking_payments'),
  ('35', 'Operations (departures, leads, pickups, collections)', 'T', 'trek_departures'),
  ('35', 'Operations (departures, leads, pickups, collections)', 'T', 'collection_reports'),
  ('47', 'Booking consent and review hardening', 'F', 'fn_bookings_owner_consistency'),
  ('50', 'Catalogue states, coupons, campaigns, homestays', 'T', 'catalogue_states'), ('50', 'Catalogue states, coupons, campaigns, homestays', 'T', 'seasonal_campaigns'),
  ('52', 'Trip lifecycle and booking guard', 'F', 'trek_lifecycle'),
  ('60', 'Online payment gateway (deferred; not needed for 66 → 76)', 'T', 'payment_gateway_orders'),
  ('62', 'Operations reporting (needed by 76)', 'F', 'admin_report'),
  ('66', 'Campaign popup and coupon eligibility', 'F', 'get_campaign_popup'), ('66', 'Campaign popup and coupon eligibility', 'F', 'admin_save_coupon_rules'),
  ('68', 'Communications and WhatsApp', 'F', 'get_public_contact_config'), ('68', 'Communications and WhatsApp', 'F', 'svc_whatsapp_claim'),
  ('70', 'Booking requests, stages and tickets', 'F', 'customer_submit_booking_request'),
  ('72', 'Departures, attendance and incidents', 'F', 'admin_departure_overview'),
  ('74', 'Customer management and grievances', 'F', 'customer_submit_grievance'),
  ('76', 'Reports, dashboard counts and exports', 'F', 'admin_operations_report')
),
marker_state as (
  select m.step, m.title, m.name,
         case when m.kind = 'T' then to_regclass('public.' || m.name) is not null
              else exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                            where n.nspname = 'public' and p.proname = m.name) end as present
    from marker m
),
step_state as (
  select step, max(title) title, count(*) filter (where present) found, count(*) total,
         string_agg(case when present then null else name end, ', ') missing
    from marker_state group by step
),
installed as (select step from step_state where found = total),
-- Each new step with the earlier steps its preflight requires.
plan(step, needs) as (values
  ('66', array['50']), ('68', array['33', '35', '47']), ('70', array['33', '35', '47', '50', '66', '68']),
  ('72', array['35', '52', '68', '70']), ('74', array['68', '70']), ('76', array['62', '66', '68', '70', '72', '74'])
),
next_step as (
  select p.step, array(select x from unnest(p.needs) x where x not in (select step from installed)) missing
    from plan p where p.step not in (select step from installed)
   order by p.step limit 1
),
ct as (
  select p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'admin_create_ticket' and pg_get_function_identity_arguments(p.oid) = 'p_payload jsonb'
),
out_rows(section, item, status, detail) as (
  select '01 identity', 'database', current_database(), ''
  union all
  select '01 identity', 'other-application tables (must be 0 on staging)',
         case when (select count(*) from other_app o where to_regclass('public.' || o.name) is not null) = 0 then 'STAGING'
              else 'NOT STAGING — STOP' end,
         (select count(*) from other_app o where to_regclass('public.' || o.name) is not null) || ' of 7 present'

  union all
  select '02 step ' || s.step, s.title,
         case when s.found = s.total then 'INSTALLED' when s.found = 0 then 'NOT_INSTALLED' else 'PARTIAL — stop and report' end,
         case when s.found = s.total then s.found || ' marker(s) found' else 'missing: ' || s.missing end
    from step_state s

  union all
  select '03 next', coalesce((select 'step ' || step from next_step), 'none'),
         case when not exists (select 1 from next_step) then 'ALL OF 66 → 76 INSTALLED'
              when cardinality((select missing from next_step)) = 0 then 'READY'
              else 'BLOCKED' end,
         case when not exists (select 1 from next_step) then 'run the verifications 67 … 77 if not yet saved'
              when cardinality((select missing from next_step)) = 0 then 'its earlier steps are installed'
              else 'install first: step ' || array_to_string((select missing from next_step), ', step ')
                   || ' (see 00_README_EXECUTION_GUIDE.md)' end

  union all
  select '04 defect', 'admin_create_ticket retry check (admin ticket form fails while DEFECT_PRESENT)',
         case when not exists (select 1 from ct) then 'NOT_INSTALLED'
              when (select prosrc from ct) like '%v_prior record;%' then 'FIXED (step 70 text)'
              when (select prosrc from ct) like '%into v_booking_id, v_booking_code, v_status, v_pay_status, v_total_paise%'
                   and (select prosrc from ct) like '%where client_request_id = v_idemp%' then 'DEFECT_PRESENT (step 33 text)'
              else 'MODIFIED — review' end,
         'flag only; the function body is not shown'

  union all
  select '05 payments', 'online payment switch',
         case when to_regclass('public.payment_gateway_settings') is null then 'NOT_INSTALLED (expected)'
              else (xpath('/row/s/text()', query_to_xml('select case when bool_or(online_payments_enabled) then ''ON — check'' else ''OFF'' end s from public.payment_gateway_settings', false, true, '')))[1]::text end,
         'Razorpay activation is deferred'
  union all
  select '05 whatsapp', 'WhatsApp API switch (business_invoice_settings.whatsapp_api_enabled)',
         case when not exists (select 1 from information_schema.columns where table_schema = 'public'
                                and table_name = 'business_invoice_settings' and column_name = 'whatsapp_api_enabled') then 'COLUMN ABSENT'
              else (xpath('/row/s/text()', query_to_xml('select case when bool_or(whatsapp_api_enabled) then ''ON — check'' else ''OFF'' end s from public.business_invoice_settings', false, true, '')))[1]::text end,
         'must stay OFF until Meta templates are approved and the Edge Function is configured'
  union all
  select '06 priority', 'trek ' || p.id,
         case when to_regclass('public.treks') is null then 'NO_TREKS_TABLE'
              else coalesce((xpath('/row/s/text()', query_to_xml(format(
                     'select case when is_active then ''active'' else ''INACTIVE — check'' end || case when is_open then '', open'' else '', closed'' end s from public.treks where id = %L', p.id),
                     false, true, '')))[1]::text, 'MISSING — check') end,
         'Gokarna, Kudremukh and Netravati are priority products'
    from (values ('gokarna'), ('kudremukh'), ('netravati')) p(id)
)
select section, item, status, detail from out_rows order by section, item;
