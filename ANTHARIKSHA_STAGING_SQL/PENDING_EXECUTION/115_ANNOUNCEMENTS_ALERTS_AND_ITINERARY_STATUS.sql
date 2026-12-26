-- =============================================================================
-- STEP 115 — Reusable Announcements Metadata & Per-Trek Itinerary Status
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- DEPENDS ON    : public.announcements (v6/v7), public.treks, admin helpers.
-- VERIFY        : 115V_ANNOUNCEMENTS_ALERTS_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/115R_ANNOUNCEMENTS_ALERTS_ROLLBACK.sql
--
-- PURPOSE (reuses existing tables — ZERO duplicate tables created):
--   1. Adds optional Phase 13 metadata columns to public.announcements:
--      announcement_type, display_location, show_popup, show_right_alert,
--      homepage_only, dismiss_hours.
--   2. Adds itinerary_status to public.treks:
--      'tentative' (default) | 'under_review' | 'confirmed' | 'updated'.
--      Never claims confirmed unless explicitly set by authorized ops/admin.
--   3. Adds MFA-enforced RPC public.admin_set_trek_itinerary_status().
--   4. Seeds idempotent temporary Christmas 2026 announcement (expires
--      2026-12-27T00:00:00+05:30) and persistent Itinerary Advisory row.
-- =============================================================================

begin;

-- 0. Staging identity gate (7-marker Production abort)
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
    raise exception 'ABORTED (step 115, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
  if pg_catalog.to_regclass('public.announcements') is null or pg_catalog.to_regclass('public.treks') is null then
    raise exception 'ABORTED (step 115, zero changes): public.announcements or public.treks missing.';
  end if;
end $$;

-- 1. Extend existing public.announcements (idempotent, backward-compatible defaults)
alter table public.announcements
  add column if not exists announcement_type text not null default 'general',
  add column if not exists display_location text not null default 'homepage',
  add column if not exists show_popup boolean not null default false,
  add column if not exists show_right_alert boolean not null default true,
  add column if not exists homepage_only boolean not null default true,
  add column if not exists dismiss_hours integer not null default 24;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'announcements_type_chk') then
    alter table public.announcements
      add constraint announcements_type_chk
      check (announcement_type in ('festival', 'general', 'itinerary_advisory', 'operational'));
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'announcements_location_chk') then
    alter table public.announcements
      add constraint announcements_location_chk
      check (display_location in ('homepage', 'all_public'));
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'announcements_dismiss_hours_chk') then
    alter table public.announcements
      add constraint announcements_dismiss_hours_chk
      check (dismiss_hours between 1 and 720);
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'announcements_dates_chk') then
    alter table public.announcements
      add constraint announcements_dates_chk
      check (ends_at is null or starts_at is null or ends_at > starts_at);
  end if;
end $$;

create index if not exists idx_announcements_active_window
  on public.announcements (is_active, display_order, ends_at);

-- 2. Extend public.treks with explicit ops-controlled itinerary_status
alter table public.treks
  add column if not exists itinerary_status text not null default 'tentative';

do $$
begin
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'treks_itinerary_status_chk') then
    alter table public.treks
      add constraint treks_itinerary_status_chk
      check (itinerary_status in ('tentative', 'under_review', 'confirmed', 'updated'));
  end if;
end $$;

-- 3. Admin-only audited RPC to update per-trek itinerary status
create or replace function public.admin_set_trek_itinerary_status(
  p_trek_id text,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_prev text;
begin
  if v_uid is null or not public.has_admin_permission('treks', 'edit') then
    raise exception 'Permission denied: treks.edit is required.' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required.' using errcode = '42501';
  end if;
  if v_status not in ('tentative', 'under_review', 'confirmed', 'updated') then
    raise exception 'Invalid itinerary status: %', v_status using errcode = '22023';
  end if;

  select itinerary_status into v_prev from public.treks where id = p_trek_id for update;
  if not found then
    raise exception 'Trek not found.' using errcode = 'P0002';
  end if;

  update public.treks
  set itinerary_status = v_status
  where id = p_trek_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    v_uid,
    'trek_itinerary_status_changed',
    'treks',
    p_trek_id,
    pg_catalog.jsonb_build_object(
      'previous_status', v_prev,
      'new_status', v_status,
      'reason', nullif(btrim(coalesce(p_reason, '')), '')
    )
  );

  return pg_catalog.jsonb_build_object('ok', true, 'trek_id', p_trek_id, 'itinerary_status', v_status);
end;
$$;

revoke all on function public.admin_set_trek_itinerary_status(text, text, text) from public, anon;
grant execute on function public.admin_set_trek_itinerary_status(text, text, text) to authenticated;

-- 4. Idempotent seed rows: temporary Christmas 2026 + separate Itinerary Advisory
insert into public.announcements (
  title, body, link_url, link_label, tone, display_as, is_active,
  starts_at, ends_at, display_order, announcement_type, display_location,
  show_popup, show_right_alert, homepage_only, dismiss_hours
)
select
  'Merry Christmas!',
  'Wishing our trekking family joyful trails, misty mornings, starry campfires, and safe adventures through the new year.',
  '/offers',
  'View Seasonal Treks',
  'success',
  'popup',
  true,
  '2026-12-24T00:00:00+05:30'::timestamptz,
  '2026-12-27T00:00:00+05:30'::timestamptz,
  10,
  'festival',
  'homepage',
  true,
  true,
  true,
  24
where not exists (
  select 1 from public.announcements where announcement_type = 'festival' and title ilike '%Christmas%'
);

insert into public.announcements (
  title, body, link_url, link_label, tone, display_as, is_active,
  starts_at, ends_at, display_order, announcement_type, display_location,
  show_popup, show_right_alert, homepage_only, dismiss_hours
)
select
  'Important Itinerary Notice',
  'Please note that the itinerary displayed on this website is provided for planning purposes and may be subject to changes based on weather conditions, local permissions, safety requirements and operational arrangements. Final itinerary details will be communicated and confirmed by the Anthariksha Trekkers team before the trek.',
  '/experiences',
  'Browse All Treks',
  'warning',
  'banner',
  true,
  null,
  null,
  20,
  'itinerary_advisory',
  'homepage',
  false,
  true,
  true,
  24
where not exists (
  select 1 from public.announcements where announcement_type = 'itinerary_advisory'
);

notify pgrst, 'reload schema';

commit;
