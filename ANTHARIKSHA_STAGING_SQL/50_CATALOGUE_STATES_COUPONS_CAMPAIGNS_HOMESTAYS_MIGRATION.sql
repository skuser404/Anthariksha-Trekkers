-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (<staging-ref>)
-- NEVER RUN ON   : Production without explicit owner approval
-- DEPENDS ON     : Steps 15–17 (IAM), 16 (_audit, _require_admin_step_up), 33 (booking_enquiries),
--                  43 (unified catalogue + pricing). Independent of 45–49 (before or after).
-- RE-RUNNABLE    : yes (IF NOT EXISTS / CREATE OR REPLACE / ON CONFLICT DO NOTHING).
-- DATA SAFETY    : Additive. No table or column is dropped. Existing treks, coupons, bookings and
--                  enquiries are preserved; the only change to existing rows is filling an empty
--                  `treks.state` from the "… · <State>" suffix of `treks.region`.
-- PURPOSE        :
--   1. States managed in admin: `catalogue_states` (auto / enabled / unavailable / hidden).
--   2. Coupons: server-side create / update / activate / delete-or-archive, per-person fixed
--      discounts, enquiry-level redemptions (usage history), duplicate prevention.
--   3. One server pricing routine (`_booking_quote`) used by the price preview, the enquiry
--      submission and the public campaign feed. The client never sends an amount.
--   4. Enquiries record a server-computed quote (price, coupon, discount) that customers cannot
--      change afterwards.
--   5. Seasonal campaign engine: `seasonal_campaigns` + `campaign_treks` (promotional price,
--      coupon, banner, highlights, schedule, homepage featuring) and `get_live_campaigns()`.
--   6. Homestays (`homestays`) and optional trek extras (`trek_add_ons`).
--   7. Catalogue records: Gadaikallu, Bandaje Falls & Ballalarayana Durga Fort (listed as "coming
--      soon": no price, not bookable), Gokarna Beachside New Year 2027 (₹7,000 per person), coupon
--      ATNEWYEAR2027 (₹1,501 off per person), the New Year 2027 campaign and a Trending Treks campaign.
--   8. `get_hidden_trek_ids()`: ids (only) of unpublished / switched-off trips, so the public site
--      can also hide its built-in copy of a trip an admin took down.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
declare
  v_count integer;
begin
  if to_regclass('public.treks') is null
     or to_regclass('public.coupons') is null
     or to_regclass('public.coupon_redemptions') is null
     or to_regclass('public.booking_enquiries') is null
     or to_regclass('public.audit_log') is null
     or to_regprocedure('public.has_admin_role(text[])') is null
     or to_regprocedure('public.has_admin_permission(text,text)') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public.fn_can_manage_ticketing()') is null
     or to_regprocedure('public.preview_booking_pricing(text,integer,text,text)') is null
     or to_regprocedure('public.customer_submit_booking_enquiry(text,text,text,text,text,date,integer,jsonb,text,text,text,text,text,text,text,uuid)') is null then
    raise exception 'ABORTED (step 50, zero changes): a prerequisite (steps 15–17, 33 or 43) is missing.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'treks' and column_name = 'availability_status') then
    raise exception 'ABORTED (step 50, zero changes): step 43 (unified catalogue) has not been applied.';
  end if;
  select count(*) into v_count from public.treks;
  if v_count < 28 then
    raise exception 'ABORTED (step 50, zero changes): expected at least 28 existing treks, found %.', v_count;
  end if;
end $$;

create temp table _pre50_treks on commit drop as select id from public.treks;

-- ── 1. PERMISSION + VALIDATION HELPERS ───────────────────────────────────────
-- Catalogue editors: the same roles that may change trek prices in step 43.
create or replace function public._can_edit_catalogue()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null and (
    public.has_admin_role(array['super_admin', 'admin', 'content_admin'])
    or public.has_admin_permission('treks', 'edit')
    or public.has_admin_permission('cms', 'edit')
  );
$$;

-- Any active admin (drafts and unpublished rows are visible to staff only).
create or replace function public._can_view_catalogue_admin()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null and (
    public.has_admin_role(null)
    or public.has_admin_permission('treks', 'view')
    or public.has_admin_permission('cms', 'view')
  );
$$;

-- Coupon managers: the roles of the existing `coupons_admin_write` policy plus the `admin` tier.
create or replace function public._can_manage_coupons()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null
     and public.has_admin_role(array['super_admin', 'admin', 'finance_admin', 'booking_admin']);
$$;

-- JSON array of short plain strings (used by CHECK constraints).
create or replace function public._valid_text_list(p jsonb, p_max_items integer, p_max_len integer)
returns boolean
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select p is not null
     and jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) <= p_max_items
     and not exists (
       select 1 from jsonb_array_elements(p) e
       where jsonb_typeof(e) <> 'string'
          or char_length(btrim(e #>> '{}')) not between 1 and p_max_len
          or (e #>> '{}') ~ '[<>]'
     );
$$;

-- JSON array of image URLs: https:// or a site path under /images/.
create or replace function public._valid_url_list(p jsonb, p_max_items integer)
returns boolean
language sql
immutable
set search_path = pg_catalog, pg_temp
as $$
  select p is not null
     and jsonb_typeof(p) = 'array'
     and jsonb_array_length(p) <= p_max_items
     and not exists (
       select 1 from jsonb_array_elements(p) e
       where jsonb_typeof(e) <> 'string'
          or (char_length((e #>> '{}')) > 500 or (e #>> '{}') !~ '^(https://|/images/)[^\s<>"'']+$')
     );
$$;

-- ── 2. STATES MANAGED IN ADMIN ───────────────────────────────────────────────
-- visibility: auto        = follow content (shown when trips or a state guide exist; today's behaviour)
--             enabled     = always shown
--             unavailable = shown with a "Currently unavailable" message; no booking actions;
--                           enquiries for treks in this state are refused by the server
--             hidden      = not listed on the public site
create table if not exists public.catalogue_states (
  code text primary key
    constraint catalogue_states_code_chk check (code ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  name text not null
    constraint catalogue_states_name_chk check (char_length(btrim(name)) between 2 and 80 and name !~ '[<>]'),
  region_type text not null default 'state'
    constraint catalogue_states_type_chk check (region_type in ('state', 'ut', 'region')),
  zone text
    constraint catalogue_states_zone_chk check (zone is null or zone in ('north', 'north-east', 'east', 'central', 'west', 'south', 'islands')),
  visibility text not null default 'auto'
    constraint catalogue_states_visibility_chk check (visibility in ('auto', 'enabled', 'unavailable', 'hidden')),
  unavailable_message text
    constraint catalogue_states_message_chk check (unavailable_message is null or (char_length(unavailable_message) <= 300 and unavailable_message !~ '[<>]')),
  description text
    constraint catalogue_states_description_chk check (description is null or (char_length(description) <= 1000 and description !~ '[<>]')),
  hero_image_url text
    constraint catalogue_states_image_chk check (hero_image_url is null or (char_length(hero_image_url) <= 500 and hero_image_url ~ '^(https://|/images/)[^\s<>"'']+$')),
  display_order integer not null default 100
    constraint catalogue_states_order_chk check (display_order between 0 and 100000),
  is_custom boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

create unique index if not exists catalogue_states_name_uidx on public.catalogue_states (lower(name));

-- The 28 states and 8 union territories, as in src/modules/destination_discovery/data/indiaRegions.js.
insert into public.catalogue_states (code, name, region_type, zone, display_order) values
  ('andhra-pradesh', 'Andhra Pradesh', 'state', 'south', 10),
  ('arunachal-pradesh', 'Arunachal Pradesh', 'state', 'north-east', 20),
  ('assam', 'Assam', 'state', 'north-east', 30),
  ('bihar', 'Bihar', 'state', 'east', 40),
  ('chhattisgarh', 'Chhattisgarh', 'state', 'central', 50),
  ('goa', 'Goa', 'state', 'west', 60),
  ('gujarat', 'Gujarat', 'state', 'west', 70),
  ('haryana', 'Haryana', 'state', 'north', 80),
  ('himachal-pradesh', 'Himachal Pradesh', 'state', 'north', 90),
  ('jharkhand', 'Jharkhand', 'state', 'east', 100),
  ('karnataka', 'Karnataka', 'state', 'south', 110),
  ('kerala', 'Kerala', 'state', 'south', 120),
  ('madhya-pradesh', 'Madhya Pradesh', 'state', 'central', 130),
  ('maharashtra', 'Maharashtra', 'state', 'west', 140),
  ('manipur', 'Manipur', 'state', 'north-east', 150),
  ('meghalaya', 'Meghalaya', 'state', 'north-east', 160),
  ('mizoram', 'Mizoram', 'state', 'north-east', 170),
  ('nagaland', 'Nagaland', 'state', 'north-east', 180),
  ('odisha', 'Odisha', 'state', 'east', 190),
  ('punjab', 'Punjab', 'state', 'north', 200),
  ('rajasthan', 'Rajasthan', 'state', 'north', 210),
  ('sikkim', 'Sikkim', 'state', 'north-east', 220),
  ('tamil-nadu', 'Tamil Nadu', 'state', 'south', 230),
  ('telangana', 'Telangana', 'state', 'south', 240),
  ('tripura', 'Tripura', 'state', 'north-east', 250),
  ('uttar-pradesh', 'Uttar Pradesh', 'state', 'north', 260),
  ('uttarakhand', 'Uttarakhand', 'state', 'north', 270),
  ('west-bengal', 'West Bengal', 'state', 'east', 280),
  ('andaman-nicobar', 'Andaman and Nicobar Islands', 'ut', 'islands', 290),
  ('chandigarh', 'Chandigarh', 'ut', 'north', 300),
  ('dnh-dd', 'Dadra and Nagar Haveli and Daman and Diu', 'ut', 'west', 310),
  ('delhi', 'Delhi', 'ut', 'north', 320),
  ('jammu-kashmir', 'Jammu and Kashmir', 'ut', 'north', 330),
  ('ladakh', 'Ladakh', 'ut', 'north', 340),
  ('lakshadweep', 'Lakshadweep', 'ut', 'islands', 350),
  ('puducherry', 'Puducherry', 'ut', 'south', 360)
on conflict (code) do nothing;

-- Fill an empty treks.state from the region suffix ("Charmadi · Karnataka" → "Karnataka") when the
-- suffix is exactly a listed state. Rows that already have a state are not touched.
update public.treks t
   set state = s.name
  from public.catalogue_states s
 where (t.state is null or btrim(t.state) = '')
   and position('·' in coalesce(t.region, '')) > 0
   and lower(btrim(split_part(t.region, '·', 2))) = lower(s.name);

create or replace function public._state_unavailable(p_state text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(p_state, '') <> '' and exists (
    select 1 from public.catalogue_states s
    where lower(s.name) = lower(btrim(p_state)) and s.visibility = 'unavailable'
  );
$$;

create or replace function public.fn_catalogue_states_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if not old.is_custom then
      raise exception 'Built-in states and union territories cannot be deleted. Set it to Hidden or Unavailable instead.' using errcode = '22023';
    end if;
    if exists (select 1 from public.treks t where lower(btrim(coalesce(t.state, ''))) = lower(old.name)) then
      raise exception 'This state still has treks assigned. Move or archive those treks first.' using errcode = '23503';
    end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    -- Anything an admin adds is a custom entry; the seeded list above is inserted without a session.
    if auth.uid() is not null then
      new.is_custom := true;
    end if;
  else
    if new.code is distinct from old.code then
      raise exception 'A state code cannot be changed.' using errcode = '22023';
    end if;
    if not old.is_custom and new.name is distinct from old.name then
      raise exception 'Built-in state names cannot be changed.' using errcode = '22023';
    end if;
    new.is_custom := old.is_custom;
  end if;
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_catalogue_states_guard on public.catalogue_states;
create trigger trg_catalogue_states_guard
  before insert or update or delete on public.catalogue_states
  for each row execute procedure public.fn_catalogue_states_guard();

-- ── 3. OPTIONAL TREK EXTRAS (e.g. a boat ride that is not in the package price) ──
create table if not exists public.trek_add_ons (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null references public.treks(id) on delete cascade,
  title text not null
    constraint trek_add_ons_title_chk check (char_length(btrim(title)) between 2 and 120 and title !~ '[<>]'),
  description text
    constraint trek_add_ons_description_chk check (description is null or (char_length(description) <= 500 and description !~ '[<>]')),
  price_inr integer
    constraint trek_add_ons_price_chk check (price_inr is null or price_inr between 0 and 1000000),
  price_unit text not null default 'per_person'
    constraint trek_add_ons_unit_chk check (price_unit in ('per_person', 'per_group')),
  is_included boolean not null default false,
  is_active boolean not null default true,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  -- An extra that is included in the package has no separate charge.
  constraint trek_add_ons_included_chk check (not is_included or price_inr is null)
);

create index if not exists trek_add_ons_trek_idx on public.trek_add_ons (trek_id, display_order);

-- ── 4. COUPONS ───────────────────────────────────────────────────────────────
alter table public.coupons
  add column if not exists discount_per_person boolean not null default false,
  add column if not exists archived_at timestamptz,
  add column if not exists archived_by uuid references auth.users(id) on delete set null,
  add column if not exists created_by uuid references auth.users(id) on delete set null,
  add column if not exists updated_by uuid references auth.users(id) on delete set null;

alter table public.coupons drop constraint if exists coupons_archived_inactive_chk;
alter table public.coupons add constraint coupons_archived_inactive_chk check (archived_at is null or not is_active);
-- NOT VALID: enforced for every new write without failing on any legacy row.
alter table public.coupons drop constraint if exists coupons_window_chk;
alter table public.coupons add constraint coupons_window_chk
  check (starts_at is null or expires_at is null or expires_at > starts_at) not valid;
alter table public.coupons drop constraint if exists coupons_per_person_fixed_chk;
alter table public.coupons add constraint coupons_per_person_fixed_chk
  check (not discount_per_person or discount_type = 'fixed') not valid;

-- Redemptions are also recorded when an enquiry is submitted with a coupon (status 'reserved').
alter table public.coupon_redemptions
  add column if not exists enquiry_id uuid references public.booking_enquiries(id) on delete set null;
alter table public.coupon_redemptions alter column booking_id drop not null;
alter table public.coupon_redemptions drop constraint if exists coupon_redemptions_status_check;
alter table public.coupon_redemptions add constraint coupon_redemptions_status_check
  check (status in ('applied', 'voided', 'reserved', 'released'));
create unique index if not exists coupon_redemptions_one_per_enquiry
  on public.coupon_redemptions (enquiry_id) where enquiry_id is not null;
create index if not exists coupon_redemptions_coupon_idx
  on public.coupon_redemptions (coupon_id, redeemed_at desc);

-- ── 5. SEASONAL CAMPAIGNS ────────────────────────────────────────────────────
create table if not exists public.seasonal_campaigns (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint seasonal_campaigns_slug_chk check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  title text not null
    constraint seasonal_campaigns_title_chk check (char_length(btrim(title)) between 3 and 120 and title !~ '[<>]'),
  subtitle text
    constraint seasonal_campaigns_subtitle_chk check (subtitle is null or (char_length(subtitle) <= 200 and subtitle !~ '[<>]')),
  description text
    constraint seasonal_campaigns_description_chk check (description is null or (char_length(description) <= 2000 and description !~ '[<>]')),
  status text not null default 'draft'
    constraint seasonal_campaigns_status_chk check (status in ('draft', 'published', 'archived')),
  is_enabled boolean not null default false,
  publish_at timestamptz,   -- shown on the site from this time (scheduled publication)
  starts_at timestamptz,    -- offer (promotional prices) valid from
  ends_at timestamptz,      -- hidden and offer ends at this time
  banner_image_url text
    constraint seasonal_campaigns_banner_chk check (banner_image_url is null or (char_length(banner_image_url) <= 500 and banner_image_url ~ '^(https://|/images/)[^\s<>"'']+$')),
  coupon_id uuid references public.coupons(id) on delete set null,
  highlights jsonb not null default '[]'::jsonb
    constraint seasonal_campaigns_highlights_chk check (public._valid_text_list(highlights, 20, 120)),
  contact_phone text
    constraint seasonal_campaigns_phone_chk check (contact_phone is null or contact_phone ~ '^\+?[0-9 ]{7,20}$'),
  featured_on_homepage boolean not null default false,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  constraint seasonal_campaigns_window_chk check (starts_at is null or ends_at is null or ends_at > starts_at),
  constraint seasonal_campaigns_publish_chk check (publish_at is null or ends_at is null or ends_at > publish_at)
);

create table if not exists public.campaign_treks (
  campaign_id uuid not null references public.seasonal_campaigns(id) on delete cascade,
  trek_id text not null references public.treks(id) on delete cascade,
  promo_price_inr integer
    constraint campaign_treks_promo_chk check (promo_price_inr is null or promo_price_inr between 1 and 10000000),
  highlights jsonb not null default '[]'::jsonb
    constraint campaign_treks_highlights_chk check (public._valid_text_list(highlights, 12, 120)),
  is_featured boolean not null default false,
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  primary key (campaign_id, trek_id)
);

create index if not exists campaign_treks_trek_idx on public.campaign_treks (trek_id);

-- Visible: enabled, published, publication time reached, not ended.
create or replace function public._campaign_visible(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select exists (
    select 1 from public.seasonal_campaigns c
    where c.id = p_id and c.is_enabled and c.status = 'published'
      and (c.publish_at is null or c.publish_at <= now())
      and (c.ends_at is null or c.ends_at > now())
  );
$$;

-- Active: visible and the offer has started (promotional prices apply).
create or replace function public._campaign_active(p_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select public._campaign_visible(p_id) and exists (
    select 1 from public.seasonal_campaigns c
    where c.id = p_id and (c.starts_at is null or c.starts_at <= now())
  );
$$;

-- ── 6. HOMESTAYS ─────────────────────────────────────────────────────────────
create table if not exists public.homestays (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    constraint homestays_slug_chk check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  name text not null
    constraint homestays_name_chk check (char_length(btrim(name)) between 2 and 120 and name !~ '[<>]'),
  status text not null default 'draft'
    constraint homestays_status_chk check (status in ('draft', 'published', 'unavailable', 'archived')),
  short_description text
    constraint homestays_short_chk check (short_description is null or (char_length(short_description) <= 300 and short_description !~ '[<>]')),
  description text
    constraint homestays_description_chk check (description is null or (char_length(description) <= 4000 and description !~ '[<>]')),
  state text constraint homestays_state_chk check (state is null or (char_length(state) <= 80 and state !~ '[<>]')),
  district text constraint homestays_district_chk check (district is null or (char_length(district) <= 80 and district !~ '[<>]')),
  location text constraint homestays_location_chk check (location is null or (char_length(location) <= 200 and location !~ '[<>]')),
  map_url text constraint homestays_map_chk check (map_url is null or (char_length(map_url) <= 500 and map_url ~ '^https://[^\s<>"'']+$')),
  price_inr integer constraint homestays_price_chk check (price_inr is null or price_inr between 1 and 1000000),
  price_unit text not null default 'per_person_per_night'
    constraint homestays_unit_chk check (price_unit in ('per_person_per_night', 'per_room_per_night', 'per_night')),
  price_notes text constraint homestays_price_notes_chk check (price_notes is null or (char_length(price_notes) <= 300 and price_notes !~ '[<>]')),
  is_available boolean not null default true,
  availability_note text constraint homestays_availability_chk check (availability_note is null or (char_length(availability_note) <= 300 and availability_note !~ '[<>]')),
  amenities jsonb not null default '[]'::jsonb constraint homestays_amenities_chk check (public._valid_text_list(amenities, 40, 80)),
  cover_image_url text constraint homestays_cover_chk check (cover_image_url is null or (char_length(cover_image_url) <= 500 and cover_image_url ~ '^(https://|/images/)[^\s<>"'']+$')),
  gallery jsonb not null default '[]'::jsonb constraint homestays_gallery_chk check (public._valid_url_list(gallery, 24)),
  contact_phone text constraint homestays_phone_chk check (contact_phone is null or contact_phone ~ '^\+?[0-9 ]{7,20}$'),
  contact_whatsapp text constraint homestays_whatsapp_chk check (contact_whatsapp is null or contact_whatsapp ~ '^\+?[0-9 ]{7,20}$'),
  contact_email text constraint homestays_email_chk check (contact_email is null or (char_length(contact_email) <= 254 and contact_email ~ '^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$')),
  nearby_trek_ids text[] not null default '{}',
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null
);

create index if not exists homestays_status_idx on public.homestays (status, display_order);

-- ── 7. SHARED TRIGGERS: updated_at / updated_by + audit trail ────────────────
create or replace function public.fn_catalogue_touch()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  new.updated_at := now();
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;
  return new;
end;
$$;

-- Every admin change to these tables is written to audit_log (who, what, which fields).
create or replace function public.fn_catalogue_row_audit()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  v_old jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}'::jsonb end;
  v_fields jsonb;
begin
  if auth.uid() is null then
    return null;  -- migrations and service jobs: no end-user actor to record
  end if;
  select coalesce(jsonb_agg(k order by k), '[]'::jsonb) into v_fields
  from jsonb_object_keys(v_row) as k
  where tg_op <> 'UPDATE' or (v_row -> k) is distinct from (v_old -> k);
  perform public._audit(
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'code', (v_row ->> 'campaign_id') || ':' || (v_row ->> 'trek_id')),
    'success',
    jsonb_build_object('label', coalesce(v_row ->> 'name', v_row ->> 'title', v_row ->> 'code', v_row ->> 'trek_id'), 'fields', v_fields)
  );
  return null;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['trek_add_ons', 'seasonal_campaigns', 'campaign_treks', 'homestays'] loop
    execute format('drop trigger if exists trg_%1$s_touch on public.%1$s', t);
    execute format('create trigger trg_%1$s_touch before update on public.%1$s for each row execute procedure public.fn_catalogue_touch()', t);
  end loop;
  foreach t in array array['catalogue_states', 'trek_add_ons', 'seasonal_campaigns', 'campaign_treks', 'homestays'] loop
    execute format('drop trigger if exists trg_%1$s_audit on public.%1$s', t);
    execute format('create trigger trg_%1$s_audit after insert or update or delete on public.%1$s for each row execute procedure public.fn_catalogue_row_audit()', t);
  end loop;
end $$;

-- ── 8. SERVER PRICING (one routine for preview, enquiry and campaigns) ───────
create or replace function public._coupon_discount_paise(p_coupon public.coupons, p_unit_paise integer, p_party integer)
returns integer
language sql
stable
set search_path = pg_catalog, pg_temp
as $$
  select greatest(0, least(
    case
      when p_coupon.discount_type = 'percentage'
        then (p_unit_paise::bigint * p_party * p_coupon.discount_value / 100)
      when p_coupon.discount_per_person
        then p_coupon.discount_value::bigint * p_party
      else p_coupon.discount_value::bigint
    end,
    coalesce(p_coupon.max_discount_paise::bigint, 9223372036854775807),
    p_unit_paise::bigint * p_party
  ))::integer;
$$;

-- Returns the authoritative quote. p_lock = true locks the coupon row (enquiry submission).
create or replace function public._booking_quote(
  p_trek_id text,
  p_party_size integer,
  p_coupon_code text,
  p_user uuid,
  p_lock boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_trek record;
  v_list_paise integer;
  v_unit_paise integer;
  v_subtotal integer;
  v_campaign record;
  v_campaign_id uuid := null;
  v_campaign_title text := null;
  v_code text := upper(btrim(coalesce(p_coupon_code, '')));
  v_coupon public.coupons%rowtype;
  v_uses integer;
  v_discount integer;
  v_base jsonb;
begin
  if p_party_size is null or p_party_size < 1 or p_party_size > 60 then
    return jsonb_build_object('valid', false, 'reason', 'invalid_party_size', 'message', 'Participants must be between 1 and 60.');
  end if;

  select id, name, price, offer_price, is_active, is_open, availability_status, bookable,
         publication_status, state, experience_category
    into v_trek
    from public.treks
   where id = btrim(coalesce(p_trek_id, ''));

  if not found or not v_trek.is_active or coalesce(v_trek.publication_status, 'published') <> 'published' then
    return jsonb_build_object('valid', false, 'reason', 'trek_not_found', 'message', 'Selected trek is not currently available.');
  end if;
  if v_trek.availability_status = 'closed' or not v_trek.is_open then
    return jsonb_build_object('valid', false, 'reason', 'bookings_closed', 'message', 'Bookings are currently closed for this experience.');
  end if;
  if v_trek.availability_status = 'coming_soon' or v_trek.bookable is false then
    return jsonb_build_object('valid', false, 'reason', 'coming_soon', 'message', 'This experience is marked Coming Soon; bookings open shortly.');
  end if;
  if public._state_unavailable(v_trek.state) then
    return jsonb_build_object('valid', false, 'reason', 'state_unavailable', 'message', 'Trips in this state are currently unavailable.');
  end if;

  if v_trek.price is null or v_trek.price <= 0 then
    return jsonb_build_object(
      'valid', v_code = '', 'has_price', false, 'trek_id', v_trek.id, 'trek_name', v_trek.name,
      'party_size', p_party_size, 'list_price_paise', null, 'unit_price_paise', null, 'subtotal_paise', null,
      'discount_paise', 0, 'final_amount_paise', null,
      'reason', case when v_code = '' then 'no_price' else 'no_price_for_coupon' end,
      'message', case when v_code = '' then 'Price is confirmed with our team on WhatsApp.'
                      else 'A coupon cannot be applied until this trip has a listed price.' end
    );
  end if;

  v_list_paise := v_trek.price * 100;
  v_unit_paise := case
    when v_trek.offer_price is not null and v_trek.offer_price > 0 and v_trek.offer_price < v_trek.price then v_trek.offer_price * 100
    else v_list_paise
  end;

  -- Lowest promotional price of an active campaign (only ever lowers the price).
  select c.id, c.title, ct.promo_price_inr
    into v_campaign
    from public.campaign_treks ct
    join public.seasonal_campaigns c on c.id = ct.campaign_id
   where ct.trek_id = v_trek.id
     and ct.promo_price_inr is not null
     and ct.promo_price_inr * 100 < v_unit_paise
     and public._campaign_active(c.id)
   order by ct.promo_price_inr asc
   limit 1;
  if found then
    v_unit_paise := v_campaign.promo_price_inr * 100;
    v_campaign_id := v_campaign.id;
    v_campaign_title := v_campaign.title;
  end if;

  v_subtotal := v_unit_paise * p_party_size;
  v_base := jsonb_build_object(
    'has_price', true, 'trek_id', v_trek.id, 'trek_name', v_trek.name, 'party_size', p_party_size,
    'list_price_paise', v_list_paise, 'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal,
    'campaign_id', v_campaign_id, 'campaign_title', v_campaign_title
  );

  if v_code = '' then
    return v_base || jsonb_build_object('valid', true, 'coupon_code', null, 'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;

  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$' then
    return v_base || jsonb_build_object('valid', false, 'reason', 'invalid_coupon', 'message', 'Invalid coupon code.',
      'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;

  if p_lock then
    select * into v_coupon from public.coupons where code = v_code for update;
  else
    select * into v_coupon from public.coupons where code = v_code;
  end if;

  if not found or not v_coupon.is_active or v_coupon.archived_at is not null
     or (v_coupon.starts_at is not null and now() < v_coupon.starts_at) then
    return v_base || jsonb_build_object('valid', false, 'reason', 'invalid_coupon', 'message', 'Invalid coupon code.',
      'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;
  if v_coupon.expires_at is not null and now() >= v_coupon.expires_at then
    return v_base || jsonb_build_object('valid', false, 'reason', 'expired', 'message', 'This coupon has expired.',
      'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;
  if v_coupon.usage_limit is not null and v_coupon.usage_count >= v_coupon.usage_limit then
    return v_base || jsonb_build_object('valid', false, 'reason', 'usage_limit', 'message', 'This coupon has reached its usage limit.',
      'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;
  if v_coupon.eligible_destinations is not null and cardinality(v_coupon.eligible_destinations) > 0
     and not (v_trek.id = any(v_coupon.eligible_destinations)) then
    return v_base || jsonb_build_object('valid', false, 'reason', 'not_applicable', 'message', 'This coupon is not valid for this trip.',
      'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;
  if v_coupon.eligible_categories is not null and cardinality(v_coupon.eligible_categories) > 0
     and not (lower(coalesce(v_trek.experience_category, '')) = any(select lower(x) from unnest(v_coupon.eligible_categories) as x)) then
    return v_base || jsonb_build_object('valid', false, 'reason', 'not_applicable', 'message', 'This coupon is not valid for this trip.',
      'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;
  if v_subtotal < v_coupon.min_booking_paise then
    return v_base || jsonb_build_object('valid', false, 'reason', 'min_booking',
      'message', format('This coupon needs a minimum booking of Rs %s.', v_coupon.min_booking_paise / 100),
      'min_booking_paise', v_coupon.min_booking_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;
  if v_coupon.per_user_limit is not null then
    if p_user is null then
      return v_base || jsonb_build_object('valid', false, 'reason', 'auth_required', 'message', 'Please sign in to apply this coupon.',
        'discount_paise', 0, 'final_amount_paise', v_subtotal);
    end if;
    select count(*)::integer into v_uses
      from public.coupon_redemptions
     where coupon_id = v_coupon.id and user_id = p_user and status in ('applied', 'reserved');
    if v_uses >= v_coupon.per_user_limit then
      return v_base || jsonb_build_object('valid', false, 'reason', 'per_user_limit', 'message', 'You have already used this coupon.',
        'discount_paise', 0, 'final_amount_paise', v_subtotal);
    end if;
  end if;

  v_discount := public._coupon_discount_paise(v_coupon, v_unit_paise, p_party_size);
  return v_base || jsonb_build_object(
    'valid', true, 'reason', 'applied', 'message', 'Coupon applied.',
    'coupon_id', v_coupon.id, 'coupon_code', v_coupon.code, 'coupon_title', v_coupon.title,
    'discount_type', v_coupon.discount_type, 'discount_value', v_coupon.discount_value,
    'discount_per_person', v_coupon.discount_per_person,
    'discount_paise', v_discount, 'final_amount_paise', v_subtotal - v_discount
  );
end;
$$;

-- Same signature and grants as before; the category argument is ignored (the trip's own
-- category is used) and the amounts now include campaign prices and per-person coupons.
create or replace function public.preview_booking_pricing(
  p_trek_id text,
  p_party_size integer,
  p_coupon_code text default null,
  p_category text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public._booking_quote(p_trek_id, p_party_size, p_coupon_code, auth.uid(), false);
end;
$$;

-- ── 9. ENQUIRIES RECORD THE SERVER QUOTE ─────────────────────────────────────
alter table public.booking_enquiries
  add column if not exists quote_list_price_paise integer,
  add column if not exists quote_unit_price_paise integer,
  add column if not exists quote_subtotal_paise integer,
  add column if not exists quote_discount_paise integer,
  add column if not exists quote_final_paise integer,
  add column if not exists coupon_id uuid,
  add column if not exists coupon_code text,
  add column if not exists campaign_id uuid,
  add column if not exists quote_snapshot jsonb,
  add column if not exists quoted_at timestamptz;

-- Quote fields are written only by customer_submit_booking_enquiry_quoted() and never changed
-- afterwards (customers hold INSERT/UPDATE on this table from step 33). Enquiries for treks in a
-- state marked Unavailable are refused, whichever path inserts them.
create or replace function public.fn_booking_enquiries_quote_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_state text;
begin
  if tg_op = 'INSERT' then
    if coalesce(current_setting('anth.via_quote_rpc', true), '') <> '1' then
      new.quote_list_price_paise := null; new.quote_unit_price_paise := null; new.quote_subtotal_paise := null;
      new.quote_discount_paise := null; new.quote_final_paise := null; new.coupon_id := null;
      new.coupon_code := null; new.campaign_id := null; new.quote_snapshot := null; new.quoted_at := null;
    end if;
    if new.trek_id is not null and not public.fn_can_manage_ticketing() then
      select state into v_state from public.treks where id = new.trek_id;
      if public._state_unavailable(v_state) then
        raise exception 'Trips in this state are currently unavailable.' using errcode = '22023';
      end if;
    end if;
    return new;
  end if;

  if (new.quote_list_price_paise, new.quote_unit_price_paise, new.quote_subtotal_paise, new.quote_discount_paise,
      new.quote_final_paise, new.coupon_id, new.coupon_code, new.campaign_id, new.quote_snapshot::text, new.quoted_at)
     is distinct from
     (old.quote_list_price_paise, old.quote_unit_price_paise, old.quote_subtotal_paise, old.quote_discount_paise,
      old.quote_final_paise, old.coupon_id, old.coupon_code, old.campaign_id, old.quote_snapshot::text, old.quoted_at) then
    if coalesce(current_setting('anth.via_quote_rpc', true), '') <> '1' or old.quoted_at is not null then
      raise exception 'The price quoted on an enquiry cannot be changed.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_booking_enquiries_quote_guard on public.booking_enquiries;
create trigger trg_booking_enquiries_quote_guard
  before insert or update on public.booking_enquiries
  for each row execute procedure public.fn_booking_enquiries_quote_guard();

-- Enquiry + server quote + coupon reservation in one transaction. Wraps the existing
-- customer_submit_booking_enquiry() so its checks (sign-in, trek status, idempotency,
-- traveller roster, rate limit from step 47) all still apply.
create or replace function public.customer_submit_booking_enquiry_quoted(
  p_trek_id text,
  p_trek_name text,
  p_customer_name text,
  p_customer_email text,
  p_contact_phone text,
  p_departure_date date default null,
  p_traveller_count integer default 1,
  p_traveller_details jsonb default '[]'::jsonb,
  p_pickup_location text default null,
  p_accommodation_pref text default null,
  p_transport_pref text default null,
  p_emergency_contact text default null,
  p_special_requests text default null,
  p_terms_version text default '2026-11-30.v2',
  p_privacy_version text default '2026-11-30.v2',
  p_client_request_id uuid default null,
  p_coupon_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := nullif(upper(btrim(coalesce(p_coupon_code, ''))), '');
  v_trek text := nullif(btrim(coalesce(p_trek_id, '')), '');
  v_quote jsonb := null;
  v_res jsonb;
  v_enq uuid;
  v_snap jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required to submit a trek enquiry.' using errcode = '42501';
  end if;

  -- A retried submission returns the original enquiry and its stored quote; nothing is re-applied.
  if p_client_request_id is not null then
    select e.quote_snapshot into v_snap from public.booking_enquiries e
     where e.client_request_id = p_client_request_id and e.user_id = v_uid;
    if found then
      v_res := public.customer_submit_booking_enquiry(
        p_trek_id, p_trek_name, p_customer_name, p_customer_email, p_contact_phone, p_departure_date,
        p_traveller_count, p_traveller_details, p_pickup_location, p_accommodation_pref, p_transport_pref,
        p_emergency_contact, p_special_requests, p_terms_version, p_privacy_version, p_client_request_id);
      return v_res || jsonb_build_object('quote', v_snap);
    end if;
  end if;

  if v_trek is not null then
    v_quote := public._booking_quote(v_trek, p_traveller_count, v_code, v_uid, true);
    if not coalesce((v_quote ->> 'valid')::boolean, false) then
      if (v_quote ->> 'reason') = 'trek_not_found' and v_code is null then
        v_quote := null;  -- custom trip outside the catalogue: enquiry without a price, as before
      else
        raise exception '%', coalesce(v_quote ->> 'message', 'This enquiry cannot be priced.') using errcode = '22023';
      end if;
    end if;
  elsif v_code is not null then
    raise exception 'A coupon can only be used on a listed trip.' using errcode = '22023';
  end if;

  v_res := public.customer_submit_booking_enquiry(
    p_trek_id, p_trek_name, p_customer_name, p_customer_email, p_contact_phone, p_departure_date,
    p_traveller_count, p_traveller_details, p_pickup_location, p_accommodation_pref, p_transport_pref,
    p_emergency_contact, p_special_requests, p_terms_version, p_privacy_version, p_client_request_id);

  if coalesce((v_res ->> 'idempotent')::boolean, false) or v_quote is null then
    return v_res || jsonb_build_object('quote', v_quote);
  end if;

  v_enq := (v_res ->> 'enquiry_id')::uuid;
  perform set_config('anth.via_ticketing_rpc', '1', true);
  perform set_config('anth.via_quote_rpc', '1', true);
  update public.booking_enquiries
     set quote_list_price_paise = (v_quote ->> 'list_price_paise')::integer,
         quote_unit_price_paise = (v_quote ->> 'unit_price_paise')::integer,
         quote_subtotal_paise = (v_quote ->> 'subtotal_paise')::integer,
         quote_discount_paise = coalesce((v_quote ->> 'discount_paise')::integer, 0),
         quote_final_paise = (v_quote ->> 'final_amount_paise')::integer,
         coupon_id = (v_quote ->> 'coupon_id')::uuid,
         coupon_code = v_quote ->> 'coupon_code',
         campaign_id = (v_quote ->> 'campaign_id')::uuid,
         quote_snapshot = v_quote,
         quoted_at = now()
   where id = v_enq;
  perform set_config('anth.via_quote_rpc', '', true);

  if (v_quote ->> 'coupon_id') is not null and coalesce((v_quote ->> 'discount_paise')::integer, 0) > 0 then
    insert into public.coupon_redemptions (
      coupon_id, coupon_code, booking_id, enquiry_id, user_id,
      subtotal_paise, discount_paise, final_amount_paise, status
    ) values (
      (v_quote ->> 'coupon_id')::uuid, v_quote ->> 'coupon_code', null, v_enq, v_uid,
      (v_quote ->> 'subtotal_paise')::integer, (v_quote ->> 'discount_paise')::integer,
      (v_quote ->> 'final_amount_paise')::integer, 'reserved'
    );
    update public.coupons
       set usage_count = usage_count + 1, updated_at = now()
     where id = (v_quote ->> 'coupon_id')::uuid;
  end if;

  return v_res || jsonb_build_object('quote', v_quote);
end;
$$;

-- ── 10. COUPON ADMINISTRATION (server-validated) ─────────────────────────────
create or replace function public._json_int(p jsonb, p_key text, p_label text)
returns integer
language plpgsql
immutable
set search_path = pg_catalog, pg_temp
as $$
declare
  v text := nullif(btrim(coalesce(p ->> p_key, '')), '');
begin
  if v is null then
    return null;
  end if;
  if v !~ '^[0-9]{1,9}$' then
    raise exception '% must be a whole number.', p_label using errcode = '22023';
  end if;
  return v::integer;
end;
$$;

create or replace function public._json_ts(p jsonb, p_key text, p_label text)
returns timestamptz
language plpgsql
stable
set search_path = pg_catalog, pg_temp
as $$
declare
  v text := nullif(btrim(coalesce(p ->> p_key, '')), '');
begin
  if v is null then
    return null;
  end if;
  return v::timestamptz;
exception when others then
  raise exception '% is not a valid date and time.', p_label using errcode = '22023';
end;
$$;

-- Creates (no id) or updates (id) a coupon. Amounts are entered in rupees.
create or replace function public.admin_save_coupon(p_coupon jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id uuid;
  v_existing public.coupons%rowtype;
  v_code text := upper(btrim(coalesce(p_coupon ->> 'code', '')));
  v_title text := btrim(coalesce(p_coupon ->> 'title', ''));
  v_desc text := nullif(btrim(coalesce(p_coupon ->> 'description', '')), '');
  v_type text := lower(btrim(coalesce(p_coupon ->> 'discount_type', '')));
  v_value integer;
  v_per_person boolean;
  v_min integer;
  v_max integer;
  v_starts timestamptz;
  v_expires timestamptz;
  v_limit integer;
  v_per_user integer;
  v_active boolean;
  v_treks text[];
  v_unknown text[];
  v_value_db integer;
  v_row public.coupons%rowtype;
begin
  if not public._can_manage_coupons() then
    raise exception 'Permission denied: your role cannot manage coupons.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p_coupon is null or jsonb_typeof(p_coupon) <> 'object' then
    raise exception 'Coupon details are missing.' using errcode = '22023';
  end if;

  v_value := public._json_int(p_coupon, 'discount_value', 'Discount value');
  v_min := coalesce(public._json_int(p_coupon, 'min_booking_inr', 'Minimum booking amount'), 0);
  v_max := public._json_int(p_coupon, 'max_discount_inr', 'Maximum discount');
  v_starts := public._json_ts(p_coupon, 'starts_at', 'Start date');
  v_expires := public._json_ts(p_coupon, 'expires_at', 'Expiry date');
  v_limit := public._json_int(p_coupon, 'usage_limit', 'Usage limit');
  v_per_user := public._json_int(p_coupon, 'per_user_limit', 'Per-customer limit');
  v_per_person := coalesce(jsonb_typeof(p_coupon -> 'discount_per_person') = 'boolean' and (p_coupon ->> 'discount_per_person')::boolean, false);
  v_active := coalesce(jsonb_typeof(p_coupon -> 'is_active') = 'boolean' and (p_coupon ->> 'is_active')::boolean, false);

  if nullif(btrim(coalesce(p_coupon ->> 'id', '')), '') is not null then
    begin
      v_id := (p_coupon ->> 'id')::uuid;
    exception when others then
      raise exception 'Invalid coupon id.' using errcode = '22023';
    end;
    select * into v_existing from public.coupons where id = v_id for update;
    if not found then
      raise exception 'This coupon no longer exists. Refresh the list.' using errcode = 'P0002';
    end if;
    if v_existing.archived_at is not null then
      raise exception 'Archived coupons cannot be edited.' using errcode = '22023';
    end if;
    if v_code <> v_existing.code then
      raise exception 'A coupon code cannot be changed after it is created. Create a new coupon instead.' using errcode = '22023';
    end if;
  end if;

  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$' then
    raise exception 'Coupon code must be 3–32 letters, digits, hyphens or underscores.' using errcode = '22023';
  end if;
  if char_length(v_title) not between 2 and 80 or v_title ~ '[<>]' then
    raise exception 'Title must be 2–80 plain characters.' using errcode = '22023';
  end if;
  if v_desc is not null and (char_length(v_desc) > 300 or v_desc ~ '[<>]') then
    raise exception 'Description must be 300 plain characters or fewer.' using errcode = '22023';
  end if;
  if v_type not in ('percentage', 'fixed') then
    raise exception 'Discount type must be percentage or fixed.' using errcode = '22023';
  end if;
  if v_value is null or v_value < 1 then
    raise exception 'Discount value must be at least 1.' using errcode = '22023';
  end if;
  if v_type = 'percentage' then
    if v_value > 100 then
      raise exception 'A percentage discount cannot exceed 100.' using errcode = '22023';
    end if;
    v_per_person := false;
    v_value_db := v_value;
  else
    if v_value > 1000000 then
      raise exception 'A fixed discount cannot exceed Rs 10,00,000.' using errcode = '22023';
    end if;
    v_value_db := v_value * 100;
  end if;
  if v_max is not null and v_max < 1 then
    raise exception 'Maximum discount must be at least Rs 1, or left empty.' using errcode = '22023';
  end if;
  if v_expires is not null and v_starts is not null and v_expires <= v_starts then
    raise exception 'Expiry must be after the start date.' using errcode = '22023';
  end if;
  if v_id is null and v_expires is not null and v_expires <= now() then
    raise exception 'Expiry must be in the future.' using errcode = '22023';
  end if;
  if v_limit is not null and v_limit < 1 then
    raise exception 'Usage limit must be at least 1, or left empty for no limit.' using errcode = '22023';
  end if;
  if v_id is not null and v_limit is not null and v_limit < v_existing.usage_count then
    raise exception 'Usage limit cannot be lower than the % uses already recorded.', v_existing.usage_count using errcode = '22023';
  end if;
  if v_per_user is not null and v_per_user < 1 then
    raise exception 'Per-customer limit must be at least 1, or left empty.' using errcode = '22023';
  end if;

  if jsonb_typeof(p_coupon -> 'eligible_trek_ids') = 'array' then
    select coalesce(array_agg(distinct btrim(x)) filter (where btrim(x) <> ''), '{}')
      into v_treks
      from jsonb_array_elements_text(p_coupon -> 'eligible_trek_ids') as x;
    select coalesce(array_agg(x), '{}') into v_unknown
      from unnest(v_treks) as x
     where not exists (select 1 from public.treks t where t.id = x);
    if cardinality(v_unknown) > 0 then
      raise exception 'Unknown trip(s): %', array_to_string(v_unknown, ', ') using errcode = '22023';
    end if;
  else
    v_treks := '{}';
  end if;

  if v_id is null then
    if exists (select 1 from public.coupons where code = v_code) then
      raise exception 'A coupon with the code % already exists%. Codes must be unique.', v_code,
        case when exists (select 1 from public.coupons where code = v_code and archived_at is not null) then ' (archived)' else '' end
        using errcode = '23505';
    end if;
    insert into public.coupons (
      code, title, description, discount_type, discount_value, discount_per_person,
      min_booking_paise, max_discount_paise, starts_at, expires_at, usage_limit, per_user_limit,
      eligible_destinations, is_active, created_by, updated_by
    ) values (
      v_code, v_title, v_desc, v_type, v_value_db, v_per_person,
      v_min * 100, case when v_max is null then null else v_max * 100 end, v_starts, v_expires, v_limit, v_per_user,
      case when cardinality(v_treks) > 0 then v_treks else null end, v_active, auth.uid(), auth.uid()
    )
    returning * into v_row;
    perform public._audit('coupon.create', 'coupons', v_row.code, 'success',
      jsonb_build_object('discount_type', v_type, 'discount_value', v_value_db, 'per_person', v_per_person, 'active', v_active));
  else
    if v_active and v_expires is not null and v_expires <= now() then
      raise exception 'This coupon has expired. Set a later expiry date to activate it.' using errcode = '22023';
    end if;
    update public.coupons
       set title = v_title, description = v_desc, discount_type = v_type, discount_value = v_value_db,
           discount_per_person = v_per_person, min_booking_paise = v_min * 100,
           max_discount_paise = case when v_max is null then null else v_max * 100 end,
           starts_at = v_starts, expires_at = v_expires, usage_limit = v_limit, per_user_limit = v_per_user,
           eligible_destinations = case when cardinality(v_treks) > 0 then v_treks else null end,
           is_active = v_active, updated_at = now(), updated_by = auth.uid()
     where id = v_id
     returning * into v_row;
    perform public._audit('coupon.update', 'coupons', v_row.code, 'success',
      jsonb_build_object('discount_type', v_type, 'discount_value', v_value_db, 'per_person', v_per_person, 'active', v_active));
  end if;

  return jsonb_build_object('ok', true, 'id', v_row.id, 'code', v_row.code, 'created', v_id is null);
end;
$$;

create or replace function public.admin_set_coupon_active(p_id uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v public.coupons%rowtype;
begin
  if not public._can_manage_coupons() then
    raise exception 'Permission denied: your role cannot manage coupons.' using errcode = '42501';
  end if;
  select * into v from public.coupons where id = p_id for update;
  if not found then
    raise exception 'This coupon no longer exists. Refresh the list.' using errcode = 'P0002';
  end if;
  if v.archived_at is not null then
    raise exception 'Archived coupons cannot be activated.' using errcode = '22023';
  end if;
  if p_active and v.expires_at is not null and v.expires_at <= now() then
    raise exception 'This coupon has expired. Edit it and set a later expiry date first.' using errcode = '22023';
  end if;
  update public.coupons set is_active = coalesce(p_active, false), updated_at = now(), updated_by = auth.uid() where id = p_id;
  perform public._audit(case when p_active then 'coupon.activate' else 'coupon.deactivate' end, 'coupons', v.code, 'success', '{}'::jsonb);
  return jsonb_build_object('ok', true, 'id', p_id, 'code', v.code, 'is_active', coalesce(p_active, false));
end;
$$;

-- Deletes a coupon that was never used. A coupon with usage history is archived instead
-- (deactivated and hidden) so redemption and booking records stay intact. The caller must
-- repeat the code as confirmation.
create or replace function public.admin_delete_coupon(p_id uuid, p_confirm_code text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v public.coupons%rowtype;
  v_uses integer;
begin
  if not public._can_manage_coupons() then
    raise exception 'Permission denied: your role cannot delete coupons.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  select * into v from public.coupons where id = p_id for update;
  if not found then
    raise exception 'This coupon no longer exists. Refresh the list.' using errcode = 'P0002';
  end if;
  if upper(btrim(coalesce(p_confirm_code, ''))) <> v.code then
    raise exception 'Type the coupon code exactly to confirm deletion.' using errcode = '22023';
  end if;
  select count(*)::integer into v_uses from public.coupon_redemptions where coupon_id = p_id;
  if v_uses = 0 and not exists (select 1 from public.booking_enquiries where coupon_id = p_id) then
    delete from public.coupons where id = p_id;
    perform public._audit('coupon.delete', 'coupons', v.code, 'success', '{}'::jsonb);
    return jsonb_build_object('ok', true, 'action', 'deleted', 'code', v.code,
      'message', format('Coupon %s was deleted.', v.code));
  end if;
  if v.archived_at is not null then
    return jsonb_build_object('ok', true, 'action', 'archived', 'code', v.code, 'redemptions', v_uses,
      'message', format('Coupon %s is already archived.', v.code));
  end if;
  update public.coupons
     set is_active = false, archived_at = now(), archived_by = auth.uid(), updated_at = now(), updated_by = auth.uid()
   where id = p_id;
  perform public._audit('coupon.archive', 'coupons', v.code, 'success', jsonb_build_object('redemptions', v_uses));
  return jsonb_build_object('ok', true, 'action', 'archived', 'code', v.code, 'redemptions', v_uses,
    'message', format('Coupon %s has been used %s time(s), so it was archived instead of deleted. It can no longer be applied, and its usage history is kept.', v.code, v_uses));
end;
$$;

-- Usage history for one coupon (references only; customer details stay in the enquiry/booking views).
create or replace function public.admin_coupon_usage(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if not (public._can_manage_coupons() or public.has_admin_role(array['read_only_auditor'])) then
    raise exception 'Permission denied: your role cannot view coupon usage.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', r.id, 'status', r.status, 'redeemed_at', r.redeemed_at,
      'subtotal_paise', r.subtotal_paise, 'discount_paise', r.discount_paise, 'final_amount_paise', r.final_amount_paise,
      'enquiry_ref', e.enquiry_ref, 'enquiry_status', e.status, 'trek_name', coalesce(e.trek_name, b.trek_id),
      'booking_ref', b.booking_ref
    ) order by r.redeemed_at desc)
    from public.coupon_redemptions r
    left join public.booking_enquiries e on e.id = r.enquiry_id
    left join public.bookings b on b.id = r.booking_id
    where r.coupon_id = p_id
  ), '[]'::jsonb);
end;
$$;

-- Frees a reserved use (e.g. the enquiry did not become a booking).
create or replace function public.admin_release_coupon_reservation(p_redemption_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v public.coupon_redemptions%rowtype;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
  if not public._can_manage_coupons() then
    raise exception 'Permission denied: your role cannot manage coupons.' using errcode = '42501';
  end if;
  if v_reason is null or char_length(v_reason) > 300 or v_reason ~ '[<>]' then
    raise exception 'Give a short reason (up to 300 plain characters).' using errcode = '22023';
  end if;
  select * into v from public.coupon_redemptions where id = p_redemption_id for update;
  if not found then
    raise exception 'This usage record no longer exists.' using errcode = 'P0002';
  end if;
  if v.status <> 'reserved' then
    raise exception 'Only reserved uses can be released (this one is %).', v.status using errcode = '22023';
  end if;
  update public.coupon_redemptions set status = 'released' where id = p_redemption_id;
  update public.coupons set usage_count = greatest(usage_count - 1, 0), updated_at = now() where id = v.coupon_id;
  perform public._audit('coupon.release', 'coupon_redemptions', p_redemption_id::text, 'success',
    jsonb_build_object('coupon_code', v.coupon_code, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'id', p_redemption_id, 'status', 'released');
end;
$$;

-- ── 11. PUBLIC CAMPAIGN FEED ─────────────────────────────────────────────────
-- Live campaigns with their published trips and server-computed display prices
-- (list price, campaign price, price after the attached coupon for one person).
create or replace function public.get_live_campaigns(p_homepage_only boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_treks jsonb;
  c record;
  t record;
  v_coupon public.coupons%rowtype;
  v_coupon_live boolean;
  v_active boolean;
  v_list integer;
  v_unit integer;
  v_disc integer;
  v_bookable boolean;
begin
  for c in
    select * from public.seasonal_campaigns sc
     where sc.is_enabled and sc.status = 'published'
       and (sc.publish_at is null or sc.publish_at <= now())
       and (sc.ends_at is null or sc.ends_at > now())
       and (not coalesce(p_homepage_only, false) or sc.featured_on_homepage)
     order by sc.display_order, sc.created_at
  loop
    v_active := c.starts_at is null or c.starts_at <= now();
    v_coupon_live := false;
    if c.coupon_id is not null then
      select * into v_coupon from public.coupons where id = c.coupon_id;
      v_coupon_live := found and v_coupon.is_active and v_coupon.archived_at is null
        and (v_coupon.starts_at is null or v_coupon.starts_at <= now())
        and (v_coupon.expires_at is null or v_coupon.expires_at > now())
        and (v_coupon.usage_limit is null or v_coupon.usage_count < v_coupon.usage_limit);
    end if;

    v_treks := '[]'::jsonb;
    for t in
      select ct.trek_id, ct.promo_price_inr, ct.highlights, ct.is_featured,
             tr.name, tr.slug, tr.image, tr.region, tr.state, tr.duration, tr.difficulty,
             tr.price, tr.offer_price, tr.availability_status, tr.is_open, tr.bookable
        from public.campaign_treks ct
        join public.treks tr on tr.id = ct.trek_id
       where ct.campaign_id = c.id and tr.is_active and tr.publication_status = 'published'
       order by ct.display_order, tr.display_order
    loop
      v_list := case when t.price > 0 then t.price * 100 end;
      v_unit := v_list;
      if v_unit is not null and t.offer_price > 0 and t.offer_price < t.price then
        v_unit := t.offer_price * 100;
      end if;
      if v_unit is not null and v_active and t.promo_price_inr is not null and t.promo_price_inr * 100 < v_unit then
        v_unit := t.promo_price_inr * 100;
      end if;
      v_bookable := t.is_open and t.availability_status = 'available' and t.bookable is not false
        and v_unit is not null and not public._state_unavailable(t.state);
      v_disc := null;
      if v_coupon_live and v_unit is not null
         and (v_coupon.eligible_destinations is null or cardinality(v_coupon.eligible_destinations) = 0
              or t.trek_id = any(v_coupon.eligible_destinations))
         and v_unit >= v_coupon.min_booking_paise then
        v_disc := public._coupon_discount_paise(v_coupon, v_unit, 1);
      end if;
      v_treks := v_treks || jsonb_build_array(jsonb_build_object(
        'trek_id', t.trek_id, 'name', t.name, 'slug', coalesce(t.slug, t.trek_id), 'image', t.image,
        'region', t.region, 'duration', t.duration, 'difficulty', t.difficulty,
        'availability_status', t.availability_status, 'bookable', v_bookable,
        'is_featured', t.is_featured, 'highlights', t.highlights,
        'list_price_paise', v_list, 'price_paise', v_unit,
        'coupon_price_paise', case when v_disc is not null and v_disc > 0 then v_unit - v_disc end,
        'coupon_savings_paise', case when v_disc is not null and v_disc > 0 then v_disc end
      ));
    end loop;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'id', c.id, 'slug', c.slug, 'title', c.title, 'subtitle', c.subtitle, 'description', c.description,
      'banner_image_url', c.banner_image_url, 'highlights', c.highlights, 'contact_phone', c.contact_phone,
      'featured_on_homepage', c.featured_on_homepage, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
      'offer_active', v_active,
      'coupon', case when v_coupon_live then jsonb_build_object(
          'code', v_coupon.code, 'title', v_coupon.title, 'discount_type', v_coupon.discount_type,
          'discount_value', v_coupon.discount_value, 'discount_per_person', v_coupon.discount_per_person,
          'expires_at', v_coupon.expires_at) end,
      'treks', v_treks
    ));
  end loop;
  return v_out;
end;
$$;

-- Ids of trips an admin has unpublished, archived or switched off (the inverse of the public read
-- policy on treks). Ids only, never names, prices or content. The public site ships built-in copies
-- of some trips; without this list it cannot tell that the admin took one down.
create or replace function public.get_hidden_trek_ids()
returns text[]
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select coalesce(array_agg(t.id order by t.id), '{}'::text[])
    from public.treks t
   where not coalesce(t.is_active = true and t.publication_status = 'published', false);
$$;

-- ── 12. CATALOGUE RECORDS, COUPON AND CAMPAIGNS ──────────────────────────────
-- Gadaikallu and the Bandaje + Ballalarayana Durga combination are listed as "coming soon" with no
-- price and no booking: an admin adds the itinerary, price and dates, then sets them to available.
-- Their images are the ones the website already uses for these trips. No price or date is invented.
insert into public.treks (
  id, slug, name, region, state, district, country, destination_name, experience_category, source_kind,
  image, price, highlights, itinerary, gallery, inclusions, exclusions, important_info,
  is_active, is_open, bookable, availability_status, publication_status, price_unit, currency,
  display_order, featured, seo_title, seo_description
) values (
  'gadaikallu', 'gadaikallu', 'Gadaikallu Trek', 'Dakshina Kannada · Karnataka', 'Karnataka', 'Dakshina Kannada', 'India',
  'Gadaikallu', 'trekking', 'trek',
  '/images/treks/gadaikallu.webp', null, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
  true, true, false, 'coming_soon', 'published', 'per_person', 'INR',
  290, false, 'Gadaikallu Trek | Anthariksha Trekkers', null
), (
  'bandaje-ballalarayana-durga', 'bandaje-ballalarayana-durga', 'Bandaje Falls & Ballalarayana Durga Fort Trek',
  'Charmadi · Karnataka', 'Karnataka', null, 'India', 'Bandaje Falls and Ballalarayana Durga', 'trekking', 'trek',
  '/images/web/twin-falls-1600.webp', null,
  '["Bandaje Falls, a 200-foot waterfall dropping into a hidden valley", "Hoysala-era fort ruins of Ballalarayana Durga", "The ridge that links the fort to Bandaje Falls", "Charmadi reserve forest and grassland trails"]'::jsonb,
  '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '[]'::jsonb,
  true, true, false, 'coming_soon', 'published', 'per_person', 'INR',
  295, false, 'Bandaje Falls & Ballalarayana Durga Fort Trek | Anthariksha Trekkers', null
), (
  'gokarna-beachside-new-year-2027', 'gokarna-beachside-new-year-2027', 'Gokarna Beachside New Year 2027', 'Gokarna Coast · Karnataka',
  'Karnataka', 'Uttara Kannada', 'India', 'Gokarna', 'camping', 'custom',
  null, 7000,
  '["Beach vibes", "Bonfire experience", "DJ night", "Open-to-sky DJ celebration", "Masquerade party", "Fire show", "Food and entertainment", "Great company", "Gokarna beach exploration", "Murudeshwara Shiva Temple", "Hanging Bridge", "Honnavara boat ride (optional extra, charged separately)"]'::jsonb,
  '[{"day": "Day 0", "title": "Night departure", "items": ["Night departure from Bangalore"]}, {"day": "Day 1", "title": "Beachside campsite and party night", "items": ["Arrive at the beachside campsite", "Breakfast", "Gokarna beach exploration", "Sunset on the beach", "Party night"]}, {"day": "Day 2", "title": "Murudeshwara and return", "items": ["Beach or coffee time", "Breakfast", "Murudeshwara Temple visit", "Return journey to Bangalore"]}]'::jsonb,
  '[]'::jsonb,
  '["Transport", "Meals", "Stay", "Tour guide"]'::jsonb,
  '["Honnavara backwater boat ride (optional extra; the charge is confirmed by our team)"]'::jsonb,
  '["Departure date, meal plan and stay details are confirmed by our team when you enquire."]'::jsonb,
  true, true, true, 'available', 'published', 'per_person', 'INR',
  5, true,
  'Gokarna Beachside New Year 2027 from Bangalore | Anthariksha Trekkers',
  '2 days / 1 night beachside New Year 2027 in Gokarna: bonfire, open-sky DJ night, masquerade party, fire show and Murudeshwara Temple. Transport, meals, stay and guide included.'
)
on conflict (id) do nothing;

update public.treks
   set duration = '2 Days / 1 Night', difficulty = 'Easy',
       tag = 'Beach vibes, bonfire and an open-sky DJ night to welcome 2027.',
       short_description = 'A 2-day, 1-night beachside New Year 2027 package from Bangalore: beach campsite, bonfire, DJ night, masquerade party and fire show, with Murudeshwara on the way back.',
       image = '/images/campaigns/gokarna-new-year-2027.webp'
 where id = 'gokarna-beachside-new-year-2027' and duration is null and short_description is null;

insert into public.trek_add_ons (trek_id, title, description, price_inr, price_unit, is_included, is_active, display_order)
select 'gokarna-beachside-new-year-2027', 'Honnavara backwater boat ride',
       'Optional extra. Not included in the package price; our team confirms the charge.',
       null, 'per_person', false, true, 10
 where not exists (select 1 from public.trek_add_ons a
                    where a.trek_id = 'gokarna-beachside-new-year-2027' and lower(a.title) = lower('Honnavara backwater boat ride'));

-- ₹7,000 − ₹1,501 per person = ₹5,499 per person. No start or expiry date was given: set them in admin.
insert into public.coupons (
  code, title, description, discount_type, discount_value, discount_per_person, min_booking_paise,
  eligible_destinations, is_active
) values (
  'ATNEWYEAR2027', 'Gokarna New Year 2027 offer',
  'Rs 1,501 off per person on the Gokarna Beachside New Year 2027 package.',
  'fixed', 150100, true, 0, array['gokarna-beachside-new-year-2027'], true
)
on conflict (code) do nothing;

insert into public.seasonal_campaigns (
  slug, title, subtitle, description, status, is_enabled, banner_image_url, coupon_id, highlights,
  contact_phone, featured_on_homepage, display_order
)
select 'gokarna-beachside-new-year-2027', 'Gokarna Beachside New Year 2027',
       '2 days / 1 night from Bangalore',
       'Welcome 2027 on the beach at Gokarna: bonfire, open-sky DJ night, masquerade party and fire show, then Murudeshwara Temple on the way home.',
       'published', true, '/images/campaigns/gokarna-new-year-2027.webp', c.id,
       '["Beach vibes", "Bonfire experience", "DJ night", "Open-to-sky DJ celebration", "Masquerade party", "Fire show", "Food and entertainment", "Great company"]'::jsonb,
       '9187876375', true, 10
  from public.coupons c
 where c.code = 'ATNEWYEAR2027'
on conflict (slug) do nothing;

insert into public.seasonal_campaigns (slug, title, subtitle, status, is_enabled, featured_on_homepage, display_order)
values ('trending-treks', 'Trending treks', 'Our most-asked-for trails this season', 'published', true, true, 20)
on conflict (slug) do nothing;

insert into public.campaign_treks (campaign_id, trek_id, highlights, is_featured, display_order)
select c.id, 'gokarna-beachside-new-year-2027',
       '["Gokarna beach exploration", "Murudeshwara Shiva Temple", "Hanging Bridge", "Honnavara boat ride (optional extra)"]'::jsonb,
       true, 10
  from public.seasonal_campaigns c
 where c.slug = 'gokarna-beachside-new-year-2027'
on conflict (campaign_id, trek_id) do nothing;

insert into public.campaign_treks (campaign_id, trek_id, is_featured, display_order)
select c.id, x.trek_id, true, x.ord
  from public.seasonal_campaigns c
 cross join (values ('kudremukh', 10), ('kurinjal', 20), ('gadaikallu', 30), ('bandaje-ballalarayana-durga', 40),
                    ('valikunja', 50), ('netravati', 60), ('gokarna-beachside-new-year-2027', 70)) as x(trek_id, ord)
 where c.slug = 'trending-treks'
   and exists (select 1 from public.treks t where t.id = x.trek_id)
on conflict (campaign_id, trek_id) do nothing;

-- ── 13. ROW-LEVEL SECURITY AND GRANTS ────────────────────────────────────────
alter table public.catalogue_states enable row level security;
alter table public.trek_add_ons enable row level security;
alter table public.seasonal_campaigns enable row level security;
alter table public.campaign_treks enable row level security;
alter table public.homestays enable row level security;

drop policy if exists catalogue_states_public_read on public.catalogue_states;
create policy catalogue_states_public_read on public.catalogue_states
  for select to anon, authenticated using (true);
drop policy if exists catalogue_states_admin_write on public.catalogue_states;
create policy catalogue_states_admin_write on public.catalogue_states
  for all to authenticated using (public._can_edit_catalogue()) with check (public._can_edit_catalogue());

drop policy if exists trek_add_ons_public_read on public.trek_add_ons;
create policy trek_add_ons_public_read on public.trek_add_ons
  for select to anon, authenticated
  using (is_active and exists (select 1 from public.treks t where t.id = trek_id));
drop policy if exists trek_add_ons_admin_read on public.trek_add_ons;
create policy trek_add_ons_admin_read on public.trek_add_ons
  for select to authenticated using (public._can_view_catalogue_admin());
drop policy if exists trek_add_ons_admin_write on public.trek_add_ons;
create policy trek_add_ons_admin_write on public.trek_add_ons
  for all to authenticated using (public._can_edit_catalogue()) with check (public._can_edit_catalogue());

drop policy if exists seasonal_campaigns_public_read on public.seasonal_campaigns;
create policy seasonal_campaigns_public_read on public.seasonal_campaigns
  for select to anon, authenticated
  using (is_enabled and status = 'published'
         and (publish_at is null or publish_at <= now())
         and (ends_at is null or ends_at > now()));
drop policy if exists seasonal_campaigns_admin_read on public.seasonal_campaigns;
create policy seasonal_campaigns_admin_read on public.seasonal_campaigns
  for select to authenticated using (public._can_view_catalogue_admin());
drop policy if exists seasonal_campaigns_admin_write on public.seasonal_campaigns;
create policy seasonal_campaigns_admin_write on public.seasonal_campaigns
  for all to authenticated using (public._can_edit_catalogue()) with check (public._can_edit_catalogue());

drop policy if exists campaign_treks_public_read on public.campaign_treks;
create policy campaign_treks_public_read on public.campaign_treks
  for select to anon, authenticated
  using (exists (select 1 from public.seasonal_campaigns c where c.id = campaign_id));
drop policy if exists campaign_treks_admin_read on public.campaign_treks;
create policy campaign_treks_admin_read on public.campaign_treks
  for select to authenticated using (public._can_view_catalogue_admin());
drop policy if exists campaign_treks_admin_write on public.campaign_treks;
create policy campaign_treks_admin_write on public.campaign_treks
  for all to authenticated using (public._can_edit_catalogue()) with check (public._can_edit_catalogue());

drop policy if exists homestays_public_read on public.homestays;
create policy homestays_public_read on public.homestays
  for select to anon, authenticated using (status in ('published', 'unavailable'));
drop policy if exists homestays_admin_read on public.homestays;
create policy homestays_admin_read on public.homestays
  for select to authenticated using (public._can_view_catalogue_admin());
drop policy if exists homestays_admin_write on public.homestays;
create policy homestays_admin_write on public.homestays
  for all to authenticated using (public._can_edit_catalogue()) with check (public._can_edit_catalogue());

revoke all on table public.catalogue_states, public.trek_add_ons, public.seasonal_campaigns,
  public.campaign_treks, public.homestays from public, anon, authenticated;
grant select on table public.catalogue_states, public.trek_add_ons, public.seasonal_campaigns,
  public.campaign_treks, public.homestays to anon, authenticated;
grant insert, update, delete on table public.catalogue_states, public.trek_add_ons, public.seasonal_campaigns,
  public.campaign_treks, public.homestays to authenticated;
grant all on table public.catalogue_states, public.trek_add_ons, public.seasonal_campaigns,
  public.campaign_treks, public.homestays to service_role;

-- Policy helpers (evaluated as the signed-in user).
revoke all on function public._can_edit_catalogue(), public._can_view_catalogue_admin(), public._can_manage_coupons() from public, anon;
grant execute on function public._can_edit_catalogue(), public._can_view_catalogue_admin(), public._can_manage_coupons() to authenticated, service_role;
-- Pure validators used by CHECK constraints.
grant execute on function public._valid_text_list(jsonb, integer, integer), public._valid_url_list(jsonb, integer) to anon, authenticated, service_role;
-- Internal routines: only reachable through the SECURITY DEFINER functions above.
revoke all on function public._state_unavailable(text), public._campaign_visible(uuid), public._campaign_active(uuid),
  public._coupon_discount_paise(public.coupons, integer, integer), public._booking_quote(text, integer, text, uuid, boolean),
  public._json_int(jsonb, text, text), public._json_ts(jsonb, text, text),
  public.fn_catalogue_states_guard(), public.fn_catalogue_touch(), public.fn_catalogue_row_audit(),
  public.fn_booking_enquiries_quote_guard() from public, anon, authenticated;
-- Public entry points.
revoke all on function public.preview_booking_pricing(text, integer, text, text) from public;
grant execute on function public.preview_booking_pricing(text, integer, text, text) to anon, authenticated, service_role;
revoke all on function public.get_live_campaigns(boolean) from public;
grant execute on function public.get_live_campaigns(boolean) to anon, authenticated, service_role;
revoke all on function public.get_hidden_trek_ids() from public;
grant execute on function public.get_hidden_trek_ids() to anon, authenticated, service_role;
revoke all on function public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text) from public, anon;
grant execute on function public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text) to authenticated, service_role;
-- Admin entry points (each checks the caller's role itself).
revoke all on function public.admin_save_coupon(jsonb), public.admin_set_coupon_active(uuid, boolean),
  public.admin_delete_coupon(uuid, text), public.admin_coupon_usage(uuid),
  public.admin_release_coupon_reservation(uuid, text) from public, anon;
grant execute on function public.admin_save_coupon(jsonb), public.admin_set_coupon_active(uuid, boolean),
  public.admin_delete_coupon(uuid, text), public.admin_coupon_usage(uuid),
  public.admin_release_coupon_reservation(uuid, text) to authenticated, service_role;

-- ── 14. POST-CHECKS ──────────────────────────────────────────────────────────
do $$
declare
  v_missing integer;
begin
  select count(*) into v_missing from _pre50_treks p where not exists (select 1 from public.treks t where t.id = p.id);
  if v_missing > 0 then
    raise exception 'ABORTED (step 50): % existing trek(s) would be lost.', v_missing;
  end if;
  if (select count(*) from public.catalogue_states) < 36 then
    raise exception 'ABORTED (step 50): the state list is incomplete.';
  end if;
  if not exists (select 1 from public.treks where id = 'gokarna-beachside-new-year-2027') then
    raise exception 'ABORTED (step 50): the Gokarna New Year 2027 record was not created.';
  end if;
end $$;

commit;
