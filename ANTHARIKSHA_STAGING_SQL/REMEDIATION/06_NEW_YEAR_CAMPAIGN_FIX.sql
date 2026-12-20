-- =============================================================================
-- REMEDIATION 06 — KUDREMUKH ITINERARY BACKFILL + NEW YEAR 2027 CAMPAIGN FIX
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET       : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- FIXES        :
--   1. STEP94 PREFLIGHT: the normal Kudremukh trip has no itinerary in the database.
--   2. Step 95 NY-01 FAIL (new-year-2027 campaign & ATNEWYEAR2027 missing)
--   3. Step 95 NY-03 FAIL (kudremukh-new-year-2027 missing / itinerary mismatch)
--
-- CANONICAL SOURCE USED:
--   src/data/trekCatalog.js lines 66-70 (existing owner-approved Kudremukh itinerary).
--   Backfills ONLY `public.treks.itinerary` for id = 'kudremukh' when NULL or empty [].
--   Zero price, availability, booking, or coupon rules are altered.
--
-- SAFETY GUARANTEES:
--   * Gokarna & Gokarna New Year 2027 (Rs 7,000 / Rs 5,499 / ATNEWYEAR2027) untouched.
--   * Everything for NY27 is seeded HIDDEN and CLOSED (draft campaign, is_enabled=false,
--     draft trips, unpriced/closed packages, 19 verification items).
--   * Unverified Kyatanamakki stops (Hanging bridge, Samse Tea Estate, Belur Temple)
--     never appear in trip copy — recorded only in campaign_review_items.
--   * Single atomic DO $$ block with zero temp tables (Supavisor / autocommit safe).
-- ROLLBACK     : ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/06R_NEW_YEAR_CAMPAIGN_ROLLBACK.sql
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
  c_approved_kudremukh_itinerary constant jsonb := '[
    {"day": "Day 0 · Friday", "title": "Departure", "items": ["9:30 PM pickup from Majestic, Bangalore", "Overnight drive via Samse Tea Estate & Horanadu temple", "Reach Kalasa/Mullodi homestay by 6 AM"]},
    {"day": "Day 1 · Saturday", "title": "Summit Day", "items": ["Breakfast at the homestay", "Jeep ride to Mullodi trek base", "Begin trek 7:30 AM through shola forest", "Cross 7 rolling hills, grasslands & streams", "Packed lunch at the summit", "After having lunch, descent starts", "Reach base by 5:30 PM", "Homestay dinner + bonfire"]},
    {"day": "Day 2 · Sunday", "title": "Sunrise & Return", "items": ["6 AM sunrise viewpoint walk", "Homestay breakfast", "Depart 10 AM", "Reach Bangalore overnight"]}
  ]'::jsonb;

  v_kud_row public.treks%rowtype;
  v_kud_before jsonb;
  v_kud_after jsonb;
  v_coupons_hash text;
  v_kud_hash text;
  v_kya_hash text;
  v_campaign_id uuid;
  v_review_count integer;
begin
  -- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
  if to_regclass('public.campaign_trek_packages') is null
     or to_regclass('public.campaign_review_items') is null
     or to_regprocedure('public._package_quote(uuid, integer, text, uuid, boolean, date)') is null then
    raise exception 'STEP94 FIX PREFLIGHT: run 04_STEP90_FIX.sql (campaign packages) first.';
  end if;

  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name in ('booking_enquiries', 'bookings')
                and column_name in ('package_variant', 'variant_label')) then
    raise exception 'STEP94 FIX PREFLIGHT: conflicting Step 84 columns detected. Roll back 84_NY27 first.';
  end if;

  if not exists (select 1 from public.coupons where code = 'ATNEWYEAR2027') then
    raise exception 'STEP94 FIX PREFLIGHT: coupon ATNEWYEAR2027 is missing.';
  end if;

  select * into v_kud_row from public.treks where id = 'kudremukh' for update;
  if not found then
    raise exception 'STEP94 FIX PREFLIGHT: normal trip "kudremukh" does not exist.';
  end if;

  -- Freeze coupons & normal trips hashes BEFORE campaign seeding
  select md5(string_agg(to_jsonb(c)::text, '|' order by c.id)) into v_coupons_hash from public.coupons c;
  select md5(to_jsonb(t)::text) into v_kya_hash from public.treks t where t.id = 'kyatanamakki';

  -- ── 1. SAFELY BACKFILL KUDREMUKH ITINERARY ONLY IF EMPTY/NULL ───────────────
  if coalesce(case when jsonb_typeof(v_kud_row.itinerary) = 'array' then jsonb_array_length(v_kud_row.itinerary) else 0 end, 0) = 0 then
    v_kud_before := to_jsonb(v_kud_row);

    update public.treks
       set itinerary = c_approved_kudremukh_itinerary,
           updated_at = now()
     where id = 'kudremukh'
     returning to_jsonb(treks.*) into v_kud_after;

    if not exists (
      select 1 from public.catalogue_change_snapshots s
       where s.change_set = '94-kudremukh-itinerary-backfill' and s.table_name = 'treks' and s.row_id = 'kudremukh'
    ) then
      insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row, after_row)
      values ('94-kudremukh-itinerary-backfill', 'treks', 'kudremukh', v_kud_before, v_kud_after);
    end if;

    raise notice 'STEP94 FIX: Backfilled canonical Kudremukh itinerary from src/data/trekCatalog.js (no prices or lifecycle altered).';
  else
    raise notice 'STEP94 FIX: Normal Kudremukh trip already has % itinerary section(s); left unchanged.', jsonb_array_length(v_kud_row.itinerary);
  end if;

  -- Snapshot kudremukh hash AFTER approved itinerary backfill so Step 94 guarantees no unintended drift
  select md5(to_jsonb(t)::text) into v_kud_hash from public.treks t where t.id = 'kudremukh';

  -- ── 2. IDEMPOTENT CAMPAIGN TRIPS (DRAFT ONLY) ───────────────────────────────
  insert into public.treks (
    id, slug, name, region, state, district, country, destination_name, experience_category, source_kind,
    image, price, offer_price, highlights, itinerary, gallery, inclusions, exclusions, important_info,
    duration, difficulty, distance, altitude,
    is_active, is_open, bookable, availability_status, publication_status, price_unit, currency,
    display_order, featured, seo_title, seo_description
  )
  select 'kudremukh-new-year-2027', 'kudremukh-new-year-2027', 'Kudremukh Trek — New Year 2027',
         k.region, k.state, k.district, k.country, k.destination_name, k.experience_category, k.source_kind,
         k.image, 6499, null, k.highlights, k.itinerary, k.gallery, k.inclusions, k.exclusions, k.important_info,
         k.duration, k.difficulty, k.distance, k.altitude,
         true, true, true, 'available', 'draft', 'per_person', 'INR',
         6, false, 'Kudremukh Trek — New Year 2027 | Anthariksha Trekkers', null
    from public.treks k
   where k.id = 'kudremukh'
  on conflict (id) do nothing;

  insert into public.treks (
    id, slug, name, region, state, district, country, destination_name, experience_category, source_kind,
    image, price, offer_price, highlights, itinerary, gallery, inclusions, exclusions, important_info,
    duration, difficulty, distance, altitude,
    is_active, is_open, bookable, availability_status, publication_status, price_unit, currency,
    display_order, featured, seo_title, seo_description
  )
  select 'kyatanamakki-new-year-2027', 'kyatanamakki-new-year-2027', 'Kyatanamakki Hill Trek — New Year 2027',
         coalesce((select region from public.treks where id = 'kyatanamakki'), 'Chikkamagaluru · Karnataka'),
         'Karnataka',
         (select district from public.treks where id = 'kyatanamakki'),
         'India', 'Kyatanamakki', 'trekking', 'trek',
         (select image from public.treks where id = 'kyatanamakki'),
         5999, null,
         '["Trek of about 14 km", "Hidden waterfalls", "One stream and one waterfall on the trail", "Panoramic Western Ghats views", "Campfire", "Homestay stay and food, as in the Kudremukh New Year package"]'::jsonb,
         '[{"day": "Before the trek", "title": "Reporting and travel (to be confirmed)", "items": ["Reporting point and time: to be confirmed by Anthariksha Trekkers", "With transport: travel with the group (pickup point to be confirmed)", "Without transport: reach the start point on your own (start point to be confirmed)"]},
           {"day": "Trek day", "title": "Kyatanamakki Hill Trek", "items": ["Trek of about 14 km (to be confirmed)", "Hidden waterfalls, one stream and one waterfall on the trail", "Panoramic views of the Western Ghats", "Food and homestay stay, as in the Kudremukh New Year package (homestay to be confirmed)", "Campfire and New Year celebration"]},
           {"day": "After the trek", "title": "Return (to be confirmed)", "items": ["Return time and route: to be confirmed by Anthariksha Trekkers"]}]'::jsonb,
         '[]'::jsonb,
         '["Homestay stay, as in the Kudremukh New Year package", "Food at the homestay, as in the Kudremukh New Year package", "Campfire"]'::jsonb,
         '[]'::jsonb,
         '["Timings, duration, difficulty and fitness requirements are confirmed by our team before bookings open.", "Stream and waterfall sections depend on conditions on the day: follow the trek leader''s instructions.", "Stops not listed in this itinerary are not part of the trip."]'::jsonb,
         null, null, 'About 14 km', null,
         true, true, true, 'available', 'draft', 'per_person', 'INR',
         7, false, 'Kyatanamakki Hill Trek — New Year 2027 | Anthariksha Trekkers', null
  on conflict (id) do nothing;

  -- Ensure Kudremukh campaign itinerary matches normal Kudremukh itinerary strictly
  update public.treks ny
     set itinerary = k.itinerary
    from public.treks k
   where ny.id = 'kudremukh-new-year-2027'
     and k.id = 'kudremukh'
     and ny.itinerary::text is distinct from k.itinerary::text;

  -- ── 3. SEASONAL CAMPAIGN (DRAFT, DISABLED, NO DATES) ────────────────────────
  insert into public.seasonal_campaigns (
    slug, title, subtitle, description, status, is_enabled, coupon_id, highlights, featured_on_homepage, display_order
  )
  select 'new-year-2027', 'New Year 2027 Treks',
         'Kudremukh or Kyatanamakki Hill Trek',
         'Welcome 2027 in the Western Ghats: trek, campfire, homestay stay and food, and New Year party vibes. Choose with transport or without transport.',
         'draft', false, c.id,
         '["New Year party vibes", "Campfire", "Homestay stay and food", "Western Ghats views", "With or without transport"]'::jsonb,
         false, 15
    from public.coupons c where c.code = 'ATNEWYEAR2027'
  on conflict (slug) do nothing;

  select id into v_campaign_id from public.seasonal_campaigns where slug = 'new-year-2027';

  insert into public.campaign_treks (campaign_id, trek_id, base_trek_id, highlights, activities, celebration_note, is_featured, display_order)
  values (
    v_campaign_id, 'kudremukh-new-year-2027', 'kudremukh',
    '["Kudremukh summit trek", "New Year party vibes", "Campfire", "Homestay stay and food"]'::jsonb,
    '["Trek", "Campfire", "New Year celebration"]'::jsonb,
    'New Year party vibes with the group — celebration details are confirmed by our team.',
    true, 10
  )
  on conflict (campaign_id, trek_id) do nothing;

  insert into public.campaign_treks (campaign_id, trek_id, base_trek_id, highlights, activities, celebration_note, is_featured, display_order)
  values (
    v_campaign_id, 'kyatanamakki-new-year-2027', null,
    '["About 14 km trek", "Hidden waterfalls", "Western Ghats views", "New Year party vibes", "Campfire"]'::jsonb,
    '["Trek", "Stream and waterfall", "Campfire", "New Year celebration"]'::jsonb,
    'New Year party vibes with the group — celebration details are confirmed by our team.',
    true, 20
  )
  on conflict (campaign_id, trek_id) do nothing;

  -- ── 4. FOUR UNPRICED CLOSED PACKAGES ─────────────────────────────────────────
  insert into public.campaign_trek_packages (
    campaign_id, trek_id, package_key, label, list_price_inr, campaign_price_inr, coupon_eligible,
    campaign_price_requires_coupon, seat_limit, booking_open, is_enabled, inclusions, exclusions, display_order
  )
  select v_campaign_id, t.trek_id, p.package_key, p.label, null, null, true, true, null, false, false,
         p.inclusions, p.exclusions, p.ord
    from (values ('kudremukh-new-year-2027'), ('kyatanamakki-new-year-2027')) t(trek_id)
   cross join (values
     ('with_transport', 'With transport', '["Group transport (pickup point and vehicle confirmed by our team)"]'::jsonb, '[]'::jsonb, 10),
     ('without_transport', 'Without transport (own travel)', '[]'::jsonb, '["Travel to and from the start point"]'::jsonb, 20)
   ) p(package_key, label, inclusions, exclusions, ord)
  on conflict (campaign_id, trek_id, package_key) do nothing;

  -- ── 5. NINETEEN VERIFICATION ITEMS ──────────────────────────────────────────
  insert into public.campaign_review_items (campaign_id, trek_id, item)
  select v_campaign_id, x.trek_id, x.item
    from (values
      ('kyatanamakki-new-year-2027', 'Hanging bridge on the route: verify before it is mentioned'),
      ('kyatanamakki-new-year-2027', 'Samse Tea Estate stop: verify before it is mentioned'),
      ('kyatanamakki-new-year-2027', 'Belur Temple visit: verify before it is mentioned'),
      ('kyatanamakki-new-year-2027', 'Trek distance of about 14 km (the normal Kyatanamakki trip says 5 km)'),
      ('kyatanamakki-new-year-2027', 'Duration and day-by-day plan'),
      ('kyatanamakki-new-year-2027', 'Reporting point, reporting time and departure time'),
      ('kyatanamakki-new-year-2027', 'Return time and route'),
      ('kyatanamakki-new-year-2027', 'Difficulty level and fitness requirement'),
      ('kyatanamakki-new-year-2027', 'Homestay name, location and meals included'),
      ('kyatanamakki-new-year-2027', 'Inclusions and exclusions (trek leader, permits, entry fees)'),
      ('kyatanamakki-new-year-2027', 'Permission to use the route (forest or private land)'),
      ('kyatanamakki-new-year-2027', 'Stream crossing and waterfall safety arrangements'),
      ('kyatanamakki-new-year-2027', 'Wording: "hidden waterfalls" and "one waterfall"'),
      ('kyatanamakki-new-year-2027', 'Campaign photos (the normal Kyatanamakki photo is used for now)'),
      ('kyatanamakki-new-year-2027', 'With-transport option: pickup point and vehicle'),
      ('kudremukh-new-year-2027', 'With-transport option: pickup point and vehicle'),
      ('kudremukh-new-year-2027', 'Without-transport option: start point and reporting time'),
      ('kudremukh-new-year-2027', 'Day labels of the approved itinerary (Friday to Sunday) against the New Year dates'),
      ('kudremukh-new-year-2027', 'New Year celebration details shown on the campaign page')
    ) x(trek_id, item)
  on conflict (campaign_id, trek_id, item) do nothing;

  -- ── 6. STRICT POST-CONDITIONS ───────────────────────────────────────────────
  if v_coupons_hash is distinct from (select md5(string_agg(to_jsonb(c)::text, '|' order by c.id)) from public.coupons c) then
    raise exception 'STEP94 FIX ABORTED: coupons modified unexpectedly.';
  end if;
  if v_kud_hash is distinct from (select md5(to_jsonb(t)::text) from public.treks t where t.id = 'kudremukh') then
    raise exception 'STEP94 FIX ABORTED: normal kudremukh row modified outside itinerary backfill.';
  end if;
  if v_kya_hash is not null and v_kya_hash is distinct from (select md5(to_jsonb(t)::text) from public.treks t where t.id = 'kyatanamakki') then
    raise exception 'STEP94 FIX ABORTED: normal kyatanamakki row modified unexpectedly.';
  end if;
  if (select itinerary::text from public.treks where id = 'kudremukh-new-year-2027')
     is distinct from (select itinerary::text from public.treks where id = 'kudremukh') then
    raise exception 'STEP94 FIX ABORTED: kudremukh campaign itinerary does not match normal kudremukh exactly.';
  end if;
  if exists (select 1 from public.treks where id = 'kyatanamakki-new-year-2027'
              and concat_ws(' ', highlights::text, itinerary::text, inclusions::text, important_info::text) ~* '(hanging bridge|samse|belur)') then
    raise exception 'STEP94 FIX ABORTED: unverified stop appeared in Kyatanamakki trip copy.';
  end if;
  if exists (select 1 from public.seasonal_campaigns where slug = 'new-year-2027' and (status <> 'draft' or is_enabled))
     or exists (select 1 from public.treks where id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027') and publication_status <> 'draft')
     or exists (select 1 from public.campaign_trek_packages where campaign_id = v_campaign_id and (is_enabled or booking_open or list_price_inr is not null)) then
    raise exception 'STEP94 FIX ABORTED: campaign, trip, or package was left live/open/priced.';
  end if;

  select count(*) into v_review_count from public.campaign_review_items where campaign_id = v_campaign_id;
  raise notice 'STEP94_FIX_OK: NY27 campaign ready (hidden/draft/unpriced) with % verification items. Run 95 / 07 verification.', v_review_count;
end
$$;

commit;
