-- =============================================================================
-- STEP 90 — Campaign packages: transport options, server pricing, booking (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production:
--              production has not been reconciled (docs/audit/CONSOLIDATED_REMEDIATION/07).
-- Requires:    50 (campaigns, coupons), 52 (trip lifecycle), 66 (coupon rules), 68 (contact
--              channel), 70 (booking requests, tickets), 72 (departures and seat counts).
-- Kind:        schema + functions. No existing row is changed. No price is set here.
--
-- What it adds
--   1. campaign_trek_packages: up to two packages per campaign trip — "with transport" and
--      "without transport". Each has its own original price, campaign price, coupon
--      eligibility, seat limit, booking switch, inclusions and exclusions. Prices are entered
--      by an administrator (admin_save_campaign_package, fresh MFA step-up, audited).
--   2. campaign_treks gains presentation fields for the campaign page only (photo, gallery,
--      activities, celebration note, base trip). The normal trip records are not touched.
--   3. campaign_review_items: content that must be verified before a package can open.
--   4. Server pricing for a package (_package_quote). The browser never sends a price.
--        * Without a coupon the customer pays the original price — or the campaign price
--          when the package is set to "campaign price for everyone".
--        * With the campaign's coupon (for example ATNEWYEAR2027) on an eligible package, the
--          coupon unlocks that package's campaign price (discount = original − campaign
--          price, per person). The coupon's own amount (Rs 1,501 for Gokarna) is NOT used
--          for packages, and the coupon still applies only where its existing rules allow.
--        * Every coupon rule still applies: active, start, expiry, usage limit, per-customer
--          limit, audience, departure dates, minimum amount.
--   5. customer_submit_campaign_booking_request(): booking request for one package, in one
--      transaction: sign-in required, idempotent on client_request_id, package row and
--      coupon row locked (concurrent requests cannot pass a seat limit or a usage limit),
--      server quote stored, coupon reserved (not consumed by previews or popups).
--   6. The package is stored on the enquiry and copied to the booking; it appears in the
--      customer's booking list, the staff enquiry queue and the ticket.
--   7. A trip that has packages can only be requested through a package (staff excepted).
--   8. get_campaign_packages(slug): public feed with server prices and real seat numbers.
--   9. The function names the new campaign pages already call, with server pricing behind
--      them: preview_booking_pricing_variant() and customer_submit_booking_enquiry_variant()
--      choose the package from (trip, with/without transport) and price it on the server.
--  10. get_live_campaigns() also describes the packages of a campaign trip (prices, real seats,
--      open or closed). Trips without packages (Gokarna included) are described exactly as
--      before.
--
-- Not changed: _booking_quote, preview_booking_pricing, customer_submit_booking_request,
-- coupons (ATNEWYEAR2027 keeps its Gokarna-only rule), payment rules, the payment ledger,
-- invoices, admin_create_ticket.
--
-- Do NOT run 84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql together with this step: it
-- builds a second variant system with different pricing (see
-- docs/completion/new_year_2027/01_STEP84_REVIEW.md). The preflight below refuses if it is
-- installed.
--
-- Rollback: 90R. Verify: 91 (read-only).
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.seasonal_campaigns') is null or to_regclass('public.campaign_treks') is null
     or to_regprocedure('public._campaign_active(uuid)') is null or to_regprocedure('public._campaign_visible(uuid)') is null
     or to_regprocedure('public._valid_text_list(jsonb, integer, integer)') is null
     or to_regprocedure('public._valid_url_list(jsonb, integer)') is null
     or to_regprocedure('public._can_edit_catalogue()') is null or to_regprocedure('public._can_view_catalogue_admin()') is null
     or to_regprocedure('public._json_int(jsonb, text, text)') is null or to_regprocedure('public._state_unavailable(text)') is null then
    raise exception 'STEP90 PREFLIGHT: step 50 (campaigns, coupons, helpers) is not installed.';
  end if;
  if to_regprocedure('public.trek_lifecycle(public.treks)') is null then
    raise exception 'STEP90 PREFLIGHT: step 52 (trip lifecycle) is not installed.';
  end if;
  if to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean, date)') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'coupons' and column_name = 'customer_audience') then
    raise exception 'STEP90 PREFLIGHT: step 66 (coupon rules) is not installed.';
  end if;
  if to_regprocedure('public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean)') is null then
    raise exception 'STEP90 PREFLIGHT: step 68 (contact channel) is not installed.';
  end if;
  if to_regprocedure('public.customer_submit_booking_request(jsonb)') is null
     or to_regprocedure('public._enquiry_stage(uuid)') is null or to_regprocedure('public._stage_label(text)') is null
     or to_regprocedure('public._ticket_snapshot(uuid)') is null or to_regprocedure('public.customer_booking_overview()') is null
     or to_regprocedure('public.admin_enquiry_queue(text, integer)') is null then
    raise exception 'STEP90 PREFLIGHT: step 70 (booking requests and tickets) is not installed.';
  end if;
  if to_regprocedure('public._departure_open_for_booking(uuid)') is null or to_regprocedure('public._departure_seats(uuid)') is null then
    raise exception 'STEP90 PREFLIGHT: step 72 (departures and seat counts) is not installed.';
  end if;
  if to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text, text, text, text, jsonb, uuid)') is null
     or to_regprocedure('public.fn_can_manage_ticketing()') is null or to_regprocedure('public.fn_can_view_ticketing()') is null then
    raise exception 'STEP90 PREFLIGHT: admin helpers from steps 16 and 33 are missing.';
  end if;
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name in ('booking_enquiries', 'bookings')
                and column_name in ('package_variant', 'variant_label'))
     or exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'campaign_treks'
                   and column_name in ('without_transport_promo_inr', 'variant_booking_open')) then
    raise exception 'STEP90 PREFLIGHT: 84_NY27_VARIANTS_CERTIFICATES_BATCHES_MIGRATION.sql is installed. It is a second, conflicting variant system: roll it back first (see docs/completion/new_year_2027/01_STEP84_REVIEW.md).';
  end if;
end $$;

-- Snapshot coupons into RLS-locked public.catalogue_change_snapshots instead of a cross-statement pg_temp relation.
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

delete from public.catalogue_change_snapshots where change_set = '90-coupon-guard';
insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row)
select '90-coupon-guard', 'coupons', c.id::text, jsonb_build_object('h', md5(to_jsonb(c)::text))
  from public.coupons c;

-- ── 1. CAMPAIGN PAGE PRESENTATION (campaign only; trip records untouched) ─────
alter table public.campaign_treks
  add column if not exists base_trek_id text references public.treks(id) on delete restrict,
  add column if not exists image_url text
    constraint campaign_treks_image_chk check (image_url is null
      or (char_length(image_url) <= 500 and image_url ~ '^(https://|/images/)[^\s<>"'']+$')),
  add column if not exists gallery jsonb not null default '[]'::jsonb
    constraint campaign_treks_gallery_chk check (public._valid_url_list(gallery, 12)),
  add column if not exists activities jsonb not null default '[]'::jsonb
    constraint campaign_treks_activities_chk check (public._valid_text_list(activities, 16, 120)),
  add column if not exists celebration_note text
    constraint campaign_treks_celebration_chk check (celebration_note is null
      or (char_length(celebration_note) <= 300 and celebration_note !~ '[<>]'));

comment on column public.campaign_treks.base_trek_id is
  'Normal trip whose approved itinerary the campaign page shows unchanged (for example kudremukh).';

-- ── 2. PACKAGES (transport options) ───────────────────────────────────────────
create table if not exists public.campaign_trek_packages (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null,
  trek_id text not null,
  package_key text not null
    constraint campaign_trek_packages_key_chk check (package_key in ('with_transport', 'without_transport')),
  label text not null
    constraint campaign_trek_packages_label_chk check (char_length(btrim(label)) between 3 and 80 and label !~ '[<>]'),
  includes_transport boolean generated always as (package_key = 'with_transport') stored,
  list_price_inr integer
    constraint campaign_trek_packages_list_chk check (list_price_inr is null or list_price_inr between 1 and 10000000),
  campaign_price_inr integer
    constraint campaign_trek_packages_campaign_chk check (campaign_price_inr is null or campaign_price_inr between 1 and 10000000),
  coupon_eligible boolean not null default false,
  -- true: the campaign price needs the campaign's coupon (Gokarna pattern). false: everyone
  -- pays the campaign price while the campaign runs, and no coupon is applied on top.
  campaign_price_requires_coupon boolean not null default true,
  seat_limit integer
    constraint campaign_trek_packages_seats_chk check (seat_limit is null or seat_limit between 1 and 500),
  booking_open boolean not null default false,
  is_enabled boolean not null default false,
  inclusions jsonb not null default '[]'::jsonb
    constraint campaign_trek_packages_incl_chk check (public._valid_text_list(inclusions, 30, 200)),
  exclusions jsonb not null default '[]'::jsonb
    constraint campaign_trek_packages_excl_chk check (public._valid_text_list(exclusions, 30, 200)),
  display_order integer not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  constraint campaign_trek_packages_trip_fk foreign key (campaign_id, trek_id)
    references public.campaign_treks (campaign_id, trek_id) on delete restrict,
  constraint campaign_trek_packages_one_per_key unique (campaign_id, trek_id, package_key),
  constraint campaign_trek_packages_discount_chk check (
    campaign_price_inr is null or list_price_inr is null or campaign_price_inr < list_price_inr),
  constraint campaign_trek_packages_open_needs_price_chk check (
    not booking_open or (is_enabled and list_price_inr is not null)),
  -- A coupon-only campaign price must be reachable: the package must accept the coupon.
  constraint campaign_trek_packages_coupon_reachable_chk check (
    campaign_price_inr is null or not campaign_price_requires_coupon or coupon_eligible)
);

create index if not exists campaign_trek_packages_trek_idx on public.campaign_trek_packages (trek_id);

comment on table public.campaign_trek_packages is
  'Campaign packages (with / without transport). Written only by admin_save_campaign_package().';

-- ── 3. CONTENT WAITING FOR VERIFICATION ───────────────────────────────────────
create table if not exists public.campaign_review_items (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.seasonal_campaigns(id) on delete cascade,
  trek_id text not null references public.treks(id) on delete cascade,
  item text not null constraint campaign_review_items_item_chk check (char_length(btrim(item)) between 3 and 300 and item !~ '[<>]'),
  status text not null default 'pending'
    constraint campaign_review_items_status_chk check (status in ('pending', 'verified', 'removed')),
  resolution_note text constraint campaign_review_items_note_chk check (resolution_note is null or char_length(resolution_note) <= 300),
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint campaign_review_items_unique unique (campaign_id, trek_id, item)
);

-- ── 4. THE PACKAGE ON ENQUIRIES AND BOOKINGS ──────────────────────────────────
alter table public.booking_enquiries
  add column if not exists package_id uuid references public.campaign_trek_packages(id) on delete restrict,
  add column if not exists package_key text,
  add column if not exists package_label text;
alter table public.bookings
  add column if not exists package_id uuid references public.campaign_trek_packages(id) on delete restrict,
  add column if not exists package_key text,
  add column if not exists package_label text;
create index if not exists booking_enquiries_package_idx on public.booking_enquiries (package_id) where package_id is not null;
create index if not exists bookings_package_idx on public.bookings (package_id) where package_id is not null;

-- Enquiries: the package is written only by customer_submit_campaign_booking_request(), once.
-- A trip that has packages cannot be requested without one (staff excepted).
create or replace function public.fn_booking_enquiries_package_guard()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_rpc boolean := coalesce(current_setting('anth.via_package_rpc', true), '') = '1';
begin
  if tg_op = 'INSERT' then
    if not v_rpc then
      new.package_id := null; new.package_key := null; new.package_label := null;
      if new.trek_id is not null
         and exists (select 1 from public.campaign_trek_packages k where k.trek_id = new.trek_id)
         and not public.fn_can_manage_ticketing() then
        raise exception 'Choose a package for this campaign trip: with transport or without transport.' using errcode = '22023';
      end if;
    end if;
    return new;
  end if;
  if (new.package_id, new.package_key, new.package_label) is distinct from (old.package_id, old.package_key, old.package_label) then
    if not v_rpc or old.package_id is not null then
      raise exception 'The package on an enquiry cannot be changed.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_booking_enquiries_package_guard on public.booking_enquiries;
create trigger trg_booking_enquiries_package_guard
  before insert or update on public.booking_enquiries
  for each row execute procedure public.fn_booking_enquiries_package_guard();

-- Bookings: the package comes from the enquiry the booking was created from. Only booking
-- managers may change it afterwards.
create or replace function public.fn_bookings_package_from_enquiry()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.source_enquiry_id is not null and new.package_id is null
     and (tg_op = 'INSERT' or new.source_enquiry_id is distinct from old.source_enquiry_id) then
    select e.package_id, e.package_key, e.package_label
      into new.package_id, new.package_key, new.package_label
      from public.booking_enquiries e where e.id = new.source_enquiry_id;
  end if;
  if tg_op = 'UPDATE' and old.package_id is not null
     and (new.package_id, new.package_key, new.package_label) is distinct from (old.package_id, old.package_key, old.package_label)
     and not public.fn_can_manage_ticketing() then
    raise exception 'The package on a booking can only be changed by a booking manager.' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_bookings_package_from_enquiry on public.bookings;
create trigger trg_bookings_package_from_enquiry
  before insert or update on public.bookings
  for each row execute procedure public.fn_bookings_package_from_enquiry();

-- Packages and review items: updated_at / updated_by and the catalogue audit trail (step 50).
drop trigger if exists trg_campaign_trek_packages_touch on public.campaign_trek_packages;
create trigger trg_campaign_trek_packages_touch before update on public.campaign_trek_packages
  for each row execute procedure public.fn_catalogue_touch();
drop trigger if exists trg_campaign_trek_packages_audit on public.campaign_trek_packages;
create trigger trg_campaign_trek_packages_audit after insert or update or delete on public.campaign_trek_packages
  for each row execute procedure public.fn_catalogue_row_audit();

-- ── 5. SEATS AND SERVER PRICE OF A PACKAGE ───────────────────────────────────
-- Seats held by open booking requests and by bookings (cancelled ones do not count).
create or replace function public._package_seats(p_package_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  with k as (select seat_limit from public.campaign_trek_packages where id = p_package_id),
  pend as (select coalesce(sum(e.traveller_count), 0)::integer seats from public.booking_enquiries e
            where e.package_id = p_package_id and e.status in ('new', 'in_review', 'quoted')),
  bk as (select coalesce(sum(b.party_size), 0)::integer seats from public.bookings b
          where b.package_id = p_package_id and b.status in ('new', 'contacted', 'confirmed', 'completed'))
  select jsonb_build_object(
    'seat_limit', k.seat_limit, 'pending_request_seats', pend.seats, 'booked_seats', bk.seats,
    'held_seats', pend.seats + bk.seats,
    'available_seats', case when k.seat_limit is null then null else greatest(k.seat_limit - pend.seats - bk.seats, 0) end)
  from k, pend, bk;
$$;

create or replace function public._package_quote(
  p_package_id uuid,
  p_party_size integer,
  p_coupon_code text,
  p_user uuid,
  p_lock boolean default false,
  p_departure_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  k public.campaign_trek_packages%rowtype;
  c public.seasonal_campaigns%rowtype;
  t public.treks%rowtype;
  v_code text := upper(btrim(coalesce(p_coupon_code, '')));
  v_coupon public.coupons%rowtype;
  v_active boolean;
  v_list integer;
  v_campaign integer;
  v_unit integer;
  v_subtotal integer;
  v_basis text;
  v_dep uuid;
  v_dep_left integer;
  v_left integer;
  v_uses integer;
  v_prior integer;
  v_base jsonb;
  v_no jsonb;
begin
  if p_party_size is null or p_party_size < 1 or p_party_size > 60 then
    return jsonb_build_object('valid', false, 'reason', 'invalid_party_size', 'message', 'Participants must be between 1 and 60.');
  end if;
  if p_lock then
    select * into k from public.campaign_trek_packages where id = p_package_id for update;
  else
    select * into k from public.campaign_trek_packages where id = p_package_id;
  end if;
  if not found or not k.is_enabled then
    return jsonb_build_object('valid', false, 'reason', 'package_not_found', 'message', 'This package is not available.');
  end if;
  select * into c from public.seasonal_campaigns where id = k.campaign_id;
  if not public._campaign_visible(c.id) then
    return jsonb_build_object('valid', false, 'reason', 'campaign_not_live', 'message', 'This campaign is not running at the moment.');
  end if;
  select * into t from public.treks where id = k.trek_id;
  if not found or public.trek_lifecycle(t) <> 'booking_open' then
    return jsonb_build_object('valid', false, 'reason', 'trek_not_open', 'message', 'This trip is not open for booking.');
  end if;
  if public._state_unavailable(t.state) then
    return jsonb_build_object('valid', false, 'reason', 'state_unavailable', 'message', 'Trips in this state are currently unavailable.');
  end if;
  if not k.booking_open or k.list_price_inr is null then
    return jsonb_build_object('valid', false, 'reason', 'bookings_closed', 'message', 'Bookings for this package are closed.');
  end if;

  -- A listed, open departure of the trip (step 72) with enough seats.
  if p_departure_date is null then
    return jsonb_build_object('valid', false, 'reason', 'departure_required', 'message', 'Choose a departure date.');
  end if;
  select d.id into v_dep from public.trek_departures d
   where d.trek_id = t.id and d.departure_date = p_departure_date and d.listed_publicly
     and public._departure_open_for_booking(d.id)
   limit 1;
  if v_dep is null then
    return jsonb_build_object('valid', false, 'reason', 'departure_not_open',
      'message', 'Choose one of the listed departure dates for this campaign.');
  end if;
  v_dep_left := (public._departure_seats(v_dep) ->> 'available_seats')::integer;
  if v_dep_left is not null and v_dep_left < p_party_size then
    return jsonb_build_object('valid', false, 'reason', 'departure_full', 'seats_left', v_dep_left,
      'message', format('Only %s seat(s) are left on this departure.', v_dep_left));
  end if;
  v_left := (public._package_seats(k.id) ->> 'available_seats')::integer;
  if v_left is not null and v_left < p_party_size then
    return jsonb_build_object('valid', false, 'reason', 'package_full', 'seats_left', v_left,
      'message', format('Only %s seat(s) are left in this package.', v_left));
  end if;

  v_active := public._campaign_active(c.id);
  v_list := k.list_price_inr * 100;
  v_campaign := case when v_active and k.campaign_price_inr is not null then k.campaign_price_inr * 100 end;
  if v_campaign is not null and not k.campaign_price_requires_coupon then
    v_unit := v_campaign;
    v_basis := 'campaign_price';
  else
    v_unit := v_list;
    v_basis := 'list_price';
  end if;
  v_subtotal := v_unit * p_party_size;

  v_base := jsonb_build_object(
    'has_price', true, 'trek_id', t.id, 'trek_name', t.name, 'party_size', p_party_size,
    'package_id', k.id, 'package_key', k.package_key, 'package_label', k.label, 'includes_transport', k.includes_transport,
    'departure_id', v_dep, 'departure_date', p_departure_date,
    'list_price_paise', v_list, 'unit_price_paise', v_unit, 'subtotal_paise', v_subtotal,
    'campaign_price_paise', case when k.campaign_price_inr is not null then k.campaign_price_inr * 100 end,
    'campaign_id', c.id, 'campaign_title', c.title, 'offer_active', v_active,
    'seats_left', v_left, 'departure_seats_left', v_dep_left, 'pricing_basis', v_basis);
  v_no := jsonb_build_object('discount_paise', 0, 'final_amount_paise', v_subtotal);

  if v_code = '' then
    return v_base || v_no || jsonb_build_object('valid', true, 'coupon_code', null);
  end if;
  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$' then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'invalid_coupon', 'message', 'Invalid coupon code.');
  end if;
  if v_basis = 'campaign_price' then
    -- Nothing is reserved: the campaign price already applies and coupons are not stacked.
    return v_base || v_no || jsonb_build_object('valid', true, 'reason', 'coupon_not_needed', 'coupon_code', null,
      'message', 'The campaign price already applies; no coupon is needed.');
  end if;

  if p_lock then
    select * into v_coupon from public.coupons where code = v_code for update;
  else
    select * into v_coupon from public.coupons where code = v_code;
  end if;
  if not found or not v_coupon.is_active or v_coupon.archived_at is not null
     or (v_coupon.starts_at is not null and now() < v_coupon.starts_at) then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'invalid_coupon', 'message', 'Invalid coupon code.');
  end if;
  if v_coupon.expires_at is not null and now() >= v_coupon.expires_at then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'expired', 'message', 'This coupon has expired.');
  end if;
  if v_coupon.usage_limit is not null and v_coupon.usage_count >= v_coupon.usage_limit then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'usage_limit', 'message', 'This coupon has reached its usage limit.');
  end if;
  -- Package eligibility: the package accepts coupons and this is the campaign's own coupon.
  if not k.coupon_eligible or c.coupon_id is distinct from v_coupon.id then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'not_applicable', 'message', 'This coupon is not valid for this package.');
  end if;
  if k.campaign_price_inr is null then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'not_applicable', 'message', 'This package has no campaign price yet.');
  end if;
  if not v_active then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'campaign_inactive', 'message', 'This offer has not started yet.');
  end if;
  -- Step 66 coupon rules, unchanged in meaning.
  if v_coupon.eligible_departure_from is not null or v_coupon.eligible_departure_to is not null
     or coalesce(cardinality(v_coupon.eligible_departure_dates), 0) > 0 then
    if (v_coupon.eligible_departure_from is not null and p_departure_date < v_coupon.eligible_departure_from)
       or (v_coupon.eligible_departure_to is not null and p_departure_date > v_coupon.eligible_departure_to)
       or (coalesce(cardinality(v_coupon.eligible_departure_dates), 0) > 0
           and not (p_departure_date = any(v_coupon.eligible_departure_dates))) then
      return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'departure_not_eligible',
        'message', 'This coupon is not valid for the selected departure date.');
    end if;
  end if;
  if v_coupon.customer_audience in ('signed_in', 'first_booking') and p_user is null then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'auth_required', 'message', 'Please sign in to apply this coupon.');
  end if;
  if v_coupon.customer_audience = 'first_booking' then
    select count(*)::integer into v_prior from public.bookings b where b.user_id = p_user and b.status <> 'cancelled';
    if v_prior > 0 then
      return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'not_eligible_customer',
        'message', 'This coupon is for a first booking only.');
    end if;
  end if;
  if v_subtotal < v_coupon.min_booking_paise then
    return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'min_booking',
      'message', format('This coupon needs a minimum booking of Rs %s.', v_coupon.min_booking_paise / 100),
      'min_booking_paise', v_coupon.min_booking_paise);
  end if;
  if v_coupon.per_user_limit is not null then
    if p_user is null then
      return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'auth_required', 'message', 'Please sign in to apply this coupon.');
    end if;
    select count(*)::integer into v_uses from public.coupon_redemptions
     where coupon_id = v_coupon.id and user_id = p_user and status in ('applied', 'reserved');
    if v_uses >= v_coupon.per_user_limit then
      return v_base || v_no || jsonb_build_object('valid', false, 'reason', 'per_user_limit', 'message', 'You have already used this coupon.');
    end if;
  end if;

  return v_base || jsonb_build_object(
    'valid', true, 'reason', 'applied', 'message', 'Coupon applied.', 'pricing_basis', 'coupon_unlocks_campaign_price',
    'coupon_id', v_coupon.id, 'coupon_code', v_coupon.code, 'coupon_title', v_coupon.title,
    'discount_paise', (v_list - v_campaign) * p_party_size,
    'final_amount_paise', v_campaign * p_party_size);
end;
$$;

-- Indicative price for the booking form. Reserves and consumes nothing.
create or replace function public.preview_campaign_package_pricing(
  p_package_id uuid,
  p_party_size integer,
  p_coupon_code text default null,
  p_departure_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public._package_quote(p_package_id, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date);
end;
$$;

-- ── 6. CUSTOMER: BOOKING REQUEST FOR A PACKAGE ────────────────────────────────
-- Same contract as customer_submit_booking_request (step 70) plus package_id. The enquiry is
-- created by customer_submit_booking_enquiry (sign-in, trip status, idempotency, traveller
-- roster and rate limit all still apply); the price is the server quote for the package.
-- Internal: called by customer_submit_campaign_booking_request (contact channel required) and
-- customer_submit_booking_enquiry_variant (channel optional; staff ask for it later).
create or replace function public._campaign_package_request(p_request jsonb, p_require_channel boolean)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  p jsonb := coalesce(p_request, '{}'::jsonb);
  v_pkg uuid;
  v_req uuid;
  v_dep date;
  v_count integer;
  v_channel text := lower(btrim(coalesce(p ->> 'contact_channel', '')));
  v_code text := nullif(upper(btrim(coalesce(p ->> 'coupon_code', ''))), '');
  v_existing record;
  k public.campaign_trek_packages%rowtype;
  v_trek_name text;
  v_quote jsonb;
  v_res jsonb;
  v_enq uuid;
  v_contact jsonb;
begin
  if v_uid is null then
    raise exception 'Sign in to send a booking request.' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid booking request.' using errcode = '22023';
  end if;
  begin
    v_pkg := nullif(btrim(coalesce(p ->> 'package_id', '')), '')::uuid;
    v_req := nullif(btrim(coalesce(p ->> 'client_request_id', '')), '')::uuid;
  exception when others then
    raise exception 'Invalid booking request.' using errcode = '22023';
  end;
  if v_pkg is null then
    raise exception 'Choose a package: with transport or without transport.' using errcode = '22023';
  end if;

  -- A retried request returns what was saved the first time; nothing is applied twice.
  if v_req is not null then
    select e.id, e.enquiry_ref, e.status, e.user_id, e.quote_snapshot, e.package_id, e.package_key, e.package_label
      into v_existing from public.booking_enquiries e where e.client_request_id = v_req;
    if found then
      if v_existing.user_id is distinct from v_uid then
        raise exception 'Permission denied on idempotency key.' using errcode = '42501';
      end if;
      return jsonb_build_object('ok', true, 'idempotent', true, 'enquiry_id', v_existing.id,
        'enquiry_ref', v_existing.enquiry_ref, 'status', v_existing.status, 'quote', v_existing.quote_snapshot,
        'package', jsonb_build_object('package_id', v_existing.package_id, 'package_key', v_existing.package_key,
                                      'label', v_existing.package_label),
        'stage', public._enquiry_stage(v_existing.id),
        'stage_label', public._stage_label(public._enquiry_stage(v_existing.id)));
    end if;
  end if;

  begin
    v_dep := nullif(btrim(coalesce(p ->> 'departure_date', '')), '')::date;
    v_count := coalesce(nullif(btrim(coalesce(p ->> 'traveller_count', '')), '')::integer, 1);
  exception when others then
    raise exception 'The departure date or number of travellers is not valid.' using errcode = '22023';
  end;
  if v_dep is null then
    raise exception 'Choose a departure date for your booking request.' using errcode = '22023';
  end if;
  if v_dep < current_date then
    raise exception 'That departure date has passed.' using errcode = '22023';
  end if;
  if v_channel not in ('email', 'whatsapp') and (p_require_channel or v_channel <> '') then
    raise exception 'Choose how we should contact you: WhatsApp or email.' using errcode = '22023';
  end if;

  -- Locks the package row (seat limit) and the coupon row (usage limit) until commit.
  v_quote := public._package_quote(v_pkg, v_count, v_code, v_uid, true, v_dep);
  if not coalesce((v_quote ->> 'valid')::boolean, false) then
    raise exception '%', coalesce(v_quote ->> 'message', 'This package cannot be booked.') using errcode = '22023';
  end if;
  if v_code is not null and (v_quote ->> 'coupon_id') is null and (v_quote ->> 'reason') <> 'coupon_not_needed' then
    raise exception 'This coupon cannot be applied.' using errcode = '22023';
  end if;
  select * into k from public.campaign_trek_packages where id = v_pkg;
  select t.name into v_trek_name from public.treks t where t.id = k.trek_id;

  perform set_config('anth.via_package_rpc', '1', true);
  v_res := public.customer_submit_booking_enquiry(
    k.trek_id, coalesce(v_trek_name, k.trek_id), p ->> 'customer_name',
    -- The enquiry guard (step 47) stores the account e-mail whatever is sent; default to it.
    coalesce(nullif(btrim(coalesce(p ->> 'customer_email', '')), ''), (select u.email from auth.users u where u.id = v_uid)),
    p ->> 'contact_phone', v_dep, v_count,
    case when jsonb_typeof(p -> 'traveller_details') = 'array' then p -> 'traveller_details' else '[]'::jsonb end,
    p ->> 'pickup_location', p ->> 'accommodation_pref',
    case when k.includes_transport then 'with_transport' else 'without_transport' end,
    p ->> 'emergency_contact', p ->> 'special_requests',
    coalesce(nullif(p ->> 'terms_version', ''), '2026-11-30.v2'), coalesce(nullif(p ->> 'privacy_version', ''), '2026-11-30.v2'),
    v_req);
  v_enq := (v_res ->> 'enquiry_id')::uuid;
  if coalesce((v_res ->> 'idempotent')::boolean, false) then
    perform set_config('anth.via_package_rpc', '', true);
    return v_res || jsonb_build_object('quote', (select e.quote_snapshot from public.booking_enquiries e where e.id = v_enq));
  end if;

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
         quoted_at = now(),
         package_id = k.id, package_key = k.package_key, package_label = k.label,
         request_kind = 'booking_request'
   where id = v_enq;
  perform set_config('anth.via_quote_rpc', '', true);
  perform set_config('anth.via_package_rpc', '', true);
  perform set_config('anth.via_ticketing_rpc', '', true);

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

  perform public._enquiry_event(v_enq, 'request_submitted', null, 'new', 'internal',
    left('Submitted as a booking request: ' || k.label, 300));
  if v_channel <> '' then
    v_contact := public.customer_set_enquiry_contact_channel(
      v_enq, v_channel, p ->> 'whatsapp_number',
      coalesce((p ->> 'whatsapp_service_consent')::boolean, false),
      coalesce((p ->> 'whatsapp_marketing_consent')::boolean, false),
      p ->> 'consent_version', false);
    perform public._enquiry_event(v_enq, 'channel_selected', null, null, 'customer',
      case when v_channel = 'whatsapp' then 'You chose WhatsApp' else 'You chose email' end);
  end if;

  return v_res || jsonb_build_object(
    'quote', v_quote,
    'package', jsonb_build_object('package_id', k.id, 'package_key', k.package_key, 'label', k.label,
                                  'includes_transport', k.includes_transport),
    'stage', 'booking_request', 'stage_label', public._stage_label('booking_request'),
    'contact', v_contact,
    'notice', 'This is a booking request, not a confirmed booking. Our team will confirm availability and the final amount.');
end;
$$;

create or replace function public.customer_submit_campaign_booking_request(p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public._campaign_package_request(p_request, true);
end;
$$;

-- The package a campaign page means by (trip, "with_transport" | "without_transport"): the
-- shown package of that trip in a campaign visitors can see. Null when there is none.
create or replace function public._campaign_package_for(p_trek_id text, p_package_key text)
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select k.id
    from public.campaign_trek_packages k
    join public.seasonal_campaigns c on c.id = k.campaign_id
   where k.trek_id = p_trek_id
     and k.package_key = lower(btrim(coalesce(p_package_key, '')))
     and k.is_enabled
     and public._campaign_visible(c.id)
   order by public._campaign_active(c.id) desc, c.display_order, c.created_at
   limit 1;
$$;

-- Price preview used by the booking form of the campaign pages. Reserves nothing.
-- With a package choice on a trip that has packages: the package's server quote.
-- On a trip without packages: exactly the step 66 quote for the departure (Gokarna included).
create or replace function public.preview_booking_pricing_variant(
  p_trek_id text,
  p_party_size integer default 1,
  p_coupon_code text default null,
  p_category text default null,
  p_variant text default null,
  p_departure_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_pkg uuid;
begin
  if not exists (select 1 from public.campaign_trek_packages k where k.trek_id = p_trek_id) then
    return public._booking_quote(p_trek_id, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date);
  end if;
  if lower(btrim(coalesce(p_variant, ''))) not in ('with_transport', 'without_transport') then
    return jsonb_build_object('valid', false, 'reason', 'package_required',
      'message', 'Choose with transport or without transport.');
  end if;
  v_pkg := public._campaign_package_for(p_trek_id, p_variant);
  if v_pkg is null then
    return jsonb_build_object('valid', false, 'reason', 'package_not_found',
      'message', 'This option is not available for this trip.');
  end if;
  return public._package_quote(v_pkg, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date);
end;
$$;

-- Booking request from the campaign booking form (same arguments as the step 50 quoted
-- enquiry plus the package choice). The browser's trip name, transport preference and any
-- price are ignored: the server prices the package. Sign-in, idempotency, seat and coupon
-- limits are those of customer_submit_campaign_booking_request.
create or replace function public.customer_submit_booking_enquiry_variant(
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
  p_coupon_code text default null,
  p_package_variant text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_pkg uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to send a booking request.' using errcode = '42501';
  end if;
  if lower(btrim(coalesce(p_package_variant, ''))) not in ('with_transport', 'without_transport') then
    raise exception 'Choose with transport or without transport.' using errcode = '22023';
  end if;
  v_pkg := public._campaign_package_for(p_trek_id, p_package_variant);
  if v_pkg is null then
    raise exception 'This option is not available for this trip.' using errcode = '22023';
  end if;
  return public._campaign_package_request(jsonb_build_object(
    'package_id', v_pkg, 'client_request_id', p_client_request_id,
    'departure_date', p_departure_date, 'traveller_count', p_traveller_count,
    'coupon_code', p_coupon_code, 'customer_name', p_customer_name, 'customer_email', p_customer_email,
    'contact_phone', p_contact_phone, 'traveller_details', coalesce(p_traveller_details, '[]'::jsonb),
    'pickup_location', p_pickup_location, 'accommodation_pref', p_accommodation_pref,
    'emergency_contact', p_emergency_contact, 'special_requests', p_special_requests,
    'terms_version', p_terms_version, 'privacy_version', p_privacy_version), false);
end;
$$;

-- ── 7. PUBLIC CAMPAIGN FEED (server prices, real seats; no personal data) ─────
-- The shown packages of one campaign trip, as visitors may see them.
--   price_now_paise   what one person pays without a coupon
--   coupon_price_paise what one person pays with the campaign coupon (only while it is live)
--   offer_price_paise the lowest price reachable in the campaign (null when none)
--   seats_left        real seats left in the package (null = no package seat limit)
create or replace function public._campaign_package_feed(p_campaign_id uuid, p_trek_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.seasonal_campaigns%rowtype;
  tr public.treks%rowtype;
  v_coupon public.coupons%rowtype;
  v_coupon_live boolean := false;
  v_active boolean;
  v_trip_open boolean;
  v_deps integer;
  v_out jsonb := '[]'::jsonb;
  k record;
  v_list integer;
  v_camp integer;
  v_now integer;
  v_with_coupon integer;
  v_left integer;
  v_status text;
begin
  select * into c from public.seasonal_campaigns where id = p_campaign_id;
  if not found then
    return v_out;
  end if;
  select * into tr from public.treks where id = p_trek_id;
  if not found then
    return v_out;
  end if;
  v_active := public._campaign_active(c.id);
  if c.coupon_id is not null then
    select * into v_coupon from public.coupons where id = c.coupon_id;
    v_coupon_live := found and v_coupon.is_active and v_coupon.archived_at is null
      and (v_coupon.starts_at is null or v_coupon.starts_at <= now())
      and (v_coupon.expires_at is null or v_coupon.expires_at > now())
      and (v_coupon.usage_limit is null or v_coupon.usage_count < v_coupon.usage_limit);
  end if;
  v_trip_open := public.trek_lifecycle(tr) = 'booking_open' and not public._state_unavailable(tr.state);
  select count(*)::integer into v_deps from public.trek_departures d
   where d.trek_id = tr.id and d.listed_publicly and public._departure_open_for_booking(d.id);

  for k in
    select * from public.campaign_trek_packages
     where campaign_id = c.id and trek_id = tr.id and is_enabled
     order by display_order, package_key
  loop
    v_list := case when k.list_price_inr is not null then k.list_price_inr * 100 end;
    v_camp := case when v_active and k.campaign_price_inr is not null then k.campaign_price_inr * 100 end;
    v_now := case when v_camp is not null and not k.campaign_price_requires_coupon then v_camp else v_list end;
    v_with_coupon := case when v_camp is not null and k.campaign_price_requires_coupon and k.coupon_eligible and v_coupon_live
                          then v_camp end;
    v_left := (public._package_seats(k.id) ->> 'available_seats')::integer;
    v_status := case
      when not k.booking_open or v_list is null or not v_trip_open then 'closed'
      when v_deps = 0 then 'no_departure'
      when v_left is not null and v_left = 0 then 'sold_out'
      else 'open' end;
    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'package_id', k.id, 'package_key', k.package_key, 'label', k.label, 'includes_transport', k.includes_transport,
      'list_price_paise', v_list,
      'campaign_price_paise', case when k.campaign_price_inr is not null then k.campaign_price_inr * 100 end,
      'campaign_price_requires_coupon', k.campaign_price_requires_coupon,
      'price_now_paise', v_now, 'coupon_price_paise', v_with_coupon,
      'offer_price_paise', case when v_now is not null and v_now < v_list then v_now else v_with_coupon end,
      'coupon_eligible', k.coupon_eligible and v_coupon_live,
      'inclusions', k.inclusions, 'exclusions', k.exclusions,
      'seats_left', v_left, 'status', v_status, 'bookable', v_status = 'open'));
  end loop;
  return v_out;
end;
$$;

create or replace function public.get_campaign_packages(p_campaign_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.seasonal_campaigns%rowtype;
  v_coupon public.coupons%rowtype;
  v_coupon_live boolean := false;
  v_active boolean;
  v_treks jsonb := '[]'::jsonb;
  v_pk jsonb;
  v_deps jsonb;
  t record;
begin
  select * into c from public.seasonal_campaigns where slug = lower(btrim(coalesce(p_campaign_slug, '')));
  if not found or not public._campaign_visible(c.id) then
    return null;
  end if;
  v_active := public._campaign_active(c.id);
  if c.coupon_id is not null then
    select * into v_coupon from public.coupons where id = c.coupon_id;
    v_coupon_live := found and v_coupon.is_active and v_coupon.archived_at is null
      and (v_coupon.starts_at is null or v_coupon.starts_at <= now())
      and (v_coupon.expires_at is null or v_coupon.expires_at > now())
      and (v_coupon.usage_limit is null or v_coupon.usage_count < v_coupon.usage_limit);
  end if;

  for t in
    select ct.trek_id, ct.base_trek_id, ct.highlights, ct.activities, ct.celebration_note, ct.is_featured,
           coalesce(ct.image_url, tr.image) image, ct.gallery, tr.name, coalesce(tr.slug, tr.id) slug, tr.region,
           tr.duration, tr.difficulty, tr.altitude, tr.distance, tr.highlights trek_highlights,
           coalesce(tr.inclusions, '[]'::jsonb) inclusions, coalesce(tr.exclusions, '[]'::jsonb) exclusions,
           coalesce(tr.important_info, '[]'::jsonb) important_info, tr.state,
           case when ct.base_trek_id is not null and jsonb_typeof(b.itinerary) = 'array' and jsonb_array_length(b.itinerary) > 0
                then b.itinerary else coalesce(tr.itinerary, '[]'::jsonb) end itinerary,
           case when ct.base_trek_id is not null and jsonb_typeof(b.itinerary) = 'array' and jsonb_array_length(b.itinerary) > 0
                then 'base_trek' else 'campaign_trek' end itinerary_source,
           public.trek_lifecycle(tr) lifecycle
      from public.campaign_treks ct
      join public.treks tr on tr.id = ct.trek_id
      left join public.treks b on b.id = ct.base_trek_id
     where ct.campaign_id = c.id and tr.is_active and tr.publication_status = 'published'
     order by ct.display_order, tr.display_order
  loop
    select coalesce(jsonb_agg(jsonb_build_object(
             'departure_id', d.id, 'departure_date', d.departure_date, 'return_date', d.return_date,
             'reporting_time', d.reporting_time,
             'seats_left', (public._departure_seats(d.id) ->> 'available_seats')::integer)
           order by d.departure_date), '[]'::jsonb)
      into v_deps
      from public.trek_departures d
     where d.trek_id = t.trek_id and d.listed_publicly and public._departure_open_for_booking(d.id);

    v_pk := public._campaign_package_feed(c.id, t.trek_id);

    v_treks := v_treks || jsonb_build_array(jsonb_build_object(
      'trek_id', t.trek_id, 'base_trek_id', t.base_trek_id, 'name', t.name, 'slug', t.slug, 'image', t.image,
      'gallery', t.gallery, 'region', t.region, 'duration', t.duration, 'difficulty', t.difficulty,
      'altitude', t.altitude, 'distance', t.distance, 'is_featured', t.is_featured,
      'campaign_highlights', t.highlights, 'activities', t.activities, 'celebration_note', t.celebration_note,
      'trek_highlights', t.trek_highlights, 'itinerary', t.itinerary, 'itinerary_source', t.itinerary_source,
      'inclusions', t.inclusions, 'exclusions', t.exclusions, 'important_info', t.important_info,
      'departures', v_deps, 'packages', v_pk));
  end loop;

  return jsonb_build_object(
    'id', c.id, 'slug', c.slug, 'title', c.title, 'subtitle', c.subtitle, 'description', c.description,
    'banner_image_url', c.banner_image_url, 'highlights', c.highlights, 'terms_text', c.terms_text,
    'starts_at', c.starts_at, 'ends_at', c.ends_at, 'offer_active', v_active,
    'coupon', case when v_coupon_live then jsonb_build_object('code', v_coupon.code, 'title', v_coupon.title,
                                                               'expires_at', v_coupon.expires_at) end,
    'treks', v_treks);
end;
$$;

-- The live campaign list (step 50) with the packages of campaign trips (lines marked
-- "step 90"). Trips without packages are described exactly as in step 50. 90R restores it.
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
  v_pk jsonb;                -- step 90
  v_main jsonb;              -- step 90
  v_wo jsonb;                -- step 90
  v_extra jsonb;             -- step 90
  v_seats integer;           -- step 90
  v_dep_seats integer;       -- step 90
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
      -- step 90: a trip with packages is priced from its packages, never from the trip row.
      v_extra := '{}'::jsonb;
      v_pk := public._campaign_package_feed(c.id, t.trek_id);
      if jsonb_array_length(v_pk) > 0 then
        select e into v_main from jsonb_array_elements(v_pk) e
         order by (e ->> 'package_key') = 'with_transport' desc limit 1;
        select e into v_wo from jsonb_array_elements(v_pk) e where e ->> 'package_key' = 'without_transport' limit 1;
        v_list := (v_main ->> 'list_price_paise')::integer;
        v_unit := (v_main ->> 'price_now_paise')::integer;
        v_disc := case when (v_main ->> 'coupon_price_paise') is not null
                       then v_unit - (v_main ->> 'coupon_price_paise')::integer end;
        v_bookable := exists (select 1 from jsonb_array_elements(v_pk) e where e ->> 'status' = 'open');
        -- Seats shown only when every shown package has a limit; never more than the
        -- departures of the trip have left (when their capacity is set).
        select case when bool_and(e -> 'seats_left' <> 'null'::jsonb) then sum((e ->> 'seats_left')::integer) end
          into v_seats from jsonb_array_elements(v_pk) e;
        select case when count(*) > 0 and bool_and((public._departure_seats(d.id) ->> 'available_seats') is not null)
                    then sum((public._departure_seats(d.id) ->> 'available_seats')::integer) end
          into v_dep_seats
          from public.trek_departures d
         where d.trek_id = t.trek_id and d.listed_publicly and public._departure_open_for_booking(d.id);
        v_extra := jsonb_build_object(
          'has_packages', true, 'packages', v_pk,
          'price_requires_coupon', (v_main ->> 'campaign_price_requires_coupon')::boolean,
          'offer_price_paise', (v_main ->> 'offer_price_paise')::integer,
          'without_transport_original_paise', (v_wo ->> 'list_price_paise')::integer,
          'without_transport_promo_paise', (v_wo ->> 'offer_price_paise')::integer,
          'available_slots', case when v_seats is null then v_dep_seats
                                  when v_dep_seats is null then v_seats
                                  else least(v_seats, v_dep_seats) end,
          'variant_booking_open', v_bookable);
      end if;
      v_treks := v_treks || jsonb_build_array(v_extra || jsonb_build_object(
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

-- ── 8. STAFF: PACKAGE PRICES, SEATS, BOOKING SWITCH, REVIEW ITEMS ─────────────
create or replace function public.admin_get_campaign_packages(p_campaign_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  c public.seasonal_campaigns%rowtype;
begin
  if not public._can_view_catalogue_admin() then
    raise exception 'Permission denied: catalogue access is required.' using errcode = '42501';
  end if;
  select * into c from public.seasonal_campaigns where slug = lower(btrim(coalesce(p_campaign_slug, '')));
  if not found then
    raise exception 'Campaign not found.' using errcode = 'P0002';
  end if;
  return jsonb_build_object(
    'campaign', jsonb_build_object('id', c.id, 'slug', c.slug, 'title', c.title, 'status', c.status, 'is_enabled', c.is_enabled,
      'publish_at', c.publish_at, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
      'visible', public._campaign_visible(c.id), 'offer_active', public._campaign_active(c.id),
      'coupon_code', (select code from public.coupons where id = c.coupon_id)),
    'treks', coalesce((
      select jsonb_agg(jsonb_build_object(
               'trek_id', ct.trek_id, 'name', tr.name, 'lifecycle', public.trek_lifecycle(tr), 'base_trek_id', ct.base_trek_id,
               'image_url', ct.image_url, 'gallery', ct.gallery, 'highlights', ct.highlights, 'activities', ct.activities,
               'celebration_note', ct.celebration_note,
               'packages', coalesce((
                 select jsonb_agg(to_jsonb(k) || jsonb_build_object('seats', public._package_seats(k.id)) order by k.display_order, k.package_key)
                   from public.campaign_trek_packages k where k.campaign_id = c.id and k.trek_id = ct.trek_id), '[]'::jsonb),
               'review_items', coalesce((
                 select jsonb_agg(jsonb_build_object('id', r.id, 'item', r.item, 'status', r.status,
                                                     'resolution_note', r.resolution_note, 'resolved_at', r.resolved_at)
                                  order by r.created_at)
                   from public.campaign_review_items r where r.campaign_id = c.id and r.trek_id = ct.trek_id), '[]'::jsonb),
               'departures', coalesce((
                 select jsonb_agg(jsonb_build_object('departure_id', d.id, 'departure_date', d.departure_date, 'status', d.status,
                                                     'listed_publicly', d.listed_publicly,
                                                     'open_for_booking', public._departure_open_for_booking(d.id),
                                                     'seats', public._departure_seats(d.id)) order by d.departure_date)
                   from public.trek_departures d where d.trek_id = ct.trek_id and d.departure_date >= current_date - 30), '[]'::jsonb))
             order by ct.display_order)
        from public.campaign_treks ct join public.treks tr on tr.id = ct.trek_id
       where ct.campaign_id = c.id), '[]'::jsonb));
end;
$$;

-- Creates or updates one package. Amounts are whole rupees. Fresh MFA step-up; audited.
create or replace function public.admin_save_campaign_package(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_key text;
  k public.campaign_trek_packages%rowtype;
  v_before jsonb := null;
  v_campaign uuid;
  v_trek text;
  v_pkey text;
  v_label text;
  v_list integer;
  v_camp integer;
  v_seats integer;
  v_held integer;
  v_open boolean;
  v_enabled boolean;
  v_coupon_ok boolean;
  v_requires boolean;
  v_id uuid;
  v_coupon uuid;
begin
  if not public._can_edit_catalogue() then
    raise exception 'Permission denied: your role cannot change campaign prices.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p is null or jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid package.' using errcode = '22023';
  end if;
  for v_key in select jsonb_object_keys(p) loop
    if v_key not in ('id', 'campaign_id', 'campaign_slug', 'trek_id', 'package_key', 'label', 'list_price_inr',
                     'campaign_price_inr', 'coupon_eligible', 'campaign_price_requires_coupon', 'seat_limit',
                     'booking_open', 'is_enabled', 'inclusions', 'exclusions', 'display_order') then
      raise exception 'Unknown field %.', v_key using errcode = '22023';
    end if;
  end loop;

  if nullif(p ->> 'id', '') is not null then
    select * into k from public.campaign_trek_packages where id = (p ->> 'id')::uuid for update;
    if not found then
      raise exception 'Package not found.' using errcode = 'P0002';
    end if;
  else
    v_campaign := coalesce(nullif(p ->> 'campaign_id', '')::uuid,
                           (select id from public.seasonal_campaigns where slug = lower(btrim(coalesce(p ->> 'campaign_slug', '')))));
    v_trek := nullif(btrim(coalesce(p ->> 'trek_id', '')), '');
    v_pkey := nullif(btrim(coalesce(p ->> 'package_key', '')), '');
    if v_campaign is null or v_trek is null or v_pkey is null then
      raise exception 'Give the campaign, the trip and the package (with_transport or without_transport).' using errcode = '22023';
    end if;
    select * into k from public.campaign_trek_packages
     where campaign_id = v_campaign and trek_id = v_trek and package_key = v_pkey for update;
  end if;
  if found then
    v_before := jsonb_build_object('list_price_inr', k.list_price_inr, 'campaign_price_inr', k.campaign_price_inr,
      'coupon_eligible', k.coupon_eligible, 'campaign_price_requires_coupon', k.campaign_price_requires_coupon,
      'seat_limit', k.seat_limit, 'booking_open', k.booking_open, 'is_enabled', k.is_enabled);
    v_campaign := k.campaign_id; v_trek := k.trek_id; v_pkey := k.package_key;
  else
    if not exists (select 1 from public.campaign_treks ct where ct.campaign_id = v_campaign and ct.trek_id = v_trek) then
      raise exception 'Add the trip to the campaign first.' using errcode = '22023';
    end if;
    if v_pkey not in ('with_transport', 'without_transport') then
      raise exception 'The package must be with_transport or without_transport.' using errcode = '22023';
    end if;
  end if;

  v_label := case when p ? 'label' then nullif(btrim(p ->> 'label'), '') else k.label end;
  v_label := coalesce(v_label, case v_pkey when 'with_transport' then 'With transport' else 'Without transport' end);
  v_list := case when p ? 'list_price_inr' then public._json_int(p, 'list_price_inr', 'The original price') else k.list_price_inr end;
  v_camp := case when p ? 'campaign_price_inr' then public._json_int(p, 'campaign_price_inr', 'The campaign price') else k.campaign_price_inr end;
  v_seats := case when p ? 'seat_limit' then public._json_int(p, 'seat_limit', 'The seat limit') else k.seat_limit end;
  v_coupon_ok := case when p ? 'coupon_eligible' then coalesce((p ->> 'coupon_eligible')::boolean, false) else coalesce(k.coupon_eligible, false) end;
  v_requires := case when p ? 'campaign_price_requires_coupon' then coalesce((p ->> 'campaign_price_requires_coupon')::boolean, true)
                     else coalesce(k.campaign_price_requires_coupon, true) end;
  v_open := case when p ? 'booking_open' then coalesce((p ->> 'booking_open')::boolean, false) else coalesce(k.booking_open, false) end;
  v_enabled := case when p ? 'is_enabled' then coalesce((p ->> 'is_enabled')::boolean, false) else coalesce(k.is_enabled, false) end;

  if v_camp is not null and v_list is not null and v_camp >= v_list then
    raise exception 'The campaign price must be lower than the original price.' using errcode = '22023';
  end if;
  if v_camp is not null and v_list is null then
    raise exception 'Enter the original price before the campaign price.' using errcode = '22023';
  end if;
  if v_camp is not null and v_requires and not v_coupon_ok then
    raise exception 'This campaign price needs the coupon: allow the coupon on this package, or set the price for everyone.' using errcode = '22023';
  end if;
  select coupon_id into v_coupon from public.seasonal_campaigns where id = v_campaign;
  if v_camp is not null and v_requires and v_coupon is null then
    raise exception 'The campaign has no coupon; attach one to the campaign, or set the price for everyone.' using errcode = '22023';
  end if;
  if v_open and (not v_enabled or v_list is null) then
    raise exception 'A package can open for booking only when it is shown and has an original price.' using errcode = '22023';
  end if;
  if v_open and exists (select 1 from public.campaign_review_items r
                         where r.campaign_id = v_campaign and r.trek_id = v_trek and r.status = 'pending') then
    raise exception 'Resolve the items waiting for verification on this trip before opening bookings.' using errcode = '22023';
  end if;
  if k.id is not null and v_seats is not null then
    v_held := (public._package_seats(k.id) ->> 'held_seats')::integer;
    if v_seats < v_held then
      raise exception 'The seat limit % is below the % seats already held by requests and bookings.', v_seats, v_held using errcode = '22023';
    end if;
  end if;

  if k.id is null then
    insert into public.campaign_trek_packages (
      campaign_id, trek_id, package_key, label, list_price_inr, campaign_price_inr, coupon_eligible,
      campaign_price_requires_coupon, seat_limit, booking_open, is_enabled, inclusions, exclusions, display_order)
    values (
      v_campaign, v_trek, v_pkey, v_label, v_list, v_camp, v_coupon_ok, v_requires, v_seats, v_open, v_enabled,
      coalesce(p -> 'inclusions', '[]'::jsonb), coalesce(p -> 'exclusions', '[]'::jsonb),
      coalesce(public._json_int(p, 'display_order', 'The display order'), case v_pkey when 'with_transport' then 10 else 20 end))
    returning id into v_id;
  else
    update public.campaign_trek_packages
       set label = v_label, list_price_inr = v_list, campaign_price_inr = v_camp, coupon_eligible = v_coupon_ok,
           campaign_price_requires_coupon = v_requires, seat_limit = v_seats, booking_open = v_open, is_enabled = v_enabled,
           inclusions = case when p ? 'inclusions' then coalesce(p -> 'inclusions', '[]'::jsonb) else inclusions end,
           exclusions = case when p ? 'exclusions' then coalesce(p -> 'exclusions', '[]'::jsonb) else exclusions end,
           display_order = coalesce(public._json_int(p, 'display_order', 'The display order'), display_order)
     where id = k.id;
    v_id := k.id;
  end if;

  perform public._audit('campaign_package.saved', 'campaign_trek_packages', v_id::text, 'success',
    jsonb_build_object('campaign_id', v_campaign, 'trek_id', v_trek, 'package_key', v_pkey, 'before', v_before,
      'after', jsonb_build_object('list_price_inr', v_list, 'campaign_price_inr', v_camp, 'coupon_eligible', v_coupon_ok,
        'campaign_price_requires_coupon', v_requires, 'seat_limit', v_seats, 'booking_open', v_open, 'is_enabled', v_enabled)));
  return jsonb_build_object('ok', true, 'package',
    (select to_jsonb(x) from public.campaign_trek_packages x where x.id = v_id), 'seats', public._package_seats(v_id));
end;
$$;

create or replace function public.admin_add_campaign_review_item(p_campaign_slug text, p_trek_id text, p_item text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_campaign uuid;
  v_id uuid;
begin
  if not public._can_edit_catalogue() then
    raise exception 'Permission denied: catalogue editing is required.' using errcode = '42501';
  end if;
  select id into v_campaign from public.seasonal_campaigns where slug = lower(btrim(coalesce(p_campaign_slug, '')));
  if v_campaign is null or not exists (select 1 from public.campaign_treks where campaign_id = v_campaign and trek_id = p_trek_id) then
    raise exception 'That trip is not part of the campaign.' using errcode = 'P0002';
  end if;
  insert into public.campaign_review_items (campaign_id, trek_id, item)
  values (v_campaign, p_trek_id, btrim(coalesce(p_item, '')))
  on conflict (campaign_id, trek_id, item) do update set status = 'pending', resolved_by = null, resolved_at = null
  returning id into v_id;
  perform public._audit('campaign_review_item.added', 'campaign_review_items', v_id::text, 'success',
    jsonb_build_object('trek_id', p_trek_id, 'item', left(p_item, 120)));
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.admin_resolve_campaign_review_item(p_item_id uuid, p_status text, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_status text := lower(btrim(coalesce(p_status, '')));
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  r public.campaign_review_items%rowtype;
begin
  if not public._can_edit_catalogue() then
    raise exception 'Permission denied: catalogue editing is required.' using errcode = '42501';
  end if;
  if v_status not in ('pending', 'verified', 'removed') then
    raise exception 'Status must be pending, verified or removed.' using errcode = '22023';
  end if;
  if v_status <> 'pending' and (v_note is null or char_length(v_note) < 3) then
    raise exception 'Say how it was verified or why it was removed (3 to 300 characters).' using errcode = '22023';
  end if;
  update public.campaign_review_items
     set status = v_status, resolution_note = v_note,
         resolved_by = case when v_status = 'pending' then null else auth.uid() end,
         resolved_at = case when v_status = 'pending' then null else now() end
   where id = p_item_id
   returning * into r;
  if not found then
    raise exception 'Review item not found.' using errcode = 'P0002';
  end if;
  perform public._audit('campaign_review_item.' || v_status, 'campaign_review_items', r.id::text, 'success',
    jsonb_build_object('trek_id', r.trek_id, 'item', left(r.item, 120), 'note', v_note));
  return jsonb_build_object('ok', true, 'id', r.id, 'status', r.status);
end;
$$;

-- ── 9. THE PACKAGE IN THE CUSTOMER LIST, THE STAFF QUEUE AND THE TICKET ───────
-- Step 70 bodies with the package added (lines marked "step 90"). 90R restores them.
create or replace function public.customer_booking_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Sign in to see your bookings.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'enquiries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'trek_name', e.trek_name, 'departure_date', e.departure_date,
               'traveller_count', e.traveller_count, 'request_kind', e.request_kind,
               'stage', public._enquiry_stage(e.id), 'stage_label', public._stage_label(public._enquiry_stage(e.id)),
               'quoted_amount_paise', e.quote_final_paise, 'coupon_code', e.coupon_code,
               'package_key', e.package_key, 'package_label', e.package_label,  -- step 90
               'contact_channel', e.preferred_contact_channel, 'created_at', e.created_at)
             order by e.created_at desc)
        from public.booking_enquiries e
       where e.user_id = v_uid and e.status <> 'converted'), '[]'::jsonb),
    'bookings', coalesce((
      select jsonb_agg(jsonb_build_object(
               'booking_id', b.id, 'booking_reference', b.booking_code, 'trek_name', b.trek_name, 'departure_date', b.trek_date,
               'participant_count', b.party_size, 'status', b.status, 'payment_status', b.payment_status,
               'stage', public._booking_stage(b.id), 'stage_label', public._stage_label(public._booking_stage(b.id)),
               'total_amount_paise', coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0),
               'total_paid_paise', b.total_paid_paise, 'outstanding_paise', b.outstanding_paise,
               'package_key', b.package_key, 'package_label', b.package_label,  -- step 90
               'ticket', (select jsonb_build_object('ticket_ref', t.ticket_ref, 'version', t.version, 'issued_at', t.issued_at)
                            from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued'),
               'created_at', b.created_at)
             order by b.created_at desc)
        from public.bookings b
       where b.user_id = v_uid), '[]'::jsonb));
end;
$$;

create or replace function public.admin_enquiry_queue(p_filter text default 'open', p_limit integer default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_filter text := lower(coalesce(p_filter, 'open'));
begin
  if not public.fn_can_view_ticketing() then
    raise exception 'Permission denied: bookings.view is required.' using errcode = '42501';
  end if;
  if v_filter not in ('open', 'booking_requests', 'unassigned', 'mine', 'follow_up_due', 'closed', 'converted', 'all') then
    raise exception 'Unknown filter %.', v_filter using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(row_json order by created_at desc) from (
      select e.created_at, jsonb_build_object(
               'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'trek_id', e.trek_id, 'trek_name', e.trek_name,
               'departure_date', e.departure_date, 'traveller_count', e.traveller_count,
               'customer_name', e.customer_name, 'contact_phone_masked', public._mask_phone(public._e164(e.contact_phone)),
               'contact_channel', e.preferred_contact_channel, 'request_kind', e.request_kind, 'status', e.status,
               'stage', public._enquiry_stage(e.id), 'stage_label', public._stage_label(public._enquiry_stage(e.id)),
               'quoted_amount_paise', e.quote_final_paise, 'coupon_code', e.coupon_code,
               'package_key', e.package_key, 'package_label', e.package_label,  -- step 90
               'assigned_to', e.assigned_to, 'assigned_name', (select p.full_name from public.profiles p where p.id = e.assigned_to),
               'follow_up_at', e.follow_up_at, 'follow_up_due', e.follow_up_at is not null and e.follow_up_at <= now(),
               'last_contacted_at', e.last_contacted_at, 'created_at', e.created_at,
               'converted_booking_id', e.converted_booking_id) row_json
        from public.booking_enquiries e
       where case v_filter
               when 'open' then e.status in ('new', 'in_review', 'quoted')
               when 'booking_requests' then e.status in ('new', 'in_review', 'quoted') and e.request_kind = 'booking_request'
               when 'unassigned' then e.status in ('new', 'in_review', 'quoted') and e.assigned_to is null
               when 'mine' then e.status in ('new', 'in_review', 'quoted') and e.assigned_to = auth.uid()
               when 'follow_up_due' then e.status in ('new', 'in_review', 'quoted') and e.follow_up_at <= now()
               when 'closed' then e.status = 'closed'
               when 'converted' then e.status = 'converted'
               else true end
       order by e.created_at desc
       limit greatest(1, least(coalesce(p_limit, 100), 500))) q), '[]'::jsonb);
end;
$$;

-- What the ticket shows, frozen at issue time. No full phone number or e-mail.
create or replace function public._ticket_snapshot(p_booking_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  b public.bookings%rowtype;
  v_names jsonb;
  v_pickup jsonb;
  v_reporting text;
  v_support text;
begin
  select * into b from public.bookings where id = p_booking_id;
  select coalesce(jsonb_agg(t.full_name order by t.created_at), '[]'::jsonb) into v_names
    from public.booking_travellers t where t.booking_id = b.id;
  if v_names = '[]'::jsonb and b.source_enquiry_id is not null then
    select coalesce(jsonb_agg(t.full_name order by t.created_at), '[]'::jsonb) into v_names
      from public.booking_travellers t where t.enquiry_id = b.source_enquiry_id;
    if v_names = '[]'::jsonb then
      select coalesce(jsonb_agg(left(btrim(coalesce(x ->> 'full_name', x ->> 'name')), 120)) filter (
               where char_length(btrim(coalesce(x ->> 'full_name', x ->> 'name', ''))) >= 2), '[]'::jsonb)
        into v_names
        from public.booking_enquiries e, jsonb_array_elements(case when jsonb_typeof(e.traveller_details) = 'array'
                                                                   then e.traveller_details else '[]'::jsonb end) x
       where e.id = b.source_enquiry_id;
    end if;
  end if;
  select jsonb_build_object('location', pp.location_name, 'reporting_time', pp.reporting_time, 'landmark', pp.landmark),
         d.reporting_time
    into v_pickup, v_reporting
    from public.departure_passenger_assignments a
    join public.trek_departures d on d.id = a.departure_id
    left join public.departure_pickup_points pp on pp.id = a.pickup_point_id
   where a.booking_id = b.id
   order by a.created_at desc
   limit 1;
  if v_pickup is null or v_pickup ->> 'location' is null then
    v_pickup := jsonb_strip_nulls(jsonb_build_object('location', b.pickup_location));
  end if;
  select support_phone into v_support from public.site_settings where id = 1;
  return jsonb_strip_nulls(jsonb_build_object(
    'booking_reference', b.booking_code,
    'trek_id', b.trek_id,
    'trek_name', b.trek_name,
    'package_label', b.package_label,  -- step 90 (absent for bookings without a package)
    'departure_date', b.trek_date,
    'return_date', b.return_date,
    'reporting_time', v_reporting,
    'participant_count', b.party_size,
    'participants', v_names,
    'lead_traveller', b.full_name,
    'contact_phone_masked', public._mask_phone(public._e164(b.phone)),
    'pickup', v_pickup,
    'support_contact', v_support,
    'payment_status', b.payment_status,
    'amount_due_paise', b.outstanding_paise,
    'footer_note', (select s.ticket_footer_note from public.booking_process_settings s where s.id = 1)));
end;
$$;

-- ── 10. ROW-LEVEL SECURITY AND GRANTS ────────────────────────────────────────
alter table public.campaign_trek_packages enable row level security;
alter table public.campaign_review_items enable row level security;

-- Public visitors read packages only through get_campaign_packages(); staff read the table.
drop policy if exists campaign_trek_packages_admin_read on public.campaign_trek_packages;
create policy campaign_trek_packages_admin_read on public.campaign_trek_packages
  for select to authenticated using (public._can_view_catalogue_admin());
drop policy if exists campaign_review_items_admin_read on public.campaign_review_items;
create policy campaign_review_items_admin_read on public.campaign_review_items
  for select to authenticated using (public._can_view_catalogue_admin());

-- No write grant to any client role: every change goes through the functions above.
revoke all on table public.campaign_trek_packages, public.campaign_review_items from public, anon, authenticated;
grant select on table public.campaign_trek_packages, public.campaign_review_items to authenticated;
grant all on table public.campaign_trek_packages, public.campaign_review_items to service_role;

revoke all on function public.fn_booking_enquiries_package_guard(), public.fn_bookings_package_from_enquiry(),
  public._package_seats(uuid), public._package_quote(uuid, integer, text, uuid, boolean, date),
  public._campaign_package_request(jsonb, boolean), public._campaign_package_for(text, text),
  public._campaign_package_feed(uuid, text)
  from public, anon, authenticated;
grant execute on function public._package_seats(uuid), public._package_quote(uuid, integer, text, uuid, boolean, date),
  public._campaign_package_request(jsonb, boolean), public._campaign_package_for(text, text),
  public._campaign_package_feed(uuid, text) to service_role;

-- get_live_campaigns keeps the step 50 grants (anon, authenticated, service_role).
revoke all on function public.get_live_campaigns(boolean) from public;
grant execute on function public.get_live_campaigns(boolean) to anon, authenticated, service_role;
revoke all on function public.preview_booking_pricing_variant(text, integer, text, text, text, date) from public;
grant execute on function public.preview_booking_pricing_variant(text, integer, text, text, text, date)
  to anon, authenticated, service_role;
revoke all on function public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb,
  text, text, text, text, text, text, text, uuid, text, text) from public, anon;
grant execute on function public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb,
  text, text, text, text, text, text, text, uuid, text, text) to authenticated, service_role;

revoke all on function public.preview_campaign_package_pricing(uuid, integer, text, date), public.get_campaign_packages(text) from public;
grant execute on function public.preview_campaign_package_pricing(uuid, integer, text, date), public.get_campaign_packages(text)
  to anon, authenticated, service_role;

revoke all on function public.customer_submit_campaign_booking_request(jsonb), public.admin_get_campaign_packages(text),
  public.admin_save_campaign_package(jsonb), public.admin_add_campaign_review_item(text, text, text),
  public.admin_resolve_campaign_review_item(uuid, text, text) from public, anon;
grant execute on function public.customer_submit_campaign_booking_request(jsonb), public.admin_get_campaign_packages(text),
  public.admin_save_campaign_package(jsonb), public.admin_add_campaign_review_item(text, text, text),
  public.admin_resolve_campaign_review_item(uuid, text, text) to authenticated, service_role;

-- ── 11. POST-CONDITIONS ──────────────────────────────────────────────────────
do $$
begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relname in ('campaign_trek_packages', 'campaign_review_items')
                and not c.relrowsecurity) then
    raise exception 'STEP90 ABORTED: row-level security is off on a new table.';
  end if;
  if has_table_privilege('anon', 'public.campaign_trek_packages', 'select')
     or has_table_privilege('authenticated', 'public.campaign_trek_packages', 'insert')
     or has_table_privilege('authenticated', 'public.campaign_trek_packages', 'update')
     or has_table_privilege('authenticated', 'public.campaign_trek_packages', 'delete') then
    raise exception 'STEP90 ABORTED: a client role can read or write packages directly.';
  end if;
  if has_function_privilege('anon', 'public.customer_submit_campaign_booking_request(jsonb)', 'execute')
     or has_function_privilege('anon', 'public.admin_save_campaign_package(jsonb)', 'execute')
     or has_function_privilege('anon', 'public.customer_submit_booking_enquiry_variant(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text, text)', 'execute')
     or has_function_privilege('authenticated', 'public._package_quote(uuid, integer, text, uuid, boolean, date)', 'execute')
     or has_function_privilege('authenticated', 'public._campaign_package_request(jsonb, boolean)', 'execute')
     or not has_function_privilege('anon', 'public.get_live_campaigns(boolean)', 'execute') then
    raise exception 'STEP90 ABORTED: a function is callable by the wrong role.';
  end if;
  if exists (select 1 from public.coupons c
               left join public.catalogue_change_snapshots s
                 on s.change_set = '90-coupon-guard' and s.table_name = 'coupons' and s.row_id = c.id::text
              where s.id is null or (s.before_row ->> 'h') <> md5(to_jsonb(c)::text))
     or (select count(*) from public.catalogue_change_snapshots
          where change_set = '90-coupon-guard' and table_name = 'coupons') <> (select count(*) from public.coupons) then
    raise exception 'STEP90 ABORTED: a coupon row changed.';
  end if;
  delete from public.catalogue_change_snapshots where change_set = '90-coupon-guard';
  raise notice 'STEP90_OK: campaign packages installed; no price, coupon or trip was changed.';
end $$;

commit;
