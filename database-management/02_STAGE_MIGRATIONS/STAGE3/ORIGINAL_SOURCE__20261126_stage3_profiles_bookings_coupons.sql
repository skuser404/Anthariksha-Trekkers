-- ============================================================================
-- Anthariksha Trekkers — Stage 3 Additive Migration
-- Modules: Customer Profiles, Customer Bookings Ownership, Coupons,
--          Coupon Redemptions, Server-Side Price & Discount Validation RPCs
-- Target PostgreSQL / Supabase project: nyeuhreixmpajemmhhwb
-- Additive & idempotent: does not drop tables/columns or activate sample coupons.
-- ============================================================================

-- ── 1. CUSTOMER PROFILE EXTENSIONS ──────────────────────────────────────────
alter table public.profiles
  add column if not exists full_name text,
  add column if not exists avatar_url text,
  add column if not exists phone text,
  add column if not exists date_of_birth date,
  add column if not exists gender text,
  add column if not exists auth_provider text not null default 'email',
  add column if not exists account_status text not null default 'active',
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_full_name_len_chk'
  ) then
    alter table public.profiles
      add constraint profiles_full_name_len_chk check (char_length(coalesce(full_name, '')) <= 120);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'profiles_phone_len_chk'
  ) then
    alter table public.profiles
      add constraint profiles_phone_len_chk check (char_length(coalesce(phone, '')) <= 24);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'profiles_avatar_len_chk'
  ) then
    alter table public.profiles
      add constraint profiles_avatar_len_chk check (char_length(coalesce(avatar_url, '')) <= 500);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'profiles_gender_chk'
  ) then
    alter table public.profiles
      add constraint profiles_gender_chk check (
        gender is null or gender in ('prefer_not_to_say', 'female', 'male', 'non_binary')
      );
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'profiles_account_status_chk'
  ) then
    alter table public.profiles
      add constraint profiles_account_status_chk check (account_status in ('active', 'suspended'));
  end if;
end $$;

-- Preserve OAuth / signup metadata on account creation
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_avatar text;
  v_provider text;
begin
  v_name := nullif(btrim(coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    ''
  )), '');
  v_avatar := nullif(btrim(coalesce(
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture',
    ''
  )), '');
  v_provider := coalesce(
    nullif(btrim(new.raw_app_meta_data ->> 'provider'), ''),
    'email'
  );

  insert into public.profiles (id, email, full_name, avatar_url, auth_provider)
  values (new.id, new.email, v_name, v_avatar, v_provider)
  on conflict (id) do update
    set email = coalesce(public.profiles.email, excluded.email),
        full_name = coalesce(public.profiles.full_name, excluded.full_name),
        avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
        auth_provider = coalesce(excluded.auth_provider, public.profiles.auth_provider),
        updated_at = now();

  return new;
end;
$$;

-- Prevent customers from modifying restricted columns (role, email, account_status)
create or replace function public.fn_profiles_guard()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null and not public.is_admin() then
      new.role := 'user';
      new.account_status := 'active';
    end if;
    new.updated_at := now();
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if auth.uid() is not null and not public.is_admin() then
      if new.role is distinct from old.role
         or new.account_status is distinct from old.account_status
         or new.id is distinct from old.id then
        raise exception 'Permission denied: cannot modify protected profile fields'
          using errcode = '42501';
      end if;
      new.email := old.email;
      new.auth_provider := old.auth_provider;
    end if;
    new.updated_at := now();
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard
  before insert or update on public.profiles
  for each row execute procedure public.fn_profiles_guard();

-- Ensure public.is_admin() also rejects suspended admin accounts once account_status exists
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and coalesce(account_status, 'active') = 'active'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- Backfill non-sensitive metadata on any existing profile row only where null
update public.profiles p
set
  full_name = coalesce(p.full_name, nullif(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', '')), '')),
  avatar_url = coalesce(p.avatar_url, nullif(btrim(coalesce(u.raw_user_meta_data ->> 'avatar_url', u.raw_user_meta_data ->> 'picture', '')), '')),
  auth_provider = coalesce(nullif(btrim(u.raw_app_meta_data ->> 'provider'), ''), p.auth_provider, 'email')
from auth.users u
where u.id = p.id;

-- Ensure strict self-ownership RLS policies for profiles
drop policy if exists profiles_self_insert on public.profiles;
create policy profiles_self_insert on public.profiles
  for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists profiles_self_update on public.profiles;
create policy profiles_self_update on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ── 2. COUPONS & REDEMPTIONS ─────────────────────────────────────────────────
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(btrim(code)) and char_length(code) between 3 and 32),
  title text not null,
  description text,
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  -- percentage: 1..100; fixed: integer paise (INR * 100)
  discount_value integer not null check (discount_value > 0),
  min_booking_paise integer not null default 0 check (min_booking_paise >= 0),
  max_discount_paise integer check (max_discount_paise is null or max_discount_paise > 0),
  starts_at timestamptz,
  expires_at timestamptz,
  usage_limit integer check (usage_limit is null or usage_limit > 0),
  per_user_limit integer check (per_user_limit is null or per_user_limit > 0),
  usage_count integer not null default 0 check (usage_count >= 0),
  eligible_categories text[],
  eligible_destinations text[],
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_percentage_bounds_chk check (
    discount_type <> 'percentage' or discount_value <= 100
  )
);

alter table public.coupons enable row level security;

drop policy if exists coupons_admin_all on public.coupons;
create policy coupons_admin_all on public.coupons
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Note: public/authenticated validation is routed strictly via validate/preview RPCs
-- so inactive, expired, or scheduled coupons are not scraped directly.

-- ── 3. BOOKING OWNERSHIP, SNAPSHOTS & REFERENCES ─────────────────────────────
alter table public.bookings
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists booking_ref text,
  add column if not exists client_request_id uuid,
  add column if not exists category text,
  add column if not exists currency text not null default 'INR',
  add column if not exists unit_price_paise integer check (unit_price_paise is null or unit_price_paise >= 0),
  add column if not exists subtotal_paise integer check (subtotal_paise is null or subtotal_paise >= 0),
  add column if not exists coupon_id uuid references public.coupons(id) on delete set null,
  add column if not exists coupon_code text,
  add column if not exists discount_paise integer not null default 0 check (discount_paise >= 0),
  add column if not exists final_amount_paise integer check (final_amount_paise is null or final_amount_paise >= 0),
  add column if not exists payment_status text not null default 'enquiry';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'bookings_payment_status_chk'
  ) then
    alter table public.bookings
      add constraint bookings_payment_status_chk check (
        payment_status in ('enquiry', 'unpaid', 'pending', 'paid', 'refunded')
      );
  end if;
end $$;

create index if not exists bookings_user_id_idx on public.bookings(user_id, created_at desc);
create unique index if not exists bookings_booking_ref_uidx on public.bookings(booking_ref) where booking_ref is not null;
create unique index if not exists bookings_client_request_uidx on public.bookings(client_request_id) where client_request_id is not null;

-- Backfill booking_ref cleanly on existing rows that lack one
update public.bookings
set booking_ref = 'AT-' || to_char(created_at at time zone 'UTC', 'YYYYMMDD') || '-' || upper(substr(replace(id::text, '-', ''), 1, 6))
where booking_ref is null;

-- Customer read-only policy for their own bookings
drop policy if exists bookings_self_select on public.bookings;
create policy bookings_self_select on public.bookings
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Guard direct table inserts against client status/payment/discount spoofing
create or replace function public.fn_bookings_guard()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.booking_ref is null then
    new.booking_ref := 'AT-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
  end if;

  if coalesce(current_setting('anth.via_rpc', true), '') = '1' or public.is_admin() then
    return new;
  end if;

  -- Direct client inserts (non-RPC fallback) are always unverified enquiries
  new.user_id := auth.uid();
  new.status := 'new';
  new.payment_status := 'enquiry';
  new.coupon_id := null;
  new.coupon_code := null;
  new.discount_paise := 0;
  new.unit_price_paise := null;
  new.subtotal_paise := null;
  new.final_amount_paise := null;
  return new;
end;
$$;

drop trigger if exists trg_bookings_guard on public.bookings;
create trigger trg_bookings_guard
  before insert on public.bookings
  for each row execute procedure public.fn_bookings_guard();

-- ── 4. COUPON REDEMPTION AUDIT LEDGER ───────────────────────────────────────
create table if not exists public.coupon_redemptions (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  coupon_code text not null,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  subtotal_paise integer not null check (subtotal_paise >= 0),
  discount_paise integer not null check (discount_paise >= 0),
  final_amount_paise integer not null check (final_amount_paise >= 0),
  status text not null default 'applied' check (status in ('applied', 'voided')),
  redeemed_at timestamptz not null default now(),
  constraint coupon_redemptions_one_per_booking unique (booking_id)
);

create index if not exists coupon_redemptions_coupon_user_idx
  on public.coupon_redemptions(coupon_id, user_id)
  where status = 'applied';

alter table public.coupon_redemptions enable row level security;

drop policy if exists coupon_redemptions_self_select on public.coupon_redemptions;
create policy coupon_redemptions_self_select on public.coupon_redemptions
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists coupon_redemptions_admin_all on public.coupon_redemptions;
create policy coupon_redemptions_admin_all on public.coupon_redemptions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── 5. AUTHORITATIVE SERVER-SIDE PRICING & COUPON PREVIEW RPC ────────────────
create or replace function public.preview_booking_pricing(
  p_trek_id text,
  p_party_size integer,
  p_coupon_code text default null,
  p_category text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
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

  select id, name, price, offer_price, is_active, is_open
  into v_trek
  from public.treks
  where id = p_trek_id;

  if not found or not v_trek.is_active then
    return jsonb_build_object('valid', false, 'reason', 'trek_not_found', 'message', 'Selected trek is not currently available.');
  end if;

  if v_trek.price is null or v_trek.price < 0 then
    return jsonb_build_object(
      'valid', true,
      'has_price', false,
      'trek_id', v_trek.id,
      'trek_name', v_trek.name,
      'party_size', p_party_size,
      'unit_price_paise', null,
      'subtotal_paise', null,
      'discount_paise', 0,
      'final_amount_paise', null,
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
      'valid', true,
      'has_price', true,
      'trek_id', v_trek.id,
      'trek_name', v_trek.name,
      'party_size', p_party_size,
      'unit_price_paise', v_unit_paise,
      'subtotal_paise', v_subtotal_paise,
      'coupon_code', null,
      'discount_paise', 0,
      'final_amount_paise', v_subtotal_paise
    );
  end if;

  select * into v_coupon from public.coupons where code = v_code;
  if not found or not v_coupon.is_active then
    return jsonb_build_object(
      'valid', false, 'reason', 'invalid_coupon', 'message', 'Invalid coupon code.',
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
    );
  end if;

  if v_coupon.starts_at is not null and now() < v_coupon.starts_at then
    return jsonb_build_object(
      'valid', false, 'reason', 'not_started', 'message', 'Invalid coupon code.',
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
    );
  end if;

  if v_coupon.expires_at is not null and now() > v_coupon.expires_at then
    return jsonb_build_object(
      'valid', false, 'reason', 'expired', 'message', 'Coupon expired.',
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
    );
  end if;

  if v_coupon.usage_limit is not null and v_coupon.usage_count >= v_coupon.usage_limit then
    return jsonb_build_object(
      'valid', false, 'reason', 'usage_limit_reached', 'message', 'Usage limit reached.',
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
    );
  end if;

  if v_coupon.eligible_destinations is not null and cardinality(v_coupon.eligible_destinations) > 0 then
    if not (p_trek_id = any(v_coupon.eligible_destinations)) then
      return jsonb_build_object(
        'valid', false, 'reason', 'not_applicable', 'message', 'Coupon not applicable to this trek.',
        'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
      );
    end if;
  end if;

  if v_coupon.eligible_categories is not null and cardinality(v_coupon.eligible_categories) > 0 then
    if p_category is null or not (lower(p_category) = any(select lower(x) from unnest(v_coupon.eligible_categories) as x)) then
      return jsonb_build_object(
        'valid', false, 'reason', 'not_applicable', 'message', 'Coupon not applicable to this trek.',
        'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
      );
    end if;
  end if;

  if v_subtotal_paise < v_coupon.min_booking_paise then
    return jsonb_build_object(
      'valid', false, 'reason', 'min_amount_not_met',
      'message', format('Minimum booking amount not reached (requires INR %s).', (v_coupon.min_booking_paise / 100)),
      'min_booking_paise', v_coupon.min_booking_paise,
      'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
    );
  end if;

  v_user_id := auth.uid();
  if v_coupon.per_user_limit is not null then
    if v_user_id is null then
      return jsonb_build_object(
        'valid', false, 'reason', 'auth_required', 'message', 'Please sign in to apply this coupon.',
        'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
      );
    end if;

    select count(*)::integer into v_user_uses
    from public.coupon_redemptions
    where coupon_id = v_coupon.id and user_id = v_user_id and status = 'applied';

    if v_user_uses >= v_coupon.per_user_limit then
      return jsonb_build_object(
        'valid', false, 'reason', 'usage_limit_reached', 'message', 'Usage limit reached.',
        'unit_price_paise', v_unit_paise, 'subtotal_paise', v_subtotal_paise, 'discount_paise', 0, 'final_amount_paise', v_subtotal_paise
      );
    end if;
  end if;

  if v_coupon.discount_type = 'percentage' then
    v_discount_paise := (v_subtotal_paise::bigint * v_coupon.discount_value::bigint / 100)::integer;
    if v_coupon.max_discount_paise is not null then
      v_discount_paise := least(v_discount_paise, v_coupon.max_discount_paise);
    end if;
  else
    v_discount_paise := v_coupon.discount_value;
    if v_coupon.max_discount_paise is not null then
      v_discount_paise := least(v_discount_paise, v_coupon.max_discount_paise);
    end if;
  end if;

  v_discount_paise := greatest(0, least(v_discount_paise, v_subtotal_paise));
  v_final_paise := v_subtotal_paise - v_discount_paise;

  return jsonb_build_object(
    'valid', true,
    'has_price', true,
    'reason', 'applied',
    'message', 'Coupon applied successfully.',
    'trek_id', v_trek.id,
    'trek_name', v_trek.name,
    'party_size', p_party_size,
    'unit_price_paise', v_unit_paise,
    'subtotal_paise', v_subtotal_paise,
    'coupon_id', v_coupon.id,
    'coupon_code', v_coupon.code,
    'coupon_title', v_coupon.title,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'discount_paise', v_discount_paise,
    'final_amount_paise', v_final_paise
  );
end;
$$;

revoke all on function public.preview_booking_pricing(text, integer, text, text) from public;
grant execute on function public.preview_booking_pricing(text, integer, text, text) to anon, authenticated;

-- ── 6. ATOMIC BOOKING + COUPON REDEMPTION SUBMISSION RPC ─────────────────────
create or replace function public.submit_booking_with_coupon(
  p_trek_id text,
  p_full_name text,
  p_phone text,
  p_trek_date date default null,
  p_party_size integer default 1,
  p_pickup_location text default null,
  p_notes text default null,
  p_coupon_code text default null,
  p_category text default 'trekking',
  p_client_request_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing record;
  v_trek record;
  v_unit_inr integer;
  v_unit_paise integer := 0;
  v_subtotal_paise integer := 0;
  v_discount_paise integer := 0;
  v_final_paise integer := 0;
  v_code text;
  v_coupon record;
  v_coupon_id uuid := null;
  v_user_id uuid;
  v_user_uses integer;
  v_booking_id uuid;
  v_booking_ref text;
  v_clean_name text;
  v_clean_phone text;
begin
  v_user_id := auth.uid();

  -- Idempotency check scoped strictly to the calling user identity
  if p_client_request_id is not null then
    select id, user_id, booking_ref, trek_id, status, payment_status, subtotal_paise, coupon_code, discount_paise, final_amount_paise
    into v_existing
    from public.bookings
    where client_request_id = p_client_request_id;

    if found then
      if v_existing.user_id is distinct from v_user_id then
        raise exception 'Permission denied: client_request_id belongs to another session'
          using errcode = '42501';
      end if;
      return jsonb_build_object(
        'ok', true,
        'idempotent', true,
        'booking_id', v_existing.id,
        'booking_ref', v_existing.booking_ref,
        'status', v_existing.status,
        'payment_status', v_existing.payment_status,
        'subtotal_paise', v_existing.subtotal_paise,
        'coupon_code', v_existing.coupon_code,
        'discount_paise', v_existing.discount_paise,
        'final_amount_paise', v_existing.final_amount_paise
      );
    end if;
  end if;

  v_clean_name := btrim(coalesce(p_full_name, ''));
  v_clean_phone := btrim(coalesce(p_phone, ''));
  if char_length(v_clean_name) < 2 or char_length(v_clean_name) > 80 then
    raise exception 'Invalid full name';
  end if;
  if char_length(v_clean_phone) < 7 or char_length(v_clean_phone) > 20 then
    raise exception 'Invalid phone number';
  end if;
  if p_party_size is null or p_party_size < 1 or p_party_size > 60 then
    raise exception 'Invalid participant count';
  end if;

  select id, name, price, offer_price, is_active, is_open
  into v_trek
  from public.treks
  where id = p_trek_id;

  if not found or not v_trek.is_active then
    raise exception 'Selected trek is not available';
  end if;

  if v_trek.price is not null and v_trek.price >= 0 then
    v_unit_inr := case
      when v_trek.offer_price is not null and v_trek.offer_price > 0 and v_trek.offer_price < v_trek.price then v_trek.offer_price
      else v_trek.price
    end;
    v_unit_paise := v_unit_inr * 100;
    v_subtotal_paise := v_unit_paise * p_party_size;
  end if;

  v_code := upper(btrim(coalesce(p_coupon_code, '')));
  if v_code <> '' then
    if v_trek.price is null then
      raise exception 'Coupon cannot be applied when listed price is unavailable';
    end if;

    -- Lock coupon row FOR UPDATE to prevent concurrent usage_limit race conditions
    select * into v_coupon
    from public.coupons
    where code = v_code
    for update;

    if not found or not v_coupon.is_active then
      raise exception 'Invalid coupon code.';
    end if;
    if v_coupon.starts_at is not null and now() < v_coupon.starts_at then
      raise exception 'Invalid coupon code.';
    end if;
    if v_coupon.expires_at is not null and now() > v_coupon.expires_at then
      raise exception 'Coupon expired.';
    end if;
    if v_coupon.usage_limit is not null and v_coupon.usage_count >= v_coupon.usage_limit then
      raise exception 'Usage limit reached.';
    end if;
    if v_coupon.eligible_destinations is not null and cardinality(v_coupon.eligible_destinations) > 0 then
      if not (p_trek_id = any(v_coupon.eligible_destinations)) then
        raise exception 'Coupon not applicable to this trek.';
      end if;
    end if;
    if v_coupon.eligible_categories is not null and cardinality(v_coupon.eligible_categories) > 0 then
      if p_category is null or not (lower(p_category) = any(select lower(x) from unnest(v_coupon.eligible_categories) as x)) then
        raise exception 'Coupon not applicable to this trek.';
      end if;
    end if;
    if v_subtotal_paise < v_coupon.min_booking_paise then
      raise exception 'Minimum booking amount not reached.';
    end if;
    if v_coupon.per_user_limit is not null then
      if v_user_id is null then
        raise exception 'Sign in required for this coupon.';
      end if;
      select count(*)::integer into v_user_uses
      from public.coupon_redemptions
      where coupon_id = v_coupon.id and user_id = v_user_id and status = 'applied';
      if v_user_uses >= v_coupon.per_user_limit then
        raise exception 'Usage limit reached.';
      end if;
    end if;

    if v_coupon.discount_type = 'percentage' then
      v_discount_paise := (v_subtotal_paise::bigint * v_coupon.discount_value::bigint / 100)::integer;
      if v_coupon.max_discount_paise is not null then
        v_discount_paise := least(v_discount_paise, v_coupon.max_discount_paise);
      end if;
    else
      v_discount_paise := v_coupon.discount_value;
      if v_coupon.max_discount_paise is not null then
        v_discount_paise := least(v_discount_paise, v_coupon.max_discount_paise);
      end if;
    end if;

    v_discount_paise := greatest(0, least(v_discount_paise, v_subtotal_paise));
    v_coupon_id := v_coupon.id;
  end if;

  v_final_paise := greatest(0, v_subtotal_paise - v_discount_paise);
  v_booking_ref := 'AT-' || to_char(now() at time zone 'UTC', 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  perform set_config('anth.via_rpc', '1', true);

  insert into public.bookings (
    user_id,
    trek_id,
    full_name,
    phone,
    trek_date,
    party_size,
    pickup_location,
    notes,
    status,
    payment_status,
    booking_ref,
    client_request_id,
    category,
    currency,
    unit_price_paise,
    subtotal_paise,
    coupon_id,
    coupon_code,
    discount_paise,
    final_amount_paise
  )
  values (
    v_user_id,
    p_trek_id,
    v_clean_name,
    v_clean_phone,
    p_trek_date,
    p_party_size,
    nullif(btrim(coalesce(p_pickup_location, '')), ''),
    nullif(btrim(coalesce(p_notes, '')), ''),
    'new',
    'enquiry',
    v_booking_ref,
    p_client_request_id,
    nullif(btrim(coalesce(p_category, '')), ''),
    'INR',
    case when v_trek.price is not null then v_unit_paise else null end,
    case when v_trek.price is not null then v_subtotal_paise else null end,
    v_coupon_id,
    case when v_coupon_id is not null then v_coupon.code else null end,
    v_discount_paise,
    case when v_trek.price is not null then v_final_paise else null end
  )
  returning id into v_booking_id;

  if v_coupon_id is not null then
    update public.coupons
    set usage_count = usage_count + 1,
        updated_at = now()
    where id = v_coupon_id;

    insert into public.coupon_redemptions (
      coupon_id,
      coupon_code,
      booking_id,
      user_id,
      subtotal_paise,
      discount_paise,
      final_amount_paise,
      status
    )
    values (
      v_coupon_id,
      v_coupon.code,
      v_booking_id,
      v_user_id,
      v_subtotal_paise,
      v_discount_paise,
      v_final_paise,
      'applied'
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'idempotent', false,
    'booking_id', v_booking_id,
    'booking_ref', v_booking_ref,
    'status', 'new',
    'payment_status', 'enquiry',
    'unit_price_paise', case when v_trek.price is not null then v_unit_paise else null end,
    'subtotal_paise', case when v_trek.price is not null then v_subtotal_paise else null end,
    'coupon_code', case when v_coupon_id is not null then v_coupon.code else null end,
    'discount_paise', v_discount_paise,
    'final_amount_paise', case when v_trek.price is not null then v_final_paise else null end
  );
end;
$$;

revoke all on function public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid) from public;
grant execute on function public.submit_booking_with_coupon(text, text, text, date, integer, text, text, text, text, uuid) to anon, authenticated;
