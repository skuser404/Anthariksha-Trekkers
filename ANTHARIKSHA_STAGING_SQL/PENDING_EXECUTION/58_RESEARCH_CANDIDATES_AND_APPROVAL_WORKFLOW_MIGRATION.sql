-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 58_RESEARCH_CANDIDATES_AND_APPROVAL_WORKFLOW_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- NEVER RUN ON   : Production without separate owner review and approval.
-- DEPENDS ON     : Steps 15–17 (IAM: _require_admin_step_up, _audit), 50 (_can_edit_catalogue,
--                  _can_view_catalogue_admin), 52 (trek_lifecycle).
-- RE-RUNNABLE    : yes (IF NOT EXISTS / CREATE OR REPLACE). Rollback: 58R.
-- DATA SAFETY    : Additive only. No existing row is read for change, updated or deleted.
--
-- WHY (owner rule, 2026-12-15): research data must be kept APART from the approved catalogue.
--   * Research lives in its own tables (research_*), never in public.treks.
--   * Only facts and provenance are stored: name, place, district, difficulty, duration,
--     distance, altitude, season, source URL. No competitor descriptions, itineraries, FAQs,
--     cancellation or refund wording are accepted (the import RPC rejects those keys).
--   * Market prices are research observations ("reference"), never selling prices.
--   * Review states: research_candidate → data_verification_pending →
--     commercial_verification_pending → approved; or rejected / archived.
--   * An APPROVED candidate can be promoted to a DRAFT trip (hidden, not bookable, no price) with
--     an original description written by staff. Publishing and Booking open then follow the
--     normal trip lifecycle (step 52), which refuses Booking open without an approved price.
--   * Duplicates of existing trips are refused (exact) or flagged for review (possible).
-- ============================================================================

begin;

do $$
begin
  if to_regprocedure('public._can_edit_catalogue()') is null
     or to_regprocedure('public._can_view_catalogue_admin()') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null
     or to_regprocedure('public.trek_lifecycle(public.treks)') is null then
    raise exception 'ABORTED (step 58): needs steps 15–17, 50 and 52.';
  end if;
end
$$;

-- ── 1. Tables ────────────────────────────────────────────────────────────────
create table if not exists public.research_sources (
  id uuid primary key default gen_random_uuid(),
  url text not null unique check (char_length(url) between 12 and 500 and url ~ '^https://[^\s<>"]+$'),
  publisher text check (char_length(coalesce(publisher, '')) <= 120),
  source_type text not null default 'web' check (source_type in ('web', 'government', 'operator', 'owner', 'field_visit', 'other')),
  retrieved_on date,
  robots_allowed boolean,
  usage_note text not null default 'Facts only. Do not copy wording, photos or itineraries.'
    check (char_length(usage_note) <= 300),
  created_at timestamptz not null default now()
);

create table if not exists public.research_candidates (
  id uuid primary key default gen_random_uuid(),
  candidate_key text not null unique check (candidate_key ~ '^[a-z0-9][a-z0-9-]{1,118}[a-z0-9]$'),
  kind text not null check (kind in ('trek', 'destination', 'activity', 'heritage', 'package', 'accommodation', 'transport', 'tour', 'international')),
  name text not null check (char_length(btrim(name)) between 2 and 140 and name !~ '[<>]'),
  country text not null default 'India' check (char_length(country) <= 60),
  state text check (char_length(coalesce(state, '')) <= 80),
  district text check (char_length(coalesce(district, '')) <= 80),
  destination_name text check (char_length(coalesce(destination_name, '')) <= 120),
  marketing_region text check (char_length(coalesce(marketing_region, '')) <= 80),
  difficulty text check (char_length(coalesce(difficulty, '')) <= 40),
  duration_days numeric(5,1) check (duration_days is null or duration_days between 0 and 60),
  distance_km numeric(7,1) check (distance_km is null or distance_km between 0 and 2000),
  max_altitude_m integer check (max_altitude_m is null or max_altitude_m between 0 and 9000),
  best_season text check (char_length(coalesce(best_season, '')) <= 80),
  facts jsonb not null default '{}'::jsonb check (jsonb_typeof(facts) = 'object'),
  review_status text not null default 'research_candidate' check (review_status in (
    'research_candidate', 'data_verification_pending', 'commercial_verification_pending',
    'approved', 'rejected', 'promoted', 'archived')),
  duplicate_of_trek_id text references public.treks(id) on delete set null,
  duplicate_confidence text check (duplicate_confidence in ('exact', 'possible')),
  duplicate_cleared_by uuid references auth.users(id) on delete set null,
  promoted_trek_id text references public.treks(id) on delete set null,
  review_note text check (char_length(coalesce(review_note, '')) <= 1000),
  import_batch text check (char_length(coalesce(import_batch, '')) <= 80),
  created_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists research_candidates_status_idx on public.research_candidates (review_status, kind);
create index if not exists research_candidates_state_idx on public.research_candidates (state, district);

create table if not exists public.research_candidate_sources (
  candidate_id uuid not null references public.research_candidates(id) on delete cascade,
  source_id uuid not null references public.research_sources(id) on delete restrict,
  field_scope text not null default 'facts' check (char_length(field_scope) <= 80),
  primary key (candidate_id, source_id)
);

create table if not exists public.research_price_observations (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.research_candidates(id) on delete cascade,
  source_id uuid references public.research_sources(id) on delete set null,
  observed_price_paise integer not null check (observed_price_paise between 0 and 100000000),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  price_unit text not null default 'per_person' check (price_unit in ('per_person', 'per_group', 'unknown')),
  observed_on date,
  note text not null default 'Market reference only — not an Anthariksha price.' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (candidate_id, source_id, observed_price_paise)
);

create table if not exists public.research_review_events (
  id bigint generated always as identity primary key,
  candidate_id uuid not null references public.research_candidates(id) on delete cascade,
  from_status text,
  to_status text not null,
  actor uuid references auth.users(id) on delete set null,
  note text check (char_length(coalesce(note, '')) <= 1000),
  created_at timestamptz not null default now()
);

-- Review history is append-only.
create or replace function public.fn_research_review_events_immutable()
returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$
begin
  raise exception 'Research review history cannot be changed.' using errcode = '42501';
end $$;
drop trigger if exists trg_research_review_events_immutable on public.research_review_events;
create trigger trg_research_review_events_immutable
  before update or delete on public.research_review_events
  for each row execute procedure public.fn_research_review_events_immutable();

-- Staff-only: no direct table access from the browser; everything goes through the RPCs below.
do $$
declare t text;
begin
  foreach t in array array['research_sources', 'research_candidates', 'research_candidate_sources',
                           'research_price_observations', 'research_review_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
  end loop;
end
$$;

-- ── 2. Helpers ───────────────────────────────────────────────────────────────
-- Normalised name: lower case, letters/digits only, filler words removed.
create or replace function public._research_norm(p text)
returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select btrim(regexp_replace(
           regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]+', ' ', 'g'),
           '\m(trek|treks|trekking|hike|hiking|peak|tour|trip|camping|camp|the|and|with|in|of|from|to)\M', ' ', 'g'),
         ' ')
$$;

-- An existing catalogue trip that this name already describes (research imports excluded).
create or replace function public._research_match_trek(p_name text, p_key text, out trek_id text, out confidence text)
language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare
  v_norm text := regexp_replace(public._research_norm(p_name), '\s+', ' ', 'g');
  r record;
begin
  for r in
    select t.id, regexp_replace(public._research_norm(t.name), '\s+', ' ', 'g') as n
      from public.treks t
     where coalesce(t.source_kind, '') <> 'research_import'
       and coalesce(to_jsonb(t) ->> 'research_package_id', '') = ''
  loop
    if r.id = p_key or r.n = v_norm then
      trek_id := r.id; confidence := 'exact'; return;
    end if;
  end loop;
  for r in
    select t.id, regexp_replace(public._research_norm(t.name), '\s+', ' ', 'g') as n
      from public.treks t
     where coalesce(t.source_kind, '') <> 'research_import'
       and coalesce(to_jsonb(t) ->> 'research_package_id', '') = ''
  loop
    -- every significant word of the existing trip's name appears in the research name
    if r.n <> '' and not exists (
         select 1 from unnest(string_to_array(r.n, ' ')) w
          where w <> '' and position(' ' || w || ' ' in ' ' || v_norm || ' ') = 0) then
      trek_id := r.id; confidence := 'possible'; return;
    end if;
  end loop;
end $$;

-- Keys that would carry copied text are never accepted into facts.
create or replace function public._research_forbidden_fact_keys()
returns text[] language sql immutable set search_path = pg_catalog, pg_temp as $$
  select array['description', 'overview', 'itinerary', 'itineraries', 'faq', 'faqs', 'cancellation_policy',
               'refund_policy', 'terms', 'inclusions', 'exclusions', 'reviews', 'photos', 'images',
               'photo_gallery_references', 'highlights', 'things_to_carry', 'safety_instructions']
$$;

-- ── 3. Controlled import (staff, step-up) ────────────────────────────────────
-- p_rows: [{ key, kind, name, state, district, destination_name, marketing_region, difficulty,
--            duration_days, distance_km, max_altitude_m, best_season, facts{}, source_url,
--            publisher, retrieved_on, observed_price_paise, price_unit }]
create or replace function public.admin_research_import(p_rows jsonb, p_batch text default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  r jsonb;
  v_key text;
  v_cand uuid;
  v_src uuid;
  v_match record;
  v_bad text[];
  v_inserted int := 0; v_existing int := 0; v_dup_exact int := 0; v_dup_possible int := 0; v_rejected int := 0;
  v_errors jsonb := '[]'::jsonb;
begin
  if not public._can_edit_catalogue() then
    raise exception 'Catalogue edit permission required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 or jsonb_array_length(p_rows) > 1000 then
    raise exception 'Send between 1 and 1000 rows.' using errcode = '22023';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    begin
      v_key := lower(btrim(coalesce(r ->> 'key', '')));
      select array_agg(k) into v_bad
        from jsonb_object_keys(coalesce(r -> 'facts', '{}'::jsonb)) k
       where k = any (public._research_forbidden_fact_keys());
      if v_bad is not null then
        raise exception 'copied-content fields are not accepted: %', array_to_string(v_bad, ', ') using errcode = '22023';
      end if;
      -- Facts are short values (a season, a place, a number), never paragraphs of someone else's text.
      if jsonb_typeof(coalesce(r -> 'facts', '{}'::jsonb)) <> 'object' or exists (
           select 1 from jsonb_each(coalesce(r -> 'facts', '{}'::jsonb)) e
            where jsonb_typeof(e.value) = 'object'
               or (jsonb_typeof(e.value) = 'string' and char_length(e.value #>> '{}') > 200)
               or (jsonb_typeof(e.value) = 'array' and exists (
                     select 1 from jsonb_array_elements(e.value) a
                      where jsonb_typeof(a) not in ('string', 'number', 'boolean')
                         or char_length(a #>> '{}') > 200))) then
        raise exception 'facts must be short values (200 characters or fewer), not descriptions' using errcode = '22023';
      end if;
      if coalesce(r ->> 'source_url', '') !~ '^https://' then
        raise exception 'every row needs an https source URL' using errcode = '22023';
      end if;

      select * into v_match from public._research_match_trek(r ->> 'name', v_key);
      if v_match.confidence = 'exact' then
        v_dup_exact := v_dup_exact + 1;     -- already in the catalogue: not imported
        continue;
      end if;

      insert into public.research_sources (url, publisher, retrieved_on)
      values (r ->> 'source_url', nullif(r ->> 'publisher', ''), nullif(r ->> 'retrieved_on', '')::date)
      on conflict (url) do update set url = excluded.url
      returning id into v_src;

      insert into public.research_candidates (
        candidate_key, kind, name, country, state, district, destination_name, marketing_region,
        difficulty, duration_days, distance_km, max_altitude_m, best_season, facts,
        duplicate_of_trek_id, duplicate_confidence, import_batch, created_by)
      values (
        v_key, coalesce(nullif(r ->> 'kind', ''), 'trek'), btrim(r ->> 'name'),
        coalesce(nullif(r ->> 'country', ''), 'India'), nullif(r ->> 'state', ''), nullif(r ->> 'district', ''),
        nullif(r ->> 'destination_name', ''), nullif(r ->> 'marketing_region', ''), nullif(r ->> 'difficulty', ''),
        nullif(r ->> 'duration_days', '')::numeric, nullif(r ->> 'distance_km', '')::numeric,
        nullif(r ->> 'max_altitude_m', '')::integer, nullif(r ->> 'best_season', ''),
        coalesce(r -> 'facts', '{}'::jsonb), v_match.trek_id, v_match.confidence,
        coalesce(p_batch, to_char(now(), 'YYYYMMDD-HH24MI')), auth.uid())
      on conflict (candidate_key) do nothing
      returning id into v_cand;

      if v_cand is null then
        v_existing := v_existing + 1;
        continue;
      end if;
      v_inserted := v_inserted + 1;
      if v_match.confidence = 'possible' then v_dup_possible := v_dup_possible + 1; end if;

      insert into public.research_candidate_sources (candidate_id, source_id) values (v_cand, v_src)
      on conflict do nothing;
      if nullif(r ->> 'observed_price_paise', '') is not null then
        insert into public.research_price_observations (candidate_id, source_id, observed_price_paise, price_unit, observed_on)
        values (v_cand, v_src, (r ->> 'observed_price_paise')::integer,
                coalesce(nullif(r ->> 'price_unit', ''), 'per_person'), nullif(r ->> 'retrieved_on', '')::date)
        on conflict do nothing;
      end if;
      insert into public.research_review_events (candidate_id, from_status, to_status, actor, note)
      values (v_cand, null, 'research_candidate', auth.uid(), 'Imported (batch ' || coalesce(p_batch, '-') || ')');
    exception when others then
      v_rejected := v_rejected + 1;
      v_errors := v_errors || jsonb_build_object('key', v_key, 'error', left(sqlerrm, 200));
    end;
  end loop;

  perform public._audit('research.import', 'research_candidates', coalesce(p_batch, '-'), 'success',
    jsonb_build_object('inserted', v_inserted, 'already_present', v_existing, 'duplicates_of_catalogue', v_dup_exact,
                       'possible_duplicates', v_dup_possible, 'rejected', v_rejected));
  return jsonb_build_object('ok', true, 'inserted', v_inserted, 'already_present', v_existing,
    'duplicates_of_catalogue_skipped', v_dup_exact, 'possible_duplicates_flagged', v_dup_possible,
    'rejected', v_rejected, 'errors', v_errors);
end $$;

-- ── 4. Review workflow ───────────────────────────────────────────────────────
create or replace function public.admin_research_list(
  p_status text default null, p_search text default null, p_limit integer default 100, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not public._can_view_catalogue_admin() then
    raise exception 'Catalogue view permission required.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc)
      from (
        select c.id, c.candidate_key, c.kind, c.name, c.state, c.district, c.destination_name, c.marketing_region,
               c.difficulty, c.duration_days, c.distance_km, c.max_altitude_m, c.best_season, c.review_status,
               c.duplicate_of_trek_id, c.duplicate_confidence, (c.duplicate_cleared_by is not null) as duplicate_cleared,
               c.promoted_trek_id, c.review_note, c.updated_at,
               (select jsonb_agg(jsonb_build_object('url', s.url, 'publisher', s.publisher, 'retrieved_on', s.retrieved_on))
                  from public.research_candidate_sources cs join public.research_sources s on s.id = cs.source_id
                 where cs.candidate_id = c.id) as sources,
               (select jsonb_agg(jsonb_build_object('paise', o.observed_price_paise, 'unit', o.price_unit, 'observed_on', o.observed_on))
                  from public.research_price_observations o where o.candidate_id = c.id) as market_reference_prices
          from public.research_candidates c
         where (p_status is null or c.review_status = p_status)
           and (p_search is null or c.name ilike '%' || p_search || '%' or coalesce(c.state, '') ilike '%' || p_search || '%')
         order by c.updated_at desc
         limit least(greatest(coalesce(p_limit, 100), 1), 500) offset greatest(coalesce(p_offset, 0), 0)
      ) x), '[]'::jsonb);
end $$;

create or replace function public.admin_research_set_status(
  p_candidate_id uuid, p_status text, p_note text default null, p_clear_duplicate boolean default false)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  c public.research_candidates%rowtype;
  v_allowed boolean;
begin
  if not public._can_edit_catalogue() then
    raise exception 'Catalogue edit permission required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p_note is not null and (char_length(p_note) > 1000 or p_note ~ '[<>]') then
    raise exception 'Note: up to 1000 characters, no < or >.' using errcode = '22023';
  end if;
  select * into c from public.research_candidates where id = p_candidate_id for update;
  if not found then
    raise exception 'Research candidate not found.' using errcode = 'P0002';
  end if;

  v_allowed := case
    when p_status in ('rejected', 'archived') then c.review_status <> 'promoted'
    when p_status = 'research_candidate' then c.review_status in ('data_verification_pending', 'rejected', 'archived')
    when p_status = 'data_verification_pending' then c.review_status in ('research_candidate', 'commercial_verification_pending')
    when p_status = 'commercial_verification_pending' then c.review_status in ('data_verification_pending', 'approved')
    when p_status = 'approved' then c.review_status = 'commercial_verification_pending'
    else false end;   -- 'promoted' only through admin_research_promote
  if not v_allowed then
    raise exception 'Cannot move from % to %.', c.review_status, p_status using errcode = '22023';
  end if;
  if p_status = 'approved' and c.duplicate_of_trek_id is not null and c.duplicate_cleared_by is null and not p_clear_duplicate then
    raise exception 'This looks like existing trip %. Confirm it is a different product before approving.', c.duplicate_of_trek_id
      using errcode = '22023';
  end if;

  update public.research_candidates
     set review_status = p_status, review_note = coalesce(p_note, review_note),
         duplicate_cleared_by = case when p_clear_duplicate then auth.uid() else duplicate_cleared_by end,
         reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
   where id = c.id;
  insert into public.research_review_events (candidate_id, from_status, to_status, actor, note)
  values (c.id, c.review_status, p_status, auth.uid(), p_note);
  perform public._audit('research.status', 'research_candidates', c.id::text, 'success',
    jsonb_build_object('from', c.review_status, 'to', p_status, 'duplicate_cleared', p_clear_duplicate));
  return jsonb_build_object('ok', true, 'id', c.id, 'from', c.review_status, 'to', p_status);
end $$;

-- Approved candidate → DRAFT trip (hidden, not bookable, no price). Content is staff-written.
create or replace function public.admin_research_promote(
  p_candidate_id uuid, p_trek_id text, p_display_name text, p_short_description text, p_original_content_confirmed boolean)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  c public.research_candidates%rowtype;
  v_id text := lower(btrim(coalesce(p_trek_id, '')));
  v_match record;
begin
  if not public._can_edit_catalogue() then
    raise exception 'Catalogue edit permission required.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p_original_content_confirmed is not true then
    raise exception 'Confirm the description is original Anthariksha text (not copied from the source).' using errcode = '22023';
  end if;
  if v_id !~ '^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$' then
    raise exception 'Trip id: lower-case letters, digits and hyphens (3–80).' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_display_name, ''))) not between 3 and 120 or p_display_name ~ '[<>]' then
    raise exception 'Name: 3–120 characters, no < or >.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_short_description, ''))) not between 40 and 600 or p_short_description ~ '[<>]'
     or p_short_description ~* 'https?://' then
    raise exception 'Description: 40–600 characters of original text, no links or < >.' using errcode = '22023';
  end if;

  select * into c from public.research_candidates where id = p_candidate_id for update;
  if not found then
    raise exception 'Research candidate not found.' using errcode = 'P0002';
  end if;
  if c.review_status <> 'approved' then
    raise exception 'Only approved candidates can be promoted (status: %).', c.review_status using errcode = '22023';
  end if;
  if exists (select 1 from public.treks where id = v_id or slug = v_id) then
    raise exception 'Trip id % already exists.', v_id using errcode = '23505';
  end if;
  select * into v_match from public._research_match_trek(p_display_name, v_id);
  if v_match.confidence = 'exact'
     or (v_match.confidence = 'possible' and c.duplicate_cleared_by is null) then
    raise exception 'This would duplicate existing trip %.', v_match.trek_id using errcode = '23505';
  end if;

  insert into public.treks (
    id, slug, name, region, state, district, country, destination_name, experience_category, source_kind,
    price, highlights, itinerary, inclusions, exclusions, important_info,
    is_active, is_open, bookable, availability_status, publication_status, price_unit, currency,
    display_order, featured, short_description, seo_title, seo_description)
  values (
    v_id, v_id, btrim(p_display_name),
    concat_ws(' · ', coalesce(c.district, c.destination_name), coalesce(c.state, c.country)),
    c.state, c.district, c.country, coalesce(c.destination_name, c.name),
    case when c.kind in ('trek', 'destination') then 'trekking' else c.kind end, 'trek',
    null, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
    '["Dates, price and itinerary will be announced when this trip opens for booking."]'::jsonb,
    true, false, false, 'coming_soon', 'draft', 'per_person', 'INR',
    900, false, btrim(p_short_description), null, null);

  update public.research_candidates
     set review_status = 'promoted', promoted_trek_id = v_id, reviewed_by = auth.uid(), reviewed_at = now(), updated_at = now()
   where id = c.id;
  insert into public.research_review_events (candidate_id, from_status, to_status, actor, note)
  values (c.id, 'approved', 'promoted', auth.uid(), 'Promoted to draft trip ' || v_id);
  perform public._audit('research.promote', 'treks', v_id, 'success', jsonb_build_object('candidate', c.id));
  return jsonb_build_object('ok', true, 'trek_id', v_id, 'lifecycle', 'draft');
end $$;

-- ── 5. Grants ────────────────────────────────────────────────────────────────
revoke all on function public.admin_research_import(jsonb, text) from public, anon;
revoke all on function public.admin_research_list(text, text, integer, integer) from public, anon;
revoke all on function public.admin_research_set_status(uuid, text, text, boolean) from public, anon;
revoke all on function public.admin_research_promote(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.admin_research_import(jsonb, text) to authenticated, service_role;
grant execute on function public.admin_research_list(text, text, integer, integer) to authenticated, service_role;
grant execute on function public.admin_research_set_status(uuid, text, text, boolean) to authenticated, service_role;
grant execute on function public.admin_research_promote(uuid, text, text, text, boolean) to authenticated, service_role;
revoke all on function public._research_match_trek(text, text) from public, anon, authenticated;
revoke all on function public._research_norm(text) from public, anon, authenticated;
revoke all on function public._research_forbidden_fact_keys() from public, anon, authenticated;
revoke all on function public.fn_research_review_events_immutable() from public, anon, authenticated;

-- ── 6. Post-checks ───────────────────────────────────────────────────────────
do $$
begin
  if has_function_privilege('anon', 'public.admin_research_import(jsonb,text)', 'execute') then
    raise exception 'ABORTED (step 58): visitors can run the research import.';
  end if;
  if has_table_privilege('authenticated', 'public.research_candidates', 'select') then
    raise exception 'ABORTED (step 58): research tables are readable by signed-in users.';
  end if;
  if (select count(*) from public.treks) < 28 then
    raise exception 'ABORTED (step 58): fewer than 28 trips.';
  end if;
  raise notice 'STEP58_OK: research candidates are stored apart from the catalogue; import, review and promotion RPCs installed.';
end
$$;

commit;
