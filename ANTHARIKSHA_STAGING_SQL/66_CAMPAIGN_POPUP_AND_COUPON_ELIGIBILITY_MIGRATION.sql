-- =============================================================================
-- STEP 66 — Reusable campaign popups and coupon eligibility (STAGING ONLY)
-- =============================================================================
-- Target:      STAGING (project uygidabjpzbcmmgwnrku). Never run this file on production;
--              production gets its own reviewed package (SUPABASE_PRODUCTION_EXECUTION_GUIDE.md).
-- Requires:    step 50 (campaigns, coupons, server quote, coupon reservation).
-- Kind:        schema + functions. No existing row is changed.
--
-- What it adds
--   1. seasonal_campaigns: campaign type, popup content and rules (pages, audience,
--      frequency, priority), display position and terms. Every campaign stays as it is:
--      popups are OFF (popup_enabled = false) until an administrator switches one on.
--   2. coupons: optional departure-date window, optional customer audience
--      (any / signed in / first booking only), optional "only while its campaign runs",
--      and terms. Every new rule is OFF by default, so every existing coupon (including
--      ATNEWYEAR2027) gives exactly the same result as before.
--   3. coupon_validation_events: append-only history of coupon reservations,
--      applications, releases and voids (written by a trigger, whatever the path).
--   4. _booking_quote() gains an optional departure date. preview_booking_pricing() is
--      unchanged; preview_booking_pricing_for_departure() is new.
--      customer_submit_booking_enquiry_quoted() keeps its signature and now passes the
--      departure date to the quote (the only change, line marked "step 66").
--   5. When staff create a ticket from an enquiry (admin_create_ticket with
--      source_enquiry_id), its reserved coupon use becomes "applied" and is linked to the
--      booking. Nothing is consumed when a popup is opened or a customer signs in.
--   6. get_campaign_popup(path): the one popup to show on a page, from authoritative data.
--   7. admin_save_coupon_rules() and admin_void_coupon_redemption() (coupon managers, step-up).
--
-- Rollback: 66R (restores the step 50 functions; drops the new columns only when unused).
-- Verify:   67 (read-only).
-- =============================================================================

begin;

-- ── 0. PREFLIGHT ────────────────────────────────────────────────────────────
do $$
begin
  if to_regclass('public.seasonal_campaigns') is null or to_regclass('public.campaign_treks') is null
     or to_regclass('public.coupons') is null or to_regclass('public.coupon_redemptions') is null then
    raise exception 'STEP66 PREFLIGHT: step 50 (campaigns and coupons) is not installed.';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'coupon_redemptions' and column_name = 'enquiry_id') then
    raise exception 'STEP66 PREFLIGHT: coupon_redemptions.enquiry_id (step 50) is missing.';
  end if;
  if to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean)') is null
     and to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean, date)') is null then
    raise exception 'STEP66 PREFLIGHT: public._booking_quote (step 50) is missing.';
  end if;
  if to_regprocedure('public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text)') is null then
    raise exception 'STEP66 PREFLIGHT: customer_submit_booking_enquiry_quoted (step 50) is missing.';
  end if;
  if to_regprocedure('public._campaign_active(uuid)') is null or to_regprocedure('public._can_manage_coupons()') is null
     or to_regprocedure('public._require_admin_step_up()') is null
     or to_regprocedure('public._audit(text, text, text, text, jsonb, uuid)') is null then
    raise exception 'STEP66 PREFLIGHT: helper functions from steps 16 and 50 are missing.';
  end if;
end $$;

-- ── 1. CAMPAIGN PRESENTATION (popup, banner position, terms) ───────────────────
alter table public.seasonal_campaigns
  add column if not exists campaign_type text not null default 'custom'
    constraint seasonal_campaigns_type_chk check (campaign_type in (
      'christmas', 'new_year', 'independence_day', 'republic_day', 'summer', 'monsoon',
      'festival', 'group_offer', 'seasonal', 'custom')),
  add column if not exists popup_enabled boolean not null default false,
  add column if not exists popup_title text
    constraint seasonal_campaigns_popup_title_chk check (popup_title is null
      or (char_length(btrim(popup_title)) between 3 and 120 and popup_title !~ '[<>]')),
  add column if not exists popup_body text
    constraint seasonal_campaigns_popup_body_chk check (popup_body is null
      or (char_length(popup_body) <= 600 and popup_body !~ '[<>]')),
  add column if not exists popup_image_url text
    constraint seasonal_campaigns_popup_image_chk check (popup_image_url is null
      or (char_length(popup_image_url) <= 500 and popup_image_url ~ '^https://[^\s<>"]+$')),
  add column if not exists popup_cta_label text not null default 'Redeem offer'
    constraint seasonal_campaigns_popup_cta_chk check (char_length(btrim(popup_cta_label)) between 2 and 40
      and popup_cta_label !~ '[<>]'),
  add column if not exists popup_frequency text not null default 'once_per_day'
    constraint seasonal_campaigns_popup_frequency_chk check (popup_frequency in (
      'once_per_session', 'once_per_day', 'once_per_week', 'once_per_campaign')),
  add column if not exists popup_priority integer not null default 100
    constraint seasonal_campaigns_popup_priority_chk check (popup_priority between 0 and 10000),
  -- Page paths the popup may appear on ('/' = home page only; '/experiences' also covers
  -- '/experiences/<slug>'). Empty or null = every public page.
  add column if not exists popup_pages text[]
    constraint seasonal_campaigns_popup_pages_chk check (popup_pages is null
      or (cardinality(popup_pages) <= 20
          and array_to_string(popup_pages, ',') ~ '^(/[a-z0-9/_-]{0,120})(,/[a-z0-9/_-]{0,120})*$')),
  add column if not exists popup_audience text not null default 'everyone'
    constraint seasonal_campaigns_popup_audience_chk check (popup_audience in ('everyone', 'signed_out', 'signed_in')),
  add column if not exists display_position text not null default 'homepage_strip'
    constraint seasonal_campaigns_display_position_chk check (display_position in (
      'homepage_hero', 'homepage_strip', 'offers_page', 'trip_pages')),
  add column if not exists terms_text text
    constraint seasonal_campaigns_terms_chk check (terms_text is null
      or (char_length(terms_text) <= 4000 and terms_text !~ '[<>]'));

-- ── 2. COUPON ELIGIBILITY RULES (all optional; off by default) ─────────────────
alter table public.coupons
  add column if not exists eligible_departure_from date,
  add column if not exists eligible_departure_to date,
  add column if not exists eligible_departure_dates date[]
    constraint coupons_departure_dates_chk check (eligible_departure_dates is null
      or cardinality(eligible_departure_dates) <= 60),
  add column if not exists customer_audience text not null default 'any'
    constraint coupons_customer_audience_chk check (customer_audience in ('any', 'signed_in', 'first_booking')),
  add column if not exists requires_active_campaign boolean not null default false,
  add column if not exists terms_text text
    constraint coupons_terms_chk check (terms_text is null
      or (char_length(terms_text) <= 4000 and terms_text !~ '[<>]'));

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'coupons_departure_window_chk') then
    alter table public.coupons add constraint coupons_departure_window_chk
      check (eligible_departure_from is null or eligible_departure_to is null
             or eligible_departure_to >= eligible_departure_from);
  end if;
end $$;

-- ── 3. COUPON VALIDATION / REDEMPTION HISTORY (append-only) ────────────────────
create table if not exists public.coupon_validation_events (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid references public.coupons(id) on delete set null,
  coupon_code text not null,
  redemption_id uuid references public.coupon_redemptions(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  enquiry_id uuid references public.booking_enquiries(id) on delete set null,
  booking_id uuid references public.bookings(id) on delete set null,
  context text not null check (context in ('reserved_on_enquiry', 'applied_on_ticket', 'released', 'voided', 'applied_direct')),
  discount_paise integer check (discount_paise is null or discount_paise >= 0),
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists coupon_validation_events_coupon_idx on public.coupon_validation_events (coupon_id, created_at desc);

alter table public.coupon_validation_events enable row level security;
revoke all on table public.coupon_validation_events from public, anon, authenticated;
grant select on table public.coupon_validation_events to authenticated;
grant all on table public.coupon_validation_events to service_role;
drop policy if exists coupon_validation_events_staff_read on public.coupon_validation_events;
create policy coupon_validation_events_staff_read on public.coupon_validation_events
  for select to authenticated using (public._can_manage_coupons());

create or replace function public.fn_coupon_validation_events_immutable()
returns trigger
language plpgsql
set search_path = pg_catalog, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    -- Only the ON DELETE SET NULL maintenance of the reference columns is allowed.
    if (to_jsonb(new) - array['coupon_id', 'redemption_id', 'user_id', 'enquiry_id', 'booking_id', 'actor_id'])
       = (to_jsonb(old) - array['coupon_id', 'redemption_id', 'user_id', 'enquiry_id', 'booking_id', 'actor_id']) then
      return new;
    end if;
  end if;
  raise exception 'Coupon history is append-only.' using errcode = '42501';
end;
$$;
drop trigger if exists trg_coupon_validation_events_immutable on public.coupon_validation_events;
create trigger trg_coupon_validation_events_immutable
  before update or delete on public.coupon_validation_events
  for each row execute procedure public.fn_coupon_validation_events_immutable();

-- Every change of a redemption's status is recorded, whichever function made it.
create or replace function public.fn_coupon_redemptions_history()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_context text;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;
  v_context := case new.status
    when 'reserved' then 'reserved_on_enquiry'
    when 'applied' then case when tg_op = 'INSERT' then 'applied_direct' else 'applied_on_ticket' end
    when 'released' then 'released'
    when 'voided' then 'voided'
  end;
  if v_context is not null then
    insert into public.coupon_validation_events (coupon_id, coupon_code, redemption_id, user_id, enquiry_id, booking_id,
                                                 context, discount_paise, actor_id)
    values (new.coupon_id, new.coupon_code, new.id, new.user_id, new.enquiry_id, new.booking_id,
            v_context, new.discount_paise, auth.uid());
  end if;
  return new;
end;
$$;
drop trigger if exists trg_coupon_redemptions_history on public.coupon_redemptions;
create trigger trg_coupon_redemptions_history
  after insert or update of status on public.coupon_redemptions
  for each row execute procedure public.fn_coupon_redemptions_history();

-- ── 4. SERVER QUOTE WITH OPTIONAL DEPARTURE DATE ───────────────────────────────
-- The 5-argument version is replaced by one with an optional 6th argument, so every
-- existing 5-argument call keeps working unchanged.
drop function if exists public._booking_quote(text, integer, text, uuid, boolean);

create or replace function public._booking_quote(
  p_trek_id text,
  p_party_size integer,
  p_coupon_code text,
  p_user uuid,
  p_lock boolean default false,
  p_departure_date date default null  -- step 66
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
  v_prior integer;  -- step 66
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
  -- Step 66: optional coupon rules. Each applies only when it is set on the coupon.
  if v_coupon.requires_active_campaign and not exists (
       select 1 from public.seasonal_campaigns sc
        where sc.coupon_id = v_coupon.id and public._campaign_active(sc.id)) then
    return v_base || jsonb_build_object('valid', false, 'reason', 'campaign_inactive', 'message', 'This offer is not running at the moment.',
      'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;
  if v_coupon.eligible_departure_from is not null or v_coupon.eligible_departure_to is not null
     or coalesce(cardinality(v_coupon.eligible_departure_dates), 0) > 0 then
    if p_departure_date is null then
      return v_base || jsonb_build_object('valid', false, 'reason', 'departure_required', 'message', 'Choose a departure date to apply this coupon.',
        'discount_paise', 0, 'final_amount_paise', v_subtotal);
    end if;
    if (v_coupon.eligible_departure_from is not null and p_departure_date < v_coupon.eligible_departure_from)
       or (v_coupon.eligible_departure_to is not null and p_departure_date > v_coupon.eligible_departure_to)
       or (coalesce(cardinality(v_coupon.eligible_departure_dates), 0) > 0
           and not (p_departure_date = any(v_coupon.eligible_departure_dates))) then
      return v_base || jsonb_build_object('valid', false, 'reason', 'departure_not_eligible',
        'message', 'This coupon is not valid for the selected departure date.',
        'discount_paise', 0, 'final_amount_paise', v_subtotal);
    end if;
  end if;
  if v_coupon.customer_audience in ('signed_in', 'first_booking') and p_user is null then
    return v_base || jsonb_build_object('valid', false, 'reason', 'auth_required', 'message', 'Please sign in to apply this coupon.',
      'discount_paise', 0, 'final_amount_paise', v_subtotal);
  end if;
  if v_coupon.customer_audience = 'first_booking' then
    select count(*)::integer into v_prior from public.bookings b where b.user_id = p_user and b.status <> 'cancelled';
    if v_prior > 0 then
      return v_base || jsonb_build_object('valid', false, 'reason', 'not_eligible_customer',
        'message', 'This coupon is for a first booking only.', 'discount_paise', 0, 'final_amount_paise', v_subtotal);
    end if;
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
    v_quote := public._booking_quote(v_trek, p_traveller_count, v_code, v_uid, true, p_departure_date);  -- step 66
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

create or replace function public.preview_booking_pricing_for_departure(
  p_trek_id text,
  p_party_size integer,
  p_coupon_code text default null,
  p_departure_date date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  return public._booking_quote(p_trek_id, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date);
end;
$$;

-- ── 5. RESERVED USE BECOMES APPLIED WHEN STAFF CREATE THE TICKET ───────────────
create or replace function public.fn_bookings_apply_reserved_coupon()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.source_enquiry_id is null then
    return new;
  end if;
  if tg_op = 'UPDATE' and new.source_enquiry_id is not distinct from old.source_enquiry_id then
    return new;
  end if;
  if exists (select 1 from public.coupon_redemptions r where r.booking_id = new.id) then
    return new;  -- this booking already has its one coupon use
  end if;
  update public.coupon_redemptions r
     set status = 'applied', booking_id = new.id
   where r.enquiry_id = new.source_enquiry_id
     and r.status = 'reserved'
     and r.booking_id is null;
  return new;
end;
$$;
drop trigger if exists trg_bookings_apply_reserved_coupon on public.bookings;
create trigger trg_bookings_apply_reserved_coupon
  after insert or update of source_enquiry_id on public.bookings
  for each row execute procedure public.fn_bookings_apply_reserved_coupon();

-- ── 6. PUBLIC POPUP FEED ──────────────────────────────────────────────────────
-- Returns at most one popup for the given page, or null. The coupon code is included
-- only while the coupon itself is live. ends_at is the real end time (no countdowns are
-- invented). Opening the popup changes nothing in the database.
create or replace function public.get_campaign_popup(p_path text default '/')
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_path text := lower(split_part(split_part(left(coalesce(nullif(btrim(p_path), ''), '/'), 300), '?', 1), '#', 1));
  v_signed_in boolean := auth.uid() is not null;
  c public.seasonal_campaigns%rowtype;
  v_coupon public.coupons%rowtype;
  v_coupon_json jsonb := null;
  v_treks jsonb;
begin
  if left(v_path, 1) <> '/' then
    v_path := '/' || v_path;
  end if;
  if char_length(v_path) > 1 then
    v_path := rtrim(v_path, '/');
  end if;

  select sc.* into c
    from public.seasonal_campaigns sc
   where sc.popup_enabled
     and public._campaign_active(sc.id)
     and (sc.popup_audience = 'everyone'
          or (sc.popup_audience = 'signed_in' and v_signed_in)
          or (sc.popup_audience = 'signed_out' and not v_signed_in))
     and (coalesce(cardinality(sc.popup_pages), 0) = 0
          or exists (select 1 from unnest(sc.popup_pages) pg
                      where (pg = '/' and v_path = '/')
                         or (pg <> '/' and (v_path = rtrim(pg, '/') or v_path like rtrim(pg, '/') || '/%'))))
   order by sc.popup_priority, sc.display_order, sc.created_at
   limit 1;
  if not found then
    return null;
  end if;

  if c.coupon_id is not null then
    select * into v_coupon from public.coupons where id = c.coupon_id;
    if found and v_coupon.is_active and v_coupon.archived_at is null
       and (v_coupon.starts_at is null or v_coupon.starts_at <= now())
       and (v_coupon.expires_at is null or v_coupon.expires_at > now())
       and (v_coupon.usage_limit is null or v_coupon.usage_count < v_coupon.usage_limit) then
      v_coupon_json := jsonb_build_object(
        'code', v_coupon.code, 'title', v_coupon.title,
        'discount_type', v_coupon.discount_type, 'discount_value', v_coupon.discount_value,
        'discount_per_person', v_coupon.discount_per_person,
        'min_booking_paise', v_coupon.min_booking_paise, 'max_discount_paise', v_coupon.max_discount_paise,
        'expires_at', v_coupon.expires_at, 'customer_audience', v_coupon.customer_audience,
        'eligible_departure_from', v_coupon.eligible_departure_from, 'eligible_departure_to', v_coupon.eligible_departure_to,
        'requires_sign_in', v_coupon.per_user_limit is not null or v_coupon.customer_audience <> 'any',
        'terms_text', v_coupon.terms_text);
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('trek_id', ct.trek_id, 'name', tr.name, 'slug', tr.slug)
                            order by ct.display_order, tr.display_order), '[]'::jsonb)
    into v_treks
    from public.campaign_treks ct
    join public.treks tr on tr.id = ct.trek_id
   where ct.campaign_id = c.id and tr.is_active and coalesce(tr.publication_status, 'published') = 'published';

  return jsonb_build_object(
    'campaign_id', c.id, 'slug', c.slug, 'campaign_type', c.campaign_type,
    'title', coalesce(c.popup_title, c.title), 'subtitle', c.subtitle, 'body', c.popup_body,
    'image_url', coalesce(c.popup_image_url, c.banner_image_url), 'cta_label', c.popup_cta_label,
    'frequency', c.popup_frequency, 'starts_at', c.starts_at, 'ends_at', c.ends_at,
    'terms_text', c.terms_text, 'coupon', v_coupon_json, 'treks', v_treks);
end;
$$;

-- ── 7. STAFF: COUPON RULES AND VOIDING AN APPLIED USE ──────────────────────────
create or replace function public.admin_save_coupon_rules(p_coupon_id uuid, p_rules jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v public.coupons%rowtype;
  v_from date;
  v_to date;
  v_dates date[];
  v_audience text;
  v_requires boolean;
  v_terms text;
begin
  if not public._can_manage_coupons() then
    raise exception 'Permission denied: your role cannot manage coupons.' using errcode = '42501';
  end if;
  perform public._require_admin_step_up();
  if p_rules is null or jsonb_typeof(p_rules) <> 'object' then
    raise exception 'Coupon rules are missing.' using errcode = '22023';
  end if;
  select * into v from public.coupons where id = p_coupon_id for update;
  if not found then
    raise exception 'This coupon no longer exists. Refresh the list.' using errcode = 'P0002';
  end if;
  if v.archived_at is not null then
    raise exception 'Archived coupons cannot be edited.' using errcode = '22023';
  end if;
  begin
    v_from := nullif(btrim(coalesce(p_rules ->> 'eligible_departure_from', '')), '')::date;
    v_to := nullif(btrim(coalesce(p_rules ->> 'eligible_departure_to', '')), '')::date;
    if jsonb_typeof(p_rules -> 'eligible_departure_dates') = 'array' then
      select array_agg(distinct x::date order by x::date) into v_dates
        from jsonb_array_elements_text(p_rules -> 'eligible_departure_dates') x;
    end if;
  exception when others then
    raise exception 'Departure dates must be written as YYYY-MM-DD.' using errcode = '22023';
  end;
  if v_from is not null and v_to is not null and v_to < v_from then
    raise exception 'The last eligible departure date is before the first.' using errcode = '22023';
  end if;
  if coalesce(cardinality(v_dates), 0) > 60 then
    raise exception 'At most 60 specific departure dates can be listed.' using errcode = '22023';
  end if;
  v_audience := coalesce(nullif(btrim(p_rules ->> 'customer_audience'), ''), 'any');
  if v_audience not in ('any', 'signed_in', 'first_booking') then
    raise exception 'Customer audience must be any, signed_in or first_booking.' using errcode = '22023';
  end if;
  v_requires := coalesce((p_rules ->> 'requires_active_campaign')::boolean, false);
  v_terms := nullif(btrim(coalesce(p_rules ->> 'terms_text', '')), '');
  if v_terms is not null and (char_length(v_terms) > 4000 or v_terms ~ '[<>]') then
    raise exception 'Terms must be plain text of up to 4000 characters.' using errcode = '22023';
  end if;

  update public.coupons
     set eligible_departure_from = v_from, eligible_departure_to = v_to,
         eligible_departure_dates = case when coalesce(cardinality(v_dates), 0) = 0 then null else v_dates end,
         customer_audience = v_audience, requires_active_campaign = v_requires, terms_text = v_terms,
         updated_at = now(), updated_by = auth.uid()
   where id = p_coupon_id;

  perform public._audit('coupon.rules_saved', 'coupons', p_coupon_id::text, 'success',
    jsonb_build_object('code', v.code, 'departure_from', v_from, 'departure_to', v_to,
                       'departure_dates', coalesce(cardinality(v_dates), 0), 'audience', v_audience,
                       'requires_active_campaign', v_requires));
  return jsonb_build_object('ok', true, 'id', p_coupon_id);
end;
$$;

-- Voids an applied use (for example after a cancellation, when the owner's policy
-- returns the use to the customer). It frees one use of the coupon.
create or replace function public.admin_void_coupon_redemption(p_redemption_id uuid, p_reason text)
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
  perform public._require_admin_step_up();
  if v_reason is null or char_length(v_reason) > 300 or v_reason ~ '[<>]' then
    raise exception 'Give a short reason (up to 300 plain characters).' using errcode = '22023';
  end if;
  select * into v from public.coupon_redemptions where id = p_redemption_id for update;
  if not found then
    raise exception 'This usage record no longer exists.' using errcode = 'P0002';
  end if;
  if v.status <> 'applied' then
    raise exception 'Only applied uses can be voided (this one is %). Reserved uses are released instead.', v.status
      using errcode = '22023';
  end if;
  update public.coupon_redemptions set status = 'voided' where id = p_redemption_id;
  update public.coupons set usage_count = greatest(usage_count - 1, 0), updated_at = now() where id = v.coupon_id;
  perform public._audit('coupon.void', 'coupon_redemptions', p_redemption_id::text, 'success',
    jsonb_build_object('coupon_code', v.coupon_code, 'booking_id', v.booking_id, 'reason', v_reason));
  return jsonb_build_object('ok', true, 'id', p_redemption_id, 'status', 'voided');
end;
$$;

-- ── 8. GRANTS ─────────────────────────────────────────────────────────────────
revoke all on function public._booking_quote(text, integer, text, uuid, boolean, date) from public, anon, authenticated;
grant execute on function public._booking_quote(text, integer, text, uuid, boolean, date) to service_role;
revoke all on function public.fn_coupon_validation_events_immutable(), public.fn_coupon_redemptions_history(),
  public.fn_bookings_apply_reserved_coupon() from public, anon, authenticated;
revoke all on function public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text) from public, anon;
grant execute on function public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text) to authenticated, service_role;
revoke all on function public.preview_booking_pricing_for_departure(text, integer, text, date) from public;
grant execute on function public.preview_booking_pricing_for_departure(text, integer, text, date) to anon, authenticated, service_role;
revoke all on function public.get_campaign_popup(text) from public;
grant execute on function public.get_campaign_popup(text) to anon, authenticated, service_role;
revoke all on function public.admin_save_coupon_rules(uuid, jsonb), public.admin_void_coupon_redemption(uuid, text) from public, anon;
grant execute on function public.admin_save_coupon_rules(uuid, jsonb), public.admin_void_coupon_redemption(uuid, text) to authenticated, service_role;

-- ── 9. POST-CHECKS ────────────────────────────────────────────────────────────
do $$
declare
  v_bad integer;
begin
  if to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean)') is not null then
    raise exception 'STEP66 POST-CHECK: the old 5-argument _booking_quote still exists.';
  end if;
  if to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean, date)') is null
     or to_regprocedure('public.get_campaign_popup(text)') is null
     or to_regprocedure('public.preview_booking_pricing_for_departure(text, integer, text, date)') is null then
    raise exception 'STEP66 POST-CHECK: a new function is missing.';
  end if;
  -- On a first run both counts are 0 (new columns start at their defaults). A re-run after
  -- 66R kept data reports what is set instead of failing.
  select count(*) into v_bad from public.seasonal_campaigns where popup_enabled;
  if v_bad > 0 then
    raise notice 'STEP66 INFO: % campaign popup(s) are switched on (expected 0 on a first run).', v_bad;
  end if;
  select count(*) into v_bad from public.coupons
   where customer_audience <> 'any' or requires_active_campaign
      or eligible_departure_from is not null or eligible_departure_to is not null or eligible_departure_dates is not null;
  if v_bad > 0 then
    raise notice 'STEP66 INFO: % coupon(s) have a step 66 rule set (expected 0 on a first run).', v_bad;
  end if;
  if has_function_privilege('anon', 'public._booking_quote(text, integer, text, uuid, boolean, date)', 'EXECUTE')
     or has_function_privilege('authenticated', 'public._booking_quote(text, integer, text, uuid, boolean, date)', 'EXECUTE') then
    raise exception 'STEP66 POST-CHECK: _booking_quote must not be callable by clients.';
  end if;
  raise notice 'STEP66_OK campaigns=% coupons=%',
    (select count(*) from public.seasonal_campaigns), (select count(*) from public.coupons);
end $$;

commit;
