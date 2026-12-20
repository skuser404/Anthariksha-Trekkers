-- =============================================================================
-- REMEDIATION 02 — STEP 54 FIX (SINGLE-BLOCK ATOMIC, ZERO TEMP TABLES)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET       : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- FIXES        : relation "_s54_priority_ids" does not exist (from 54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql)
-- CAUSE FIXED  : Removed all top-level CREATE TEMPORARY TABLE ... ON COMMIT DROP statements
--                and executed all freezing, matching, snapshotting, updating, and post-checks
--                inside one atomic PL/pgSQL DO $$ block (Supavisor / autocommit safe).
-- RE-RUNNABLE  : Yes. Already-applied rows are skipped without duplicate snapshot noise.
-- ROLLBACK     : ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/02R_STEP54_ROLLBACK.sql
-- =============================================================================

begin;

create table if not exists public.catalogue_change_snapshots (
  id bigint generated always as identity primary key,
  change_set text not null,
  table_name text not null,
  row_id text not null,
  before_row jsonb,
  after_row jsonb,
  created_at timestamptz not null default now()
);
alter table public.catalogue_change_snapshots add column if not exists after_row jsonb;
alter table public.catalogue_change_snapshots enable row level security;
revoke all on table public.catalogue_change_snapshots from public, anon, authenticated;

do $$
declare
  c_priority_ids constant text[] := array['gokarna', 'gokarna-beachside-new-year-2027', 'kudremukh', 'netravati'];
  v_priority_rows jsonb := '{}'::jsonb;
  v_priority_tiers jsonb := '{}'::jsonb;
  v_targets jsonb := '[]'::jsonb;
  w record;
  v_ids text[];
  v_drafts text[];
  v_merthi_matched boolean := false;
  v_row_id text;
  v_tier_id text;
  v_bad text;
  v_line text;
  v_tier_count integer;
  r_ins public.treks%rowtype;
begin
  -- 0. Preflight prerequisites (Steps 50 and 52)
  if to_regclass('public.seasonal_campaigns') is null or to_regclass('public.coupons') is null then
    raise exception 'ABORTED (step 54 fix): run step 50 (campaigns & coupons) first.';
  end if;
  if to_regprocedure('public.trek_lifecycle(public.treks)') is null then
    raise exception 'ABORTED (step 54 fix): run step 52 (trek_lifecycle) first.';
  end if;
  if (select count(*) from public.treks) < 28 then
    raise exception 'ABORTED (step 54 fix): fewer than 28 trips present.';
  end if;

  -- 1. Freeze priority trips & pricing tiers in local PL/pgSQL memory (zero temp tables)
  select coalesce(jsonb_object_agg(t.id, to_jsonb(t)), '{}'::jsonb)
    into v_priority_rows
    from public.treks t
   where t.id = any(c_priority_ids);

  select coalesce(jsonb_object_agg(tp.id::text, to_jsonb(tp)), '{}'::jsonb), count(*)
    into v_priority_tiers, v_tier_count
    from public.trek_pricing tp
   where tp.trek_id = any(c_priority_ids);

  -- 2. Resolve each Coming Soon entry (never touching research_import drafts or priority trips)
  for w in
    select *
    from (values
      ('Bandaje Falls',       array['bandaje'],                                                    null::text,               'Dakshina Kannada', false),
      ('Merthigutta',         array['merthi-gudda', 'merthigutta', 'merthi-gutta', 'meruthi-gudda'], '(merth|meruthi)',        'Chikkamagaluru',   true),
      ('Kirenjal / Kurinjal', array['kurinjal', 'kirenjal'],                                       '(kurinjal|kirenjal)',    'Chikkamagaluru',   false),
      ('Gangadikal',          array['gangadikal'],                                                 'gangadi',                'Chikkamagaluru',   false),
      ('Kumara Parvatha',     array['kumara-parvatha'],                                            'kumara[ -]?parvat',      'Dakshina Kannada', false),
      ('Manali',              array['manali'],                                                     null::text,               'Kullu',            false),
      ('Belum Caves',         array['belum-caves'],                                                'belum',                  'Nandyal',          false)
    ) as wanted(label, candidate_ids, name_pattern, district, create_if_missing)
    order by label
  loop
    select array_agg(t.id order by t.id) filter (where not x.is_research),
           array_agg(t.id order by t.id) filter (where x.is_research)
      into v_ids, v_drafts
      from public.treks t
      cross join lateral (select (coalesce(t.source_kind, '') = 'research_import'
                                  or coalesce(to_jsonb(t) ->> 'research_package_id', '') <> '') as is_research) x
     where t.id = any(w.candidate_ids)
        or (w.name_pattern is not null
            and (t.id ~* w.name_pattern or coalesce(t.slug, '') ~* w.name_pattern or coalesce(t.name, '') ~* w.name_pattern));

    if v_drafts is not null then
      raise notice 'STEP54_DRAFT_DUPLICATE % -> research drafts left unchanged: %', w.label, array_to_string(v_drafts, ', ');
      if coalesce(array_length(v_ids, 1), 0) = 0 and w.create_if_missing then
        raise exception 'ABORTED (step 54 fix): "%" exists only as a research draft (%). Owner decision required.', w.label, array_to_string(v_drafts, ', ');
      end if;
    end if;

    if coalesce(array_length(v_ids, 1), 0) > 1 then
      raise exception 'ABORTED (step 54 fix): "%" matches multiple catalogue records (%). Owner decision required.', w.label, array_to_string(v_ids, ', ');
    elsif coalesce(array_length(v_ids, 1), 0) = 1 then
      if v_ids[1] = any(c_priority_ids) then
        raise exception 'ABORTED (step 54 fix): "%" resolved to protected priority trip %.', w.label, v_ids[1];
      end if;
      v_targets := v_targets || jsonb_build_array(jsonb_build_object('id', v_ids[1], 'label', w.label, 'district', w.district));
      if w.label = 'Merthigutta' then
        v_merthi_matched := true;
      end if;
      raise notice 'STEP54_MATCH % -> existing record %', w.label, v_ids[1];
    elsif w.create_if_missing then
      raise notice 'STEP54_MATCH % -> no record; will create merthi-gudda once', w.label;
    else
      raise notice 'STEP54_MATCH % -> no trip record; nothing created', w.label;
    end if;
  end loop;

  -- 3. Snapshot rows about to be modified (first-change guard prevents duplicate rerun snapshots)
  insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
  select '54-priority-catalogue', 'treks', t.id, to_jsonb(t)
    from public.treks t
   where t.id in (select elem ->> 'id' from jsonb_array_elements(v_targets) elem)
     and not exists (
       select 1 from public.catalogue_change_snapshots s
        where s.change_set = '54-priority-catalogue' and s.table_name = 'treks' and s.row_id = t.id
     );

  insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
  select '54-priority-catalogue', 'trek_pricing', tp.id::text, to_jsonb(tp)
    from public.trek_pricing tp
   where tp.trek_id in (select elem ->> 'id' from jsonb_array_elements(v_targets) elem)
     and not exists (
       select 1 from public.catalogue_change_snapshots s
        where s.change_set = '54-priority-catalogue' and s.table_name = 'trek_pricing' and s.row_id = tp.id::text
     );

  -- 4. Set resolved targets to Coming Soon (published, visible, non-bookable, prices preserved)
  update public.treks t
     set publication_status = 'published',
         is_active = true,
         availability_status = 'coming_soon',
         is_open = false,
         bookable = false
   where t.id in (select elem ->> 'id' from jsonb_array_elements(v_targets) elem)
     and (t.publication_status, t.is_active, t.availability_status, t.is_open, t.bookable)
         is distinct from ('published', true, 'coming_soon', false, false);

  update public.trek_pricing tp
     set availability_status = 'coming_soon',
         updated_at = now()
   where tp.trek_id in (select elem ->> 'id' from jsonb_array_elements(v_targets) elem)
     and tp.availability_status is distinct from 'coming_soon';

  -- 5. Populate verified administrative district ONLY where currently empty
  update public.treks t
     set district = x.district
    from (
      select elem ->> 'id' as id, elem ->> 'district' as district
        from jsonb_array_elements(v_targets) elem
    ) x
   where t.id = x.id
     and nullif(btrim(coalesce(t.district, '')), '') is null;

  -- 6. Create Merthi Gudda once if absent under all spellings
  if not v_merthi_matched then
    insert into public.treks (
      id, slug, name, region, state, district, country, destination_name, experience_category, source_kind,
      price, highlights, itinerary, inclusions, exclusions, important_info,
      is_active, is_open, bookable, availability_status, publication_status, price_unit, currency,
      display_order, featured, short_description, seo_title, seo_description
    )
    values (
      'merthi-gudda', 'merthi-gudda', 'Merthi Gudda Trek', 'Kalasa · Karnataka', 'Karnataka', 'Chikkamagaluru', 'India',
      'Merthi Gudda', 'trekking', 'trek',
      null,
      '["A peak of the Kudremukh range near Kalasa", "Grassland ridges and shola forest of the Western Ghats"]'::jsonb,
      '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
      '["Dates, price and itinerary will be announced when this trek opens for booking."]'::jsonb,
      true, false, false, 'coming_soon', 'published', 'per_person', 'INR',
      300, false,
      'Merthi Gudda is a peak of the Kudremukh range near Kalasa in Chikkamagaluru. Coming soon with Anthariksha Trekkers.',
      'Merthi Gudda Trek, Kalasa — Coming Soon | Anthariksha Trekkers',
      'Merthi Gudda, a Kudremukh-range peak near Kalasa in Chikkamagaluru, is coming soon to Anthariksha Trekkers. Dates and price will be announced.'
    )
    on conflict (id) do nothing
    returning * into r_ins;

    if r_ins.id is not null then
      insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row, after_row)
      values ('54-priority-catalogue', 'treks', r_ins.id, null, to_jsonb(r_ins));
    end if;
  end if;

  -- 7. Strict atomic post-checks
  for v_row_id in select unnest(c_priority_ids) loop
    if (v_priority_rows ? v_row_id) then
      if (select to_jsonb(t) from public.treks t where t.id = v_row_id) is distinct from (v_priority_rows -> v_row_id) then
        raise exception 'ABORTED (step 54 fix): priority experience row changed: %.', v_row_id;
      end if;
    end if;
  end loop;

  for v_tier_id in select jsonb_object_keys(v_priority_tiers) loop
    if (select to_jsonb(tp) from public.trek_pricing tp where tp.id::text = v_tier_id) is distinct from (v_priority_tiers -> v_tier_id) then
      raise exception 'ABORTED (step 54 fix): priority pricing tier changed: %.', v_tier_id;
    end if;
  end loop;

  if (select count(*) from public.trek_pricing where trek_id = any(c_priority_ids)) <> v_tier_count then
    raise exception 'ABORTED (step 54 fix): priority pricing tier count changed.';
  end if;

  select string_agg(t.id, ', ') into v_bad
    from public.treks t
   where (t.id in (select elem ->> 'id' from jsonb_array_elements(v_targets) elem) or t.id = 'merthi-gudda')
     and public.trek_lifecycle(t) <> 'coming_soon';
  if v_bad is not null then
    raise exception 'ABORTED (step 54 fix): target not Coming Soon after update: %.', v_bad;
  end if;

  if (select count(*) from public.treks) < 28 then
    raise exception 'ABORTED (step 54 fix): fewer than 28 trips.';
  end if;

  for v_line in
    select t.id || ' -> ' || public.trek_lifecycle(t) || coalesce(' (' || t.district || ')', '')
      from public.treks t
     where t.id in (select elem ->> 'id' from jsonb_array_elements(v_targets) elem)
        or t.id = 'merthi-gudda'
        or t.id = any(c_priority_ids)
     order by t.id
  loop
    raise notice 'STEP54_FIX %', v_line;
  end loop;
  raise notice 'STEP54_FIX_OK: priority experiences untouched; Coming Soon targets applied cleanly.';
end
$$;

commit;
