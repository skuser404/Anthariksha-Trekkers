-- =============================================================================
-- STEP 111 — Universal Trek Transport Variant Pricing, Server Integration & Atomic Admin Save
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- DEPENDS ON    : Steps 43, 50, 66, 68, 70, and (optional/preserved) 90.
-- PURPOSE       :
--   1. Adds additive, nullable columns on public.trek_pricing (6 cols),
--      public.bookings (2 cols), and public.booking_enquiries (2 cols) so every
--      active trek supports admin-configured With Transport & Without Transport
--      pricing without inventing fares.
--   2. Adds authoritative server-side resolver:
--      public.fn_resolve_trek_variant_price(p_trek_id text, p_variant text, p_party_size int)
--      matching PriceEditor/unifiedCatalog/cms priority (`default` > `standard` > newest),
--      enforcing trek lifecycle & availability, rejecting invalid/disabled/unconfigured
--      options with SQLSTATE 22023, and NEVER falling back Without Transport to
--      With Transport pricing.
--   3. Adds internal server-side quote + full Step-66 coupon helper:
--      public._booking_quote_variant(...) (revoked from public, anon, authenticated).
--   4. Wires regular-trek variant pricing into:
--      - public.preview_booking_pricing_variant(...) (same 6-arg signature; Step 90
--        campaign packages untouched; regular treks price selected variant accurately!)
--      - public.customer_submit_booking_request(jsonb) (same 1-arg signature;
--        validates, prices, reserves coupon, forces self_arrival for without_transport,
--        and persists package_variant + package_price_breakdown + authoritative quote!)
--      - trg_bookings_variant_from_enquiry (copies package_variant & breakdown from
--        booking_enquiries -> bookings on insert & blocks non-manager edits on update!)
--      - public.customer_booking_overview() (exposes package_variant + breakdown while
--        preserving Step-90 package_key/package_label when installed!)
--   5. Adds atomic admin RPC public.admin_save_trek_pricing_with_variants(jsonb)
--      so PriceEditor updates core pricing + transport variant fields + history +
--      audit_log inside ONE transaction with optional optimistic concurrency check
--      (`expected_updated_at`) — zero second client upsert overwrite!
-- =============================================================================

begin;

-- 0. Staging identity & prerequisite gate (refuses Production shared database)
do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 111, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;
  if pg_catalog.to_regclass('public.treks') is null
     or pg_catalog.to_regclass('public.trek_pricing') is null
     or pg_catalog.to_regclass('public.bookings') is null
     or pg_catalog.to_regclass('public.booking_enquiries') is null
     or pg_catalog.to_regclass('public.coupons') is null
     or pg_catalog.to_regclass('public.coupon_redemptions') is null
     or pg_catalog.to_regclass('public.audit_log') is null then
    raise exception 'ABORTED (step 111, zero changes): required pricing/booking/coupon/audit tables are missing.';
  end if;
  if pg_catalog.to_regprocedure('public._booking_quote(text,integer,text,uuid,boolean,date)') is null
     or pg_catalog.to_regprocedure('public.customer_submit_booking_enquiry(text,text,text,text,text,date,integer,jsonb,text,text,text,text,text,text,text,uuid)') is null
     or pg_catalog.to_regprocedure('public.customer_submit_booking_enquiry_quoted(text,text,text,text,text,date,integer,jsonb,text,text,text,text,text,text,text,uuid,text)') is null
     or pg_catalog.to_regprocedure('public.customer_set_enquiry_contact_channel(uuid,text,text,boolean,boolean,text,boolean)') is null
     or pg_catalog.to_regprocedure('public.admin_save_trek_pricing(text,text,text,integer,integer,integer,integer,text,text,date,text)') is null
     or pg_catalog.to_regprocedure('public.fn_can_manage_ticketing()') is null then
    raise exception 'ABORTED (step 111, zero changes): prerequisite Steps 43/66/68/70 functions are missing.';
  end if;
end $$;

-- 1. Universal transport variant columns on public.trek_pricing (all existing rows preserved)
alter table public.trek_pricing
  add column if not exists with_transport_price_paise integer
    check (with_transport_price_paise is null or with_transport_price_paise > 0),
  add column if not exists without_transport_price_paise integer
    check (without_transport_price_paise is null or without_transport_price_paise > 0),
  add column if not exists with_transport_available boolean not null default true,
  add column if not exists without_transport_available boolean not null default true,
  add column if not exists transport_details text,
  add column if not exists self_arrival_reporting_point text;

-- 2. Persist selected package variant & server-calculated price breakdown on bookings
alter table public.bookings
  add column if not exists package_variant text
    check (package_variant is null or package_variant in ('with_transport', 'without_transport')),
  add column if not exists package_price_breakdown jsonb;

-- 3. Persist selected package variant & breakdown on booking_enquiries
alter table public.booking_enquiries
  add column if not exists package_variant text
    check (package_variant is null or package_variant in ('with_transport', 'without_transport')),
  add column if not exists package_price_breakdown jsonb;

create index if not exists idx_bookings_package_variant
  on public.bookings (package_variant)
  where package_variant is not null;

create index if not exists idx_booking_enquiries_package_variant
  on public.booking_enquiries (package_variant)
  where package_variant is not null;

-- 4. Server-authoritative variant price resolver (independent backend enforcement)
create or replace function public.fn_resolve_trek_variant_price(
  p_trek_id text,
  p_variant text,
  p_party_size integer default 1
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_trek_id text := btrim(coalesce(p_trek_id, ''));
  v_variant text := lower(btrim(coalesce(p_variant, '')));
  v_trek record;
  v_tier public.trek_pricing%rowtype;
  v_unit_paise integer;
  v_list_paise integer;
  v_available boolean;
  v_subtotal integer;
  v_additional integer;
  v_tax_bps integer;
  v_tax integer;
  v_final integer;
begin
  if v_variant not in ('with_transport', 'without_transport') then
    raise exception 'Invalid package variant: %. Choose with_transport or without_transport.', coalesce(p_variant, '(null)')
      using errcode = '22023';
  end if;

  if v_trek_id = '' then
    raise exception 'Trek identifier is required.' using errcode = '22023';
  end if;

  if p_party_size is null or p_party_size < 1 or p_party_size > 60 then
    raise exception 'Participants must be between 1 and 60.' using errcode = '22023';
  end if;

  select id, name, is_active, is_open, availability_status, bookable, publication_status, state, experience_category
    into v_trek
    from public.treks
   where id = v_trek_id;

  if not found or not v_trek.is_active or coalesce(v_trek.publication_status, 'published') <> 'published' then
    raise exception 'Selected trek is not currently available.' using errcode = '22023';
  end if;
  if v_trek.availability_status = 'closed' or not v_trek.is_open then
    raise exception 'Bookings are currently closed for this experience.' using errcode = '22023';
  end if;
  if v_trek.availability_status = 'coming_soon' or v_trek.bookable is false then
    raise exception 'This experience is marked Coming Soon; bookings open shortly.' using errcode = '22023';
  end if;
  if pg_catalog.to_regprocedure('public._state_unavailable(text)') is not null then
    declare
      v_unavail boolean := false;
    begin
      execute 'select public._state_unavailable($1)' into v_unavail using v_trek.state;
      if coalesce(v_unavail, false) then
        raise exception 'Trips in this state are currently unavailable.' using errcode = '22023';
      end if;
    end;
  end if;

  select * into v_tier
  from public.trek_pricing
  where trek_id = v_trek_id
    and is_active = true
  order by (tier_key = 'default') desc, (tier_key = 'standard') desc, updated_at desc
  limit 1;

  if not found then
    raise exception 'Pricing is not configured for trek %.', v_trek_id using errcode = '22023';
  end if;

  if v_variant = 'with_transport' then
    v_available := coalesce(v_tier.with_transport_available, true);
    v_unit_paise := coalesce(
      v_tier.with_transport_price_paise,
      nullif(v_tier.selling_price_paise, 0),
      nullif(v_tier.original_price_paise, 0)
    );
    v_list_paise := coalesce(
      nullif(v_tier.original_price_paise, 0),
      v_unit_paise
    );
  else
    v_available := coalesce(v_tier.without_transport_available, true);
    -- NEVER fall back to selling_price_paise / original_price_paise / With-Transport price.
    v_unit_paise := v_tier.without_transport_price_paise;
    v_list_paise := v_tier.without_transport_price_paise;
  end if;

  if not v_available then
    raise exception 'The % option is currently unavailable for trek %.', v_variant, v_trek_id
      using errcode = '22023';
  end if;

  if v_unit_paise is null or v_unit_paise <= 0 then
    raise exception 'Price is not configured for % on trek % (On enquiry).', v_variant, v_trek_id
      using errcode = '22023';
  end if;

  if (v_unit_paise::bigint * p_party_size::bigint) > 2147483647 then
    raise exception 'Calculated subtotal exceeds supported integer paise range.' using errcode = '22023';
  end if;
  v_subtotal := (v_unit_paise::bigint * p_party_size::bigint)::integer;
  v_additional := greatest(0, coalesce(v_tier.additional_charges_paise, 0));
  v_tax_bps := greatest(0, coalesce(v_tier.tax_rate_bps, 0));
  v_tax := case when v_tax_bps > 0 then round(((v_subtotal::bigint + v_additional::bigint)::numeric * v_tax_bps) / 10000)::integer else 0 end;
  if (v_subtotal::bigint + v_additional::bigint + v_tax::bigint) > 2147483647 then
    raise exception 'Calculated total exceeds supported integer paise range.' using errcode = '22023';
  end if;
  v_final := (v_subtotal::bigint + v_additional::bigint + v_tax::bigint)::integer;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'trek_id', v_trek_id,
    'trek_name', v_trek.name,
    'package_variant', v_variant,
    'transport_included', (v_variant = 'with_transport'),
    'party_size', p_party_size,
    'tier_key', v_tier.tier_key,
    'pricing_tier_id', v_tier.id,
    'list_price_paise', v_list_paise,
    'unit_price_paise', v_unit_paise,
    'subtotal_paise', v_subtotal,
    'additional_charges_paise', v_additional,
    'tax_rate_bps', v_tax_bps,
    'tax_paise', v_tax,
    'final_amount_paise', v_final,
    'currency', coalesce(nullif(btrim(v_tier.currency), ''), 'INR'),
    'transport_details', v_tier.transport_details,
    'self_arrival_reporting_point', v_tier.self_arrival_reporting_point
  );
end;
$$;

revoke all on function public.fn_resolve_trek_variant_price(text, text, integer) from public;
grant execute on function public.fn_resolve_trek_variant_price(text, text, integer) to anon, authenticated, service_role;

-- 5. Internal server-side quote + Step-66 coupon eligibility for regular trek variants.
--    Revoked from public, anon, authenticated — called only by SECURITY DEFINER RPCs.
create or replace function public._booking_quote_variant(
  p_trek_id text,
  p_party_size integer,
  p_coupon_code text,
  p_user uuid,
  p_lock boolean default false,
  p_departure_date date default null,
  p_package_variant text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_variant text := nullif(lower(btrim(coalesce(p_package_variant, ''))), '');
  v_resolved jsonb;
  v_trek record;
  v_list_paise integer;
  v_unit_paise integer;
  v_subtotal integer;
  v_additional integer := 0;
  v_tax_bps integer := 0;
  v_tax integer := 0;
  v_campaign record;
  v_campaign_id uuid := null;
  v_campaign_title text := null;
  v_code text := upper(btrim(coalesce(p_coupon_code, '')));
  v_coupon public.coupons%rowtype;
  v_uses integer;
  v_discount integer := 0;
  v_final integer;
  v_prior integer;
  v_breakdown jsonb;
  v_base jsonb;
begin
  if v_variant is null then
    return public._booking_quote(p_trek_id, p_party_size, p_coupon_code, p_user, p_lock, p_departure_date);
  end if;

  if v_variant not in ('with_transport', 'without_transport') then
    return pg_catalog.jsonb_build_object(
      'valid', false,
      'reason', 'invalid_package_variant',
      'message', 'Choose with transport or without transport.'
    );
  end if;

  begin
    v_resolved := public.fn_resolve_trek_variant_price(p_trek_id, v_variant, p_party_size);
  exception when sqlstate '22023' then
    return pg_catalog.jsonb_build_object(
      'valid', false,
      'reason', 'variant_unavailable',
      'package_variant', v_variant,
      'message', sqlerrm
    );
  end;

  select id, name, experience_category into v_trek
    from public.treks where id = btrim(p_trek_id);

  v_list_paise := (v_resolved ->> 'list_price_paise')::integer;
  v_unit_paise := (v_resolved ->> 'unit_price_paise')::integer;
  v_additional := coalesce((v_resolved ->> 'additional_charges_paise')::integer, 0);
  v_tax_bps := coalesce((v_resolved ->> 'tax_rate_bps')::integer, 0);

  -- Active campaign promotional price applies ONLY to with_transport (never leaks onto without_transport).
  if v_variant = 'with_transport'
     and pg_catalog.to_regclass('public.campaign_treks') is not null
     and pg_catalog.to_regclass('public.seasonal_campaigns') is not null
     and pg_catalog.to_regprocedure('public._campaign_active(uuid)') is not null then
    select c.id, c.title, ct.promo_price_inr
      into v_campaign
      from public.campaign_treks ct
      join public.seasonal_campaigns c on c.id = ct.campaign_id
     where ct.trek_id = v_trek.id
       and ct.promo_price_inr is not null
       and (ct.promo_price_inr::bigint * 100) < v_unit_paise::bigint
       and public._campaign_active(c.id)
     order by ct.promo_price_inr asc
     limit 1;
    if found then
      if (v_campaign.promo_price_inr::bigint * 100) > 2147483647 then
        raise exception 'Promotional price exceeds supported integer paise range.' using errcode = '22023';
      end if;
      v_unit_paise := (v_campaign.promo_price_inr::bigint * 100)::integer;
      v_campaign_id := v_campaign.id;
      v_campaign_title := v_campaign.title;
    end if;
  end if;

  if (v_unit_paise::bigint * p_party_size::bigint) > 2147483647 then
    raise exception 'Calculated subtotal exceeds supported integer paise range.' using errcode = '22023';
  end if;
  v_subtotal := (v_unit_paise::bigint * p_party_size::bigint)::integer;
  v_tax := case when v_tax_bps > 0 then round(((v_subtotal::bigint + v_additional::bigint)::numeric * v_tax_bps) / 10000)::integer else 0 end;
  if (v_subtotal::bigint + v_additional::bigint + v_tax::bigint) > 2147483647 then
    raise exception 'Calculated total exceeds supported integer paise range.' using errcode = '22023';
  end if;
  v_final := (v_subtotal::bigint + v_additional::bigint + v_tax::bigint)::integer;

  v_breakdown := pg_catalog.jsonb_build_object(
    'source', 'server_variant_resolver',
    'package_variant', v_variant,
    'transport_included', (v_variant = 'with_transport'),
    'tier_key', v_resolved ->> 'tier_key',
    'pricing_tier_id', v_resolved ->> 'pricing_tier_id',
    'currency', v_resolved ->> 'currency',
    'party_size', p_party_size,
    'list_price_paise', v_list_paise,
    'unit_price_paise', v_unit_paise,
    'subtotal_paise', v_subtotal,
    'additional_charges_paise', v_additional,
    'discount_paise', 0,
    'tax_rate_bps', v_tax_bps,
    'tax_paise', v_tax,
    'final_amount_paise', v_final,
    'transport_details', v_resolved -> 'transport_details',
    'self_arrival_reporting_point', v_resolved -> 'self_arrival_reporting_point'
  );

  v_base := pg_catalog.jsonb_build_object(
    'has_price', true,
    'trek_id', v_trek.id,
    'trek_name', v_trek.name,
    'party_size', p_party_size,
    'package_variant', v_variant,
    'transport_included', (v_variant = 'with_transport'),
    'list_price_paise', v_list_paise,
    'unit_price_paise', v_unit_paise,
    'subtotal_paise', v_subtotal,
    'additional_charges_paise', v_additional,
    'tax_rate_bps', v_tax_bps,
    'tax_paise', v_tax,
    'currency', v_resolved ->> 'currency',
    'campaign_id', v_campaign_id,
    'campaign_title', v_campaign_title,
    'transport_details', v_resolved -> 'transport_details',
    'self_arrival_reporting_point', v_resolved -> 'self_arrival_reporting_point',
    'package_price_breakdown', v_breakdown
  );

  if v_code = '' then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', true, 'coupon_code', null, 'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;

  if v_code !~ '^[A-Z0-9][A-Z0-9_-]{2,31}$' then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'invalid_coupon', 'message', 'Invalid coupon code.',
      'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;

  if p_lock then
    select * into v_coupon from public.coupons where code = v_code for update;
  else
    select * into v_coupon from public.coupons where code = v_code;
  end if;

  if not found or not v_coupon.is_active or v_coupon.archived_at is not null
     or (v_coupon.starts_at is not null and now() < v_coupon.starts_at) then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'invalid_coupon', 'message', 'Invalid coupon code.',
      'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;
  if v_coupon.expires_at is not null and now() >= v_coupon.expires_at then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'expired', 'message', 'This coupon has expired.',
      'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;
  if v_coupon.usage_limit is not null and v_coupon.usage_count >= v_coupon.usage_limit then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'usage_limit', 'message', 'This coupon has reached its usage limit.',
      'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;
  if v_coupon.eligible_destinations is not null and cardinality(v_coupon.eligible_destinations) > 0
     and not (v_trek.id = any(v_coupon.eligible_destinations)) then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'not_applicable', 'message', 'This coupon is not valid for this trip.',
      'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;
  if v_coupon.eligible_categories is not null and cardinality(v_coupon.eligible_categories) > 0
     and not (lower(coalesce(v_trek.experience_category, '')) = any(select lower(x) from unnest(v_coupon.eligible_categories) as x)) then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'not_applicable', 'message', 'This coupon is not valid for this trip.',
      'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;
  if v_coupon.requires_active_campaign and not exists (
       select 1 from public.seasonal_campaigns sc
        where sc.coupon_id = v_coupon.id and public._campaign_active(sc.id)) then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'campaign_inactive', 'message', 'This offer is not running at the moment.',
      'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;
  if v_coupon.eligible_departure_from is not null or v_coupon.eligible_departure_to is not null
     or coalesce(cardinality(v_coupon.eligible_departure_dates), 0) > 0 then
    if p_departure_date is null then
      return v_base || pg_catalog.jsonb_build_object(
        'valid', false, 'reason', 'departure_required', 'message', 'Choose a departure date to apply this coupon.',
        'discount_paise', 0, 'final_amount_paise', v_final
      );
    end if;
    if (v_coupon.eligible_departure_from is not null and p_departure_date < v_coupon.eligible_departure_from)
       or (v_coupon.eligible_departure_to is not null and p_departure_date > v_coupon.eligible_departure_to)
       or (coalesce(cardinality(v_coupon.eligible_departure_dates), 0) > 0
           and not (p_departure_date = any(v_coupon.eligible_departure_dates))) then
      return v_base || pg_catalog.jsonb_build_object(
        'valid', false, 'reason', 'departure_not_eligible', 'message', 'This coupon is not valid for the selected departure date.',
        'discount_paise', 0, 'final_amount_paise', v_final
      );
    end if;
  end if;
  if v_coupon.customer_audience in ('signed_in', 'first_booking') and p_user is null then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'auth_required', 'message', 'Please sign in to apply this coupon.',
      'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;
  if v_coupon.customer_audience = 'first_booking' then
    select count(*)::integer into v_prior from public.bookings b where b.user_id = p_user and b.status <> 'cancelled';
    if v_prior > 0 then
      return v_base || pg_catalog.jsonb_build_object(
        'valid', false, 'reason', 'not_eligible_customer', 'message', 'This coupon is for a first booking only.',
        'discount_paise', 0, 'final_amount_paise', v_final
      );
    end if;
  end if;
  if v_subtotal < v_coupon.min_booking_paise then
    return v_base || pg_catalog.jsonb_build_object(
      'valid', false, 'reason', 'min_booking',
      'message', format('This coupon needs a minimum booking of Rs %s.', v_coupon.min_booking_paise / 100),
      'min_booking_paise', v_coupon.min_booking_paise, 'discount_paise', 0, 'final_amount_paise', v_final
    );
  end if;
  if v_coupon.per_user_limit is not null then
    if p_user is null then
      return v_base || pg_catalog.jsonb_build_object(
        'valid', false, 'reason', 'auth_required', 'message', 'Please sign in to apply this coupon.',
        'discount_paise', 0, 'final_amount_paise', v_final
      );
    end if;
    select count(*)::integer into v_uses
      from public.coupon_redemptions
     where coupon_id = v_coupon.id and user_id = p_user and status in ('applied', 'reserved');
    if v_uses >= v_coupon.per_user_limit then
      return v_base || pg_catalog.jsonb_build_object(
        'valid', false, 'reason', 'per_user_limit', 'message', 'You have already used this coupon.',
        'discount_paise', 0, 'final_amount_paise', v_final
      );
    end if;
  end if;

  v_discount := least(v_subtotal, greatest(0, public._coupon_discount_paise(v_coupon, v_unit_paise, p_party_size)));
  v_tax := case when v_tax_bps > 0 then round((((v_subtotal - v_discount) + v_additional)::numeric * v_tax_bps) / 10000)::integer else 0 end;
  v_final := greatest(0, v_subtotal - v_discount + v_additional + v_tax);

  v_breakdown := v_breakdown || pg_catalog.jsonb_build_object(
    'coupon_code', v_coupon.code,
    'discount_paise', v_discount,
    'tax_paise', v_tax,
    'final_amount_paise', v_final
  );

  return v_base || pg_catalog.jsonb_build_object(
    'valid', true,
    'reason', 'applied',
    'message', 'Coupon applied.',
    'coupon_id', v_coupon.id,
    'coupon_code', v_coupon.code,
    'coupon_title', v_coupon.title,
    'discount_type', v_coupon.discount_type,
    'discount_value', v_coupon.discount_value,
    'discount_per_person', v_coupon.discount_per_person,
    'discount_paise', v_discount,
    'tax_paise', v_tax,
    'final_amount_paise', v_final,
    'package_price_breakdown', v_breakdown
  );
end;
$$;

revoke all on function public._booking_quote_variant(text, integer, text, uuid, boolean, date, text) from public, anon, authenticated;

-- 6. Upgrade preview_booking_pricing_variant (exact 6-arg signature preserved):
--    - Campaign package treks (campaign_trek_packages): unchanged Step-90 flow.
--    - Regular treks WITH variant: calls _booking_quote_variant() so Without Transport
--      coupon previews NEVER silently switch to With Transport subtotal.
--    - Regular treks WITHOUT variant: unchanged Step-66 _booking_quote().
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
  v_has_campaign_pkgs boolean := false;
begin
  if pg_catalog.to_regclass('public.campaign_trek_packages') is not null then
    select exists (select 1 from public.campaign_trek_packages k where k.trek_id = p_trek_id and k.is_enabled = true)
      into v_has_campaign_pkgs;
  end if;

  if not v_has_campaign_pkgs then
    if nullif(btrim(coalesce(p_variant, '')), '') is not null then
      return public._booking_quote_variant(p_trek_id, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date, p_variant);
    end if;
    return public._booking_quote(p_trek_id, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date);
  end if;

  if lower(btrim(coalesce(p_variant, ''))) not in ('with_transport', 'without_transport') then
    return pg_catalog.jsonb_build_object('valid', false, 'reason', 'package_required',
      'message', 'Choose with transport or without transport.');
  end if;
  v_pkg := public._campaign_package_for(p_trek_id, p_variant);
  if v_pkg is null then
    return pg_catalog.jsonb_build_object('valid', false, 'reason', 'package_not_found',
      'message', 'This option is not available for this trip.');
  end if;
  return public._package_quote(v_pkg, p_party_size, p_coupon_code, auth.uid(), false, p_departure_date);
end;
$$;

revoke all on function public.preview_booking_pricing_variant(text, integer, text, text, text, date) from public;
grant execute on function public.preview_booking_pricing_variant(text, integer, text, text, text, date) to anon, authenticated, service_role;

-- 7. Upgrade customer_submit_booking_request (exact 1-arg jsonb signature preserved):
--    Authoritative single server path for regular trek With Transport / Without Transport.
create or replace function public.customer_submit_booking_request(p_request jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  p jsonb := coalesce(p_request, '{}'::jsonb);
  v_trek text := nullif(btrim(coalesce(p ->> 'trek_id', '')), '');
  v_channel text := lower(btrim(coalesce(p ->> 'contact_channel', '')));
  v_variant text := nullif(lower(btrim(coalesce(p ->> 'package_variant', ''))), '');
  v_coupon_code text := nullif(upper(btrim(coalesce(p ->> 'coupon_code', ''))), '');
  v_client_req_raw text := nullif(btrim(coalesce(p ->> 'client_request_id', '')), '');
  v_client_req uuid;
  v_party_raw text := nullif(btrim(coalesce(p ->> 'traveller_count', '')), '');
  v_party integer := 1;
  v_dep date;
  v_existing record;
  v_quote jsonb;
  v_breakdown jsonb;
  v_res jsonb;
  v_enq uuid;
  v_contact jsonb;
  v_transport_pref text;
begin
  if v_uid is null then
    raise exception 'Sign in to send a booking request.' using errcode = '42501';
  end if;
  if jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid booking request.' using errcode = '22023';
  end if;
  if v_client_req_raw is not null then
    if v_client_req_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Invalid client_request_id format.' using errcode = '22023';
    end if;
    v_client_req := v_client_req_raw::uuid;
  end if;
  if v_party_raw is not null then
    if v_party_raw !~ '^\d{1,3}$' or v_party_raw::integer < 1 or v_party_raw::integer > 50 then
      raise exception 'Invalid traveller_count; enter between 1 and 50 travellers.' using errcode = '22023';
    end if;
    v_party := v_party_raw::integer;
  end if;
  if v_trek is null then
    raise exception 'A booking request needs a listed trip. Use the enquiry form for a custom trip.' using errcode = '22023';
  end if;
  begin
    v_dep := nullif(btrim(coalesce(p ->> 'departure_date', '')), '')::date;
  exception when others then
    raise exception 'The departure date is not valid.' using errcode = '22023';
  end;
  if v_dep is null then
    raise exception 'Choose a departure date for your booking request.' using errcode = '22023';
  end if;
  if v_dep < current_date then
    raise exception 'That departure date has passed.' using errcode = '22023';
  end if;
  if v_channel not in ('email', 'whatsapp') then
    raise exception 'Choose how we should contact you: WhatsApp or email.' using errcode = '22023';
  end if;
  if v_variant is not null and v_variant not in ('with_transport', 'without_transport') then
    raise exception 'Invalid package variant: %. Choose with_transport or without_transport.', v_variant using errcode = '22023';
  end if;

  -- Legacy callers omitting package_variant follow exact Step-70 path unchanged.
  if v_variant is null then
    v_res := public.customer_submit_booking_enquiry_quoted(
      v_trek,
      coalesce(nullif(btrim(coalesce(p ->> 'trek_name', '')), ''), (select t.name from public.treks t where t.id = v_trek), v_trek),
      p ->> 'customer_name',
      coalesce(nullif(btrim(coalesce(p ->> 'customer_email', '')), ''), (select u.email from auth.users u where u.id = v_uid)),
      p ->> 'contact_phone', v_dep, v_party,
      case when jsonb_typeof(p -> 'traveller_details') = 'array' then p -> 'traveller_details' else '[]'::jsonb end,
      p ->> 'pickup_location', p ->> 'accommodation_pref', p ->> 'transport_pref', p ->> 'emergency_contact', p ->> 'special_requests',
      coalesce(nullif(p ->> 'terms_version', ''), '2026-11-30.v2'), coalesce(nullif(p ->> 'privacy_version', ''), '2026-11-30.v2'),
      v_client_req, v_coupon_code);
    v_enq := (v_res ->> 'enquiry_id')::uuid;
    if coalesce((v_res ->> 'idempotent')::boolean, false) then
      return v_res || pg_catalog.jsonb_build_object(
        'stage', public._enquiry_stage(v_enq),
        'stage_label', public._stage_label(public._enquiry_stage(v_enq)));
    end if;
    perform set_config('anth.via_ticketing_rpc', '1', true);
    update public.booking_enquiries set request_kind = 'booking_request' where id = v_enq;
    perform set_config('anth.via_ticketing_rpc', '', true);
    perform public._enquiry_event(v_enq, 'request_submitted', null, 'new', 'internal', 'Submitted as a booking request');
    v_contact := public.customer_set_enquiry_contact_channel(
      v_enq, v_channel, p ->> 'whatsapp_number',
      coalesce((p ->> 'whatsapp_service_consent')::boolean, false),
      coalesce((p ->> 'whatsapp_marketing_consent')::boolean, false),
      p ->> 'consent_version', false);
    perform public._enquiry_event(v_enq, 'channel_selected', null, null, 'customer',
      case when v_channel = 'whatsapp' then 'You chose WhatsApp' else 'You chose email' end);
    return v_res || pg_catalog.jsonb_build_object(
      'stage', 'booking_request', 'stage_label', public._stage_label('booking_request'),
      'contact', v_contact,
      'notice', 'This is a booking request, not a confirmed booking. Our team will confirm availability and the final amount.');
  end if;

  -- Variant path: check idempotency FIRST so retries never recompute or double-reserve coupons.
  if v_client_req is not null then
    select e.id, e.enquiry_ref, e.status, e.user_id, e.quote_snapshot, e.package_variant, e.package_price_breakdown
      into v_existing
      from public.booking_enquiries e
     where e.client_request_id = v_client_req;
    if found then
      if v_existing.user_id is distinct from v_uid then
        raise exception 'Permission denied on idempotency key.' using errcode = '42501';
      end if;
      return pg_catalog.jsonb_build_object(
        'ok', true,
        'idempotent', true,
        'enquiry_id', v_existing.id,
        'enquiry_ref', v_existing.enquiry_ref,
        'status', v_existing.status,
        'confirmed', false,
        'quote', v_existing.quote_snapshot,
        'package_variant', v_existing.package_variant,
        'package_price_breakdown', v_existing.package_price_breakdown,
        'stage', public._enquiry_stage(v_existing.id),
        'stage_label', public._stage_label(public._enquiry_stage(v_existing.id))
      );
    end if;
  end if;

  -- Reject direct regular-booking RPC calls for campaign_trek_packages treks (Step 90 guard).
  if pg_catalog.to_regclass('public.campaign_trek_packages') is not null then
    declare
      v_has_camp_pkg boolean := false;
    begin
      execute 'select exists (select 1 from public.campaign_trek_packages where trek_id = $1 and is_enabled = true)'
        into v_has_camp_pkg using v_trek;
      if coalesce(v_has_camp_pkg, false) then
        raise exception 'This campaign package trek must be submitted through customer_submit_booking_enquiry_variant.'
          using errcode = '22023';
      end if;
    end;
  end if;

  -- Compute authoritative server quote for the selected variant (locks coupon row if supplied).
  v_quote := public._booking_quote_variant(v_trek, v_party, v_coupon_code, v_uid, true, v_dep, v_variant);
  if not coalesce((v_quote ->> 'valid')::boolean, false) then
    raise exception '%', coalesce(v_quote ->> 'message', 'This transport option cannot be booked.')
      using errcode = '22023';
  end if;
  v_breakdown := v_quote -> 'package_price_breakdown';
  v_transport_pref := case
    when v_variant = 'without_transport' then 'self_arrival'
    else coalesce(nullif(btrim(coalesce(p ->> 'transport_pref', '')), ''), 'group_coach')
  end;

  v_res := public.customer_submit_booking_enquiry(
    v_trek,
    coalesce(nullif(btrim(coalesce(p ->> 'trek_name', '')), ''), v_quote ->> 'trek_name', v_trek),
    p ->> 'customer_name',
    coalesce(nullif(btrim(coalesce(p ->> 'customer_email', '')), ''), (select u.email from auth.users u where u.id = v_uid)),
    p ->> 'contact_phone', v_dep, v_party,
    case when jsonb_typeof(p -> 'traveller_details') = 'array' then p -> 'traveller_details' else '[]'::jsonb end,
    p ->> 'pickup_location', p ->> 'accommodation_pref', v_transport_pref, p ->> 'emergency_contact', p ->> 'special_requests',
    coalesce(nullif(p ->> 'terms_version', ''), '2026-11-30.v2'), coalesce(nullif(p ->> 'privacy_version', ''), '2026-11-30.v2'),
    v_client_req);
  if coalesce((v_res ->> 'idempotent')::boolean, false) then
    return v_res || pg_catalog.jsonb_build_object(
      'package_variant', coalesce(v_res ->> 'package_variant', v_variant),
      'package_price_breakdown', coalesce(v_res -> 'package_price_breakdown', v_breakdown),
      'stage', 'booking_request',
      'stage_label', public._stage_label('booking_request'),
      'idempotent', true
    );
  end if;
  v_enq := (v_res ->> 'enquiry_id')::uuid;

  perform set_config('anth.via_ticketing_rpc', '1', true);
  perform set_config('anth.via_quote_rpc', '1', true);
  update public.booking_enquiries
     set request_kind = 'booking_request',
         package_variant = v_variant,
         package_price_breakdown = v_breakdown,
         quote_list_price_paise = (v_quote ->> 'list_price_paise')::integer,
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
  perform set_config('anth.via_ticketing_rpc', '', true);

  if (v_quote ->> 'coupon_id') is not null and coalesce((v_quote ->> 'discount_paise')::integer, 0) > 0 then
    -- Step 108 CHECK (coupon_redemptions_final_math_chk) requires net-of-coupon amount
    -- (greatest(0, subtotal_paise - discount_paise)), while booking_enquiries.quote_final_paise
    -- retains full total incl. additional charges & tax.
    insert into public.coupon_redemptions (
      coupon_id, coupon_code, booking_id, enquiry_id, user_id,
      subtotal_paise, discount_paise, final_amount_paise, status
    ) values (
      (v_quote ->> 'coupon_id')::uuid, v_quote ->> 'coupon_code', null, v_enq, v_uid,
      (v_quote ->> 'subtotal_paise')::integer, (v_quote ->> 'discount_paise')::integer,
      greatest(0, (v_quote ->> 'subtotal_paise')::integer - (v_quote ->> 'discount_paise')::integer), 'reserved'
    );
    update public.coupons
       set usage_count = usage_count + 1, updated_at = now()
     where id = (v_quote ->> 'coupon_id')::uuid;
  end if;

  perform public._enquiry_event(v_enq, 'request_submitted', null, 'new', 'internal',
    left('Submitted as a booking request (' || v_variant || ')', 300));

  v_contact := public.customer_set_enquiry_contact_channel(
    v_enq, v_channel, p ->> 'whatsapp_number',
    coalesce((p ->> 'whatsapp_service_consent')::boolean, false),
    coalesce((p ->> 'whatsapp_marketing_consent')::boolean, false),
    p ->> 'consent_version', false);
  perform public._enquiry_event(v_enq, 'channel_selected', null, null, 'customer',
    case when v_channel = 'whatsapp' then 'You chose WhatsApp' else 'You chose email' end);

  return v_res || pg_catalog.jsonb_build_object(
    'quote', v_quote,
    'package_variant', v_variant,
    'package_price_breakdown', v_breakdown,
    'stage', 'booking_request',
    'stage_label', public._stage_label('booking_request'),
    'contact', v_contact,
    'notice', 'This is a booking request, not a confirmed booking. Our team will confirm availability and the final amount.'
  );
end;
$$;

revoke all on function public.customer_submit_booking_request(jsonb) from public, anon;
grant execute on function public.customer_submit_booking_request(jsonb) to authenticated, service_role;

-- 8. Propagate package_variant & package_price_breakdown automatically from enquiry -> booking
--    and guard against non-manager alteration on subsequent booking updates (e.g. reschedule/payment).
create or replace function public.fn_bookings_variant_from_enquiry()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
begin
  if new.source_enquiry_id is not null and new.package_variant is null
     and (tg_op = 'INSERT' or new.source_enquiry_id is distinct from old.source_enquiry_id) then
    select e.package_variant, e.package_price_breakdown
      into new.package_variant, new.package_price_breakdown
      from public.booking_enquiries e
     where e.id = new.source_enquiry_id;
  end if;
  if tg_op = 'UPDATE' and old.package_variant is not null
     and (new.package_variant, new.package_price_breakdown) is distinct from (old.package_variant, old.package_price_breakdown)
     and not public.fn_can_manage_ticketing() then
    raise exception 'The package transport variant on a booking can only be changed by a booking manager.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.fn_bookings_variant_from_enquiry() from public, anon, authenticated;

drop trigger if exists trg_bookings_variant_from_enquiry on public.bookings;
create trigger trg_bookings_variant_from_enquiry
  before insert or update on public.bookings
  for each row execute procedure public.fn_bookings_variant_from_enquiry();

-- 9. Update customer_booking_overview() safely whether or not Step-90 package_key columns exist
do $$
declare
  v_has_pkg boolean;
  v_enq_pkg text;
  v_bk_pkg text;
begin
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'booking_enquiries' and column_name = 'package_key'
  ) into v_has_pkg;

  v_enq_pkg := case when v_has_pkg then '''package_key'', e.package_key, ''package_label'', e.package_label,' else '' end;
  v_bk_pkg := case when v_has_pkg then '''package_key'', b.package_key, ''package_label'', b.package_label,' else '' end;

  execute format($fn$
    create or replace function public.customer_booking_overview()
    returns jsonb
    language plpgsql
    stable
    security definer
    set search_path = pg_catalog, pg_temp
    as $body$
    declare
      v_uid uuid := auth.uid();
    begin
      if v_uid is null then
        raise exception 'Sign in to see your bookings.' using errcode = '42501';
      end if;
      return pg_catalog.jsonb_build_object(
        'enquiries', coalesce((
          select jsonb_agg(pg_catalog.jsonb_build_object(
                   'enquiry_id', e.id, 'enquiry_ref', e.enquiry_ref, 'trek_name', e.trek_name, 'departure_date', e.departure_date,
                   'traveller_count', e.traveller_count, 'request_kind', e.request_kind,
                   'stage', public._enquiry_stage(e.id), 'stage_label', public._stage_label(public._enquiry_stage(e.id)),
                   'quoted_amount_paise', e.quote_final_paise, 'coupon_code', e.coupon_code,
                   'package_variant', e.package_variant, 'package_price_breakdown', e.package_price_breakdown,
                   %s
                   'contact_channel', e.preferred_contact_channel, 'created_at', e.created_at)
                 order by e.created_at desc)
            from public.booking_enquiries e
           where e.user_id = v_uid and e.status <> 'converted'), '[]'::jsonb),
        'bookings', coalesce((
          select jsonb_agg(pg_catalog.jsonb_build_object(
                   'booking_id', b.id, 'booking_reference', b.booking_code, 'trek_name', b.trek_name, 'departure_date', b.trek_date,
                   'participant_count', b.party_size, 'status', b.status, 'payment_status', b.payment_status,
                   'stage', public._booking_stage(b.id), 'stage_label', public._stage_label(public._booking_stage(b.id)),
                   'total_amount_paise', coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0),
                   'total_paid_paise', b.total_paid_paise, 'outstanding_paise', b.outstanding_paise,
                   'package_variant', b.package_variant, 'package_price_breakdown', b.package_price_breakdown,
                   %s
                   'ticket', (select pg_catalog.jsonb_build_object('ticket_ref', t.ticket_ref, 'version', t.version, 'issued_at', t.issued_at)
                                from public.booking_tickets t where t.booking_id = b.id and t.status = 'issued'),
                   'created_at', b.created_at)
                 order by b.created_at desc)
            from public.bookings b
           where b.user_id = v_uid), '[]'::jsonb));
    end;
    $body$;
  $fn$, v_enq_pkg, v_bk_pkg);
end $$;

revoke all on function public.customer_booking_overview() from public, anon;
grant execute on function public.customer_booking_overview() to authenticated;

-- 10. Atomic Admin Pricing + Transport Variant Save RPC (eliminates second client upsert!)
create or replace function public.admin_save_trek_pricing_with_variants(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  p jsonb := coalesce(p_payload, '{}'::jsonb);
  v_trek_id text;
  v_status text;
  v_with_paise integer;
  v_without_paise integer;
  v_with_avail boolean;
  v_without_avail boolean;
  v_transport_details text;
  v_reporting_point text;
  v_expected_updated timestamptz;
  v_current_updated timestamptz;
  v_core_res jsonb;
  v_saved record;
begin
  if v_uid is null or not (
    public.has_admin_role(array['super_admin', 'admin', 'finance_admin', 'content_admin'])
    or public.has_admin_permission('treks', 'edit')
  ) then
    raise exception 'Permission denied: pricing changes require authorized admin role.' using errcode = '42501';
  end if;

  if jsonb_typeof(p) <> 'object' then
    raise exception 'Invalid pricing payload.' using errcode = '22023';
  end if;

  v_trek_id := btrim(coalesce(p ->> 'trek_id', ''));
  v_status := lower(btrim(coalesce(p ->> 'availability_status', 'coming_soon')));

  if v_trek_id !~ '^[a-z0-9][a-z0-9-]{1,62}$' then
    raise exception 'Invalid trip identifier.' using errcode = '22023';
  end if;

  -- Validate optional transport variant price fields strictly (integer paise > 0 or null; guard overflow)
  if p ? 'with_transport_price_paise' and p ->> 'with_transport_price_paise' is not null and btrim(p ->> 'with_transport_price_paise') <> '' then
    if (p ->> 'with_transport_price_paise') !~ '^\d{1,9}$' or (p ->> 'with_transport_price_paise')::bigint <= 0 then
      raise exception 'With Transport price must be a positive integer amount in paise.' using errcode = '22023';
    end if;
    v_with_paise := (p ->> 'with_transport_price_paise')::integer;
  end if;

  if p ? 'without_transport_price_paise' and p ->> 'without_transport_price_paise' is not null and btrim(p ->> 'without_transport_price_paise') <> '' then
    if (p ->> 'without_transport_price_paise') !~ '^\d{1,9}$' or (p ->> 'without_transport_price_paise')::bigint <= 0 then
      raise exception 'Without Transport price must be a positive integer amount in paise.' using errcode = '22023';
    end if;
    v_without_paise := (p ->> 'without_transport_price_paise')::integer;
  end if;

  v_with_avail := case when p ? 'with_transport_available' and p ->> 'with_transport_available' is not null then (p ->> 'with_transport_available')::boolean else true end;
  v_without_avail := case when p ? 'without_transport_available' and p ->> 'without_transport_available' is not null then (p ->> 'without_transport_available')::boolean else true end;
  v_transport_details := nullif(btrim(coalesce(p ->> 'transport_details', '')), '');
  v_reporting_point := nullif(btrim(coalesce(p ->> 'self_arrival_reporting_point', '')), '');

  if v_transport_details is not null and (char_length(v_transport_details) > 500 or v_transport_details ~ '[<>]') then
    raise exception 'Transport details must be 500 plain characters or fewer.' using errcode = '22023';
  end if;
  if v_reporting_point is not null and (char_length(v_reporting_point) > 500 or v_reporting_point ~ '[<>]') then
    raise exception 'Self-arrival reporting point must be 500 plain characters or fewer.' using errcode = '22023';
  end if;

  -- Optional optimistic concurrency lock on the authoritative 'default' tier row
  if p ? 'expected_updated_at' and nullif(btrim(coalesce(p ->> 'expected_updated_at', '')), '') is not null then
    v_expected_updated := (p ->> 'expected_updated_at')::timestamptz;
    select updated_at into v_current_updated
      from public.trek_pricing
     where trek_id = v_trek_id and tier_key = 'default'
     for update;
    if found and v_current_updated is not null and date_trunc('milliseconds', v_current_updated) <> date_trunc('milliseconds', v_expected_updated) then
      raise exception 'Pricing was updated by another administrator. Refresh and review the latest values before saving.' using errcode = '40001';
    end if;
  end if;

  -- Execute authoritative Step-43 core save INSIDE THIS SAME TRANSACTION
  v_core_res := public.admin_save_trek_pricing(
    v_trek_id,
    nullif(btrim(coalesce(p ->> 'trip_name', '')), ''),
    v_status,
    case when nullif(btrim(coalesce(p ->> 'starting_price', '')), '') is null then null else (p ->> 'starting_price')::integer end,
    case when nullif(btrim(coalesce(p ->> 'offer_price', '')), '') is null then null else (p ->> 'offer_price')::integer end,
    case when nullif(btrim(coalesce(p ->> 'group_price', '')), '') is null then null else (p ->> 'group_price')::integer end,
    case when nullif(btrim(coalesce(p ->> 'min_group_size', '')), '') is null then null else (p ->> 'min_group_size')::integer end,
    coalesce(nullif(btrim(coalesce(p ->> 'currency', '')), ''), 'INR'),
    coalesce(nullif(btrim(coalesce(p ->> 'price_unit', '')), ''), 'per_person'),
    case when nullif(btrim(coalesce(p ->> 'effective_date', '')), '') is null then null else (p ->> 'effective_date')::date end,
    nullif(btrim(coalesce(p ->> 'notes', '')), '')
  );

  -- Update ONLY Step-111 transport variant columns (never touch original/selling/group prices!).
  -- On 'closed', preserve all existing transport variant prices intact.
  -- Preserve omitted JSON keys so partial API payloads never silently wipe fields to NULL.
  if v_status <> 'closed' then
    update public.trek_pricing
       set with_transport_price_paise = case when p ? 'with_transport_price_paise' then v_with_paise else with_transport_price_paise end,
           without_transport_price_paise = case when p ? 'without_transport_price_paise' then v_without_paise else without_transport_price_paise end,
           with_transport_available = case when p ? 'with_transport_available' and p ->> 'with_transport_available' is not null then v_with_avail else with_transport_available end,
           without_transport_available = case when p ? 'without_transport_available' and p ->> 'without_transport_available' is not null then v_without_avail else without_transport_available end,
           transport_details = case when p ? 'transport_details' then v_transport_details else transport_details end,
           self_arrival_reporting_point = case when p ? 'self_arrival_reporting_point' then v_reporting_point else self_arrival_reporting_point end,
           updated_at = now()
     where trek_id = v_trek_id and tier_key = 'default'
    returning original_price_paise, selling_price_paise, with_transport_price_paise, without_transport_price_paise,
              with_transport_available, without_transport_available, transport_details, self_arrival_reporting_point, updated_at
      into v_saved;
  else
    select original_price_paise, selling_price_paise, with_transport_price_paise, without_transport_price_paise,
           with_transport_available, without_transport_available, transport_details, self_arrival_reporting_point, updated_at
      into v_saved
      from public.trek_pricing
     where trek_id = v_trek_id and tier_key = 'default';
  end if;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (
    v_uid,
    'pricing.variants.update',
    'trek_pricing',
    v_trek_id,
    pg_catalog.jsonb_build_object(
      'availability_status', v_status,
      'original_price_paise', v_saved.original_price_paise,
      'selling_price_paise', v_saved.selling_price_paise,
      'with_transport_price_paise', v_saved.with_transport_price_paise,
      'without_transport_price_paise', v_saved.without_transport_price_paise,
      'with_transport_available', v_saved.with_transport_available,
      'without_transport_available', v_saved.without_transport_available,
      'transport_details', v_saved.transport_details,
      'self_arrival_reporting_point', v_saved.self_arrival_reporting_point
    )
  );

  return coalesce(v_core_res, '{}'::jsonb) || pg_catalog.jsonb_build_object(
    'ok', true,
    'atomic', true,
    'trek_id', v_trek_id,
    'availability_status', v_status,
    'original_price_paise', v_saved.original_price_paise,
    'selling_price_paise', v_saved.selling_price_paise,
    'with_transport_price_paise', v_saved.with_transport_price_paise,
    'without_transport_price_paise', v_saved.without_transport_price_paise,
    'with_transport_available', v_saved.with_transport_available,
    'without_transport_available', v_saved.without_transport_available,
    'updated_at', v_saved.updated_at
  );
end;
$$;

revoke all on function public.admin_save_trek_pricing_with_variants(jsonb) from public, anon;
grant execute on function public.admin_save_trek_pricing_with_variants(jsonb) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
