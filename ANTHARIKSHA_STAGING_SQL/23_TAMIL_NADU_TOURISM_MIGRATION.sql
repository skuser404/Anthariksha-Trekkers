-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 23_TAMIL_NADU_TOURISM_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- DEPENDS ON     : Steps 01–22 (reuses destinations, planning_requests, treks = 28,
--                  audit_log, admin_mfa_satisfied(), has_admin_role(), and
--                  optionally Step 15–17 has_admin_permission('cms', ...)).
-- PURPOSE        :
--   1. Extends `public.destinations` additively with Tamil Nadu metadata columns
--      without creating a duplicate destinations table or modifying the 28 treks.
--   2. Creates 7 normalized tourism tables matching the frontend & admin schema:
--        - public.destination_images (mandatory photographer, licence, attribution)
--        - public.destination_sources (verified source URLs & verification dates)
--        - public.itineraries (multi-stop Tamil Nadu routes, pricing = coming_soon)
--        - public.itinerary_days
--        - public.itinerary_stops
--        - public.route_segments
--        - public.itinerary_sources
--   3. Extends `public.planning_requests` additively (`state_code`, `destination_slug`,
--      `itinerary_slug`, `enquiry_source`) preserving Step 09 column-scoped anon INSERT.
--   4. Enforces least-privilege explicit grants, RBAC/IAM split RLS policies,
--      server-only `audit_log` triggers, and AAL2 MFA-gated `approve_tourism_content()`.
-- ROLLBACK       : Manual rollback block at end of file.
-- ============================================================================

begin;

-- ── 0. FAIL-CLOSED PREFLIGHT ─────────────────────────────────────────────────
do $$
declare
  v_missing text;
  v_treks integer;
begin
  select string_agg(t, ', ') into v_missing
  from unnest(array['destinations', 'planning_requests', 'audit_log', 'admin_role_assignments', 'treks']) t
  where to_regclass('public.' || t) is null;
  if v_missing is not null then
    raise exception 'ABORTED (step 23, zero changes): missing prerequisite table(s): %.', v_missing;
  end if;

  if to_regprocedure('public.has_admin_role(text[])') is null
     or to_regprocedure('public.admin_mfa_satisfied()') is null then
    raise exception 'ABORTED (step 23, zero changes): Stage 6 / Step 11 auth functions missing.';
  end if;

  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'ABORTED (step 23, zero changes): unexpected public.treks count (%).', v_treks;
  end if;
  perform set_config('anth.step23_pre_trek_count', v_treks::text, true);
end $$;

-- ── 0B. RBAC + STEP 15 IAM PERMISSION BRIDGE HELPERS ─────────────────────────
create or replace function public.fn_can_edit_tourism_cms()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_has_perm boolean := false;
begin
  if auth.uid() is null then return false; end if;
  if public.has_admin_role(array['super_admin', 'content_admin']) then
    return true;
  end if;
  if to_regprocedure('public.has_admin_permission(text,text)') is not null then
    execute 'select public.has_admin_permission($1, $2)' into v_has_perm using 'cms', 'edit';
    return coalesce(v_has_perm, false);
  end if;
  return false;
end;
$$;

create or replace function public.fn_can_publish_tourism_cms()
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_has_perm boolean := false;
begin
  if auth.uid() is null then return false; end if;
  if public.has_admin_role(array['super_admin', 'content_admin']) then
    return true;
  end if;
  if to_regprocedure('public.has_admin_permission(text,text)') is not null then
    execute 'select public.has_admin_permission($1, $2)' into v_has_perm using 'cms', 'publish';
    return coalesce(v_has_perm, false);
  end if;
  return false;
end;
$$;

revoke all on function public.fn_can_edit_tourism_cms() from public;
grant execute on function public.fn_can_edit_tourism_cms() to authenticated;
revoke all on function public.fn_can_publish_tourism_cms() from public;
grant execute on function public.fn_can_publish_tourism_cms() to authenticated;

-- ── 1. REUSE & EXTEND `public.destinations` ADDITIVELY ───────────────────────
alter table public.destinations
  add column if not exists state_code text,
  add column if not exists state_name text default 'Tamil Nadu',
  add column if not exists district text,
  add column if not exists primary_category text,
  add column if not exists categories text[] not null default '{}',
  add column if not exists highlights text[] not null default '{}',
  add column if not exists things_to_do text[] not null default '{}',
  add column if not exists recommended_duration text,
  add column if not exists official_timings text,
  add column if not exists entry_fee_notes text,
  add column if not exists nearest_railway_station text,
  add column if not exists nearest_airport text,
  add column if not exists road_connectivity text,
  add column if not exists trek_difficulty text,
  add column if not exists permit_requirements text,
  add column if not exists safety_advisory text,
  add column if not exists local_etiquette text,
  add column if not exists latitude numeric(9, 6),
  add column if not exists longitude numeric(9, 6),
  add column if not exists map_query text,
  add column if not exists verification_status text not null default 'needs_verification',
  add column if not exists last_verified_at date,
  add column if not exists pricing_status text not null default 'coming_soon',
  add column if not exists booking_enabled boolean not null default false,
  add column if not exists approved_by uuid references auth.users(id) on delete set null,
  add column if not exists approved_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'destinations_verification_status_chk') then
    alter table public.destinations
      add constraint destinations_verification_status_chk
      check (verification_status in ('verified', 'needs_verification', 'unverified'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'destinations_pricing_status_chk') then
    alter table public.destinations
      add constraint destinations_pricing_status_chk
      check (pricing_status in ('coming_soon', 'enquiry_only', 'booking_open', 'temporarily_unavailable'));
  end if;
end $$;

create index if not exists destinations_state_pub_idx
  on public.destinations (state_code, publication_status, display_order)
  where state_code is not null;
create index if not exists destinations_district_idx
  on public.destinations (district)
  where district is not null;

-- Seed Tamil Nadu state geography node without overwriting existing rows
insert into public.destinations (
  id, slug, name, region, state_code, state_name, country_code, parent_id, place_type, scope,
  short_description, verification_status, publication_status, pricing_status, booking_enabled, display_order
) values (
  'in-tn', 'tamil-nadu', 'Tamil Nadu', 'Tamil Nadu', 'TN', 'Tamil Nadu', 'in', null, 'region', 'domestic',
  'Hill stations, Western & Eastern Ghats trails, UNESCO Pallava & Chola monuments, waterfalls, mangrove backwaters, and coastal retreats across Tamil Nadu.',
  'verified', 'published', 'coming_soon', false, 20
) on conflict (id) do nothing;

-- ── 2. COPYRIGHT-SAFE DESTINATION IMAGES & VERIFIED SOURCES ──────────────────
create table if not exists public.destination_images (
  id text primary key default gen_random_uuid()::text,
  destination_id text not null references public.destinations(id) on delete cascade,
  image_url text not null check (image_url ~ '^https://'),
  source_page_url text not null check (source_page_url ~ '^https?://'),
  source_provider text not null default 'Wikimedia Commons',
  photographer text not null check (char_length(btrim(photographer)) >= 2),
  licence_name text not null check (char_length(btrim(licence_name)) >= 2),
  licence_url text not null check (licence_url ~ '^https?://'),
  attribution_text text not null check (char_length(btrim(attribution_text)) >= 4),
  caption text,
  alt_text text not null check (char_length(btrim(alt_text)) >= 3),
  width integer,
  height integer,
  is_primary boolean not null default false,
  is_verified_copyright_safe boolean not null default true,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists destination_images_dest_idx
  on public.destination_images (destination_id, display_order);

alter table public.destination_images enable row level security;

drop policy if exists destination_images_public_read on public.destination_images;
create policy destination_images_public_read on public.destination_images
  for select using (
    is_verified_copyright_safe = true
    and exists (
      select 1 from public.destinations d
      where d.id = destination_images.destination_id and d.publication_status = 'published'
    )
  );

drop policy if exists destination_images_admin_select on public.destination_images;
create policy destination_images_admin_select on public.destination_images
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists destination_images_admin_write on public.destination_images;
create policy destination_images_admin_write on public.destination_images
  for all to authenticated
  using (public.fn_can_edit_tourism_cms())
  with check (public.fn_can_edit_tourism_cms());

create table if not exists public.destination_sources (
  id text primary key default gen_random_uuid()::text,
  destination_id text not null references public.destinations(id) on delete cascade,
  title text not null,
  organization text not null,
  url text not null check (url ~ '^https?://'),
  source_type text not null default 'official_portal',
  verified_at date not null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists destination_sources_dest_idx
  on public.destination_sources (destination_id);

alter table public.destination_sources enable row level security;

drop policy if exists destination_sources_public_read on public.destination_sources;
create policy destination_sources_public_read on public.destination_sources
  for select using (
    exists (
      select 1 from public.destinations d
      where d.id = destination_sources.destination_id and d.publication_status = 'published'
    )
  );

drop policy if exists destination_sources_admin_select on public.destination_sources;
create policy destination_sources_admin_select on public.destination_sources
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists destination_sources_admin_write on public.destination_sources;
create policy destination_sources_admin_write on public.destination_sources
  for all to authenticated
  using (public.fn_can_edit_tourism_cms())
  with check (public.fn_can_edit_tourism_cms());

-- ── 3. STATE TOURISM ITINERARIES, DAYS, STOPS, ROUTES & SOURCES ──────────────
create table if not exists public.itineraries (
  id text primary key default gen_random_uuid()::text,
  slug text not null unique,
  state_code text not null default 'TN',
  title text not null check (char_length(btrim(title)) between 4 and 180),
  subtitle text,
  theme text not null,
  difficulty text not null default 'Easy',
  duration_days integer not null check (duration_days between 1 and 30),
  duration_nights integer not null default 0 check (duration_nights between 0 and 29),
  starting_point text not null,
  ending_point text not null,
  total_distance_km_estimate integer check (total_distance_km_estimate is null or total_distance_km_estimate >= 0),
  total_duration_estimate text,
  best_season text,
  ideal_for text[] not null default '{}',
  primary_destination_slug text,
  overview text not null,
  highlights text[] not null default '{}',
  route_maps_url text check (route_maps_url is null or route_maps_url ~ '^https://(www\.)?google\.com/maps/'),
  pricing_status text not null default 'coming_soon'
    check (pricing_status in ('coming_soon', 'enquiry_only', 'booking_open', 'temporarily_unavailable')),
  booking_enabled boolean not null default false,
  verification_status text not null default 'verified'
    check (verification_status in ('verified', 'needs_verification', 'unverified')),
  last_verified_at date,
  publication_status text not null default 'draft' check (publication_status in ('draft', 'published', 'archived')),
  featured boolean not null default false,
  display_order integer not null default 100,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists itineraries_state_pub_idx
  on public.itineraries (state_code, publication_status, display_order);

alter table public.itineraries enable row level security;

drop policy if exists itineraries_public_read on public.itineraries;
create policy itineraries_public_read on public.itineraries
  for select using (publication_status = 'published');

drop policy if exists itineraries_admin_select on public.itineraries;
create policy itineraries_admin_select on public.itineraries
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists itineraries_admin_write on public.itineraries;
create policy itineraries_admin_write on public.itineraries
  for all to authenticated
  using (public.fn_can_edit_tourism_cms())
  with check (public.fn_can_edit_tourism_cms());

create table if not exists public.itinerary_days (
  id text primary key default gen_random_uuid()::text,
  itinerary_id text not null references public.itineraries(id) on delete cascade,
  day_number integer not null check (day_number between 1 and 30),
  title text not null,
  overnight_location text not null,
  day_summary text,
  distance_km_estimate integer check (distance_km_estimate is null or distance_km_estimate >= 0),
  drive_time_estimate text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint itinerary_days_unique_day unique (itinerary_id, day_number)
);

create index if not exists itinerary_days_itinerary_idx
  on public.itinerary_days (itinerary_id, day_number);

alter table public.itinerary_days enable row level security;

drop policy if exists itinerary_days_public_read on public.itinerary_days;
create policy itinerary_days_public_read on public.itinerary_days
  for select using (
    exists (select 1 from public.itineraries i where i.id = itinerary_days.itinerary_id and i.publication_status = 'published')
  );

drop policy if exists itinerary_days_admin_select on public.itinerary_days;
create policy itinerary_days_admin_select on public.itinerary_days
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists itinerary_days_admin_write on public.itinerary_days;
create policy itinerary_days_admin_write on public.itinerary_days
  for all to authenticated
  using (public.fn_can_edit_tourism_cms())
  with check (public.fn_can_edit_tourism_cms());

create table if not exists public.itinerary_stops (
  id text primary key default gen_random_uuid()::text,
  itinerary_day_id text not null references public.itinerary_days(id) on delete cascade,
  stop_order integer not null check (stop_order >= 1),
  destination_slug text,
  stop_name text not null,
  stop_category text,
  arrival_note text,
  duration_note text,
  activity_summary text,
  map_query text,
  created_at timestamptz not null default now(),
  constraint itinerary_stops_unique_order unique (itinerary_day_id, stop_order)
);

create index if not exists itinerary_stops_day_idx
  on public.itinerary_stops (itinerary_day_id, stop_order);

alter table public.itinerary_stops enable row level security;

drop policy if exists itinerary_stops_public_read on public.itinerary_stops;
create policy itinerary_stops_public_read on public.itinerary_stops
  for select using (
    exists (
      select 1 from public.itinerary_days d
      join public.itineraries i on i.id = d.itinerary_id
      where d.id = itinerary_stops.itinerary_day_id and i.publication_status = 'published'
    )
  );

drop policy if exists itinerary_stops_admin_select on public.itinerary_stops;
create policy itinerary_stops_admin_select on public.itinerary_stops
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists itinerary_stops_admin_write on public.itinerary_stops;
create policy itinerary_stops_admin_write on public.itinerary_stops
  for all to authenticated
  using (public.fn_can_edit_tourism_cms())
  with check (public.fn_can_edit_tourism_cms());

create table if not exists public.route_segments (
  id text primary key default gen_random_uuid()::text,
  itinerary_id text not null references public.itineraries(id) on delete cascade,
  segment_order integer not null check (segment_order >= 1),
  from_label text not null,
  to_label text not null,
  distance_km_estimate integer check (distance_km_estimate is null or distance_km_estimate >= 0),
  duration_estimate text,
  road_highway text,
  route_notes text,
  created_at timestamptz not null default now(),
  constraint route_segments_unique_order unique (itinerary_id, segment_order)
);

create index if not exists route_segments_itinerary_idx
  on public.route_segments (itinerary_id, segment_order);

alter table public.route_segments enable row level security;

drop policy if exists route_segments_public_read on public.route_segments;
create policy route_segments_public_read on public.route_segments
  for select using (
    exists (select 1 from public.itineraries i where i.id = route_segments.itinerary_id and i.publication_status = 'published')
  );

drop policy if exists route_segments_admin_select on public.route_segments;
create policy route_segments_admin_select on public.route_segments
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists route_segments_admin_write on public.route_segments;
create policy route_segments_admin_write on public.route_segments
  for all to authenticated
  using (public.fn_can_edit_tourism_cms())
  with check (public.fn_can_edit_tourism_cms());

create table if not exists public.itinerary_sources (
  id text primary key default gen_random_uuid()::text,
  itinerary_id text not null references public.itineraries(id) on delete cascade,
  title text not null,
  organization text not null,
  url text not null check (url ~ '^https?://'),
  source_type text not null default 'research_reference',
  verified_at date not null,
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists itinerary_sources_itinerary_idx
  on public.itinerary_sources (itinerary_id);

alter table public.itinerary_sources enable row level security;

drop policy if exists itinerary_sources_public_read on public.itinerary_sources;
create policy itinerary_sources_public_read on public.itinerary_sources
  for select using (
    exists (select 1 from public.itineraries i where i.id = itinerary_sources.itinerary_id and i.publication_status = 'published')
  );

drop policy if exists itinerary_sources_admin_select on public.itinerary_sources;
create policy itinerary_sources_admin_select on public.itinerary_sources
  for select to authenticated using (public.has_admin_role(null));

drop policy if exists itinerary_sources_admin_write on public.itinerary_sources;
create policy itinerary_sources_admin_write on public.itinerary_sources
  for all to authenticated
  using (public.fn_can_edit_tourism_cms())
  with check (public.fn_can_edit_tourism_cms());

-- ── 4. REUSE `public.planning_requests` FOR TOURISM ENQUIRIES ────────────────
alter table public.planning_requests
  add column if not exists state_code text,
  add column if not exists destination_slug text,
  add column if not exists itinerary_slug text,
  add column if not exists enquiry_source text;

-- Maintain Step 09 column-scoped anon INSERT boundary (never grant status/id/created_at)
grant insert (state_code, destination_slug, itinerary_slug, enquiry_source)
  on table public.planning_requests to anon;

-- ── 5. EXPLICIT GRANTS (Step 09 removed default grants) ───────────────────────
do $$
declare
  v_tbl text;
begin
  foreach v_tbl in array array[
    'destination_images', 'destination_sources',
    'itineraries', 'itinerary_days', 'itinerary_stops',
    'route_segments', 'itinerary_sources'
  ] loop
    execute format('revoke all on table public.%I from public, anon, authenticated', v_tbl);
    execute format('grant select on table public.%I to anon', v_tbl);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', v_tbl);
    execute format('grant all on table public.%I to postgres, service_role', v_tbl);
  end loop;
end $$;

-- ── 6. SERVER-SIDE AUDIT TRIGGERS & MFA-GATED APPROVAL RPC ───────────────────
create or replace function public.fn_tourism_content_audit()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row record;
  v_action text;
begin
  if tg_op = 'DELETE' then
    v_row := old;
    v_action := tg_table_name || '_deleted';
  elsif tg_op = 'INSERT' then
    v_row := new;
    v_action := tg_table_name || '_created';
  else
    v_row := new;
    v_action := tg_table_name || '_updated';
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    auth.uid(),
    v_action,
    tg_table_name,
    v_row.id::text,
    jsonb_build_object(
      'publication_status', case when tg_op <> 'DELETE' then to_jsonb(v_row) -> 'publication_status' end,
      'pricing_status', case when tg_op <> 'DELETE' then to_jsonb(v_row) -> 'pricing_status' end
    )
  );
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

revoke all on function public.fn_tourism_content_audit() from public, anon, authenticated;

drop trigger if exists trg_destinations_audit on public.destinations;
create trigger trg_destinations_audit
  after insert or update or delete on public.destinations
  for each row execute function public.fn_tourism_content_audit();

drop trigger if exists trg_itineraries_audit on public.itineraries;
create trigger trg_itineraries_audit
  after insert or update or delete on public.itineraries
  for each row execute function public.fn_tourism_content_audit();

drop trigger if exists trg_destination_images_audit on public.destination_images;
create trigger trg_destination_images_audit
  after insert or update or delete on public.destination_images
  for each row execute function public.fn_tourism_content_audit();

create or replace function public.approve_tourism_content(
  p_entity_type text,
  p_entity_id text,
  p_decision text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_decision text := lower(btrim(coalesce(p_decision, '')));
  v_type text := lower(btrim(coalesce(p_entity_type, '')));
  v_count integer := 0;
begin
  if v_uid is null or not public.fn_can_publish_tourism_cms() then
    raise exception 'Permission denied: tourism content approval requires publish permission (super_admin/content_admin).' using errcode = '42501';
  end if;
  if not public.admin_mfa_satisfied() then
    raise exception 'MFA verification (aal2) is required to approve or publish tourism content.' using errcode = '42501';
  end if;
  if v_type not in ('destination', 'itinerary') then
    raise exception 'Unsupported tourism entity_type.' using errcode = '22023';
  end if;
  if v_decision not in ('publish', 'unpublish', 'archive', 'approve') then
    raise exception 'Unsupported approval decision.' using errcode = '22023';
  end if;

  if v_type = 'destination' then
    update public.destinations
    set publication_status = case
          when v_decision in ('publish', 'approve') then 'published'
          when v_decision = 'unpublish' then 'draft'
          else 'archived'
        end,
        approved_by = case when v_decision in ('publish', 'approve') then v_uid else approved_by end,
        approved_at = case when v_decision in ('publish', 'approve') then now() else approved_at end,
        updated_at = now()
    where id = p_entity_id;
    get diagnostics v_count = row_count;
  else
    update public.itineraries
    set publication_status = case
          when v_decision in ('publish', 'approve') then 'published'
          when v_decision = 'unpublish' then 'draft'
          else 'archived'
        end,
        approved_by = case when v_decision in ('publish', 'approve') then v_uid else approved_by end,
        approved_at = case when v_decision in ('publish', 'approve') then now() else approved_at end,
        updated_at = now()
    where id = p_entity_id;
    get diagnostics v_count = row_count;
  end if;

  if v_count = 0 then
    raise exception 'Target % % not found.', v_type, p_entity_id using errcode = 'P0002';
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (v_uid, 'tourism_' || v_decision, v_type, p_entity_id, jsonb_build_object('reason', p_reason));

  return jsonb_build_object('ok', true, 'entity_type', v_type, 'entity_id', p_entity_id, 'decision', v_decision);
end;
$$;

revoke all on function public.approve_tourism_content(text, text, text, text) from public, anon;
grant execute on function public.approve_tourism_content(text, text, text, text) to authenticated;

-- ── 7. POST-CONDITIONS (abort on mismatch) ───────────────────────────────────
do $$
declare
  v_pre integer := coalesce(nullif(current_setting('anth.step23_pre_trek_count', true), ''), '0')::integer;
  v_post integer;
  v_bad text;
begin
  select count(*) into v_post from public.treks;
  if v_post <> v_pre then
    raise exception 'ABORTED (step 23): public.treks count changed (% -> %).', v_pre, v_post;
  end if;

  select string_agg(t, ', ') into v_bad
  from unnest(array[
    'destination_images', 'destination_sources',
    'itineraries', 'itinerary_days', 'itinerary_stops',
    'route_segments', 'itinerary_sources'
  ]) t
  left join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = t and c.relkind = 'r'
  where c.oid is null or c.relrowsecurity is not true
     or has_table_privilege('anon', 'public.' || t, 'INSERT')
     or has_table_privilege('anon', 'public.' || t, 'UPDATE')
     or has_table_privilege('anon', 'public.' || t, 'DELETE');

  if v_bad is not null then
    raise exception 'ABORTED (step 23): RLS or anon privilege check failed on: %.', v_bad;
  end if;

  if has_column_privilege('anon', 'public.planning_requests', 'status', 'INSERT') then
    raise exception 'ABORTED (step 23): anon can INSERT planning_requests.status.';
  end if;

  raise notice 'STEP23_MIGRATION_COMMITTED (Tamil Nadu schema extended + 7 tourism tables + planning_requests reuse + 28 treks intact).';
end $$;

commit;

-- ============================================================================
-- ROLLBACK (manual — Staging only; preserves treks, bookings, users, and prior destinations):
--   drop trigger if exists trg_destinations_audit on public.destinations;
--   drop trigger if exists trg_itineraries_audit on public.itineraries;
--   drop trigger if exists trg_destination_images_audit on public.destination_images;
--   drop function if exists public.approve_tourism_content(text, text, text, text),
--     public.fn_tourism_content_audit(),
--     public.fn_can_edit_tourism_cms(),
--     public.fn_can_publish_tourism_cms();
--   drop table if exists public.itinerary_sources, public.route_segments,
--     public.itinerary_stops, public.itinerary_days, public.itineraries,
--     public.destination_sources, public.destination_images;
--   delete from public.destinations where state_code = 'TN' and id <> 'in-tn';
-- ============================================================================
