-- ============================================================================
-- CLASSIFICATION : VERIFICATION — READ-ONLY (SELECT only; changes nothing)
-- SCRIPT         : 51_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_VERIFICATION.sql
-- TARGET         : Staging after step 50. Safe to run anywhere (it only reads).
-- OUTPUT         : one row per check: check_id | description | result (PASS/FAIL) | detail
-- ============================================================================

with
fn as (
  select p.oid, 'public.' || p.proname || '(' || replace(oidvectortypes(p.proargtypes), ', ', ',') || ')' as sig, p.prosecdef
  from pg_proc p where p.pronamespace = 'public'::regnamespace
),
gok as (
  select id, publication_status, availability_status, price, price_unit from public.treks where id = 'gokarna-beachside-new-year-2027'
),
cpn as (
  select code, discount_type, discount_value, discount_per_person, eligible_destinations, is_active, archived_at
  from public.coupons where code = 'ATNEWYEAR2027'
),
quote as (
  select case when to_regprocedure('public._booking_quote(text,integer,text,uuid,boolean)') is not null
              then public._booking_quote('gokarna-beachside-new-year-2027', 1, 'ATNEWYEAR2027', null, false) end as q
),
feed as (
  select case when to_regprocedure('public.get_live_campaigns(boolean)') is not null
              then public.get_live_campaigns(false) end as f
),
checks(check_id, description, ok, detail) as (
  select 'V-01', 'New tables exist with row-level security on',
         (select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
            and c.relname in ('catalogue_states', 'trek_add_ons', 'seasonal_campaigns', 'campaign_treks', 'homestays')) = 5,
         (select string_agg(c.relname || ':rls=' || c.relrowsecurity, ', ') from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relname in ('catalogue_states', 'trek_add_ons', 'seasonal_campaigns', 'campaign_treks', 'homestays'))
  union all
  select 'V-02', 'State list has the 36 states and union territories',
         case when to_regclass('public.catalogue_states') is null then false
              else (select count(*) from public.catalogue_states where not is_custom) >= 36 end,
         case when to_regclass('public.catalogue_states') is null then 'table missing'
              else (select count(*)::text || ' rows' from public.catalogue_states) end
  union all
  select 'V-03', 'Server functions present',
         (select count(*) from fn where sig in (
           'public._booking_quote(text,integer,text,uuid,boolean)', 'public.admin_save_coupon(jsonb)',
           'public.admin_set_coupon_active(uuid,boolean)', 'public.admin_delete_coupon(uuid,text)',
           'public.admin_coupon_usage(uuid)', 'public.admin_release_coupon_reservation(uuid,text)',
           'public.get_live_campaigns(boolean)',
           'public.customer_submit_booking_enquiry_quoted(text,text,text,text,text,date,integer,jsonb,text,text,text,text,text,text,text,uuid,text)')) = 8,
         (select count(*)::text || ' of 8' from fn where sig like 'public.admin_%coupon%' or sig like 'public._booking_quote%'
            or sig like 'public.get_live_campaigns%' or sig like 'public.customer_submit_booking_enquiry_quoted%')
  union all
  select 'V-04', 'Visitors cannot run admin or internal pricing functions',
         not exists (select 1 from fn where (sig like 'public.admin_%coupon%' or sig like 'public._booking_quote%'
                                            or sig like 'public._coupon_discount_paise%')
                     and has_function_privilege('anon', oid, 'EXECUTE')),
         coalesce((select string_agg(sig, ', ') from fn where (sig like 'public.admin_%coupon%' or sig like 'public._booking_quote%')
                   and has_function_privilege('anon', oid, 'EXECUTE')), 'none')
  union all
  select 'V-05', 'Signed-in customers cannot run the internal pricing routine',
         not exists (select 1 from fn where sig like 'public._booking_quote%' and has_function_privilege('authenticated', oid, 'EXECUTE')),
         ''
  union all
  select 'V-06', 'Public price preview and campaign feed are callable by visitors',
         coalesce(has_function_privilege('anon', 'public.preview_booking_pricing(text,integer,text,text)', 'EXECUTE'), false)
         and coalesce((select has_function_privilege('anon', oid, 'EXECUTE') from fn where sig = 'public.get_live_campaigns(boolean)'), false),
         ''
  union all
  select 'V-07', 'Coupons cannot be deleted directly (only through admin_delete_coupon)',
         not has_table_privilege('authenticated', 'public.coupons', 'DELETE') and not has_table_privilege('anon', 'public.coupons', 'DELETE'),
         ''
  union all
  select 'V-08', 'Visitors have read-only access to the new tables',
         not exists (select 1 from unnest(array['catalogue_states', 'trek_add_ons', 'seasonal_campaigns', 'campaign_treks', 'homestays']) t
                     where to_regclass('public.' || t) is not null
                       and (has_table_privilege('anon', 'public.' || t, 'INSERT') or has_table_privilege('anon', 'public.' || t, 'UPDATE')
                            or has_table_privilege('anon', 'public.' || t, 'DELETE'))),
         ''
  union all
  select 'V-09', 'Enquiry quote guard trigger is installed and enabled',
         exists (select 1 from pg_trigger where tgname = 'trg_booking_enquiries_quote_guard' and tgenabled = 'O'),
         ''
  union all
  select 'V-10', 'Coupon and enquiry columns added',
         (select count(*) from information_schema.columns where table_schema = 'public'
            and ((table_name = 'coupons' and column_name in ('discount_per_person', 'archived_at'))
              or (table_name = 'coupon_redemptions' and column_name = 'enquiry_id')
              or (table_name = 'booking_enquiries' and column_name in ('quote_final_paise', 'coupon_code', 'quote_snapshot')))) = 6,
         ''
  union all
  select 'V-11', 'Gokarna Beachside New Year 2027 is published and available at Rs 7,000 per person',
         exists (select 1 from gok where publication_status = 'published' and availability_status = 'available' and price = 7000 and price_unit = 'per_person'),
         coalesce((select publication_status || '/' || availability_status || '/' || price::text from gok), 'missing')
  union all
  select 'V-12', 'Coupon ATNEWYEAR2027: Rs 1,501 off per person, only for the New Year package, active',
         exists (select 1 from cpn where discount_type = 'fixed' and discount_value = 150100 and discount_per_person
                   and eligible_destinations = array['gokarna-beachside-new-year-2027'] and is_active and archived_at is null),
         coalesce((select discount_type || ' ' || discount_value || ' per_person=' || discount_per_person || ' active=' || is_active from cpn), 'missing')
  union all
  select 'V-13', 'Server quote for 1 person with ATNEWYEAR2027 is Rs 5,499',
         coalesce(((select q from quote) ->> 'final_amount_paise')::integer = 549900, false),
         coalesce((select q::text from quote), 'function missing')
  union all
  select 'V-14', 'Campaign feed shows Rs 7,000 → Rs 5,499 with ATNEWYEAR2027',
         coalesce(exists (select 1 from jsonb_array_elements((select f from feed)) c, jsonb_array_elements(c -> 'treks') t
                          where c ->> 'slug' = 'gokarna-beachside-new-year-2027' and c -> 'coupon' ->> 'code' = 'ATNEWYEAR2027'
                            and (t ->> 'list_price_paise')::integer = 700000 and (t ->> 'coupon_price_paise')::integer = 549900), false),
         ''
  union all
  select 'V-15', 'Honnavara boat ride is an optional extra, not included in the price',
         case when to_regclass('public.trek_add_ons') is null then false
              else exists (select 1 from public.trek_add_ons where trek_id = 'gokarna-beachside-new-year-2027' and not is_included) end,
         ''
  union all
  select 'V-16', 'Drafts were not published: Gadaikallu and Bandaje + Ballalarayana have no price',
         (select count(*) from public.treks where id in ('gadaikallu', 'bandaje-ballalarayana-durga') and price is null) = 2,
         (select coalesce(string_agg(id || ':' || publication_status, ', '), 'missing') from public.treks where id in ('gadaikallu', 'bandaje-ballalarayana-durga'))
  union all
  select 'V-17', 'At least 31 treks (the 28 existing plus 3 new)',
         (select count(*) from public.treks) >= 31,
         (select count(*)::text from public.treks)
  union all
  select 'V-18', 'Every write policy on the new tables requires an admin check',
         not exists (select 1 from pg_policies where schemaname = 'public'
                       and tablename in ('catalogue_states', 'trek_add_ons', 'seasonal_campaigns', 'campaign_treks', 'homestays')
                       and cmd in ('ALL', 'INSERT', 'UPDATE', 'DELETE')
                       and coalesce(qual, '') || coalesce(with_check, '') not like '%_can_edit_catalogue()%'),
         ''
  union all
  select 'V-19', 'Hidden-trip list is callable by visitors and matches the public read policy',
         coalesce((select has_function_privilege('anon', oid, 'EXECUTE') from fn where sig = 'public.get_hidden_trek_ids()'), false)
         and (select count(*) from public.treks where not coalesce(is_active = true and publication_status = 'published', false))
             = coalesce((select cardinality(public.get_hidden_trek_ids()) where to_regprocedure('public.get_hidden_trek_ids()') is not null), -1),
         coalesce((select cardinality(public.get_hidden_trek_ids())::text || ' hidden trip id(s)'
                    where to_regprocedure('public.get_hidden_trek_ids()') is not null), 'function missing')
)
select check_id, description, case when ok then 'PASS' else 'FAIL' end as result, coalesce(detail, '') as detail
from checks
order by check_id;
