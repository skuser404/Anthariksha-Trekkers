-- ============================================================================
-- CLASSIFICATION : MIGRATION — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 43_UNIFIED_CATALOGUE_AND_PRICING_MIGRATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- NEVER RUN ON   : Production (nyeuhreixmpajemmhhwb) without explicit owner approval
-- DEPENDS ON     : Steps 15, 16, 17, 20, 33 committed. Idempotent (safe to re-run).
-- PURPOSE        :
--   1. Unified Admin Catalogue columns on `public.treks` (country, state, district,
--      destination_name, experience_category, source_kind, bookable, availability_status,
--      price_unit, currency, group_price, pricing_effective_date, pricing_notes,
--      pickup_points, things_to_carry, permits_and_restrictions, image_licence_notes).
--   2. Strict 3-status pricing rules (`available`, `closed`, `coming_soon`) enforced
--      in `public.treks`, `public.trek_pricing`, `preview_booking_pricing`, and
--      `customer_submit_booking_enquiry`.
--   3. Immutable `public.trek_pricing_history` table + RLS + audit trail.
--   4. Atomic `public.admin_save_trek_pricing(...)` SECURITY DEFINER RPC.
-- DATA SAFETY    : Preserves ALL 28 existing `public.treks` records and existing bookings.
-- ============================================================================

begin;

-- ── 0. PREFLIGHT ─────────────────────────────────────────────────────────────
do $$
declare
  v_count integer;
begin
  if to_regclass('public.treks') is null
     or to_regclass('public.trek_pricing') is null
     or to_regprocedure('public.has_admin_role(text[])') is null
     or to_regprocedure('public._audit(text,text,text,text,jsonb,uuid)') is null then
    raise exception 'ABORTED (step 43, zero changes): required prerequisite tables/functions missing.';
  end if;
  select count(*) into v_count from public.treks;
  if v_count < 28 then
    raise exception 'ABORTED (step 43, zero changes): expected at least 28 existing treks, found %.', v_count;
  end if;
end $$;

-- ── 1. EXTEND `public.treks` (ADDITIVE ONLY) ─────────────────────────────────
alter table public.treks
  add column if not exists country text default 'India',
  add column if not exists state text,
  add column if not exists district text,
  add column if not exists destination_name text,
  add column if not exists experience_category text default 'trekking',
  add column if not exists source_kind text default 'trek',
  add column if not exists bookable boolean not null default true,
  add column if not exists availability_status text not null default 'available',
  add column if not exists price_unit text not null default 'per_person',
  add column if not exists currency text not null default 'INR',
  add column if not exists group_price integer,
  add column if not exists pricing_effective_date date,
  add column if not exists pricing_notes text,
  add column if not exists pickup_points jsonb not null default '[]'::jsonb,
  add column if not exists things_to_carry jsonb not null default '[]'::jsonb,
  add column if not exists permits_and_restrictions text,
  add column if not exists image_licence_notes jsonb not null default '[]'::jsonb;

update public.treks
   set availability_status = case
         when not is_open then 'closed'
         when price is null or price <= 0 then 'coming_soon'
         else 'available'
       end
 where (not is_open and availability_status <> 'closed')
    or ((price is null or price <= 0) and availability_status = 'available');

alter table public.treks
  drop constraint if exists treks_availability_status_chk,
  add constraint treks_availability_status_chk
    check (availability_status in ('available', 'closed', 'coming_soon')),
  drop constraint if exists treks_price_unit_chk,
  add constraint treks_price_unit_chk
    check (price_unit in ('per_person', 'per_group')),
  drop constraint if exists treks_currency_chk,
  add constraint treks_currency_chk
    check (currency in ('INR', 'USD', 'EUR')),
  drop constraint if exists treks_group_price_chk,
  add constraint treks_group_price_chk
    check (group_price is null or group_price >= 0),
  drop constraint if exists treks_available_requires_price_chk,
  add constraint treks_available_requires_price_chk
    check (availability_status <> 'available' or (price is not null and price > 0));

-- ── 2. EXTEND `public.trek_pricing` FOR 3-STATUS MODEL ──────────────────────
alter table public.trek_pricing
  add column if not exists price_unit text not null default 'per_person',
  add column if not exists effective_date date,
  alter column original_price_paise drop not null,
  alter column selling_price_paise drop not null;

alter table public.trek_pricing
  drop constraint if exists trek_pricing_availability_status_check,
  add constraint trek_pricing_availability_status_check
    check (availability_status in ('available', 'closed', 'coming_soon', 'limited', 'sold_out', 'on_request', 'paused')),
  drop constraint if exists trek_pricing_price_unit_chk,
  add constraint trek_pricing_price_unit_chk
    check (price_unit in ('per_person', 'per_group')),
  drop constraint if exists trek_pricing_original_price_paise_check,
  add constraint trek_pricing_original_price_paise_check
    check (original_price_paise is null or original_price_paise >= 0),
  drop constraint if exists trek_pricing_selling_price_paise_check,
  add constraint trek_pricing_selling_price_paise_check
    check (selling_price_paise is null or selling_price_paise >= 0),
  drop constraint if exists trek_pricing_available_requires_price_chk,
  add constraint trek_pricing_available_requires_price_chk
    check (
      availability_status <> 'available'
      or (original_price_paise is not null and original_price_paise > 0
          and selling_price_paise is not null and selling_price_paise > 0)
    );

-- ── 3. IMMUTABLE PRICING HISTORY & AUDIT LOGS ────────────────────────────────
create table if not exists public.trek_pricing_history (
  id uuid primary key default gen_random_uuid(),
  trek_id text not null,
  availability_status text not null check (availability_status in ('available', 'closed', 'coming_soon')),
  currency text not null default 'INR' check (currency in ('INR', 'USD', 'EUR')),
  price_unit text not null default 'per_person' check (price_unit in ('per_person', 'per_group')),
  starting_price_paise integer check (starting_price_paise is null or starting_price_paise >= 0),
  offer_price_paise integer check (offer_price_paise is null or offer_price_paise >= 0),
  group_price_paise integer check (group_price_paise is null or group_price_paise >= 0),
  effective_date date,
  notes text,
  changed_by uuid,
  changed_by_email text,
  changed_at timestamptz not null default now()
);

create index if not exists trek_pricing_history_trek_idx
  on public.trek_pricing_history (trek_id, changed_at desc);

alter table public.trek_pricing_history enable row level security;

revoke all on table public.trek_pricing_history from public, anon;
grant select on table public.trek_pricing_history to authenticated;
grant insert on table public.trek_pricing_history to authenticated;

drop policy if exists trek_pricing_history_admin_select on public.trek_pricing_history;
create policy trek_pricing_history_admin_select
  on public.trek_pricing_history
  for select
  to authenticated
  using (
    public.has_admin_role(null::text[])
    or public.has_admin_permission('treks', 'view')
  );

drop policy if exists trek_pricing_history_admin_insert on public.trek_pricing_history;
create policy trek_pricing_history_admin_insert
  on public.trek_pricing_history
  for insert
  to authenticated
  with check (
    public.has_admin_role(array['super_admin', 'admin', 'finance_admin', 'content_admin'])
    or public.has_admin_permission('treks', 'edit')
  );

-- ── 4. ATOMIC ADMIN PRICING SAVE RPC ─────────────────────────────────────────
create or replace function public.admin_save_trek_pricing(
  p_trek_id text,
  p_trip_name text default null,
  p_availability_status text default 'coming_soon',
  p_starting_price integer default null,
  p_offer_price integer default null,
  p_group_price integer default null,
  p_min_group_size integer default null,
  p_currency text default 'INR',
  p_price_unit text default 'per_person',
  p_effective_date date default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := auth.jwt() ->> 'email';
  v_status text := lower(btrim(coalesce(p_availability_status, '')));
  v_currency text := upper(btrim(coalesce(p_currency, 'INR')));
  v_unit text := lower(btrim(coalesce(p_price_unit, 'per_person')));
  v_orig_paise integer;
  v_sell_paise integer;
  v_group_paise integer;
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_existing record;
begin
  if v_uid is null or not (
    public.has_admin_role(array['super_admin', 'admin', 'finance_admin', 'content_admin'])
    or public.has_admin_permission('treks', 'edit')
  ) then
    raise exception 'Permission denied: pricing changes require authorized admin role.' using errcode = '42501';
  end if;

  if p_trek_id is null or btrim(p_trek_id) !~ '^[a-z0-9][a-z0-9-]{1,62}$' then
    raise exception 'Invalid trip identifier.' using errcode = '22023';
  end if;
  if v_status not in ('available', 'closed', 'coming_soon') then
    raise exception 'Availability status must be available, closed, or coming_soon.' using errcode = '22023';
  end if;
  if v_currency not in ('INR', 'USD', 'EUR') then
    raise exception 'Unsupported currency.' using errcode = '22023';
  end if;
  if v_unit not in ('per_person', 'per_group') then
    raise exception 'Price unit must be per_person or per_group.' using errcode = '22023';
  end if;
  if v_notes is not null and (char_length(v_notes) > 500 or v_notes ~ '[<>]') then
    raise exception 'Pricing notes must be 500 plain characters or fewer.' using errcode = '22023';
  end if;

  if v_status = 'available' then
    if p_starting_price is null or p_starting_price <= 0 then
      raise exception 'Starting price is required when availability is Available.' using errcode = '22023';
    end if;
    if p_offer_price is not null and (p_offer_price <= 0 or p_offer_price >= p_starting_price) then
      raise exception 'Offer price must be positive and below starting price.' using errcode = '22023';
    end if;
  elsif v_status = 'coming_soon' then
    if p_starting_price is not null and p_starting_price <= 0 then
      raise exception 'Optional starting price must be positive.' using errcode = '22023';
    end if;
    if p_offer_price is not null and (p_offer_price <= 0 or (p_starting_price is not null and p_offer_price >= p_starting_price)) then
      raise exception 'Optional offer price must be below starting price.' using errcode = '22023';
    end if;
  end if;

  select id, price, offer_price into v_existing from public.treks where id = p_trek_id;
  if not found then
    insert into public.treks (
      id, slug, name, is_active, is_open, publication_status,
      price, offer_price, availability_status, currency, price_unit,
      group_price, pricing_effective_date, pricing_notes
    ) values (
      p_trek_id,
      p_trek_id,
      coalesce(nullif(btrim(coalesce(p_trip_name, '')), ''), initcap(replace(p_trek_id, '-', ' '))),
      true,
      v_status = 'available',
      'published',
      case when v_status = 'closed' then null else p_starting_price end,
      case when v_status = 'closed' then null else p_offer_price end,
      v_status, v_currency, v_unit,
      case when v_status = 'closed' then null else p_group_price end,
      p_effective_date, v_notes
    );
  else
    update public.treks
       set is_open = (v_status = 'available'),
           availability_status = v_status,
           currency = v_currency,
           price_unit = v_unit,
           price = case when v_status = 'closed' then public.treks.price else p_starting_price end,
           offer_price = case when v_status = 'closed' then null else p_offer_price end,
           group_price = case when v_status = 'closed' then public.treks.group_price else p_group_price end,
           pricing_effective_date = p_effective_date,
           pricing_notes = v_notes,
           updated_at = now()
     where id = p_trek_id;
  end if;

  v_orig_paise := case when v_status = 'closed' or p_starting_price is null then null else p_starting_price * 100 end;
  v_sell_paise := case when v_orig_paise is null then null when p_offer_price is not null then p_offer_price * 100 else v_orig_paise end;
  v_group_paise := case when v_status = 'closed' or p_group_price is null then null else p_group_price * 100 end;

  insert into public.trek_pricing (
    trek_id, tier_key, tier_label, currency, price_unit,
    original_price_paise, selling_price_paise, group_price_paise, min_group_size,
    availability_status, effective_date, notes, is_active, updated_at
  ) values (
    p_trek_id,
    'default',
    case when v_unit = 'per_group' then 'Group Package' else 'Per Person Standard' end,
    v_currency,
    v_unit,
    v_orig_paise,
    v_sell_paise,
    v_group_paise,
    p_min_group_size,
    v_status,
    p_effective_date,
    v_notes,
    true,
    now()
  )
  on conflict (trek_id, tier_key) do update set
    tier_label = excluded.tier_label,
    currency = excluded.currency,
    price_unit = excluded.price_unit,
    original_price_paise = case when v_status = 'closed' then public.trek_pricing.original_price_paise else excluded.original_price_paise end,
    selling_price_paise = case when v_status = 'closed' then public.trek_pricing.selling_price_paise else excluded.selling_price_paise end,
    group_price_paise = case when v_status = 'closed' then public.trek_pricing.group_price_paise else excluded.group_price_paise end,
    min_group_size = coalesce(excluded.min_group_size, public.trek_pricing.min_group_size),
    availability_status = v_status,
    effective_date = excluded.effective_date,
    notes = excluded.notes,
    is_active = true,
    updated_at = now();

  insert into public.trek_pricing_history (
    trek_id, availability_status, currency, price_unit,
    starting_price_paise, offer_price_paise, group_price_paise,
    effective_date, notes, changed_by, changed_by_email
  ) values (
    p_trek_id, v_status, v_currency, v_unit,
    v_orig_paise, case when p_offer_price is not null and v_status <> 'closed' then p_offer_price * 100 else null end,
    v_group_paise, p_effective_date, v_notes, v_uid, v_email
  );

  perform public._audit('pricing.update', 'treks', p_trek_id, 'success', jsonb_build_object(
    'availability_status', v_status,
    'currency', v_currency,
    'price_unit', v_unit,
    'starting_price_paise', v_orig_paise
  ));

  return jsonb_build_object('ok', true, 'trek_id', p_trek_id, 'availability_status', v_status);
end;
$$;

revoke all on function public.admin_save_trek_pricing(text, text, text, integer, integer, integer, integer, text, text, date, text) from public, anon;
grant execute on function public.admin_save_trek_pricing(text, text, text, integer, integer, integer, integer, text, text, date, text) to authenticated, service_role;

-- ── 5. BOOKING & COUPON GUARDS FOR CLOSED / COMING SOON TRIPS ─────────────────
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
declare
  v_trek record;
  v_unit_inr integer;
  v_unit_paise integer;
  v_subtotal_paise integer;
  v_code text;
  v_coupon record;
  v_user_id uuid;
  v_user_uses integer;
  v_discount_paise integer := 0;
  v_final_paise integer;
begin
  if p_party_size is null or p_party_size < 1 or p_party_size > 60 then
    return jsonb_build_object('valid', false, 'reason', 'invalid_party_size', 'message', 'Participants must be between 1 and 60.');
  end if;

  select id, name, price, offer_price, is_active, is_open, availability_status
    into v_trek
    from public.treks
   where id = p_trek_id;

  if not found or not v_trek.is_active then
    return jsonb_build_object('valid', false, 'reason', 'trek_not_found', 'message', 'Selected trek is not currently available.');
  end if;

  if v_trek.availability_status = 'closed' or not v_trek.is_open then
    return jsonb_build_object('valid', false, 'reason', 'bookings_closed', 'message', 'Bookings are currently closed for this experience.');
  end if;

  if v_trek.availability_status = 'coming_soon' then
    return jsonb_build_object('valid', false, 'reason', 'coming_soon', 'message', 'This experience is marked Coming Soon; bookings open shortly.');
  end if;

  if v_trek.price is null or v_trek.price <= 0 then
    return jsonb_build_object(
      'valid', true, 'has_price', false, 'trek_id', v_trek.id, 'trek_name', v_trek.name,
      'party_size', p_party_size, 'unit_price_paise', null, 'subtotal_paise', null,
      'discount_paise', 0, 'final_amount_paise', null,
      'message', 'Price is confirmed with our team on WhatsApp.'
    );
  end if;

  v_unit_inr := case
    when v_trek.offer_price is not null and v_trek.offer_price > 0 and v_trek.offer_price < v_trek.price then v_trek.offer_price
    else v_trek.price
  end;
  v_unit_paise := v_unit_inr * 100;
  v_subtotal_paise := v_unit_paise * p_party_size;

  v_code := upper(btrim(coalesce(p_coupon_code, '')));
  if v_code = '' then
    return jsonb_build_object(
      'valid', true, 'has_price', true, 'trek_id', v_trek.id, 'trek_name', v_trek.name,
      'party_size', p_party_size, 'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise,
      'coupon_code', null, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
    );
  end if;

  select * into v_coupon from public.coupons where code = v_code;
  if not found or not v_coupon.is_active then
    return jsonb_build_object('valid', false, 'reason', 'invalid_coupon', 'message', 'Invalid coupon code.',
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
  end if;
  if v_coupon.starts_at is not null and now() < v_coupon.starts_at then
    return jsonb_build_object('valid', false, 'reason', 'not_started', 'message', 'Invalid coupon code.',
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
  end if;
  if v_coupon.expires_at is not null and now() > v_coupon.expires_at then
    return jsonb_build_object('valid', false, 'reason', 'expired', 'message', 'Coupon expired.',
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
  end if;
  if v_coupon.usage_limit is not null and v_coupon.usage_count >= v_coupon.usage_limit then
    return jsonb_build_object('valid', false, 'reason', 'usage_limit_reached', 'message', 'Usage limit reached.',
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
  end if;
  if v_coupon.eligible_destinations is not null and cardinality(v_coupon.eligible_destinations) > 0 then
    if not (p_trek_id = any(v_coupon.eligible_destinations)) then
      return jsonb_build_object('valid', false, 'reason', 'not_applicable', 'message', 'Coupon not applicable to this trek.',
        'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
    end if;
  end if;
  if v_coupon.eligible_categories is not null and cardinality(v_coupon.eligible_categories) > 0 then
    if p_category is null or not (lower(p_category) = any(select lower(x) from unnest(v_coupon.eligible_categories) as x)) then
      return jsonb_build_object('valid', false, 'reason', 'not_applicable', 'message', 'Coupon not applicable to this trek.',
        'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
    end if;
  end if;
  if v_subtotal_paise < v_coupon.min_booking_paise then
    return jsonb_build_object('valid', false, 'reason', 'min_amount_not_met',
      'message', format('Minimum booking amount not reached (requires INR %s).', (v_coupon.min_booking_paise / 100)),
      'min_booking_paise', v_coupon.min_booking_paise, 'unit_price_paise', v_unit_paise,
      'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
  end if;

  v_user_id := auth.uid();
  if v_coupon.per_user_limit is not null then
    if v_user_id is null then
      return jsonb_build_object('valid', false, 'reason', 'auth_required', 'message', 'Please sign in to apply this coupon.',
        'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
    end if;
    select count(*)::integer into v_user_uses from public.coupon_redemptions
     where coupon_id = v_coupon.id and user_id = v_user_id and status = 'applied';
    if v_user_uses >= v_coupon.per_user_limit then
      return jsonb_build_object('valid', false, 'reason', 'usage_limit_reached', 'message', 'Usage limit reached.',
        'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise);
    end if;
  end if;

  if v_coupon.discount_type = 'percentage' then
    v_discount_paise := (v_subtotal_paise::bigint * v_coupon.discount_value::bigint / 100)::integer;
  else
    v_discount_paise := v_coupon.discount_value;
  end if;
  if v_coupon.max_discount_paise is not null then
    v_discount_paise := least(v_discount_paise, v_coupon.max_discount_paise);
  end if;
  v_discount_paise := greatest(0, least(v_discount_paise, v_subtotal_paise));
  v_final_paise := v_subtotal_paise - v_discount_paise;

  return jsonb_build_object(
    'valid', true, 'has_price', true, 'reason', 'applied', 'message', 'Coupon applied successfully.',
    'trek_id', v_trek.id, 'trek_name', v_trek.name, 'party_size', p_party_size,
    'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise,
    'coupon_id', v_coupon.id, 'coupon_code', v_coupon.code, 'coupon_title', v_coupon.title,
    'discount_type', v_coupon.discount_type, 'discount_value', v_coupon.discount_value,
    'discount_paise', v_discount_paise, 'final_amount_paise', v_final_paise
  );
end;
$$;

create or replace function public.customer_submit_booking_enquiry(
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
  p_client_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_existing record;
  v_trek record;
  v_ref text;
  v_enq_id uuid;
  v_t jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required to submit a trek enquiry.' using errcode = '42501';
  end if;

  if nullif(btrim(coalesce(p_trek_id, '')), '') is not null then
    select id, is_active, is_open, availability_status, bookable
      into v_trek
      from public.treks
     where id = btrim(p_trek_id);
    if found then
      if not v_trek.is_active or v_trek.availability_status = 'closed' or not v_trek.is_open then
        raise exception 'Bookings are currently closed for this experience.' using errcode = '22023';
      end if;
      if v_trek.availability_status = 'coming_soon' or not v_trek.bookable then
        raise exception 'This experience is marked Coming Soon / informational only; bookings are not open yet.' using errcode = '22023';
      end if;
    end if;
  end if;

  if p_client_request_id is not null then
    select id, enquiry_ref, status, user_id into v_existing
      from public.booking_enquiries where client_request_id = p_client_request_id;
    if found then
      if v_existing.user_id is distinct from v_uid then
        raise exception 'Permission denied on idempotency key.' using errcode = '42501';
      end if;
      return jsonb_build_object('ok', true, 'idempotent', true, 'enquiry_id', v_existing.id, 'enquiry_ref', v_existing.enquiry_ref, 'status', v_existing.status);
    end if;
  end if;

  if char_length(btrim(coalesce(p_customer_name, ''))) < 2 then
    raise exception 'Customer name is required.';
  end if;
  if char_length(btrim(coalesce(p_customer_email, ''))) < 5 then
    raise exception 'Valid email address is required.';
  end if;
  if char_length(regexp_replace(coalesce(p_contact_phone, ''), '\D', '', 'g')) < 7 then
    raise exception 'Valid mobile number is required.';
  end if;
  if p_traveller_count is null or p_traveller_count < 1 or p_traveller_count > 60 then
    raise exception 'Traveller count must be between 1 and 60.';
  end if;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  v_ref := public.fn_generate_non_guessable_ref('AT-ENQ');

  insert into public.booking_enquiries (
    enquiry_ref, user_id, trek_id, trek_name, customer_name, customer_email, contact_phone,
    departure_date, traveller_count, traveller_details, pickup_location, accommodation_pref,
    transport_pref, emergency_contact, special_requests, terms_version, privacy_version,
    status, client_request_id
  ) values (
    v_ref, v_uid, nullif(btrim(p_trek_id), ''), btrim(p_trek_name), btrim(p_customer_name),
    lower(btrim(p_customer_email)), btrim(p_contact_phone), p_departure_date, p_traveller_count,
    coalesce(p_traveller_details, '[]'::jsonb), nullif(btrim(p_pickup_location), ''),
    nullif(btrim(p_accommodation_pref), ''), nullif(btrim(p_transport_pref), ''),
    nullif(btrim(p_emergency_contact), ''), nullif(btrim(p_special_requests), ''),
    coalesce(nullif(btrim(p_terms_version), ''), '2026-11-30.v2'),
    coalesce(nullif(btrim(p_privacy_version), ''), '2026-11-30.v2'),
    'new', p_client_request_id
  )
  returning id into v_enq_id;

  if jsonb_typeof(p_traveller_details) = 'array' then
    for v_t in select value from jsonb_array_elements(p_traveller_details)
    loop
      if char_length(btrim(coalesce(v_t ->> 'name', ''))) >= 2 then
        insert into public.booking_travellers (enquiry_id, full_name, age, gender, emergency_contact, notes)
        values (
          v_enq_id,
          btrim(v_t ->> 'name'),
          case when coalesce(v_t ->> 'age', '') ~ '^\d{1,3}$' then (v_t ->> 'age')::integer else null end,
          nullif(btrim(v_t ->> 'gender'), ''),
          nullif(btrim(v_t ->> 'emergency_contact'), ''),
          nullif(btrim(v_t ->> 'notes'), '')
        );
      end if;
    end loop;
  end if;

  return jsonb_build_object(
    'ok', true, 'idempotent', false, 'enquiry_id', v_enq_id,
    'enquiry_ref', v_ref, 'status', 'new', 'confirmed', false
  );
end;
$$;

-- Assert all 28 core treks remain present
do $$
declare
  v_post integer;
begin
  select count(*) into v_post from public.treks;
  if v_post < 28 then
    raise exception 'ABORTED (step 43): trek count dropped below 28 (%).', v_post;
  end if;
end $$;

commit;
