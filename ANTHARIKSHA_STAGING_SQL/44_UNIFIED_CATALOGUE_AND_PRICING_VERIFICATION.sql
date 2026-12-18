-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION — modifies nothing
-- SCRIPT         : 44_UNIFIED_CATALOGUE_AND_PRICING_VERIFICATION.sql
-- TARGET         : Staging (uygidabjpzbcmmgwnrku) after Step 43
-- ============================================================================

with checks as (
  select '01_treks_28_plus_preserved'::text as check_name,
    (select count(*) >= 28 from public.treks) as passed,
    (select count(*)::text from public.treks) as detail
  union all
  select '02_treks_unified_columns_present',
    (select count(*) = 8 from information_schema.columns
      where table_schema = 'public' and table_name = 'treks'
        and column_name in ('country','state','district','experience_category','bookable','availability_status','price_unit','currency')),
    (select string_agg(column_name, ',' order by column_name) from information_schema.columns
      where table_schema = 'public' and table_name = 'treks'
        and column_name in ('country','state','district','experience_category','bookable','availability_status','price_unit','currency'))
  union all
  select '03_trek_pricing_supports_3_statuses',
    exists (
      select 1 from pg_constraint
       where conrelid = 'public.trek_pricing'::regclass
         and conname = 'trek_pricing_availability_status_check'
         and pg_get_constraintdef(oid) ~ 'closed'
         and pg_get_constraintdef(oid) ~ 'coming_soon'
    ),
    (select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.trek_pricing'::regclass and conname = 'trek_pricing_availability_status_check')
  union all
  select '04_trek_pricing_history_rls_zero_anon',
    exists (select 1 from pg_tables where schemaname='public' and tablename='trek_pricing_history' and rowsecurity)
    and not exists (select 1 from information_schema.role_table_grants where table_schema='public' and table_name='trek_pricing_history' and grantee='anon'),
    'rls=true anon_grants=0'
  union all
  select '05_admin_save_trek_pricing_secdef_pinned',
    exists (
      select 1 from pg_proc
       where pronamespace = 'public'::regnamespace
         and proname = 'admin_save_trek_pricing'
         and prosecdef = true
         and array_to_string(proconfig, ',') ~ 'search_path=pg_catalog, pg_temp'
    ),
    'secdef+search_path'
  union all
  select '06_closed_and_coming_soon_blocked_in_booking_rpcs',
    (select pg_get_functiondef(oid) ~ 'bookings_closed' from pg_proc where pronamespace='public'::regnamespace and proname='preview_booking_pricing')
    and (select pg_get_functiondef(oid) ~ 'coming_soon' from pg_proc where pronamespace='public'::regnamespace and proname='customer_submit_booking_enquiry'),
    'preview+enquiry guarded'
)
select check_name, case when passed then 'PASS' else 'FAIL' end as status, detail
from checks
order by check_name;
