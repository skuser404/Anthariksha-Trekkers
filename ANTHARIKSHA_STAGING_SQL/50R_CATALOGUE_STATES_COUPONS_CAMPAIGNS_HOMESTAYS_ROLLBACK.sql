-- ============================================================================
-- CLASSIFICATION : ROLLBACK — modifies Staging database objects (BEGIN..COMMIT)
-- SCRIPT         : 50R_CATALOGUE_STATES_COUPONS_CAMPAIGNS_HOMESTAYS_ROLLBACK.sql
-- TARGET         : Staging, only if step 50 must be withdrawn. Needs owner approval.
-- WHAT IT DOES   : Non-destructive. No table, column or row is dropped or deleted.
--   1. Restores preview_booking_pricing() exactly as step 43 defined it (copied verbatim below).
--   2. Removes the functions step 50 added (coupon admin, quoted enquiry, campaign feed, pricing core)
--      and the enquiry quote guard trigger.
--   3. Closes browser access to the new tables (catalogue_states, trek_add_ons, seasonal_campaigns,
--      campaign_treks, homestays). Their data stays in place for a later re-run of step 50.
--   4. Archives the three treks step 50 created and deactivates coupon ATNEWYEAR2027.
-- KEPT ON PURPOSE (removing them would lose data):
--   - columns: coupons.discount_per_person/archived_at/archived_by/created_by/updated_by,
--     coupon_redemptions.enquiry_id, booking_enquiries.quote_* / coupon_* / campaign_id / quoted_at;
--   - coupon_redemptions.booking_id stays nullable and its status check keeps 'reserved'/'released'
--     (rows with those values may exist);
--   - treks.state values filled from the region suffix (indistinguishable from manual edits).
-- AFTER ROLLBACK: deploy a frontend that does not call customer_submit_booking_enquiry_quoted, or
--   enquiries with the new frontend fall back to customer_submit_booking_enquiry (handled in code).
-- ============================================================================

begin;

do $$
begin
  if to_regclass('public.catalogue_states') is null then
    raise exception 'ABORTED (50R, zero changes): step 50 does not appear to be installed.';
  end if;
end $$;

-- ── 1. Step 43 price preview, verbatim ───────────────────────────────────────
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

-- ── 2. Functions and trigger added by step 50 ────────────────────────────────
drop trigger if exists trg_booking_enquiries_quote_guard on public.booking_enquiries;
drop function if exists public.fn_booking_enquiries_quote_guard();
drop function if exists public.customer_submit_booking_enquiry_quoted(text, text, text, text, text, date, integer, jsonb, text, text, text, text, text, text, text, uuid, text);
drop function if exists public.admin_save_coupon(jsonb);
drop function if exists public.admin_set_coupon_active(uuid, boolean);
drop function if exists public.admin_delete_coupon(uuid, text);
drop function if exists public.admin_coupon_usage(uuid);
drop function if exists public.admin_release_coupon_reservation(uuid, text);
drop function if exists public.get_live_campaigns(boolean);
drop function if exists public.get_hidden_trek_ids();
drop function if exists public._booking_quote(text, integer, text, uuid, boolean);
drop function if exists public._coupon_discount_paise(public.coupons, integer, integer);
drop function if exists public._json_int(jsonb, text, text);
drop function if exists public._json_ts(jsonb, text, text);
-- Kept because table policies / CHECK constraints / triggers of the kept tables use them:
--   _can_edit_catalogue, _can_view_catalogue_admin, _can_manage_coupons, _valid_text_list,
--   _valid_url_list, _state_unavailable, _campaign_visible, _campaign_active,
--   fn_catalogue_states_guard, fn_catalogue_touch, fn_catalogue_row_audit.

-- ── 3. Close browser access to the new tables (data kept) ────────────────────
revoke all on table public.catalogue_states, public.trek_add_ons, public.seasonal_campaigns,
  public.campaign_treks, public.homestays from anon, authenticated;

-- ── 4. Withdraw the records step 50 published ────────────────────────────────
update public.treks set publication_status = 'archived'
 where id in ('gokarna-beachside-new-year-2027', 'gadaikallu', 'bandaje-ballalarayana-durga');
update public.coupons set is_active = false where code = 'ATNEWYEAR2027' and archived_at is null;

do $$
begin
  if (select count(*) from public.treks) < 28 then
    raise exception 'ABORTED (50R): trek count dropped below 28.';
  end if;
end $$;

commit;
