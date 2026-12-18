-- =============================================================================
-- STEP 94 — New Year 2027 campaign: Kudremukh and Kyatanamakki Hill Trek (STAGING ONLY, DATA)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production.
-- Requires:    90 (campaign packages). The normal trip "kudremukh" must exist with its approved
--              itinerary.
-- Kind:        data. Everything is created HIDDEN and CLOSED:
--                * campaign "new-year-2027": draft, switched off, no dates;
--                * the two campaign trips: draft (not on the website, not bookable);
--                * four packages (with / without transport): hidden, closed, NO PRICE.
--              Nothing appears on the website until an administrator enters the package
--              prices, the departure date and seats, resolves the review items, publishes the
--              trips and switches the campaign on — all from the admin panel.
--
-- Supplied by the owner (used as given)
--   Kudremukh (campaign):  original Rs 6,499, campaign Rs 3,549; the existing approved
--                          Kudremukh itinerary EXACTLY; New Year party vibes only on the
--                          campaign page.
--   Kyatanamakki Hill Trek: original Rs 5,999, campaign Rs 3,499; about 14 km; hidden
--                          waterfalls; one stream and one waterfall; panoramic Western Ghats
--                          views; New Year party vibes; campfire; food and homestay as in the
--                          Kudremukh package.
--   Coupon ATNEWYEAR2027 for both campaign treks.
--
-- Not decided here (owner input; see docs/completion/new_year_2027/05_OWNER_CONFIRMATIONS.md)
--   * Which package the supplied prices belong to (with transport, without transport, or
--     both) and the other package's prices — entered in Admin > Campaigns > Packages.
--     The supplied figures are kept on the trip rows (treks.price = original) only so that the
--     trip has a price; the website prices campaign trips from their packages.
--   * Whether the campaign price needs the coupon (default here: yes, as for Gokarna) or is
--     the price for everyone.
--   * Departure date(s), seats, campaign start / end, coupon expiry and per-customer limit.
--   * Every Kyatanamakki item listed in campaign_review_items below.
--
-- Not changed: the normal "kudremukh" and "kyatanamakki" trips, ATNEWYEAR2027 (its Gokarna rule
-- is untouched — on campaign trips it applies through the packages), Gokarna, payments.
--
-- Rollback: 94R. Verify: 95 (read-only).
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.campaign_trek_packages') is null or to_regclass('public.campaign_review_items') is null
     or to_regprocedure('public._package_quote(uuid, integer, text, uuid, boolean, date)') is null then
    raise exception 'STEP94 PREFLIGHT: step 90 (campaign packages) is not installed.';
  end if;
  if not exists (select 1 from public.coupons where code = 'ATNEWYEAR2027') then
    raise exception 'STEP94 PREFLIGHT: coupon ATNEWYEAR2027 (step 50) is missing.';
  end if;
  if not exists (select 1 from public.treks where id = 'kudremukh') then
    raise exception 'STEP94 PREFLIGHT: the normal trip "kudremukh" is not in the database.';
  end if;
  if coalesce((select jsonb_array_length(itinerary) from public.treks
                where id = 'kudremukh' and jsonb_typeof(itinerary) = 'array'), 0) = 0 then
    raise exception 'STEP94 PREFLIGHT: the normal Kudremukh trip has no itinerary in the database. Enter the approved itinerary first; it is copied unchanged.';
  end if;
  if exists (select 1 from public.seasonal_campaigns where slug = 'new-year-2027')
     or exists (select 1 from public.treks where id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027')) then
    raise exception 'STEP94 PREFLIGHT: the New Year 2027 campaign or its trips already exist (another script, e.g. 84_NY27, may have created them). Run its rollback first.';
  end if;
end $$;

create temp table _s94_guard on commit drop as
  select 'coupons' k, md5(string_agg(to_jsonb(c)::text, '|' order by c.id)) h from public.coupons c
  union all select 'kudremukh', md5(to_jsonb(t)::text) from public.treks t where t.id = 'kudremukh'
  union all select 'kyatanamakki', md5(to_jsonb(t)::text) from public.treks t where t.id = 'kyatanamakki';

-- ── 1. THE TWO CAMPAIGN TRIPS (draft) ────────────────────────────────────────
-- Kudremukh: an exact copy of the approved trip content (itinerary, highlights, inclusions,
-- exclusions, important information, photos, duration, difficulty, distance, altitude).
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
  from public.treks k where k.id = 'kudremukh';

-- Kyatanamakki Hill Trek: only the supplied facts. Everything else is marked "to be confirmed"
-- and listed as a review item. The hanging bridge, Samse Tea Estate and Belur Temple are NOT
-- mentioned anywhere on the trip until they are verified.
insert into public.treks (
  id, slug, name, region, state, district, country, destination_name, experience_category, source_kind,
  image, price, offer_price, highlights, itinerary, gallery, inclusions, exclusions, important_info,
  duration, difficulty, distance, altitude,
  is_active, is_open, bookable, availability_status, publication_status, price_unit, currency,
  display_order, featured, seo_title, seo_description
)
select 'kyatanamakki-new-year-2027', 'kyatanamakki-new-year-2027', 'Kyatanamakki Hill Trek — New Year 2027',
       (select region from public.treks where id = 'kyatanamakki'), 'Karnataka',
       (select district from public.treks where id = 'kyatanamakki'), 'India', 'Kyatanamakki', 'trekking', 'trek',
       (select image from public.treks where id = 'kyatanamakki'), 5999, null,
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
       7, false, 'Kyatanamakki Hill Trek — New Year 2027 | Anthariksha Trekkers', null;

-- ── 2. THE CAMPAIGN (draft, switched off, no dates) ──────────────────────────
insert into public.seasonal_campaigns (
  slug, title, subtitle, description, status, is_enabled, coupon_id, highlights, featured_on_homepage, display_order
)
select 'new-year-2027', 'New Year 2027 Treks',
       'Kudremukh or Kyatanamakki Hill Trek',
       'Welcome 2027 in the Western Ghats: trek, campfire, homestay stay and food, and New Year party vibes. Choose with transport or without transport.',
       'draft', false, c.id,
       '["New Year party vibes", "Campfire", "Homestay stay and food", "Western Ghats views", "With or without transport"]'::jsonb,
       false, 15
  from public.coupons c where c.code = 'ATNEWYEAR2027';

-- Campaign presentation (the New Year party content lives here, not on the normal trip).
insert into public.campaign_treks (campaign_id, trek_id, base_trek_id, highlights, activities, celebration_note, is_featured, display_order)
select c.id, 'kudremukh-new-year-2027', 'kudremukh',
       '["Kudremukh summit trek", "New Year party vibes", "Campfire", "Homestay stay and food"]'::jsonb,
       '["Trek", "Campfire", "New Year celebration"]'::jsonb,
       'New Year party vibes with the group — celebration details are confirmed by our team.',
       true, 10
  from public.seasonal_campaigns c where c.slug = 'new-year-2027';

insert into public.campaign_treks (campaign_id, trek_id, base_trek_id, highlights, activities, celebration_note, is_featured, display_order)
select c.id, 'kyatanamakki-new-year-2027', null,
       '["About 14 km trek", "Hidden waterfalls", "Western Ghats views", "New Year party vibes", "Campfire"]'::jsonb,
       '["Trek", "Stream and waterfall", "Campfire", "New Year celebration"]'::jsonb,
       'New Year party vibes with the group — celebration details are confirmed by our team.',
       true, 20
  from public.seasonal_campaigns c where c.slug = 'new-year-2027';

-- ── 3. PACKAGES: hidden, closed, no price (entered by the owner in admin) ────
insert into public.campaign_trek_packages (
  campaign_id, trek_id, package_key, label, list_price_inr, campaign_price_inr, coupon_eligible,
  campaign_price_requires_coupon, seat_limit, booking_open, is_enabled, inclusions, exclusions, display_order)
select c.id, t.trek_id, p.package_key, p.label, null, null, true, true, null, false, false,
       p.inclusions, p.exclusions, p.ord
  from public.seasonal_campaigns c
 cross join (values ('kudremukh-new-year-2027'), ('kyatanamakki-new-year-2027')) t(trek_id)
 cross join (values
   ('with_transport', 'With transport', '["Group transport (pickup point and vehicle confirmed by our team)"]'::jsonb, '[]'::jsonb, 10),
   ('without_transport', 'Without transport (own travel)', '[]'::jsonb, '["Travel to and from the start point"]'::jsonb, 20)
 ) p(package_key, label, inclusions, exclusions, ord)
 where c.slug = 'new-year-2027';

-- ── 4. ITEMS WAITING FOR VERIFICATION (block opening bookings until resolved) ─
insert into public.campaign_review_items (campaign_id, trek_id, item)
select c.id, x.trek_id, x.item
  from public.seasonal_campaigns c
 cross join (values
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
 where c.slug = 'new-year-2027';

-- ── 5. POST-CONDITIONS ───────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from _s94_guard g where g.k = 'coupons'
              and g.h is distinct from (select md5(string_agg(to_jsonb(c)::text, '|' order by c.id)) from public.coupons c)) then
    raise exception 'STEP94 ABORTED: a coupon changed.';
  end if;
  if exists (select 1 from _s94_guard g where g.k in ('kudremukh', 'kyatanamakki')
              and g.h is distinct from (select md5(to_jsonb(t)::text) from public.treks t where t.id = g.k)) then
    raise exception 'STEP94 ABORTED: a normal trip changed.';
  end if;
  if (select itinerary::text from public.treks where id = 'kudremukh-new-year-2027')
     is distinct from (select itinerary::text from public.treks where id = 'kudremukh') then
    raise exception 'STEP94 ABORTED: the Kudremukh itinerary was not copied exactly.';
  end if;
  if exists (select 1 from public.treks where id = 'kyatanamakki-new-year-2027'
              and (concat_ws(' ', highlights::text, itinerary::text, inclusions::text, important_info::text) ~* '(hanging bridge|samse|belur)')) then
    raise exception 'STEP94 ABORTED: an unverified stop appears in the Kyatanamakki trip content.';
  end if;
  if exists (select 1 from public.seasonal_campaigns where slug = 'new-year-2027' and (status <> 'draft' or is_enabled))
     or exists (select 1 from public.treks where id in ('kudremukh-new-year-2027', 'kyatanamakki-new-year-2027') and publication_status <> 'draft')
     or exists (select 1 from public.campaign_trek_packages k join public.seasonal_campaigns c on c.id = k.campaign_id
                 where c.slug = 'new-year-2027' and (k.is_enabled or k.booking_open or k.list_price_inr is not null)) then
    raise exception 'STEP94 ABORTED: something was created visible, open or priced.';
  end if;
  raise notice 'STEP94_OK: New Year 2027 campaign created hidden and closed: 2 draft trips, 4 packages without prices, % review items.',
    (select count(*) from public.campaign_review_items r join public.seasonal_campaigns c on c.id = r.campaign_id where c.slug = 'new-year-2027');
end $$;

commit;
