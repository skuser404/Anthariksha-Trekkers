-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 55_P2_RESEARCH_CATALOGUE_EXPANSION_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production without separate owner review and approval
-- DEPENDS ON     : Steps 15-17 (IAM), 23 (destinations/itineraries), 43 (trek_pricing/days),
--                  50 (catalogue_states/_can_edit_catalogue), 52 (trek_lifecycle).
-- RE-RUNNABLE    : yes (IF NOT EXISTS / CREATE OR REPLACE / ON CONFLICT DO NOTHING).
-- DATA SAFETY    : Additive only. Zero drops, zero truncates, zero deletions.
--                  Preserves all 31 existing treks (28 core + 3 Step-50 treks).
-- PURPOSE        : P2 Research Data Validation & Catalogue Expansion schema:
--   1. Canonical Country -> State -> Region -> Destination -> Trek hierarchy
--   2. Reusable adventure_activities, trip_categories links, accommodations,
--      trek_transport_options, trek_equipment_items, trek_permits
--   3. Extended trek, day-wise itinerary, FAQ (deduplicated), and separated pricing
--      provenance (reference_price_paise vs operator_cost_paise vs selling_price_paise)
--   4. Traceable Bulk Import workflow (catalogue_import_batches & rows)
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
declare
  v_treks integer;
begin
  if to_regclass('public.treks') is null
     or to_regclass('public.catalogue_states') is null
     or to_regclass('public.destinations') is null
     or to_regclass('public.trek_pricing') is null
     or to_regclass('public.trek_itinerary_days') is null
     or to_regclass('public.faqs') is null
     or to_regprocedure('public._can_edit_catalogue()') is null
     or to_regprocedure('public._can_view_catalogue_admin()') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 55): missing prerequisites from steps 23, 43, 50, or 52.';
  end if;
  select count(*) into v_treks from public.treks;
  if v_treks < 28 then
    raise exception 'ABORTED (step 55): expected at least 28 treks, found %.', v_treks;
  end if;
end $$;

create temp table _pre55_treks on commit drop as select id from public.treks;

-- ── 1. CANONICAL GEOGRAPHIC REGIONS (Country -> State -> Region -> Destination) ─
create table if not exists public.catalogue_regions (
  id text primary key
    constraint catalogue_regions_id_chk check (id ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  country_code text not null default 'in'
    constraint catalogue_regions_country_chk check (country_code ~ '^[a-z]{2,3}$'),
  country_name text not null default 'India',
  state_code text references public.catalogue_states(code) on delete set null,
  state_name text,
  slug text not null unique
    constraint catalogue_regions_slug_chk check (slug ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  name text not null
    constraint catalogue_regions_name_chk check (char_length(btrim(name)) between 2 and 120 and name !~ '[<>]'),
  geographic_belt text,
  description text,
  is_active boolean not null default true,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists catalogue_regions_geo_idx
  on public.catalogue_regions (country_code, state_code, display_order);

-- ── 2. EXTEND DESTINATIONS & TREKS (ADDITIVE, ZERO OVERWRITES) ───────────────
alter table public.destinations
  add column if not exists region_id text references public.catalogue_regions(id) on delete set null,
  add column if not exists geographic_region text,
  add column if not exists weather_considerations text,
  add column if not exists nearby_destinations text[] not null default '{}',
  add column if not exists popular_attractions text[] not null default '{}',
  add column if not exists popular_treks text[] not null default '{}',
  add column if not exists source_url text;

alter table public.treks
  add column if not exists region_id text references public.catalogue_regions(id) on delete set null,
  add column if not exists verification_status text not null default 'needs_verification',
  add column if not exists research_package_id text,
  add column if not exists source_url text,
  add column if not exists source_verified_at date,
  add column if not exists missing_fields jsonb not null default '[]'::jsonb,
  add column if not exists suitable_age_group text,
  add column if not exists fitness_requirements text,
  add column if not exists min_group_size integer,
  add column if not exists max_group_size integer,
  add column if not exists reporting_location text,
  add column if not exists refund_policy text,
  add column if not exists expansion_phase smallint;

alter table public.treks drop constraint if exists treks_verification_status_p2_chk;
alter table public.treks add constraint treks_verification_status_p2_chk
  check (verification_status in ('verified', 'needs_verification', 'missing', 'rejected', 'approved_for_publication'));

-- Existing 28 core + Gokarna NY 2027 remain untouched; mark only null expansion_phase if useful later.
create index if not exists treks_verification_phase_idx
  on public.treks (verification_status, expansion_phase, state);

-- ── 3. EXTEND DAY-WISE ITINERARIES, PRICING & FAQS ───────────────────────────
alter table public.trek_itinerary_days
  add column if not exists reporting_time text,
  add column if not exists altitude_gain_m integer,
  add column if not exists altitude_loss_m integer,
  add column if not exists trekking_hours text,
  add column if not exists overnight_location text,
  add column if not exists day_type text not null default 'trek',
  add column if not exists transportation text,
  add column if not exists optional_activities text,
  add column if not exists safety_notes text,
  add column if not exists images jsonb not null default '[]'::jsonb,
  add column if not exists verification_status text not null default 'needs_verification',
  add column if not exists source_url text;

alter table public.trek_itinerary_days drop constraint if exists trek_itinerary_days_type_chk;
alter table public.trek_itinerary_days add constraint trek_itinerary_days_type_chk
  check (day_type in ('trek', 'travel', 'acclimatisation', 'rest', 'camp', 'sightseeing'));

alter table public.trek_pricing
  add column if not exists variant_code text,
  add column if not exists inventory_type text not null default 'adult',
  add column if not exists reference_price_paise integer,
  add column if not exists operator_cost_paise integer,
  add column if not exists verification_status text not null default 'needs_verification',
  add column if not exists source_url text;

alter table public.faqs
  add column if not exists destination_id text references public.destinations(id) on delete set null,
  add column if not exists state_name text,
  add column if not exists country_name text default 'India',
  add column if not exists verification_status text not null default 'needs_verification',
  add column if not exists source_url text;

-- Prevent duplicate FAQ questions for the same trek or destination scope.
create unique index if not exists faqs_unique_question_scope_uidx
  on public.faqs (lower(btrim(question)), coalesce(trek_id, ''), coalesce(destination_id, ''));

-- ── 4. REUSABLE ACTIVITIES, CATEGORIES, ACCOMMODATION, TRANSPORT, GEAR & PERMITS
alter table public.trip_categories
  add column if not exists category_group text not null default 'tour_theme',
  add column if not exists description text,
  add column if not exists source_url text;

create table if not exists public.trek_category_links (
  trek_id text not null references public.treks(id) on delete cascade,
  category_id uuid not null references public.trip_categories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trek_id, category_id)
);

create table if not exists public.adventure_activities (
  id text primary key
    constraint adventure_activities_id_chk check (id ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  slug text not null unique
    constraint adventure_activities_slug_chk check (slug ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  name text not null
    constraint adventure_activities_name_chk check (char_length(btrim(name)) between 2 and 120 and name !~ '[<>]'),
  parent_category text not null default 'adventure',
  difficulty_tags text[] not null default '{}',
  season_tags text[] not null default '{}',
  safety_or_permit_notes text,
  verification_status text not null default 'needs_verification'
    check (verification_status in ('verified', 'needs_verification', 'missing', 'rejected', 'approved_for_publication')),
  source_url text,
  is_active boolean not null default true,
  publication_status text not null default 'draft' check (publication_status in ('draft', 'published', 'archived')),
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trek_activity_links (
  trek_id text not null references public.treks(id) on delete cascade,
  activity_id text not null references public.adventure_activities(id) on delete cascade,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (trek_id, activity_id)
);

create table if not exists public.accommodations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint accommodations_slug_chk check (slug ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  name text not null
    constraint accommodations_name_chk check (char_length(btrim(name)) between 2 and 160 and name !~ '[<>]'),
  accommodation_type text not null default 'campsite',
  sharing_basis text,
  state text,
  country text default 'India',
  details text,
  verification_status text not null default 'needs_verification'
    check (verification_status in ('verified', 'needs_verification', 'missing', 'rejected', 'approved_for_publication')),
  source_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trek_accommodations (
  trek_id text not null references public.treks(id) on delete cascade,
  accommodation_id uuid not null references public.accommodations(id) on delete cascade,
  night_count integer,
  is_included boolean not null default false,
  notes text,
  primary key (trek_id, accommodation_id)
);

create table if not exists public.trek_transport_options (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete cascade,
  transport_mode text not null,
  starting_point text,
  reporting_location text,
  pickup_points jsonb not null default '[]'::jsonb,
  drop_points jsonb not null default '[]'::jsonb,
  details text,
  is_included boolean not null default false,
  verification_status text not null default 'needs_verification'
    check (verification_status in ('verified', 'needs_verification', 'missing', 'rejected', 'approved_for_publication')),
  source_url text,
  created_at timestamptz not null default now(),
  unique (trek_id, transport_mode)
);

create table if not exists public.trek_equipment_items (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete cascade,
  item_name text not null,
  category text not null default 'gear',
  is_mandatory boolean not null default true,
  rental_available boolean not null default false,
  source_url text,
  created_at timestamptz not null default now(),
  unique (trek_id, item_name)
);

create table if not exists public.trek_permits (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete cascade,
  permit_name text not null,
  issuing_authority text,
  id_required text,
  fee_notes text,
  included_in_package boolean not null default false,
  source_url text,
  created_at timestamptz not null default now(),
  unique (trek_id, permit_name)
);

-- ── 5. TRACEABLE BULK IMPORT WORKFLOW TABLES ─────────────────────────────────
create table if not exists public.catalogue_import_batches (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  file_format text not null default 'csv' check (file_format in ('csv', 'xlsx', 'json', 'research_bundle')),
  phase text not null default 'all',
  stage text not null default 'validated'
    check (stage in ('uploaded', 'parsed', 'validated', 'previewed', 'approved', 'imported', 'verified', 'published', 'rolled_back')),
  total_rows integer not null default 0,
  valid_rows integer not null default 0,
  needs_verification_rows integer not null default 0,
  error_rows integer not null default 0,
  duplicate_rows integer not null default 0,
  checksum text,
  summary jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  approved_by uuid references auth.users(id) on delete set null,
  imported_at timestamptz,
  rolled_back_at timestamptz,
  rollback_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.catalogue_import_rows (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.catalogue_import_batches(id) on delete cascade,
  row_index integer not null,
  entity_type text not null,
  target_key text not null,
  validation_status text not null
    check (validation_status in ('VERIFIED', 'NEEDS_VERIFICATION', 'MISSING', 'REJECTED', 'APPROVED_FOR_PUBLICATION')),
  raw_data jsonb not null default '{}'::jsonb,
  normalized_data jsonb not null default '{}'::jsonb,
  errors jsonb not null default '[]'::jsonb,
  warnings jsonb not null default '[]'::jsonb,
  applied boolean not null default false,
  created_at timestamptz not null default now(),
  unique (batch_id, row_index, entity_type)
);

create index if not exists catalogue_import_rows_batch_idx
  on public.catalogue_import_rows (batch_id, validation_status, entity_type);

-- Safe rollback RPC for an imported research batch (never touches the core 31 treks; archives newly added treks)
create or replace function public.admin_rollback_import_batch(p_batch_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_batch public.catalogue_import_batches%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_ids text[];
  v_archived integer := 0;
begin
  if not public._can_edit_catalogue() then
    raise exception 'Permission denied: your role cannot roll back catalogue imports.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if v_reason is null or char_length(v_reason) < 5 or char_length(v_reason) > 300 or v_reason ~ '[<>]' then
    raise exception 'Provide a plain-text rollback reason (5-300 characters).' using errcode = '22023';
  end if;

  select * into v_batch from public.catalogue_import_batches where id = p_batch_id for update;
  if not found then
    raise exception 'Import batch not found.' using errcode = 'P0002';
  end if;
  if v_batch.stage = 'rolled_back' then
    return jsonb_build_object('ok', true, 'already_rolled_back', true);
  end if;

  select coalesce(array_agg(distinct r.target_key), '{}') into v_ids
  from public.catalogue_import_rows r
  where r.batch_id = p_batch_id and r.entity_type = 'trek' and r.applied = true;

  if cardinality(v_ids) > 0 then
    update public.treks
    set publication_status = 'archived', is_active = false, is_open = false, bookable = false
    where id = any(v_ids)
      and research_package_id is not null;
    get diagnostics v_archived = row_count;
  end if;

  update public.catalogue_import_batches
  set stage = 'rolled_back', rolled_back_at = now(), rollback_reason = v_reason, updated_at = now()
  where id = p_batch_id;

  perform public._audit('catalogue.import_rollback', 'catalogue_import_batches', p_batch_id::text, 'success',
    jsonb_build_object('archived_treks', v_archived, 'reason', v_reason));

  return jsonb_build_object('ok', true, 'archived_treks', v_archived);
end;
$$;

-- ── 6. RLS & LEAST-PRIVILEGE GRANTS ──────────────────────────────────────────
do $$
declare
  t text;
begin
  -- Public-readable lookup & link tables (read-only filtered; editor write)
  foreach t in array array[
    'catalogue_regions', 'trek_category_links', 'adventure_activities',
    'trek_activity_links', 'accommodations', 'trek_accommodations',
    'trek_transport_options', 'trek_equipment_items', 'trek_permits'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_public_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_delete', t);

    if t = 'adventure_activities' then
      execute format('create policy %I on public.%I for select to anon, authenticated using (is_active and publication_status = ''published'')', t || '_public_read', t);
    elsif t = 'catalogue_regions' or t = 'accommodations' then
      execute format('create policy %I on public.%I for select to anon, authenticated using (is_active)', t || '_public_read', t);
    else
      execute format('create policy %I on public.%I for select to anon, authenticated using (exists (select 1 from public.treks tr where tr.id = trek_id and tr.is_active and tr.publication_status = ''published''))', t || '_public_read', t);
    end if;

    execute format('create policy %I on public.%I for select to authenticated using (public._can_view_catalogue_admin())', t || '_admin_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public._can_edit_catalogue())', t || '_admin_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public._can_edit_catalogue()) with check (public._can_edit_catalogue())', t || '_admin_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public._can_edit_catalogue())', t || '_admin_delete', t);

    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select on table public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;

  -- Admin-only import batch & row tables (never exposed to anon)
  foreach t in array array['catalogue_import_batches', 'catalogue_import_rows'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_delete', t);

    execute format('create policy %I on public.%I for select to authenticated using (public._can_view_catalogue_admin())', t || '_admin_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public._can_edit_catalogue())', t || '_admin_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (public._can_edit_catalogue()) with check (public._can_edit_catalogue())', t || '_admin_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public._can_edit_catalogue())', t || '_admin_delete', t);

    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

revoke all on function public.admin_rollback_import_batch(uuid, text) from public, anon;
grant execute on function public.admin_rollback_import_batch(uuid, text) to authenticated, service_role;

-- ── 7. POST-CONDITIONS ───────────────────────────────────────────────────────
do $$
declare
  v_missing integer;
begin
  select count(*) into v_missing from _pre55_treks p where not exists (select 1 from public.treks t where t.id = p.id);
  if v_missing > 0 then
    raise exception 'ABORTED (step 55): % existing trek(s) missing.', v_missing;
  end if;
  if exists (select 1 from pg_class c where c.relnamespace = 'public'::regnamespace
                and c.relname in ('catalogue_regions','adventure_activities','accommodations','catalogue_import_batches','catalogue_import_rows')
                and not c.relrowsecurity) then
    raise exception 'ABORTED (step 55): new table lacks RLS.';
  end if;
  if has_table_privilege('anon', 'public.catalogue_import_batches', 'SELECT')
     or has_table_privilege('anon', 'public.catalogue_import_rows', 'SELECT') then
    raise exception 'ABORTED (step 55): import audit tables readable by anon.';
  end if;
  raise notice 'STEP55_P2_MIGRATION_COMMITTED.';
end $$;

commit;
