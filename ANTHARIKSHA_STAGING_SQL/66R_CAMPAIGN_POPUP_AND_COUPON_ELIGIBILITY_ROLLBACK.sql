-- =============================================================================
-- STEP 66R — Roll back step 66 (STAGING ONLY)
-- =============================================================================
-- Target:  STAGING (project uygidabjpzbcmmgwnrku).
-- Effect:  restores step 50's _booking_quote() and customer_submit_booking_enquiry_quoted()
--          exactly as step 50 wrote them, removes the new functions and triggers.
-- Data:    preserving. Coupon uses already marked "applied" stay applied. The history table
--          and the new columns are dropped only when they hold no data; otherwise they are
--          kept (unused) and a notice says so.
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('public._booking_quote(text, integer, text, uuid, boolean, date)') is null then
    raise exception 'STEP66R: step 66 is not installed (6-argument _booking_quote not found). Nothing to roll back.';
  end if;
  -- Step 70 confirms bookings with the step 66 coupon reservation.
  if to_regprocedure('public.customer_submit_booking_request(jsonb)') is not null then
    raise exception 'STEP66R: roll back step 70 first (and 76R, 74R, 72R before it).';
  end if;
end $$;

drop trigger if exists trg_bookings_apply_reserved_coupon on public.bookings;
drop trigger if exists trg_coupon_redemptions_history on public.coupon_redemptions;
drop function if exists public.fn_bookings_apply_reserved_coupon();
drop function if exists public.fn_coupon_redemptions_history();
drop function if exists public.get_campaign_popup(text);
drop function if exists public.preview_booking_pricing_for_departure(text, integer, text, date);
drop function if exists public.admin_save_coupon_rules(uuid, jsonb);
drop function if exists public.admin_void_coupon_redemption(uuid, text);
drop function if exists public._booking_quote(text, integer, text, uuid, boolean, date);

-- Step 50 originals (copied verbatim from 50_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_MIGRATION.sql).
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

revoke all on function public._booking_quote(text, integer, text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text) from public, anon;
grant execute on function public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text) to authenticated, service_role;

do $$
declare
  v_n integer;
begin
  select count(*) into v_n from public.coupon_validation_events;
  if v_n = 0 then
    drop table public.coupon_validation_events;
    drop function if exists public.fn_coupon_validation_events_immutable();
  else
    raise notice 'STEP66R: coupon_validation_events kept (% history rows).', v_n;
  end if;

  select count(*) into v_n from public.seasonal_campaigns
   where popup_enabled or popup_title is not null or popup_body is not null or popup_image_url is not null
      or popup_pages is not null or terms_text is not null or campaign_type <> 'custom'
      or popup_audience <> 'everyone' or popup_frequency <> 'once_per_day' or popup_priority <> 100
      or popup_cta_label <> 'Redeem offer' or display_position <> 'homepage_strip';
  if v_n = 0 then
    alter table public.seasonal_campaigns
      drop column campaign_type, drop column popup_enabled, drop column popup_title, drop column popup_body,
      drop column popup_image_url, drop column popup_cta_label, drop column popup_frequency,
      drop column popup_priority, drop column popup_pages, drop column popup_audience,
      drop column display_position, drop column terms_text;
  else
    raise notice 'STEP66R: campaign popup columns kept (% campaign(s) use them).', v_n;
  end if;

  select count(*) into v_n from public.coupons
   where customer_audience <> 'any' or requires_active_campaign or terms_text is not null
      or eligible_departure_from is not null or eligible_departure_to is not null or eligible_departure_dates is not null;
  if v_n = 0 then
    alter table public.coupons drop constraint if exists coupons_departure_window_chk;
    alter table public.coupons
      drop column eligible_departure_from, drop column eligible_departure_to, drop column eligible_departure_dates,
      drop column customer_audience, drop column requires_active_campaign, drop column terms_text;
  else
    raise notice 'STEP66R: coupon rule columns kept (% coupon(s) use them; the rules are no longer enforced).', v_n;
  end if;
  raise notice 'STEP66R_OK';
end $$;

commit;
