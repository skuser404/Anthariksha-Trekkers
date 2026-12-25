-- =============================================================================
-- STEP 115R — Rollback for Announcements Metadata & Per-Trek Itinerary Status
-- =============================================================================
begin;

drop function if exists public.admin_set_trek_itinerary_status(text, text, text);

delete from public.announcements
where (announcement_type = 'festival' and title ilike '%Christmas%')
   or (announcement_type = 'itinerary_advisory' and title = 'Important Itinerary Notice');

alter table public.announcements
  drop constraint if exists announcements_type_chk,
  drop constraint if exists announcements_location_chk,
  drop constraint if exists announcements_dismiss_hours_chk,
  drop constraint if exists announcements_dates_chk,
  drop column if exists announcement_type,
  drop column if exists display_location,
  drop column if exists show_popup,
  drop column if exists show_right_alert,
  drop column if exists homepage_only,
  drop column if exists dismiss_hours;

alter table public.treks
  drop constraint if exists treks_itinerary_status_chk,
  drop column if exists itinerary_status;

drop index if exists public.idx_announcements_active_window;

notify pgrst, 'reload schema';

commit;
