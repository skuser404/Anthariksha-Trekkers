-- =============================================================================
-- STEP 115V — Read-Only Verification for Announcements & Itinerary Status
-- =============================================================================
select '01_announcements_columns' as check_name,
       count(*) as cols_present,
       (count(*) = 6) as ok
from information_schema.columns
where table_schema = 'public'
  and table_name = 'announcements'
  and column_name in ('announcement_type', 'display_location', 'show_popup', 'show_right_alert', 'homepage_only', 'dismiss_hours');

select '02_treks_itinerary_status_col' as check_name,
       data_type,
       column_default,
       (data_type = 'text') as ok
from information_schema.columns
where table_schema = 'public'
  and table_name = 'treks'
  and column_name = 'itinerary_status';

select '03_itinerary_status_rpc_grants' as check_name,
       has_function_privilege('anon', 'public.admin_set_trek_itinerary_status(text,text,text)', 'EXECUTE') as anon_exec,
       has_function_privilege('authenticated', 'public.admin_set_trek_itinerary_status(text,text,text)', 'EXECUTE') as auth_exec,
       (not has_function_privilege('anon', 'public.admin_set_trek_itinerary_status(text,text,text)', 'EXECUTE')
        and has_function_privilege('authenticated', 'public.admin_set_trek_itinerary_status(text,text,text)', 'EXECUTE')) as ok;

select '04_christmas_window_is_temporary' as check_name,
       count(*) as rows_found,
       bool_and(ends_at is not null and homepage_only = true) as ok
from public.announcements
where announcement_type = 'festival' and title ilike '%Christmas%';

select '05_itinerary_advisory_present' as check_name,
       count(*) as rows_found,
       (count(*) >= 1) as ok
from public.announcements
where announcement_type = 'itinerary_advisory' and is_active = true;
