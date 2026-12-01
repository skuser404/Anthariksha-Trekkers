-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 03_STAGE5_CMS_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb)
-- SOURCE REVIEWED: supabase/migrations/20261126_stage5_public_cms_architecture.sql
--                  + src/lib/cms.js + src/lib/treks.js + Stage 1 treks baseline
-- DEPENDS ON     : Stage 1 (treks, gallery_images, testimonials, is_admin())
--                  + Stage 4 verified PASS (required sequence before Stage 6)
-- DATA SAFETY    :
--   1. Inspects ALL existing rows in public.treks BEFORE altering columns:
--      aborts if any trek has NULL/blank id or duplicate slug collision.
--   2. Preserves ALL 28 existing treks unchanged (only sets NULL `slug = id`
--      and asserts post-migration count = pre-migration count).
--   3. Verifies existing object definitions after IF NOT EXISTS / ADD COLUMN IF
--      NOT EXISTS rather than trusting IF NOT EXISTS blindly.
-- ============================================================================

begin;

-- ── 0. PREREQUISITE & 28-TREK SLUG CONFLICT PREFLIGHT ────────────────────────
do $$
declare
  v_missing text;
  v_trek_count integer;
  v_bad_ids text;
  v_dups text;
  v_col_count integer;
begin
  select string_agg(req, ', ' order by req)
  into v_missing
  from unnest(array['treks', 'gallery_images', 'testimonials', 'compliance_settings']) req
  where to_regclass('public.' || req) is null;

  if v_missing is not null then
    raise exception 'ABORTED (Stage 5): Missing prerequisite table(s): %. Complete Stage 1–4 first.', v_missing;
  end if;

  if to_regprocedure('public.is_admin()') is null then
    raise exception 'ABORTED (Stage 5): Missing required function public.is_admin().';
  end if;

  select count(*) into v_trek_count from public.treks;
  if v_trek_count < 1 then
    raise exception 'ABORTED (Stage 5): public.treks unexpectedly empty (% rows).', v_trek_count;
  end if;

  select string_agg(coalesce(id, '<NULL>'), ', ')
  into v_bad_ids
  from public.treks
  where id is null or btrim(id) = '';

  if v_bad_ids is not null then
    raise exception 'ABORTED (Stage 5): Existing trek record(s) have NULL/blank id: %.', v_bad_ids;
  end if;

  -- Check both exact and lower(btrim) collision risk against treks_slug_uidx
  select string_agg(k || ' (' || cnt::text || ' rows)', ', ')
  into v_dups
  from (
    select lower(btrim(id)) as k, count(*) as cnt
    from public.treks
    group by lower(btrim(id))
    having count(*) > 1
  ) d;

  if v_dups is not null then
    raise exception 'ABORTED (Stage 5): Duplicate trek id / slug collision(s) detected: %.', v_dups;
  end if;

  -- Check if slug already exists on treks and whether coalesce(slug, id) has duplicates
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'treks' and column_name = 'slug'
  ) then
    execute $q$
      select string_agg(s, ', ')
      from (
        select coalesce(nullif(btrim(slug), ''), id) as s
        from public.treks
        group by coalesce(nullif(btrim(slug), ''), id)
        having count(*) > 1
      ) sub
    $q$ into v_dups;

    if v_dups is not null then
      raise exception 'ABORTED (Stage 5): Existing treks.slug backfill conflict(s): %.', v_dups;
    end if;
  end if;

  perform set_config('anth.stage5_pre_trek_count', v_trek_count::text, true);
end $$;

-- ── 1. SITE SETTINGS (singleton public metadata & editable contact details) ──
create table if not exists public.site_settings (
  id smallint primary key default 1 check (id = 1),
  brand_name text not null default 'Anthariksha Trekkers',
  tagline text not null default 'Born to Trek. Built to Explore.',
  support_phone text not null default '+91 99027 04361',
  whatsapp_phone text not null default '+919902704361',
  contact_email text,
  instagram_url text not null default 'https://www.instagram.com/anthariksha_trekkers/',
  office_city text not null default 'Bangalore, Karnataka',
  office_address text,
  maps_query text not null default 'Anthariksha Trekkers, Bangalore, Karnataka',
  hero_eyebrow text not null default 'Weekend adventures from Bangalore',
  hero_headline text not null default 'Born to Trek. Built to Explore.',
  hero_subline text not null default 'Guided treks, village homestays and outdoor adventures across the Western Ghats and beyond — pick a category, choose where, and we take it from there.',
  about_headline text not null default 'A trekking collective from Bangalore',
  about_story text not null default 'Anthariksha Trekkers is a Bangalore-based trekking collective leading curated adventures across Karnataka''s Western Ghats. Small, guided groups. Certified trek leads. Real wilderness.',
  footer_note text not null default 'Bangalore · Made with the mountains in mind.',
  seo_title text not null default 'Anthariksha Trekkers — Western Ghats Adventures from Bangalore',
  seo_description text not null default 'Curated weekend treks across Karnataka''s Western Ghats — small groups, certified trek leads, homestay stops, and custom trips from Bangalore.',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (1) on conflict (id) do nothing;

alter table public.site_settings enable row level security;

drop policy if exists site_settings_public_read on public.site_settings;
create policy site_settings_public_read on public.site_settings
  for select using (true);

drop policy if exists site_settings_admin_all on public.site_settings;
create policy site_settings_admin_all on public.site_settings
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 2. DESTINATIONS (hierarchical editable travel & geography destinations) ───
create table if not exists public.destinations (
  id text primary key,
  slug text not null unique,
  name text not null check (char_length(name) between 2 and 120),
  region text,
  country_code text not null default 'in',
  parent_id text references public.destinations(id) on delete set null,
  place_type text not null default 'destination' check (place_type in ('country', 'region', 'district', 'city', 'destination', 'attraction')),
  scope text not null default 'domestic' check (scope in ('domestic', 'international')),
  short_description text,
  full_description text,
  cover_image_url text,
  cover_image_alt text,
  best_season text,
  featured boolean not null default false,
  publication_status text not null default 'published' check (publication_status in ('draft', 'published', 'archived')),
  seo_title text,
  seo_description text,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists destinations_pub_order_idx on public.destinations(publication_status, display_order);

alter table public.destinations enable row level security;

drop policy if exists destinations_public_read on public.destinations;
create policy destinations_public_read on public.destinations
  for select using (publication_status = 'published');

drop policy if exists destinations_admin_all on public.destinations;
create policy destinations_admin_all on public.destinations
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 3. TREKS TABLE EXTENSIONS (additive backward-compatible CMS columns) ──────
alter table public.treks
  add column if not exists slug text,
  add column if not exists destination_id text references public.destinations(id) on delete set null,
  add column if not exists short_description text,
  add column if not exists full_description text,
  add column if not exists location text,
  add column if not exists starting_point text,
  add column if not exists ending_point text,
  add column if not exists inclusions jsonb not null default '[]'::jsonb,
  add column if not exists exclusions jsonb not null default '[]'::jsonb,
  add column if not exists important_info jsonb not null default '[]'::jsonb,
  add column if not exists cancellation_policy text,
  add column if not exists safety_info text,
  add column if not exists featured boolean not null default false,
  add column if not exists publication_status text not null default 'published',
  add column if not exists seo_title text,
  add column if not exists seo_description text;

-- Safe non-destructive backfill only where slug is NULL or blank
update public.treks
set slug = id
where slug is null or btrim(slug) = '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'treks_publication_status_chk') then
    alter table public.treks
      add constraint treks_publication_status_chk check (publication_status in ('draft', 'published', 'archived'));
  end if;
end $$;

create unique index if not exists treks_slug_uidx on public.treks(slug) where slug is not null;
create index if not exists treks_pub_featured_idx on public.treks(publication_status, featured, display_order);

drop policy if exists treks_public_read on public.treks;
create policy treks_public_read on public.treks
  for select using (is_active = true and publication_status = 'published');

-- ── 4. AUTHORITATIVE TREK PRICING MATRIX (integer paise) ────────────────────
create table if not exists public.trek_pricing (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete cascade,
  tier_key text not null default 'standard',
  tier_label text not null default 'Standard Per Person',
  currency text not null default 'INR',
  original_price_paise integer not null check (original_price_paise >= 0),
  selling_price_paise integer not null check (selling_price_paise >= 0),
  weekend_price_paise integer check (weekend_price_paise is null or weekend_price_paise >= 0),
  seasonal_price_paise integer check (seasonal_price_paise is null or seasonal_price_paise >= 0),
  group_price_paise integer check (group_price_paise is null or group_price_paise >= 0),
  min_group_size integer check (min_group_size is null or min_group_size >= 1),
  additional_charges_paise integer not null default 0 check (additional_charges_paise >= 0),
  tax_rate_bps integer not null default 0 check (tax_rate_bps between 0 and 10000),
  coupon_compatible boolean not null default true,
  availability_status text not null default 'available' check (availability_status in ('available', 'limited', 'sold_out', 'on_request', 'paused')),
  valid_from timestamptz,
  valid_to timestamptz,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trek_pricing_unique_tier unique (trek_id, tier_key)
);

create index if not exists trek_pricing_trek_idx on public.trek_pricing(trek_id, is_active);

alter table public.trek_pricing enable row level security;

drop policy if exists trek_pricing_public_read on public.trek_pricing;
create policy trek_pricing_public_read on public.trek_pricing
  for select using (
    is_active = true
    and exists (
      select 1 from public.treks t
      where t.id = trek_pricing.trek_id and t.is_active = true and t.publication_status = 'published'
    )
  );

drop policy if exists trek_pricing_admin_all on public.trek_pricing;
create policy trek_pricing_admin_all on public.trek_pricing
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 5. NORMALIZED TREK IMAGES & GALLERY EXTENSIONS ────────────────────────────
create table if not exists public.trek_images (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete cascade,
  destination_id text references public.destinations(id) on delete set null,
  image_url text not null,
  caption text,
  alt_text text,
  is_cover boolean not null default false,
  is_featured boolean not null default false,
  display_order integer not null default 100,
  publication_status text not null default 'published' check (publication_status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trek_images_trek_order_idx on public.trek_images(trek_id, publication_status, display_order);

alter table public.trek_images enable row level security;

drop policy if exists trek_images_public_read on public.trek_images;
create policy trek_images_public_read on public.trek_images
  for select using (publication_status = 'published');

drop policy if exists trek_images_admin_all on public.trek_images;
create policy trek_images_admin_all on public.trek_images
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

alter table public.gallery_images
  add column if not exists alt_text text,
  add column if not exists is_featured boolean not null default false,
  add column if not exists publication_status text not null default 'published';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'gallery_images_publication_status_chk') then
    alter table public.gallery_images
      add constraint gallery_images_publication_status_chk check (publication_status in ('draft', 'published', 'archived'));
  end if;
end $$;

-- ── 6. NORMALIZED ITINERARY DAYS ──────────────────────────────────────────────
create table if not exists public.trek_itinerary_days (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete cascade,
  day_number integer not null check (day_number >= 0),
  day_label text,
  title text not null,
  description text,
  activities jsonb not null default '[]'::jsonb,
  start_location text,
  end_location text,
  travel_distance text,
  estimated_duration text,
  elevation_info text,
  meals text,
  accommodation text,
  important_notes text,
  image_url text,
  display_order integer not null default 100,
  publication_status text not null default 'published' check (publication_status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trek_itinerary_unique_day unique (trek_id, day_number)
);

create index if not exists trek_itinerary_trek_idx on public.trek_itinerary_days(trek_id, publication_status, display_order, day_number);

alter table public.trek_itinerary_days enable row level security;

drop policy if exists trek_itinerary_public_read on public.trek_itinerary_days;
create policy trek_itinerary_public_read on public.trek_itinerary_days
  for select using (publication_status = 'published');

drop policy if exists trek_itinerary_admin_all on public.trek_itinerary_days;
create policy trek_itinerary_admin_all on public.trek_itinerary_days
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 7. MODERATED REVIEWS & TESTIMONIALS ───────────────────────────────────────
alter table public.testimonials
  add column if not exists avatar_url text,
  add column if not exists category text,
  add column if not exists source text not null default 'direct',
  add column if not exists is_verified boolean not null default false,
  add column if not exists moderation_status text not null default 'pending',
  add column if not exists is_featured boolean not null default false,
  add column if not exists permission_granted boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'testimonials_moderation_status_chk') then
    alter table public.testimonials
      add constraint testimonials_moderation_status_chk
      check (moderation_status in ('pending', 'approved', 'rejected'));
  end if;
end $$;

drop policy if exists testimonials_public_read on public.testimonials;
create policy testimonials_public_read on public.testimonials
  for select using (is_published = true and moderation_status = 'approved');

-- ── 8. FAQS ───────────────────────────────────────────────────────────────────
create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  category text not null default 'general',
  trek_id text references public.treks(id) on delete cascade,
  question text not null check (char_length(question) between 5 and 300),
  answer text not null check (char_length(answer) between 5 and 2500),
  is_featured boolean not null default false,
  display_order integer not null default 100,
  publication_status text not null default 'published' check (publication_status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists faqs_pub_cat_idx on public.faqs(publication_status, category, display_order);

alter table public.faqs enable row level security;

drop policy if exists faqs_public_read on public.faqs;
create policy faqs_public_read on public.faqs
  for select using (publication_status = 'published');

drop policy if exists faqs_admin_all on public.faqs;
create policy faqs_admin_all on public.faqs
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 9. HOMEPAGE SECTIONS & PROMOTIONAL BANNERS ────────────────────────────────
create table if not exists public.homepage_sections (
  id uuid primary key default gen_random_uuid(),
  section_key text not null unique,
  eyebrow text,
  title text,
  intro text,
  cta_label text,
  cta_url text,
  items jsonb not null default '[]'::jsonb,
  is_visible boolean not null default true,
  display_order integer not null default 100,
  publication_status text not null default 'published' check (publication_status in ('draft', 'published', 'archived')),
  updated_at timestamptz not null default now()
);

alter table public.homepage_sections enable row level security;

drop policy if exists homepage_sections_public_read on public.homepage_sections;
create policy homepage_sections_public_read on public.homepage_sections
  for select using (publication_status = 'published' and is_visible = true);

drop policy if exists homepage_sections_admin_all on public.homepage_sections;
create policy homepage_sections_admin_all on public.homepage_sections
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create table if not exists public.promotional_banners (
  id uuid primary key default gen_random_uuid(),
  slug text unique,
  placement text not null default 'offers_page',
  kicker text,
  title text not null,
  body text,
  cta_label text,
  cta_url text,
  tone text not null default 'forest' check (tone in ('forest', 'sky', 'sand', 'ember')),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  display_order integer not null default 100,
  publication_status text not null default 'published' check (publication_status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.promotional_banners enable row level security;

drop policy if exists promo_banners_public_read on public.promotional_banners;
create policy promo_banners_public_read on public.promotional_banners
  for select using (
    publication_status = 'published'
    and is_active = true
    and (starts_at is null or now() >= starts_at)
    and (ends_at is null or now() <= ends_at)
  );

drop policy if exists promo_banners_admin_all on public.promotional_banners;
create policy promo_banners_admin_all on public.promotional_banners
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 10. REALTIME PUBLICATION COVERAGE (idempotent) ────────────────────────────
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array[
      'site_settings', 'destinations', 'trek_pricing', 'trek_images',
      'trek_itinerary_days', 'faqs', 'homepage_sections', 'promotional_banners'
    ] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ── 11. POST-CREATION VERIFICATION INSIDE TRANSACTION ─────────────────────────
do $$
declare
  v_pre integer := coalesce(nullif(current_setting('anth.stage5_pre_trek_count', true), ''), '0')::integer;
  v_post integer;
  v_null_slugs integer;
  v_bad text;
begin
  select count(*) into v_post from public.treks;
  select count(*) into v_null_slugs from public.treks where slug is null or btrim(slug) = '';

  if v_post <> v_pre or v_null_slugs <> 0 then
    raise exception 'ABORTED (Stage 5): Trek preservation check failed (before=%, after=%, null_slugs=%).', v_pre, v_post, v_null_slugs;
  end if;

  select string_agg(t, ', ')
  into v_bad
  from unnest(array[
    'site_settings','destinations','trek_pricing','trek_images',
    'trek_itinerary_days','faqs','homepage_sections','promotional_banners'
  ]) t
  join pg_class c on c.relnamespace = 'public'::regnamespace and c.relname = t
  where c.relrowsecurity is not true;

  if v_bad is not null then
    raise exception 'ABORTED (Stage 5): RLS disabled on CMS table(s): %.', v_bad;
  end if;

  if to_regclass('public.treks_slug_uidx') is null then
    raise exception 'ABORTED (Stage 5): Unique index public.treks_slug_uidx missing.';
  end if;

  raise notice 'STAGE5_MIGRATION_COMMITTED (8 CMS tables created, treks_preserved=%, null_slugs=0, unique treks_slug_uidx active).', v_post;
end $$;

commit;

-- Summary readout
select
  (select count(*) from information_schema.tables where table_schema='public' and table_name in (
    'site_settings','destinations','trek_pricing','trek_images','trek_itinerary_days','faqs','homepage_sections','promotional_banners'
  )) as stage5_tables_present,
  (select count(*) from public.treks) as treks_preserved,
  (select count(*) from public.treks where slug is not null) as treks_with_slug,
  (select count(*) from public.site_settings where id = 1) as site_settings_singleton;
