-- ============================================================================
-- CLASSIFICATION : DATA UPDATE — changes trip status rows on Staging (BEGIN..COMMIT)
-- SCRIPT         : 54_PRIORITY_CATALOGUE_STATUS_UPDATE.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- NEVER RUN ON   : Production without explicit owner approval.
-- DEPENDS ON     : Step 52 (trek_lifecycle). Run 50 → 51 → 52 → 53 first.
-- RE-RUNNABLE    : yes. Each run snapshots the rows it is about to change (change set
--                  '54-priority-catalogue'); 54R restores the FIRST snapshot of each row.
-- DATA SAFETY    : No row is deleted. No price is changed. Bookings and enquiries untouched.
--
-- OWNER RULES (corrected brief, 2026-12-15):
--   1. PRIORITY EXPERIENCES ARE NEVER TOUCHED: gokarna, gokarna-beachside-new-year-2027,
--      kudremukh, netravati. Their content, pricing configuration, booking switches and the
--      ATNEWYEAR2027 campaign stay exactly as they are. The step compares their complete rows
--      (treks and trek_pricing) before and after, and aborts with zero changes if any differs.
--   2. COMING SOON (listed, no booking), using EXISTING records — never a duplicate:
--        Bandaje Falls ............ bandaje
--        Merthigutta .............. Merthi Gudda; no record exists, so one is created once
--                                   (id merthi-gudda, no price). Other spellings (Merthigutta,
--                                   Meruthi Gudda) are matched first; two matches → abort.
--        Kirenjal / Kurinjal ...... kurinjal (same peak; "Kirenjal" is a variant spelling)
--        Gangadikal ............... gangadikal (Kudremukh NP). NOT gadaikallu, which is
--                                   Jamalabad Fort near Belthangady — a different place.
--        Kumara Parvatha .......... kumara-parvatha
--        Manali ................... manali
--        Belum Caves .............. no trip record. It is an Andhra Pradesh state-guide
--                                   destination whose itinerary is already "coming soon";
--                                   if a trip record named Belum exists, it is set Coming Soon.
--                                   Nothing is created.
--   3. District (administrative, verified) is filled ONLY where empty and ONLY for the trips
--      above. Marketing regions are a separate concept and are not stored here.
--   gadaikallu and bandaje-ballalarayana-durga are already Coming Soon from step 50 and are
--   not changed here.
-- ============================================================================

begin;

do $$
begin
  if to_regprocedure('public.trek_lifecycle(public.treks)') is null then
    raise exception 'ABORTED (step 54): run step 52 first.';
  end if;
  if (select count(*) from public.treks) < 28 then
    raise exception 'ABORTED (step 54): fewer than 28 trips present.';
  end if;
end
$$;

-- Snapshot store for data steps (staff-only; never exposed to visitors or customers).
-- before_row = the row before this step changed it (NULL when this step created the row);
-- after_row  = the row as this step created it (used by 54R to prove it is unchanged).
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

-- 1. Freeze the priority experiences (compared again at the end).
create temporary table _s54_priority_ids (id text primary key) on commit drop;
insert into _s54_priority_ids values
  ('gokarna'), ('gokarna-beachside-new-year-2027'), ('kudremukh'), ('netravati');

create temporary table _s54_priority_rows on commit drop as
select t.id, to_jsonb(t) as row_json from public.treks t join _s54_priority_ids p on p.id = t.id;
create temporary table _s54_priority_tiers on commit drop as
select tp.id::text as id, to_jsonb(tp) as row_json
  from public.trek_pricing tp join _s54_priority_ids p on p.id = tp.trek_id;

-- 2. Resolve each Coming Soon item to an existing record (or decide to create one).
create temporary table _s54_wanted (
  label text primary key,
  candidate_ids text[] not null,
  name_pattern text,            -- case-insensitive regex on id, slug and name; NULL = ids only
  district text not null,
  create_if_missing boolean not null default false
) on commit drop;
insert into _s54_wanted values
  ('Bandaje Falls',       array['bandaje'],                                                    null,                      'Dakshina Kannada', false),
  ('Merthigutta',         array['merthi-gudda', 'merthigutta', 'merthi-gutta', 'meruthi-gudda'], '(merth|meruthi)',         'Chikkamagaluru',   true),
  ('Kirenjal / Kurinjal', array['kurinjal', 'kirenjal'],                                       '(kurinjal|kirenjal)',     'Chikkamagaluru',   false),
  ('Gangadikal',          array['gangadikal'],                                                 'gangadi',                 'Chikkamagaluru',   false),
  ('Kumara Parvatha',     array['kumara-parvatha'],                                            'kumara[ -]?parvat',       'Dakshina Kannada', false),
  ('Manali',              array['manali'],                                                     null,                      'Kullu',            false),
  ('Belum Caves',         array['belum-caves'],                                                'belum',                   'Nandyal',          false);

create temporary table _s54_targets (id text primary key, label text not null, district text not null) on commit drop;

do $$
declare
  w record;
  v_ids text[];
  v_drafts text[];
begin
  for w in select * from _s54_wanted order by label loop
    -- Only real catalogue records are matched. Research-import drafts (step 55 / P2 seed:
    -- source_kind 'research_import' or a research_package_id) are never published or changed
    -- here; they are reported so the owner can decide about the duplicates.
    select array_agg(t.id order by t.id) filter (where not x.is_research),
           array_agg(t.id order by t.id) filter (where x.is_research)
      into v_ids, v_drafts
      from public.treks t
      cross join lateral (select (coalesce(t.source_kind, '') = 'research_import'
                                  or coalesce(to_jsonb(t) ->> 'research_package_id', '') <> '') as is_research) x
     where t.id = any (w.candidate_ids)
        or (w.name_pattern is not null
            and (t.id ~* w.name_pattern or coalesce(t.slug, '') ~* w.name_pattern or coalesce(t.name, '') ~* w.name_pattern));
    if v_drafts is not null then
      raise notice 'STEP54_DRAFT_DUPLICATE % → research drafts left unchanged (owner to decide): %', w.label, array_to_string(v_drafts, ', ');
      if coalesce(array_length(v_ids, 1), 0) = 0 and w.create_if_missing then
        raise exception 'ABORTED (step 54): "%" exists only as a research draft (%). The owner must choose to promote it or create a clean record. Nothing was changed.', w.label, array_to_string(v_drafts, ', ');
      end if;
    end if;
    if coalesce(array_length(v_ids, 1), 0) > 1 then
      raise exception 'ABORTED (step 54): "%" matches more than one trip record (%). The owner must choose one before this step runs. Nothing was changed.', w.label, array_to_string(v_ids, ', ');
    elsif coalesce(array_length(v_ids, 1), 0) = 1 then
      if exists (select 1 from _s54_priority_ids p where p.id = v_ids[1]) then
        raise exception 'ABORTED (step 54): "%" resolved to priority experience %, which this step must never change.', w.label, v_ids[1];
      end if;
      insert into _s54_targets values (v_ids[1], w.label, w.district) on conflict (id) do nothing;
      raise notice 'STEP54_MATCH % → existing record %', w.label, v_ids[1];
    elsif w.create_if_missing then
      raise notice 'STEP54_MATCH % → no record; one will be created', w.label;
    else
      raise notice 'STEP54_MATCH % → no trip record; nothing created (shown as Coming Soon by its state guide where applicable)', w.label;
    end if;
  end loop;
end
$$;

-- 3. Snapshot the rows about to change.
insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
select '54-priority-catalogue', 'treks', t.id, to_jsonb(t)
  from public.treks t join _s54_targets x on x.id = t.id;
insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
select '54-priority-catalogue', 'trek_pricing', tp.id::text, to_jsonb(tp)
  from public.trek_pricing tp join _s54_targets x on x.id = tp.trek_id;

-- 4. Coming Soon (listed, visible, no booking). Prices are kept, not offered.
update public.treks t
   set publication_status = 'published', is_active = true, availability_status = 'coming_soon',
       is_open = false, bookable = false
  from _s54_targets x
 where x.id = t.id
   and (t.publication_status, t.is_active, t.availability_status, t.is_open, t.bookable)
       is distinct from ('published', true, 'coming_soon', false, false);
update public.trek_pricing tp
   set availability_status = 'coming_soon', updated_at = now()
  from _s54_targets x
 where x.id = tp.trek_id and tp.availability_status is distinct from 'coming_soon';

-- 5. District, only where empty.
update public.treks t
   set district = x.district
  from _s54_targets x
 where x.id = t.id and nullif(btrim(coalesce(t.district, '')), '') is null;

-- 6. Merthi Gudda, only when no record under any spelling exists. The snapshot with no
--    previous row (before_row NULL) and the created row (after_row) let 54R undo it exactly.
with ins as (
  insert into public.treks (
    id, slug, name, region, state, district, country, destination_name, experience_category, source_kind,
    price, highlights, itinerary, inclusions, exclusions, important_info,
    is_active, is_open, bookable, availability_status, publication_status, price_unit, currency,
    display_order, featured, short_description, seo_title, seo_description
  )
  select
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
   where not exists (select 1 from _s54_targets x where x.label = 'Merthigutta')
  on conflict (id) do nothing
  returning *
)
insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row, after_row)
select '54-priority-catalogue', 'treks', ins.id, null, to_jsonb(ins) from ins;

-- 7. Post-checks (any failure rolls the whole step back).
do $$
declare
  v_line text;
  v_bad text;
begin
  select string_agg(p.id, ', ') into v_bad
    from _s54_priority_rows p
    left join public.treks t on t.id = p.id
   where t.id is null or to_jsonb(t) <> p.row_json;
  if v_bad is not null then
    raise exception 'ABORTED (step 54): priority experience row changed: %. Nothing was changed.', v_bad;
  end if;
  select string_agg(p.id, ', ') into v_bad
    from _s54_priority_tiers p
    left join public.trek_pricing tp on tp.id::text = p.id
   where tp.id is null or to_jsonb(tp) <> p.row_json;
  if v_bad is not null then
    raise exception 'ABORTED (step 54): priority experience price tier changed: %. Nothing was changed.', v_bad;
  end if;
  if (select count(*) from public.trek_pricing tp join _s54_priority_ids p on p.id = tp.trek_id)
     <> (select count(*) from _s54_priority_tiers) then
    raise exception 'ABORTED (step 54): the number of priority price tiers changed.';
  end if;
  select string_agg(t.id, ', ') into v_bad
    from public.treks t
   where (t.id in (select id from _s54_targets) or t.id = 'merthi-gudda')
     and public.trek_lifecycle(t) <> 'coming_soon';
  if v_bad is not null then
    raise exception 'ABORTED (step 54): not Coming Soon after the update: %.', v_bad;
  end if;
  if (select count(*) from public.treks) < 28 then
    raise exception 'ABORTED (step 54): fewer than 28 trips.';
  end if;
  for v_line in
    select t.id || ' → ' || public.trek_lifecycle(t) || coalesce(' (' || t.district || ')', '')
      from public.treks t
     where t.id in (select id from _s54_targets) or t.id = 'merthi-gudda'
        or t.id in (select id from _s54_priority_ids)
     order by t.id
  loop
    raise notice 'STEP54 %', v_line;
  end loop;
  raise notice 'STEP54_OK: priority experiences unchanged; Coming Soon set applied. Run 53 again.';
end
$$;

commit;
